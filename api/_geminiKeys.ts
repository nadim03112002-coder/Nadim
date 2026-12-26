import { GoogleGenAI } from "@google/genai";

export interface GeminiKeyEntry {
  apiKey: string;
  keyMask: string;
  ai: GoogleGenAI;
  v1betaAi: GoogleGenAI;
  cooldownUntil: number;
}

let cachedSignature = "";
let cachedEntries: GeminiKeyEntry[] = [];
let keyCursor = 0;

function cleanKey(val: unknown): string {
  return String(val || "")
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .trim();
}

export function collectGeminiKeysFromEnv(): string[] {
  const primary = cleanKey(process.env.GEMINI_API_KEY);
  const multiRaw = String(process.env.GEMINI_API_KEYS || "");

  const numberedEntries = Object.keys(process.env)
    .map((envName) => {
      const m = envName.match(/^GEMINI(?:_API)?_KEY_?(\d+)$/i);
      if (!m) return null;
      return { envName, num: Number(m[1]) };
    })
    .filter((x): x is { envName: string; num: number } => Boolean(x))
    .sort((a, b) => a.num - b.num);

  const numberedKeys = numberedEntries.flatMap(({ envName }) =>
    String(process.env[envName] || "")
      .split(/[\s,;]+/)
      .map(cleanKey)
      .filter(Boolean)
  );

  const listKeys = multiRaw
    .split(/[\s,;]+/)
    .map(cleanKey)
    .filter(Boolean);

  return Array.from(new Set([primary, ...numberedKeys, ...listKeys].filter(Boolean)));
}

export function getGeminiKeyEntries(): GeminiKeyEntry[] {
  const keys = collectGeminiKeysFromEnv();
  const signature = keys.join("|");
  if (signature !== cachedSignature) {
    cachedSignature = signature;
    cachedEntries = keys.map((apiKey) => ({
      apiKey,
      keyMask: `${apiKey.slice(0, 6)}...${apiKey.slice(-4)}`,
      ai: new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      }),
      v1betaAi: new GoogleGenAI({
        apiKey,
        apiVersion: "v1beta",
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      }),
      cooldownUntil: 0,
    }));
    keyCursor = 0;
  }
  return cachedEntries;
}

export async function runWithGeminiKeyRotation<T>(
  fn: (entry: GeminiKeyEntry) => Promise<T>
): Promise<T> {
  const entries = getGeminiKeyEntries();
  if (entries.length === 0) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const now = Date.now();
  const startIdx = keyCursor % entries.length;
  const allIndices = Array.from(
    { length: entries.length },
    (_, offset) => (startIdx + offset) % entries.length
  );
  const ready = allIndices.filter((i) => entries[i].cooldownUntil <= now);
  const cooling = allIndices.filter((i) => entries[i].cooldownUntil > now);
  const ordered = [...ready, ...cooling];

  let lastErr: unknown = null;
  for (const idx of ordered) {
    const entry = entries[idx];
    try {
      const result = await fn(entry);
      entry.cooldownUntil = 0;
      keyCursor = idx;
      return result;
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || err);
      if (/429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg)) {
        const isDaily = /per.?day|daily|rpd|free_tier_requests|limit:\s*0/i.test(msg);
        entry.cooldownUntil = Date.now() + (isDaily ? 6 * 60 * 60 * 1000 : 65 * 1000);
        if (entries.length > 1 && keyCursor === idx) {
          keyCursor = (idx + 1) % entries.length;
        }
      } else if (/403|PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(msg)) {
        entry.cooldownUntil = Date.now() + 10 * 60 * 1000;
        if (entries.length > 1 && keyCursor === idx) {
          keyCursor = (idx + 1) % entries.length;
        }
      }
      if (ordered.length > 1) {
        console.warn(`[Gemini Key ${entry.keyMask}] switching to next key:`, msg.slice(0, 120));
      }
    }
  }

  throw lastErr || new Error("All Gemini API keys failed.");
}
