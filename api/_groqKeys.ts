import { rtdbAdminFetch, rtdbAdminPut } from "./_firebaseAdminAuth.js";
import { getServerSecretDoc, upsertServerSecretDoc } from "./_supabaseServer.js";

const GROQ_CONFIG_DOC_ID = "system_config_groq_keys";
const GROQ_RTDB_PATH = "system_config/groq_keys";

export interface GroqKeyRuntimeMeta {
  apiKey: string;
  keyMask: string;
  source: "env" | "superadmin";
  cooldownUntil: number;
  lastError: string;
  requestCount: number;
  lastUsedAt: number;
}

export interface GroqKeyPublicStatus {
  keyMask: string;
  source: "env" | "superadmin";
  status: "ready" | "cooldown";
  cooldownSec: number;
  requestCount: number;
  lastError: string;
  lastUsedAt: number;
}

let cachedSignature = "";
let cachedEntries: GroqKeyRuntimeMeta[] = [];
let storedPoolCache: { keys: string[]; loadedAt: number } = { keys: [], loadedAt: 0 };
let keyCursor = 0;

function cleanGroqKey(val: unknown): string {
  return String(val || "")
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .trim();
}

export function isLikelyGroqKey(val: string): boolean {
  const k = cleanGroqKey(val);
  return k.length >= 20 && /^gsk_[a-zA-Z0-9_-]+$/.test(k);
}

export function parseGroqKeyList(raw: unknown): string[] {
  const text = Array.isArray(raw) ? raw.join("\n") : String(raw || "");
  const parts = text
    .split(/[\s,;]+/)
    .map(cleanGroqKey)
    .filter((k) => k.length >= 20);
  return Array.from(new Set(parts));
}

export function collectGroqKeysFromEnv(): string[] {
  const primary = cleanGroqKey(process.env.GROQ_API_KEY);
  const altPrimary = cleanGroqKey(process.env.GROQ_KEY);
  const multiRaw = String(process.env.GROQ_API_KEYS || "");

  const numberedEntries = Object.keys(process.env)
    .map((envName) => {
      const m = envName.match(/^GROQ(?:_API)?_KEY_?(\d+)$/i);
      if (!m) return null;
      return { envName, num: Number(m[1]) };
    })
    .filter((x): x is { envName: string; num: number } => Boolean(x))
    .sort((a, b) => a.num - b.num);

  const numberedKeys = numberedEntries.flatMap(({ envName }) =>
    parseGroqKeyList(process.env[envName] || "")
  );

  const listKeys = parseGroqKeyList(multiRaw);
  return Array.from(new Set([primary, altPrimary, ...numberedKeys, ...listKeys].filter(Boolean)));
}

async function loadStoredGroqKeys(forceRefresh = false): Promise<string[]> {
  const now = Date.now();
  if (!forceRefresh && now - storedPoolCache.loadedAt < 60_000) {
    return storedPoolCache.keys;
  }

  let keys: string[] = [];
  try {
    const sbPromise = getServerSecretDoc<{ keys?: string[] }>(GROQ_CONFIG_DOC_ID, 1500).catch(
      () => null
    );
    const rtdbPromise = Promise.race([
      rtdbAdminFetch<{ keys?: string[] }>(GROQ_RTDB_PATH).catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    const [sbDoc, rtdbDoc] = await Promise.all([sbPromise, rtdbPromise]);
    const sbKeys = Array.isArray(sbDoc?.keys) ? parseGroqKeyList(sbDoc.keys) : [];
    const rtdbKeys = Array.isArray(rtdbDoc?.keys) ? parseGroqKeyList(rtdbDoc.keys) : [];
    keys = Array.from(new Set([...sbKeys, ...rtdbKeys]));
  } catch {}

  storedPoolCache = { keys, loadedAt: now };
  return keys;
}

export async function saveGroqKeysPool(
  rawKeys: unknown,
  updatedBy: string
): Promise<{ savedCount: number; statuses: GroqKeyPublicStatus[] }> {
  const parsed = parseGroqKeyList(rawKeys);
  const payload = {
    keys: parsed,
    updatedBy: String(updatedBy || "superadmin").trim(),
    updatedAt: new Date().toISOString(),
  };

  await Promise.allSettled([
    upsertServerSecretDoc(GROQ_CONFIG_DOC_ID, payload),
    rtdbAdminPut(GROQ_RTDB_PATH, payload),
  ]);

  storedPoolCache = { keys: parsed, loadedAt: Date.now() };
  cachedSignature = "";
  const statuses = await getGroqKeysStatus(true);
  return { savedCount: parsed.length, statuses };
}

export async function getGroqKeyEntries(
  forceRefresh = false
): Promise<GroqKeyRuntimeMeta[]> {
  const envKeys = collectGroqKeysFromEnv();
  // Fast path (0ms): When env keys are already set on Vercel/Node, never block live chat on remote DB lookups
  const storedKeys =
    envKeys.length > 0 && !forceRefresh
      ? storedPoolCache.keys
      : await loadStoredGroqKeys(forceRefresh);

  const combinedMap = new Map<string, "env" | "superadmin">();
  for (const k of envKeys) combinedMap.set(k, "env");
  for (const k of storedKeys) {
    if (!combinedMap.has(k)) combinedMap.set(k, "superadmin");
  }

  const signature = Array.from(combinedMap.entries())
    .map(([k, src]) => `${src}:${k}`)
    .join("|");

  if (signature !== cachedSignature) {
    const prevByKey = new Map(cachedEntries.map((e) => [e.apiKey, e]));
    cachedSignature = signature;
    cachedEntries = Array.from(combinedMap.entries()).map(([apiKey, source]) => {
      const existing = prevByKey.get(apiKey);
      return {
        apiKey,
        keyMask: `${apiKey.slice(0, 7)}...${apiKey.slice(-4)}`,
        source,
        cooldownUntil: existing?.cooldownUntil || 0,
        lastError: existing?.lastError || "",
        requestCount: existing?.requestCount || 0,
        lastUsedAt: existing?.lastUsedAt || 0,
      };
    });
    if (keyCursor >= cachedEntries.length) {
      keyCursor = 0;
    }
  }

  return cachedEntries;
}

export async function getGroqKeysStatus(
  forceRefresh = false
): Promise<GroqKeyPublicStatus[]> {
  const entries = await getGroqKeyEntries(forceRefresh);
  const now = Date.now();
  return entries.map((e) => {
    const cooling = e.cooldownUntil > now;
    return {
      keyMask: e.keyMask,
      source: e.source,
      status: cooling ? "cooldown" : "ready",
      cooldownSec: cooling ? Math.ceil((e.cooldownUntil - now) / 1000) : 0,
      requestCount: e.requestCount,
      lastError: e.lastError,
      lastUsedAt: e.lastUsedAt,
    };
  });
}

export async function runWithGroqKeyRotation<T>(
  fn: (apiKey: string, meta: GroqKeyRuntimeMeta) => Promise<T>
): Promise<T> {
  const entries = await getGroqKeyEntries(false);
  if (entries.length === 0) {
    throw new Error("GROQ_API_KEY configured nahi hai.");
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
      const result = await fn(entry.apiKey, entry);
      entry.cooldownUntil = 0;
      entry.lastError = "";
      entry.requestCount += 1;
      entry.lastUsedAt = Date.now();
      keyCursor = idx;
      return result;
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || err);
      entry.lastError = msg.slice(0, 140);
      if (/429|rate.?limit|quota|too many requests|tokens per/i.test(msg)) {
        const isDaily = /per.?day|daily|tpd|rpd/i.test(msg);
        entry.cooldownUntil = Date.now() + (isDaily ? 60 * 60 * 1000 : 65 * 1000);
        if (entries.length > 1 && keyCursor === idx) {
          keyCursor = (idx + 1) % entries.length;
        }
      } else if (/401|403|invalid_api_key|invalid api key|expired/i.test(msg)) {
        entry.cooldownUntil = Date.now() + 15 * 60 * 1000;
        if (entries.length > 1 && keyCursor === idx) {
          keyCursor = (idx + 1) % entries.length;
        }
      }
      if (ordered.length > 1) {
        console.warn(`[Groq Key ${entry.keyMask}] switching to next key:`, msg.slice(0, 120));
      }
    }
  }

  throw lastErr || new Error("All Groq API keys failed.");
}

export async function testGroqKeyPool(): Promise<{
  ok: boolean;
  model: string;
  keyMask?: string;
  latencyMs?: number;
  error?: string;
}> {
  const entries = await getGroqKeyEntries(true);
  if (entries.length === 0) {
    return {
      ok: false,
      model: "llama-3.3-70b-versatile",
      error: "Koi Groq API Key saved nahi hai.",
    };
  }
  const t0 = Date.now();
  try {
    const usedMask = await runWithGroqKeyRotation(async (apiKey, meta) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: "Reply with OK only." }],
            max_tokens: 8,
            temperature: 0,
          }),
          signal: controller.signal,
        });
        if (!r.ok) {
          const errText = await r.text().catch(() => `HTTP ${r.status}`);
          throw new Error(`HTTP ${r.status}: ${errText.slice(0, 120)}`);
        }
        return meta.keyMask;
      } finally {
        clearTimeout(timer);
      }
    });
    return {
      ok: true,
      model: "llama-3.3-70b-versatile",
      keyMask: usedMask,
      latencyMs: Date.now() - t0,
    };
  } catch (err: any) {
    return {
      ok: false,
      model: "llama-3.3-70b-versatile",
      latencyMs: Date.now() - t0,
      error: err?.message || "Groq connection failed",
    };
  }
}
