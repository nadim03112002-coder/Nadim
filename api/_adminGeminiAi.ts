import { authenticateRequest, isAuthorizedSchoolStaff } from "./_firebaseAdminAuth.js";
import { collectGeminiKeysFromEnv, runWithGeminiKeyRotation } from "./_geminiKeys.js";
import { fetchSafeRemoteImage } from "./_qrSecurity.js";

const PRIMARY_ADMIN_GEMINI_MODEL = "gemini-4-hydrogen";
const FALLBACK_ADMIN_GEMINI_MODEL = "gemini-helium";

function stripDataUrl(raw: string, fallbackMime = "image/jpeg"): { mimeType: string; data: string } {
  const s = String(raw || "").trim();
  const match = s.match(/^data:([^;]+);base64,(.+)$/i);
  if (match) {
    return {
      mimeType: String(match[1] || fallbackMime).split(";")[0].trim().toLowerCase(),
      data: match[2].replace(/\s+/g, ""),
    };
  }
  return {
    mimeType: fallbackMime,
    data: s.replace(/\s+/g, ""),
  };
}

function parseModelJson(raw: unknown): any {
  const s = String(raw || "").trim();
  if (!s) return null;
  const cleaned = s.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new Error("Invalid JSON output from Gemini");
  }
}

async function runGeminiInteractionJson(params: {
  input: any;
  systemInstruction: string;
  schema: Record<string, any>;
}): Promise<{ data: any; model: string }> {
  return runWithGeminiKeyRotation(async (entry) => {
    const modelsToTry = [PRIMARY_ADMIN_GEMINI_MODEL, FALLBACK_ADMIN_GEMINI_MODEL];
    let lastErr: unknown = null;
    for (const model of modelsToTry) {
      try {
        const interaction = await entry.ai.interactions.create({
          model,
          input: params.input,
          system_instruction: params.systemInstruction,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: params.schema,
          },
        });
        const outText = String(interaction.output_text || "").trim();
        if (!outText) {
          throw new Error(`Empty response from ${model}`);
        }
        return { data: parseModelJson(outText), model };
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message || err);
        if (/429|RESOURCE_EXHAUSTED|quota|403|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
          throw err;
        }
      }
    }
    throw lastErr || new Error("Gemini interaction failed");
  });
}

function buildFriendlyGeminiError(err: any): { status: number; message: string } {
  const msg = String(err?.message || err || "");
  if (/GEMINI_API_KEY is not configured/i.test(msg)) {
    return {
      status: 503,
      message: "Vercel par GEMINI_API_KEY set nahi hai. Kripya Settings > Secrets ya Vercel Environment Variables me GEMINI_API_KEY add karein.",
    };
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(msg)) {
    return {
      status: 502,
      message: "Gemini API key invalid ya permission rejected hai. Kripya Vercel par apni Gemini key check karein.",
    };
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return {
      status: 429,
      message: "Sabhi Gemini API keys ki abhi ki rate/daily limit poori ho gayi hai. Thodi der baad dobara koshish karein.",
    };
  }
  return {
    status: 500,
    message: msg || "Gemini AI processing failed",
  };
}

export async function handleAdminFeeRegisterScan(req: any, res: any) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const schoolId = String(body.schoolId || "").trim();
    const caller = await authenticateRequest(req).catch(() => null);
    if (!caller || caller.isAnonymous) {
      return res.status(401).json({ ok: false, error: "Admin login session required." });
    }
    if (!schoolId || (!(await isAuthorizedSchoolStaff(caller, schoolId)) && !caller.isSuperAdmin)) {
      return res.status(403).json({ ok: false, error: "Not authorized for this school." });
    }

    if (collectGeminiKeysFromEnv().length === 0) {
      return res.status(503).json({
        ok: false,
        error: "Server par GEMINI_API_KEY configured nahi hai. Kripya Vercel Environment Variables me GEMINI_API_KEY dalein.",
      });
    }

    const rawImage = String(body.imageBase64 || "").trim();
    const rawMime = String(body.mimeType || "image/jpeg").trim();
    if (!rawImage) {
      return res.status(400).json({ ok: false, error: "Fee copy ki photo bhejein." });
    }

    const { mimeType, data } = stripDataUrl(rawImage, rawMime);
    const approxBytes = Math.floor((data.length * 3) / 4);
    if (approxBytes < 200 || approxBytes > 9 * 1024 * 1024) {
      return res.status(413).json({ ok: false, error: "Image size 9MB se kam hona chahiye." });
    }

    const rawStudents = Array.isArray(body.students) ? body.students.slice(0, 1200) : [];
    const rosterLines = rawStudents
      .map((s: any) => {
        const id = String(s?.id || "").trim();
        const name = String(s?.name || "").trim();
        if (!id || !name) return "";
        const cls = String(s?.className || "").trim();
        const roll = String(s?.rollNo || "").trim();
        const father = String(s?.fatherName || "").trim();
        const due = Number(s?.pendingDues || 0);
        return `${id}|${name}${cls ? `|Cls:${cls}` : ""}${roll ? `|Roll:${roll}` : ""}${father ? `|F:${father}` : ""}${due > 0 ? `|Due:${due}` : ""}`;
      })
      .filter(Boolean);

    const schema = {
      type: "object",
      properties: {
        registerDate: { type: "string" },
        pageNote: { type: "string" },
        speechSummary: { type: "string" },
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              rowNumber: { type: "integer" },
              rawLineText: { type: "string" },
              extractedName: { type: "string" },
              extractedClass: { type: "string" },
              extractedRollNo: { type: "string" },
              extractedFatherName: { type: "string" },
              extractedAmount: { type: "number" },
              extractedDate: { type: "string" },
              paymentMode: { type: "string" },
              note: { type: "string" },
              matchStatus: { type: "string" },
              matchedStudentId: { type: "string" },
              candidateStudentIds: {
                type: "array",
                items: { type: "string" },
              },
              confidence: { type: "number" },
              matchReason: { type: "string" },
            },
            required: [
              "rowNumber",
              "extractedName",
              "extractedAmount",
              "matchStatus",
              "matchedStudentId",
              "candidateStudentIds",
              "confidence",
            ],
          },
        },
      },
      required: ["speechSummary", "rows"],
    };

    const systemInstruction = `You are a meticulous Indian school accountant & OCR assistant reading handwritten or printed offline fee payment register pages.
Extract EVERY student payment row visible in the image cleanly and accurately.
Ignore page headers, totals, blank rows, or crossed-out cancelled lines unless an active amount is clearly written.
Match each extracted entry against the provided School Student Roster (format: id|Name|Cls:ClassName|Roll:RollNo|F:FatherName|Due:PendingAmount):
- Use matchStatus="matched" ONLY when you are clearly confident of ONE exact student in the roster (set matchedStudentId to their exact id, confidence 75-100).
- Use matchStatus="ambiguous" when 2+ students share a similar first name and class/father name is missing or handwriting is slightly unclear (put top 2-4 possible ids in candidateStudentIds and best guess in matchedStudentId).
- Use matchStatus="unmatched" if no plausible student is in the roster (set matchedStudentId="" and candidateStudentIds=[]).
- paymentMode must be one of "Cash", "UPI", "Bank", "Cheque" (default "Cash" if unspecified).
- extractedAmount must be a positive number in INR (ignore symbols like "/-" or "Rs.").
- Write speechSummary in crisp, natural Hindi/Hinglish WITHOUT emojis or special symbols so text-to-speech reads every student's name, class (if known), and amount clearly in sequence (e.g., "Register page me 3 entries mili hain. Number 1: Aarav Kumar, Class 3, Paanch sau rupaye...").`;

    const promptText = `Default Month: ${String(body.defaultMonth || "")}
School Student Roster (${rosterLines.length} students):
${rosterLines.join("\n")}`;

    const { data: parsed, model } = await runGeminiInteractionJson({
      input: [
        { type: "image", mime_type: mimeType, data },
        { type: "text", text: promptText },
      ],
      systemInstruction,
      schema,
    });

    const rowsRaw = Array.isArray(parsed?.rows) ? parsed.rows : [];
    const rosterIdSet = new Set(rawStudents.map((s: any) => String(s?.id || "").trim()).filter(Boolean));
    const cleanedRows = rowsRaw
      .map((r: any, idx: number) => {
        const amt = Math.round(Number(r?.extractedAmount || 0));
        if (!Number.isFinite(amt) || amt <= 0) return null;
        const rawMatchId = String(r?.matchedStudentId || "").trim();
        const validMatchId = rosterIdSet.has(rawMatchId) ? rawMatchId : "";
        const rawCandidates = Array.isArray(r?.candidateStudentIds)
          ? r.candidateStudentIds
              .map((id: any) => String(id || "").trim())
              .filter((id: string) => rosterIdSet.has(id))
          : [];
        const candidates = Array.from(
          new Set([...(validMatchId ? [validMatchId] : []), ...rawCandidates])
        ).slice(0, 5);
        let matchStatus = String(r?.matchStatus || "unmatched").trim().toLowerCase();
        if (!validMatchId && candidates.length === 0) matchStatus = "unmatched";
        else if (matchStatus !== "matched" && matchStatus !== "ambiguous" && matchStatus !== "unmatched") {
          matchStatus = validMatchId ? "matched" : "ambiguous";
        }
        const modeRaw = String(r?.paymentMode || "Cash").trim();
        const paymentMode = /upi|online|phonepe|gpay|paytm/i.test(modeRaw)
          ? "UPI"
          : /bank|neft|imps|rtgs/i.test(modeRaw)
          ? "Bank"
          : /cheque|dd/i.test(modeRaw)
          ? "Cheque"
          : "Cash";

        return {
          rowNumber: Number(r?.rowNumber) || idx + 1,
          rawLineText: String(r?.rawLineText || "").trim().slice(0, 220),
          extractedName: String(r?.extractedName || "").trim().slice(0, 120),
          extractedClass: String(r?.extractedClass || "").trim().slice(0, 40),
          extractedRollNo: String(r?.extractedRollNo || "").trim().slice(0, 30),
          extractedFatherName: String(r?.extractedFatherName || "").trim().slice(0, 100),
          extractedAmount: amt,
          extractedDate: String(r?.extractedDate || parsed?.registerDate || "").trim().slice(0, 40),
          paymentMode,
          note: String(r?.note || "").trim().slice(0, 160),
          matchStatus,
          matchedStudentId: validMatchId,
          candidateStudentIds: candidates,
          confidence: Math.max(0, Math.min(100, Math.round(Number(r?.confidence || 0)))),
          matchReason: String(r?.matchReason || "").trim().slice(0, 180),
        };
      })
      .filter(Boolean);

    const totalAmount = cleanedRows.reduce((s: number, r: any) => s + Number(r.extractedAmount || 0), 0);

    return res.status(200).json({
      ok: true,
      model,
      registerDate: String(parsed?.registerDate || "").trim(),
      pageNote: String(parsed?.pageNote || "").trim(),
      speechSummary: String(parsed?.speechSummary || "").trim(),
      totalAmount,
      rows: cleanedRows,
    });
  } catch (err: any) {
    const friendly = buildFriendlyGeminiError(err);
    return res.status(friendly.status).json({ ok: false, error: friendly.message });
  }
}

export async function handleAdminFaceVerify(req: any, res: any) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const schoolId = String(body.schoolId || "").trim();
    const caller = await authenticateRequest(req).catch(() => null);
    if (!caller || caller.isAnonymous) {
      return res.status(401).json({ ok: false, error: "Staff login session required." });
    }
    if (!schoolId || (!(await isAuthorizedSchoolStaff(caller, schoolId)) && !caller.isSuperAdmin)) {
      return res.status(403).json({ ok: false, error: "Not authorized for this school." });
    }

    if (collectGeminiKeysFromEnv().length === 0) {
      return res.status(503).json({
        ok: false,
        error: "Server par GEMINI_API_KEY configured nahi hai. Vercel Environment Variables me GEMINI_API_KEY set karein.",
      });
    }

    const rawLive = String(body.liveFrameBase64 || "").trim();
    if (!rawLive) {
      return res.status(400).json({ ok: false, error: "Live camera photo missing hai." });
    }
    const liveImg = stripDataUrl(rawLive, String(body.liveMimeType || "image/jpeg"));
    if (liveImg.data.length < 200 || liveImg.data.length > 6 * 1024 * 1024) {
      return res.status(413).json({ ok: false, error: "Live frame size invalid hai." });
    }

    const rawCandidates = Array.isArray(body.candidates) ? body.candidates.slice(0, 5) : [];
    const resolvedCandidates: Array<{
      id: string;
      name: string;
      role: string;
      className: string;
      rollNo: string;
      mimeType: string;
      data: string;
    }> = [];

    for (const c of rawCandidates) {
      const id = String(c?.id || "").trim();
      const name = String(c?.name || "").trim();
      if (!id || !name) continue;
      let imgPair: { mimeType: string; data: string } | null = null;
      if (c?.photoBase64 && String(c.photoBase64).trim().length > 200) {
        imgPair = stripDataUrl(String(c.photoBase64), "image/jpeg");
      } else if (c?.photoUrl && /^https?:\/\//i.test(String(c.photoUrl).trim())) {
        const fetched = await fetchSafeRemoteImage(String(c.photoUrl).trim()).catch(() => null);
        if (fetched?.dataBase64) {
          imgPair = { mimeType: fetched.mimeType || "image/jpeg", data: fetched.dataBase64 };
        }
      } else if (c?.photoUrl && /^data:image\//i.test(String(c.photoUrl).trim())) {
        imgPair = stripDataUrl(String(c.photoUrl), "image/jpeg");
      }
      if (imgPair && imgPair.data.length > 200 && imgPair.data.length < 3 * 1024 * 1024) {
        resolvedCandidates.push({
          id,
          name,
          role: String(c?.role || "STUDENT"),
          className: String(c?.className || "").trim(),
          rollNo: String(c?.rollNo || "").trim(),
          mimeType: imgPair.mimeType,
          data: imgPair.data,
        });
      }
    }

    if (resolvedCandidates.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "Database me kisi bhi candidate ki saved photo nahi mili. Pehle photo ya Face ID save karein.",
      });
    }

    const inputBlocks: any[] = [
      { type: "text", text: "LIVE KIOSK CAMERA PHOTO (Identify who this person is):" },
      { type: "image", mime_type: liveImg.mimeType, data: liveImg.data },
    ];

    resolvedCandidates.forEach((cand, idx) => {
      inputBlocks.push({
        type: "text",
        text: `CANDIDATE #${idx + 1}: id=${cand.id}, name=${cand.name}, role=${cand.role}, class=${cand.className || "-"}, roll=${cand.rollNo || "-"}`,
      });
      inputBlocks.push({
        type: "image",
        mime_type: cand.mimeType,
        data: cand.data,
      });
    });

    inputBlocks.push({
      type: "text",
      text: "Compare facial features (eyes, nose bridge, jawline, eyebrows, overall structure) between the LIVE KIOSK CAMERA PHOTO and CANDIDATE #1..N. Ignore lighting differences, slight angle, or haircut changes. Return strict JSON.",
    });

    const schema = {
      type: "object",
      properties: {
        matched: { type: "boolean" },
        matchedCandidateId: { type: "string" },
        confidencePercent: { type: "number" },
        reason: { type: "string" },
      },
      required: ["matched", "matchedCandidateId", "confidencePercent", "reason"],
    };

    const systemInstruction = `You are a careful school attendance face verification assistant.
Compare the LIVE KIOSK CAMERA PHOTO against the candidate profile photos.
Be conservative: ONLY set matched=true when facial features clearly belong to one specific candidate (>= 65% visual match). If unclear, obscured, or none match, set matched=false and matchedCandidateId="".
Keep reason concise in simple Hinglish (1 short sentence).`;

    const { data: parsed, model } = await runGeminiInteractionJson({
      input: inputBlocks,
      systemInstruction,
      schema,
    });

    const matchedId = String(parsed?.matchedCandidateId || "").trim();
    const matchedCand = resolvedCandidates.find((c) => c.id === matchedId);
    const isMatched = Boolean(parsed?.matched) && Boolean(matchedCand);

    return res.status(200).json({
      ok: true,
      model,
      matched: isMatched,
      matchedCandidateId: isMatched ? matchedCand!.id : "",
      studentName: isMatched ? matchedCand!.name : "",
      className: isMatched ? matchedCand!.className : "",
      confidencePercent: Math.max(0, Math.min(100, Math.round(Number(parsed?.confidencePercent || 0)))),
      reason: String(parsed?.reason || (isMatched ? "Chehra database photo se match ho gaya." : "Kisi bhi saved photo se pakka match nahi hua.")).trim(),
    });
  } catch (err: any) {
    const friendly = buildFriendlyGeminiError(err);
    return res.status(friendly.status).json({ ok: false, error: friendly.message });
  }
}
