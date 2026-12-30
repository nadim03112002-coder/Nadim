import crypto from "crypto";
import {
  getFirebaseIdentityAdminToken,
  rtdbAdminFetch,
  rtdbAdminPut,
} from "./_firebaseAdminAuth.js";
import {
  fetchAllSchoolsFromSupabase,
  getServerSecretDoc,
  upsertSchoolInSupabase,
  upsertServerSecretDoc,
} from "./_supabaseServer.js";
import { buildAndroidPackageId, normalizeSchoolDomain } from "../src/utils/schoolDomainUtils.js";
import { getLatestApkWorkflowYaml } from "./_apkWorkflowTemplate.js";

const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || "nst2512-6a2e4").trim();

const WORKFLOW_FILE = "build-android-apk.yml";
const SECRET_DOC_KEY = "apk_builder_config/global";
const RTDB_ENC_PATH = "system_config/apk_builder_enc";
const EPHEMERAL_ENC_FALLBACK = crypto.randomBytes(32).toString("hex");

interface GithubConfig {
  token: string;
  repo: string;
  branch: string;
  branchExplicit?: boolean;
  source?: "saved" | "env" | "none";
}

interface StoredApkBuilderConfig {
  token?: string;
  repo?: string;
  branch?: string;
  updatedAt?: string;
  updatedBy?: string;
}

interface EncryptedBuilderEnvelope {
  v: 1;
  repo: string;
  branch: string;
  iv: string;
  tag: string;
  ciphertext: string;
  updatedAt: string;
  updatedBy?: string;
}

let inMemorySavedBuilderConfig: StoredApkBuilderConfig | null = null;

function getBuilderCipherKey(): { key: Buffer; persistent: boolean } {
  const base =
    process.env.OTP_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    "";
  return {
    key: crypto.createHash("sha256").update(`apk_builder_v1:${base || EPHEMERAL_ENC_FALLBACK}`).digest(),
    persistent: Boolean(base),
  };
}

function encryptToken(plain: string): { iv: string; tag: string; ciphertext: string; persistent: boolean } {
  const { key, persistent } = getBuilderCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    ciphertext: enc.toString("base64url"),
    persistent,
  };
}

function decryptToken(env?: EncryptedBuilderEnvelope | null): string {
  try {
    if (!env?.iv || !env?.tag || !env?.ciphertext) return "";
    const { key } = getBuilderCipherKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(env.iv, "base64url"));
    decipher.setAuthTag(Buffer.from(env.tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(env.ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return "";
  }
}

function maskTokenSafe(token?: string): string {
  const t = String(token || "").trim();
  if (!t) return "";
  if (t.length <= 8) return "••••••••";
  return `${t.slice(0, 4)}••••${t.slice(-4)}`;
}

function normalizeGithubRepoSlug(raw: string): string {
  let s = String(raw || "").trim();
  if (!s) return "";
  s = s
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^git@github\.com:/i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = s.split("/").filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]}/${parts[1]}`;
  }
  return s;
}

function getEnvGithubBuilderConfig(): GithubConfig {
  const token = String(process.env.GITHUB_TOKEN || process.env.GH_ACTIONS_TOKEN || "").trim();
  const rawRepo = String(process.env.GITHUB_REPO || process.env.GITHUB_REPOSITORY || "").trim();
  const repo = normalizeGithubRepoSlug(rawRepo);
  const explicitBranch = String(process.env.GITHUB_BRANCH || "").trim();
  return {
    token,
    repo,
    branch: explicitBranch || "main",
    branchExplicit: Boolean(explicitBranch),
    source: token && repo ? "env" : "none",
  };
}

async function readSavedGithubBuilderConfig(): Promise<StoredApkBuilderConfig | null> {
  if (inMemorySavedBuilderConfig?.token && inMemorySavedBuilderConfig?.repo) {
    return inMemorySavedBuilderConfig;
  }
  const sbDoc = await getServerSecretDoc<StoredApkBuilderConfig>(SECRET_DOC_KEY).catch(() => null);
  if (sbDoc && (sbDoc.token || sbDoc.repo)) {
    inMemorySavedBuilderConfig = sbDoc;
    return sbDoc;
  }
  const rtdbEnc = await rtdbAdminFetch<EncryptedBuilderEnvelope>(RTDB_ENC_PATH).catch(() => null);
  if (rtdbEnc && rtdbEnc.ciphertext) {
    const plain = decryptToken(rtdbEnc);
    if (plain || rtdbEnc.repo) {
      const resolved: StoredApkBuilderConfig = {
        token: plain,
        repo: rtdbEnc.repo || "",
        branch: rtdbEnc.branch || "",
        updatedAt: rtdbEnc.updatedAt,
        updatedBy: rtdbEnc.updatedBy,
      };
      inMemorySavedBuilderConfig = resolved;
      return resolved;
    }
  }
  return inMemorySavedBuilderConfig;
}

async function resolveGithubBuilderConfig(): Promise<GithubConfig> {
  const envCfg = getEnvGithubBuilderConfig();
  const saved = await readSavedGithubBuilderConfig().catch(() => null);
  const savedToken = String(saved?.token || "").trim();
  const savedRepo = normalizeGithubRepoSlug(String(saved?.repo || ""));
  const savedBranch = String(saved?.branch || "").trim();

  const token = savedToken || envCfg.token;
  const repo = savedRepo || envCfg.repo;
  const branch = savedBranch || envCfg.branch || "main";
  const branchExplicit = Boolean(savedBranch || envCfg.branchExplicit);
  const source: "saved" | "env" | "none" =
    savedToken || savedRepo ? "saved" : envCfg.token || envCfg.repo ? "env" : "none";

  return { token, repo, branch, branchExplicit, source };
}

function validateGithubRepoSlug(repo: string): boolean {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo);
}

function isSafeHttpsUrl(raw?: string | null): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0" ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      h.startsWith("169.254.")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isEphemeralOrProtectedOrigin(raw?: string | null): boolean {
  const s = String(raw || "").trim();
  if (!s) return true;
  try {
    const u = new URL(s);
    const h = u.hostname.toLowerCase();
    if (u.protocol !== "https:") return true;
    return (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "0.0.0.0" ||
      h.endsWith(".run.app") ||
      h.endsWith(".webcontainer.io") ||
      h.endsWith(".local") ||
      h.includes("aistudio") ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      h.startsWith("169.254.")
    );
  } catch {
    return true;
  }
}

function decodeFirestoreFieldVal(val: any): any {
  if (!val || typeof val !== "object") return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("nullValue" in val) return null;
  if ("mapValue" in val) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreFieldVal(v);
    }
    return out;
  }
  if ("arrayValue" in val) {
    return (val.arrayValue?.values || []).map(decodeFirestoreFieldVal);
  }
  return undefined;
}

async function fetchConsolidatedSchoolRecord(schoolId: string): Promise<Record<string, any>> {
  const cleanId = String(schoolId || "").trim();
  if (!cleanId) return {};

  const fetchFs = async (): Promise<Record<string, any> | null> => {
    try {
      const token = await getFirebaseIdentityAdminToken().catch(() => null);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/schools/${encodeURIComponent(
          cleanId
        )}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = (await res.json().catch(() => null)) as { fields?: Record<string, any> } | null;
      if (!json?.fields) return null;
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(json.fields)) {
        out[k] = decodeFirestoreFieldVal(v);
      }
      return out;
    } catch {
      return null;
    }
  };

  const [rtdbProfile, rtdbSchool, sbList, fsDoc] = await Promise.all([
    rtdbAdminFetch<Record<string, any>>(`schools_profiles/${cleanId}`).catch(() => null),
    rtdbAdminFetch<Record<string, any>>(`schools/${cleanId}`).catch(() => null),
    fetchAllSchoolsFromSupabase().catch(() => []),
    fetchFs(),
  ]);

  const sbMatch = Array.isArray(sbList) ? sbList.find((s) => s?.id === cleanId) || null : null;

  const mergeNonEmptyStrings = (...objs: Array<Record<string, any> | null | undefined>) => {
    const out: Record<string, any> = {};
    for (const src of objs) {
      if (!src || typeof src !== "object") continue;
      for (const [k, v] of Object.entries(src)) {
        if (v === undefined || v === null) continue;
        if (typeof v === "string" && v.trim() === "" && out[k]) continue;
        out[k] = v;
      }
    }
    return out;
  };

  const mergedWebsiteConfig = mergeNonEmptyStrings(
    sbMatch?.websiteConfig,
    rtdbSchool?.websiteConfig,
    rtdbProfile?.websiteConfig,
    fsDoc?.websiteConfig
  );

  // Respect whichever DB has the newest websiteConfig.updatedAt if explicitly disabled or updated
  const docsWithCfg = [sbMatch, rtdbSchool, rtdbProfile, fsDoc]
    .filter((d) => d && typeof d === "object" && d.websiteConfig && typeof d.websiteConfig === "object")
    .sort((a, b) => {
      const ta = Date.parse(String(a?.websiteConfig?.updatedAt || "")) || 0;
      const tb = Date.parse(String(b?.websiteConfig?.updatedAt || "")) || 0;
      return ta - tb;
    });
  for (const doc of docsWithCfg) {
    const cfg = doc!.websiteConfig as Record<string, any>;
    for (const [k, v] of Object.entries(cfg)) {
      if (v === undefined || v === null) continue;
      if (typeof v === "string" && v.trim() === "" && mergedWebsiteConfig[k] && Date.parse(String(cfg.updatedAt || "")) === 0) {
        continue;
      }
      mergedWebsiteConfig[k] = v;
    }
  }

  return {
    ...mergeNonEmptyStrings(sbMatch, rtdbSchool, rtdbProfile, fsDoc),
    websiteConfig: mergedWebsiteConfig,
  };
}

async function probeVideoUrlReachable(
  url: string
): Promise<{ ok: boolean; status: number; contentType: string; reason?: string }> {
  const clean = String(url || "").trim();
  if (!clean) return { ok: false, status: 0, contentType: "", reason: "Empty URL" };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(clean, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "SCHOOL-PLUS-APK-Preflight/1.0",
        Range: "bytes=0-1023",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    const ct = String(res.headers.get("content-type") || "").toLowerCase();
    if (!res.ok && res.status !== 206) {
      return { ok: false, status: res.status, contentType: ct, reason: `HTTP ${res.status}` };
    }
    if (ct.includes("text/html") || ct.includes("application/json") || ct.startsWith("image/")) {
      return { ok: false, status: res.status, contentType: ct, reason: `Unexpected ${ct}` };
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 32) {
      return { ok: false, status: res.status, contentType: ct, reason: "Empty payload" };
    }
    const headStr = buf.subarray(0, Math.min(32, buf.length)).toString("utf8").trimStart();
    if (headStr.startsWith("<") || headStr.startsWith("{")) {
      return { ok: false, status: res.status, contentType: ct, reason: "HTML/JSON body returned" };
    }
    return { ok: true, status: res.status, contentType: ct || "video/mp4" };
  } catch (err: any) {
    return { ok: false, status: 0, contentType: "", reason: err?.message || "Network timeout" };
  }
}

async function githubFetch(
  cfg: GithubConfig,
  endpoint: string,
  init: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    return await fetch(`https://api.github.com${endpoint}`, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${cfg.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "SCHOOL-PLUS-APK-Builder",
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function persistSchoolApkBuildPatch(schoolId: string, patch: Record<string, any>) {
  const cleanId = String(schoolId || "").trim();
  if (!cleanId) return;

  const writes: Promise<any>[] = [];
  for (const [k, v] of Object.entries(patch)) {
    writes.push(rtdbAdminPut(`schools/${cleanId}/${k}`, v).catch(() => false));
    writes.push(rtdbAdminPut(`schools_profiles/${cleanId}/${k}`, v).catch(() => false));
  }

  try {
    const existingProfile =
      (await rtdbAdminFetch<Record<string, any>>(`schools_profiles/${cleanId}`)) || {};
    const nextWebsiteConfig = {
      ...(existingProfile.websiteConfig || {}),
      ...(patch.websiteConfigPatch || {}),
    };
    if (patch.websiteConfigPatch) {
      writes.push(
        rtdbAdminPut(`schools/${cleanId}/websiteConfig`, nextWebsiteConfig).catch(() => false),
        rtdbAdminPut(`schools_profiles/${cleanId}/websiteConfig`, nextWebsiteConfig).catch(() => false)
      );
    }

    const sbSchools = await fetchAllSchoolsFromSupabase().catch(() => null);
    const sbMatch = Array.isArray(sbSchools) ? sbSchools.find((s) => s?.id === cleanId) : null;
    if (sbMatch || Object.keys(existingProfile).length > 0) {
      const merged = {
        ...(sbMatch || existingProfile),
        ...patch,
        id: cleanId,
        ...(patch.websiteConfigPatch ? { websiteConfig: nextWebsiteConfig } : {}),
      };
      delete (merged as any).websiteConfigPatch;
      writes.push(upsertSchoolInSupabase(cleanId, merged).catch(() => false));
    }
  } catch {}

  await Promise.allSettled(writes);
}

export async function getApkBuilderStatus() {
  const cfg = await resolveGithubBuilderConfig();
  const repoValid = validateGithubRepoSlug(cfg.repo);
  const hasToken = Boolean(cfg.token);
  const configured = Boolean(hasToken && repoValid);
  return {
    ok: true,
    configured,
    hasToken,
    hasRepo: repoValid,
    maskedToken: maskTokenSafe(cfg.token),
    repo: repoValid ? cfg.repo : "",
    branch: cfg.branch,
    workflow: WORKFLOW_FILE,
    source: cfg.source || "none",
  };
}

export async function saveApkBuilderConfig(input: {
  token?: string;
  repo?: string;
  branch?: string;
  updatedBy?: string;
}) {
  const existing = await resolveGithubBuilderConfig();
  const nextToken = String(input.token || "").trim() || existing.token;
  const nextRepo = normalizeGithubRepoSlug(String(input.repo || "").trim() || existing.repo);
  let nextBranch = String(input.branch || "").trim();

  if (!nextRepo || !validateGithubRepoSlug(nextRepo)) {
    return {
      status: 400,
      body: {
        ok: false,
        error: "Valid GitHub Repository likhein (jaise: username/repo-name ya full GitHub URL).",
      },
    };
  }
  if (!nextToken) {
    return {
      status: 400,
      body: {
        ok: false,
        error: "GitHub Personal Access Token (workflow permission ke saath) daalein.",
      },
    };
  }

  const testCfg: GithubConfig = {
    token: nextToken,
    repo: nextRepo,
    branch: nextBranch || "main",
  };

  // 1. Verify token & repository access on GitHub
  const repoRes = await githubFetch(testCfg, `/repos/${nextRepo}`).catch(() => null);
  if (!repoRes) {
    return {
      status: 502,
      body: { ok: false, error: "GitHub API se connection nahi ho paya. Internet/network check karein." },
    };
  }
  if (repoRes.status === 401) {
    return {
      status: 400,
      body: { ok: false, error: "GitHub Token invalid ya expired hai. Naya token generate karke daalein." },
    };
  }
  if (repoRes.status === 403 || repoRes.status === 404) {
    return {
      status: 400,
      body: {
        ok: false,
        error: `Repository "${nextRepo}" accessible nahi hai (${repoRes.status}). Repo ka naam aur token ki 'workflow'/'repo' permission check karein.`,
      },
    };
  }

  const oauthScopes = String(repoRes.headers.get("x-oauth-scopes") || "").toLowerCase();
  if (oauthScopes && !oauthScopes.includes("workflow")) {
    return {
      status: 400,
      body: {
        ok: false,
        error: `Is GitHub Token me 'workflow' scope nahi hai (current scopes: ${oauthScopes}). Token banate waqt 'workflow' box zaroor tick karein.`,
      },
    };
  }

  const repoMeta = await repoRes.json().catch(() => null);
  const defaultBranch = String(repoMeta?.default_branch || "main").trim() || "main";
  if (!nextBranch) {
    nextBranch = defaultBranch;
  } else if (nextBranch !== defaultBranch) {
    const brRes = await githubFetch(
      testCfg,
      `/repos/${nextRepo}/branches/${encodeURIComponent(nextBranch)}`
    ).catch(() => null);
    if (brRes && brRes.status === 404) {
      nextBranch = defaultBranch;
    }
  }

  // 2. Verify/auto-sync .github/workflows/build-android-apk.yml on target branch and verify android/ exists
  const wfCheck = await ensureGithubWorkflowReady(
    { ...testCfg, branch: nextBranch },
    nextBranch,
    true
  );

  if (wfCheck.syncError && wfCheck.needsWorkflowSync) {
    return {
      status: 400,
      body: {
        ok: false,
        error: `Repo "${nextRepo}" (${nextBranch}) me .github/workflows/${WORKFLOW_FILE} update nahi ho payi: ${wfCheck.syncError}`,
      },
    };
  }

  const nowIso = new Date().toISOString();
  const stored: StoredApkBuilderConfig = {
    token: nextToken,
    repo: nextRepo,
    branch: wfCheck.branch || nextBranch,
    updatedAt: nowIso,
    updatedBy: input.updatedBy,
  };
  inMemorySavedBuilderConfig = stored;

  const writes: Promise<any>[] = [
    upsertServerSecretDoc(SECRET_DOC_KEY, stored).catch(() => false),
  ];
  const enc = encryptToken(nextToken);
  if (enc.persistent) {
    writes.push(
      rtdbAdminPut(RTDB_ENC_PATH, {
        v: 1,
        repo: nextRepo,
        branch: stored.branch,
        iv: enc.iv,
        tag: enc.tag,
        ciphertext: enc.ciphertext,
        updatedAt: nowIso,
        updatedBy: input.updatedBy,
      } satisfies EncryptedBuilderEnvelope).catch(() => false)
    );
  }
  await Promise.allSettled(writes);

  const extraNote = wfCheck.syncedWorkflow
    ? " (.github/workflows/build-android-apk.yml auto-synced!)"
    : "";
  const androidWarn =
    wfCheck.hasAndroidDir === false
      ? ` Note: Repo me 'android/' folder abhi nahi mila — APK build chalane se pehle Developer tab se Full Project ZIP upload karein.`
      : "";

  return {
    status: 200,
    body: {
      ok: true,
      configured: true,
      hasToken: true,
      hasRepo: true,
      maskedToken: maskTokenSafe(nextToken),
      repo: nextRepo,
      branch: stored.branch,
      workflow: WORKFLOW_FILE,
      source: "saved",
      syncedWorkflow: wfCheck.syncedWorkflow,
      hasAndroidDir: wfCheck.hasAndroidDir,
      message: `GitHub APK Builder (${nextRepo} @ ${stored.branch}) verified & connected!${extraNote}${androidWarn}`,
    },
  };
}

export async function syncApkWorkflowToGithub(input?: {
  token?: string;
  repo?: string;
  branch?: string;
  triggerBuild?: boolean;
}) {
  const existing = await resolveGithubBuilderConfig();
  const nextToken = String(input?.token || "").trim() || existing.token;
  const nextRepo = normalizeGithubRepoSlug(String(input?.repo || "").trim() || existing.repo);
  let nextBranch = String(input?.branch || "").trim() || existing.branch || "main";

  if (!nextRepo || !validateGithubRepoSlug(nextRepo)) {
    return {
      status: 400,
      body: {
        ok: false,
        configured: false,
        error: "GitHub Repository configure nahi hai. Manage School -> Setup GitHub me repo (username/repo) aur token save karein.",
      },
    };
  }
  if (!nextToken) {
    return {
      status: 400,
      body: {
        ok: false,
        configured: false,
        error: "GitHub Token configure nahi hai. Setup GitHub me Classic PAT (workflow permission tick ke saath) save karein.",
      },
    };
  }

  const cfg: GithubConfig = {
    token: nextToken,
    repo: nextRepo,
    branch: nextBranch,
  };

  const repoRes = await githubFetch(cfg, `/repos/${nextRepo}`).catch(() => null);
  if (!repoRes) {
    return {
      status: 502,
      body: { ok: false, error: "GitHub API se connection nahi ho paya. Internet/network check karein." },
    };
  }
  if (repoRes.status === 401) {
    return {
      status: 400,
      body: { ok: false, error: "GitHub Token invalid ya expired hai. Naya Classic PAT generate karke daalein." },
    };
  }
  if (repoRes.status === 403 || repoRes.status === 404) {
    return {
      status: 400,
      body: {
        ok: false,
        error: `Repository "${nextRepo}" accessible nahi hai (${repoRes.status}). Repo naam aur token ki 'repo' + 'workflow' permission check karein.`,
      },
    };
  }

  const oauthScopes = String(repoRes.headers.get("x-oauth-scopes") || "").toLowerCase();
  if (oauthScopes && !oauthScopes.includes("workflow")) {
    return {
      status: 400,
      body: {
        ok: false,
        error: `Token me 'workflow' scope missing hai (current: ${oauthScopes}). GitHub me naya Classic Token banayein jisme 'repo' aur 'workflow' dono tick hon.`,
      },
    };
  }

  const repoMeta = await repoRes.json().catch(() => null);
  const defaultBranch = String(repoMeta?.default_branch || "main").trim() || "main";
  if (!input?.branch && !existing.branchExplicit && defaultBranch) {
    nextBranch = defaultBranch;
  }

  const wfCheck = await ensureGithubWorkflowReady({ ...cfg, branch: nextBranch }, nextBranch, true);
  if (wfCheck.syncError && wfCheck.needsWorkflowSync) {
    return {
      status: 400,
      body: {
        ok: false,
        error: `.github/workflows/${WORKFLOW_FILE} GitHub par push nahi ho payi: ${wfCheck.syncError}`,
      },
    };
  }

  let buildTriggered = false;
  let buildDispatchError = "";
  let runUrl = `https://github.com/${nextRepo}/actions/workflows/${WORKFLOW_FILE}`;

  if (input?.triggerBuild && wfCheck.hasAndroidDir !== false) {
    const dispatchRes = await githubFetch(
      cfg,
      `/repos/${nextRepo}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ref: wfCheck.branch || nextBranch,
          inputs: {},
        }),
      }
    ).catch(() => null);

    if (dispatchRes?.ok) {
      buildTriggered = true;
      await new Promise((r) => setTimeout(r, 1400));
      try {
        const runsRes = await githubFetch(
          cfg,
          `/repos/${nextRepo}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=2&branch=${encodeURIComponent(
            wfCheck.branch || nextBranch
          )}`
        );
        if (runsRes.ok) {
          const runsJson = await runsRes.json().catch(() => null);
          const firstRun = Array.isArray(runsJson?.workflow_runs) ? runsJson.workflow_runs[0] : null;
          if (firstRun?.html_url) runUrl = String(firstRun.html_url);
        }
      } catch {}
    } else if (dispatchRes) {
      buildDispatchError = `Dispatch status ${dispatchRes.status}`;
    }
  }

  const androidWarn =
    wfCheck.hasAndroidDir === false
      ? " Note: Repo me 'android/' folder abhi nahi mila — Full/Lite ZIP se 'android/' folder zaroor upload karein warna Gradle build fail hoga."
      : "";
  const buildNote = buildTriggered
    ? " Naya APK build GitHub Actions par start ho gaya hai!"
    : buildDispatchError
    ? ` (Workflow push ho gaya, par auto-trigger warning: ${buildDispatchError})`
    : "";

  return {
    status: 200,
    body: {
      ok: true,
      repo: nextRepo,
      branch: wfCheck.branch || nextBranch,
      workflowPath: `.github/workflows/${WORKFLOW_FILE}`,
      syncedWorkflow: wfCheck.syncedWorkflow,
      alreadyUpToDate: !wfCheck.syncedWorkflow && !wfCheck.needsWorkflowSync,
      hasAndroidDir: wfCheck.hasAndroidDir,
      buildTriggered,
      actionsUrl: runUrl,
      fileUrl: `https://github.com/${nextRepo}/blob/${encodeURIComponent(wfCheck.branch || nextBranch)}/.github/workflows/${WORKFLOW_FILE}`,
      message: `${
        wfCheck.syncedWorkflow
          ? `.github/workflows/${WORKFLOW_FILE} GitHub (${nextRepo} @ ${wfCheck.branch}) par directly push ho gayi!`
          : `.github/workflows/${WORKFLOW_FILE} GitHub (${nextRepo} @ ${wfCheck.branch}) par already latest hai!`
      }${buildNote}${androidWarn}`,
    },
  };
}

function extractWorkflowDispatchInputs(yamlText: string): Set<string> | null {
  try {
    const idx = yamlText.indexOf("workflow_dispatch:");
    if (idx === -1) return null;
    const after = yamlText.slice(idx);
    const jobsIdx = after.search(/\njobs:/);
    const section = jobsIdx === -1 ? after : after.slice(0, jobsIdx);
    const matches = [...section.matchAll(/^\s{6}([a-zA-Z0-9_]+):\s*$/gm)].map((m) => m[1]);
    return matches.length > 0 ? new Set(matches) : null;
  } catch {
    return null;
  }
}

async function ensureGithubWorkflowReady(
  cfg: GithubConfig,
  preferredBranch: string,
  forceSyncOnDiff = false
): Promise<{
  branch: string;
  syncedWorkflow: boolean;
  needsWorkflowSync: boolean;
  syncError?: string;
  supportedInputs: Set<string> | null;
  hasAndroidDir: boolean | null;
}> {
  let targetBranch = String(preferredBranch || cfg.branch || "main").trim() || "main";
  let syncedWorkflow = false;
  let needsWorkflowSync = false;
  let syncError: string | undefined;
  let remoteYaml = "";

  // Check branch existence & fallback to repo default branch if preferredBranch doesn't exist
  try {
    const repoRes = await githubFetch(cfg, `/repos/${cfg.repo}`);
    if (repoRes.ok) {
      const repoMeta = await repoRes.json().catch(() => null);
      const defaultBranch = String(repoMeta?.default_branch || "main").trim() || "main";
      const brRes = await githubFetch(
        cfg,
        `/repos/${cfg.repo}/branches/${encodeURIComponent(targetBranch)}`
      );
      if (brRes.status === 404 && defaultBranch && defaultBranch !== targetBranch) {
        targetBranch = defaultBranch;
      }
    }
  } catch {}

  // Check android/ project directory presence
  let hasAndroidDir: boolean | null = null;
  try {
    const ktsRes = await githubFetch(
      cfg,
      `/repos/${cfg.repo}/contents/android/app/build.gradle.kts?ref=${encodeURIComponent(targetBranch)}`
    );
    if (ktsRes.ok) {
      hasAndroidDir = true;
    } else if (ktsRes.status === 404) {
      const grRes = await githubFetch(
        cfg,
        `/repos/${cfg.repo}/contents/android/app/build.gradle?ref=${encodeURIComponent(targetBranch)}`
      );
      hasAndroidDir = grRes.ok;
    }
  } catch {}

  // Read existing workflow file on targetBranch
  let remoteSha: string | undefined;
  try {
    const wfFileRes = await githubFetch(
      cfg,
      `/repos/${cfg.repo}/contents/.github/workflows/${WORKFLOW_FILE}?ref=${encodeURIComponent(
        targetBranch
      )}`
    );
    if (wfFileRes.ok) {
      const wfFileJson = await wfFileRes.json().catch(() => null);
      remoteSha = wfFileJson?.sha ? String(wfFileJson.sha) : undefined;
      if (wfFileJson?.content) {
        remoteYaml = Buffer.from(String(wfFileJson.content), "base64").toString("utf8");
      }
    }
  } catch {}

  const desiredYaml = getLatestApkWorkflowYaml();
  const hasDispatch = /(?:^|\n)\s*workflow_dispatch\s*:/m.test(remoteYaml);
  const hasLatestInputs =
    remoteYaml.includes("developer_name:") &&
    remoteYaml.includes("callback_url:") &&
    remoteYaml.includes("school_first_video_url:") &&
    remoteYaml.includes("paths-ignore:") &&
    remoteYaml.includes("Direct APK Download Link");
  const differsFromDesired = remoteYaml.trim() !== desiredYaml.trim();
  needsWorkflowSync =
    !remoteYaml || !hasDispatch || !hasLatestInputs || (forceSyncOnDiff && differsFromDesired);

  if (needsWorkflowSync) {
    try {
      const putRes = await githubFetch(
        cfg,
        `/repos/${cfg.repo}/contents/.github/workflows/${WORKFLOW_FILE}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: "chore: sync SCHOOL+ Android APK builder workflow (workflow_dispatch)",
            content: Buffer.from(desiredYaml, "utf8").toString("base64"),
            branch: targetBranch,
            ...(remoteSha ? { sha: remoteSha } : {}),
          }),
        }
      );
      if (putRes.ok) {
        syncedWorkflow = true;
        needsWorkflowSync = false;
        remoteYaml = desiredYaml;
        await new Promise((r) => setTimeout(r, 2000));
      } else {
        const errBody = await putRes.text().catch(() => "");
        let msg = errBody.slice(0, 140);
        try {
          const parsed = JSON.parse(errBody);
          if (parsed?.message) msg = String(parsed.message);
        } catch {}
        syncError = `GitHub status ${putRes.status} (${msg}) — Token me 'workflow' permission zaroori hai.`;
      }
    } catch (e: any) {
      syncError = e?.message || "Workflow auto-sync failed";
    }
  }

  // Re-enable workflow if GitHub disabled it due to inactivity
  try {
    const wfMetaRes = await githubFetch(
      cfg,
      `/repos/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}`
    );
    if (wfMetaRes.ok) {
      const wfMeta = await wfMetaRes.json().catch(() => null);
      if (wfMeta?.state && wfMeta.state !== "active") {
        await githubFetch(
          cfg,
          `/repos/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}/enable`,
          { method: "PUT" }
        );
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  } catch {}

  const supportedInputs = remoteYaml ? extractWorkflowDispatchInputs(remoteYaml) : null;
  return {
    branch: targetBranch,
    syncedWorkflow,
    needsWorkflowSync,
    syncError,
    supportedInputs,
    hasAndroidDir,
  };
}

function sanitizeDeveloperName(raw?: unknown): string {
  return String(raw ?? "")
    .replace(/[\r\n\t"\\<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

function isSchoolProfileUltra(profile?: Record<string, any> | null): boolean {
  if (!profile) return false;
  const tier = String(profile?.subscription?.tier || "").trim().toLowerCase();
  return Boolean(
    tier === "whitelabel_5000" ||
      profile?.isUltra === true ||
      tier.includes("ultra")
  );
}

export async function saveSchoolApkDeveloperName(input: {
  schoolId: string;
  developerName?: string;
  isSuperAdminCaller?: boolean;
}) {
  const schoolId = String(input.schoolId || "").trim();
  if (!schoolId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }
  const profile =
    (await rtdbAdminFetch<Record<string, any>>(`schools_profiles/${schoolId}`).catch(() => null)) || {};
  const isUltra = isSchoolProfileUltra(profile);
  if (!input.isSuperAdminCaller && !isUltra) {
    return {
      status: 403,
      body: {
        ok: false,
        locked: true,
        error: "APK Developer Name change karne ka option locked hai — yeh sirf ULTRA plan users ya Super Admin ke liye hai.",
      },
    };
  }
  const cleanDev = sanitizeDeveloperName(input.developerName);
  await persistSchoolApkBuildPatch(schoolId, {
    apkDeveloperName: cleanDev,
    apkBuildUpdatedAt: new Date().toISOString(),
  });
  return {
    status: 200,
    body: {
      ok: true,
      apkDeveloperName: cleanDev,
      developerName: cleanDev,
      message: cleanDev
        ? `APK Developer Credit "${cleanDev}" saved!`
        : "APK Developer Credit reset to default (NADIM ANWAR).",
    },
  };
}

function isDefaultPlatformLogoUrl(raw?: string | null): boolean {
  const lower = String(raw || "").trim().toLowerCase();
  if (!lower) return false;
  if (lower.includes("lmps-default-logo")) return false;
  return (
    lower.includes("/icons/icon-") ||
    lower.includes("/branding/") ||
    lower.includes("schoolplus-splash-logo") ||
    lower.includes("nsta-logo") ||
    lower.includes("icon-512") ||
    lower.includes("icon-192")
  );
}

export async function triggerSchoolApkBuild(input: {
  schoolId: string;
  schoolName?: string;
  schoolCode?: string;
  customDomain?: string;
  applicationId?: string;
  logoUrl?: string;
  schoolLogoUrl?: string;
  logoDataUrl?: string;
  loadingScreenVideoEnabled?: boolean;
  loadingScreenVideoUrl?: string;
  loadingScreenRepeatVideoUrl?: string;
  developerName?: string;
  isSuperAdminCaller?: boolean;
  versionName?: string;
  versionCode?: number;
  origin?: string;
}) {
  const schoolId = String(input.schoolId || "").trim();
  if (!schoolId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }

  const cfg = await resolveGithubBuilderConfig();
  if (!cfg.token || !validateGithubRepoSlug(cfg.repo)) {
    const missingParts = [
      !cfg.token ? "GITHUB_TOKEN" : "",
      !validateGithubRepoSlug(cfg.repo) ? "GITHUB_REPO (username/repo)" : "",
    ].filter(Boolean);
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        hasToken: Boolean(cfg.token),
        hasRepo: validateGithubRepoSlug(cfg.repo),
        error: `Auto APK Builder configure nahi hai (${missingParts.join(" & ")} missing). Neeche GitHub Repo & Token save karein ya Vercel Env me add karein.`,
      },
    };
  }

  const profile = await fetchConsolidatedSchoolRecord(schoolId);
  const isUltra = isSchoolProfileUltra(profile);
  const canEditDeveloper = Boolean(input.isSuperAdminCaller || isUltra);
  const requestedDevName =
    input.developerName !== undefined ? sanitizeDeveloperName(input.developerName) : undefined;
  const resolvedDeveloperName = canEditDeveloper
    ? requestedDevName !== undefined
      ? requestedDevName
      : sanitizeDeveloperName(profile.apkDeveloperName)
    : sanitizeDeveloperName(profile.apkDeveloperName);
  if (canEditDeveloper && requestedDevName !== undefined && requestedDevName !== sanitizeDeveloperName(profile.apkDeveloperName)) {
    void persistSchoolApkBuildPatch(schoolId, { apkDeveloperName: requestedDevName });
  }

  const schoolName = String(input.schoolName || profile.name || "School App").trim().slice(0, 60);
  const schoolCode = String(input.schoolCode || profile.code || "").trim();
  const cleanDomain = normalizeSchoolDomain(input.customDomain || profile.customDomain);
  const configuredPublicOrigin = String(process.env.PUBLIC_APP_ORIGIN || "https://lmps27.vercel.app")
    .trim()
    .replace(/\/+$/, "");
  const rawRequestOrigin = String(input.origin || "").trim().replace(/\/+$/, "");
  const originBase = !isEphemeralOrProtectedOrigin(rawRequestOrigin)
    ? rawRequestOrigin
    : !isEphemeralOrProtectedOrigin(configuredPublicOrigin)
    ? configuredPublicOrigin
    : "https://lmps27.vercel.app";

  const appBaseUrl = cleanDomain
    ? `https://${cleanDomain}`
    : isSafeHttpsUrl(originBase)
    ? originBase
    : "https://lmps27.vercel.app";

  // Asset & callback endpoints must hit a publicly reachable app origin (never an auth-walled preview or unverified domain)
  const assetOrigin = !isEphemeralOrProtectedOrigin(originBase)
    ? originBase
    : !isEphemeralOrProtectedOrigin(appBaseUrl)
    ? appBaseUrl
    : "https://lmps27.vercel.app";

  const applicationId = buildAndroidPackageId({
    customPackageId: input.applicationId || profile.androidPackageId,
    schoolCode,
    schoolName,
    schoolId,
  });

  const prevVersionCode = Number(profile.latestApkVersionCode || 1) || 1;
  const nextVersionCode =
    Number(input.versionCode) > 0 ? Number(input.versionCode) : prevVersionCode + 1;
  const nextVersionName = String(
    input.versionName || profile.latestApkVersionName || `1.${nextVersionCode}.0`
  ).trim();

  // Validate client-supplied rasterized PNG data URL (if any) & pick the cleanest non-default school logo URL
  const rawLogoDataUrl = String(input.logoDataUrl || "").trim();
  const cleanLogoDataUrl =
    /^data:image\/(?!svg)[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+$/i.test(rawLogoDataUrl) &&
    rawLogoDataUrl.length <= 950_000
      ? rawLogoDataUrl
      : "";

  const logoCandidates = [
    input.logoUrl,
    input.schoolLogoUrl,
    profile.logoUrl,
    profile.websiteConfig?.logoUrl,
  ]
    .map((v) => String(v || "").trim())
    .filter((v) => Boolean(v) && !isDefaultPlatformLogoUrl(v));

  const rawLogo =
    logoCandidates.find((v) => !v.includes("api.telegram.org/file/bot")) ||
    logoCandidates[0] ||
    "";

  // Heal or update school logoUrl when a valid new logo payload arrives
  const existingProfileLogo = String(profile.logoUrl || "").trim();
  const explicitInputLogo = String(input.logoUrl || input.schoolLogoUrl || "").trim();
  const explicitLogoDiffers = Boolean(
    explicitInputLogo &&
      !isDefaultPlatformLogoUrl(explicitInputLogo) &&
      explicitInputLogo !== existingProfileLogo
  );

  if (
    rawLogo &&
    !rawLogo.startsWith("data:") &&
    !rawLogo.includes("api.telegram.org/file/bot") &&
    rawLogo !== existingProfileLogo
  ) {
    void persistSchoolApkBuildPatch(schoolId, { logoUrl: rawLogo });
  } else if (
    cleanLogoDataUrl &&
    cleanLogoDataUrl.length <= 250_000 &&
    (!existingProfileLogo ||
      isDefaultPlatformLogoUrl(existingProfileLogo) ||
      existingProfileLogo.includes("api.telegram.org/file/bot") ||
      (explicitLogoDiffers && explicitInputLogo.startsWith("data:")))
  ) {
    void persistSchoolApkBuildPatch(schoolId, { logoUrl: cleanLogoDataUrl });
  }

  const jobId = `apk_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const callbackUrl = !isEphemeralOrProtectedOrigin(originBase)
    ? `${originBase}/api/school-apk/build-webhook`
    : "https://lmps27.vercel.app/api/school-apk/build-webhook";

  // Resolve a public HTTPS URL for GitHub Actions to fetch the exact school logo (no fallback to default SCHOOL+ icon)
  let schoolLogoUrl = "";
  const needsProxyAssetEndpoint =
    Boolean(cleanLogoDataUrl) ||
    rawLogo.startsWith("data:") ||
    rawLogo.startsWith("/") ||
    rawLogo.startsWith("fbmedia://") ||
    rawLogo.startsWith("rtdbmedia://") ||
    rawLogo.includes("api.telegram.org/file/bot") ||
    rawLogo.includes("drive.google.com");

  if (needsProxyAssetEndpoint) {
    schoolLogoUrl = `${assetOrigin}/api/school-asset?type=icon&school=${encodeURIComponent(
      schoolId
    )}&jobId=${encodeURIComponent(jobId)}&strict=1&size=512`;
  } else if (isSafeHttpsUrl(rawLogo)) {
    schoolLogoUrl = rawLogo;
  } else {
    schoolLogoUrl = "";
  }

  // Resolve optional per-school loading screen videos to bundle inside APK (zero-internet first launch)
  const websiteCfg = (profile.websiteConfig && typeof profile.websiteConfig === "object")
    ? profile.websiteConfig
    : {};
  const inputFirstVideo = String(input.loadingScreenVideoUrl || "").trim();
  const inputRepeatVideo = String(input.loadingScreenRepeatVideoUrl || "").trim();
  const dbFirstVideo = String(websiteCfg.loadingScreenVideoUrl || "").trim();
  const dbRepeatVideo = String(websiteCfg.loadingScreenRepeatVideoUrl || "").trim();

  const videoEnabled =
    input.loadingScreenVideoEnabled !== undefined
      ? Boolean(input.loadingScreenVideoEnabled)
      : websiteCfg.loadingScreenVideoEnabled !== false;

  const rawFirstVideo = videoEnabled ? (inputFirstVideo || dbFirstVideo) : "";
  const rawRepeatVideo = videoEnabled ? (inputRepeatVideo || dbRepeatVideo) : "";

  if (
    (inputFirstVideo && inputFirstVideo !== dbFirstVideo) ||
    (inputRepeatVideo && inputRepeatVideo !== dbRepeatVideo)
  ) {
    void persistSchoolApkBuildPatch(schoolId, {
      websiteConfigPatch: {
        ...(inputFirstVideo ? { loadingScreenVideoUrl: inputFirstVideo } : {}),
        ...(inputRepeatVideo ? { loadingScreenRepeatVideoUrl: inputRepeatVideo } : {}),
        loadingScreenVideoEnabled: videoEnabled,
      },
    });
  }

  const canonicalizeBootVideoRef = (rawUrl: string): string => {
    const clean = String(rawUrl || "").trim();
    if (!clean) return "";
    if (clean.includes("/api/telegram/file?")) {
      const idx = clean.indexOf("/api/telegram/file?");
      return clean.slice(idx);
    }
    return clean;
  };

  const bundledFirstVideoRef = canonicalizeBootVideoRef(rawFirstVideo);
  const rawRepeatCanon = canonicalizeBootVideoRef(rawRepeatVideo);
  const repeatDistinct = Boolean(rawRepeatVideo && rawRepeatCanon !== bundledFirstVideoRef);
  const bundledRepeatVideoRef = repeatDistinct ? rawRepeatCanon : "";

  const jobPayload = {
    jobId,
    schoolId,
    schoolName,
    schoolCode,
    applicationId,
    appBaseUrl,
    ...(cleanLogoDataUrl ? { logoDataUrl: cleanLogoDataUrl } : {}),
    ...(rawLogo && !rawLogo.startsWith("data:") ? { logoUrl: rawLogo } : {}),
    ...(schoolLogoUrl ? { schoolLogoUrl } : {}),
    ...(rawFirstVideo ? { loadingFirstVideoUrl: rawFirstVideo } : {}),
    ...(repeatDistinct ? { loadingRepeatVideoUrl: rawRepeatVideo } : {}),
    versionCode: nextVersionCode,
    versionName: nextVersionName,
    status: "queued",
    createdAt: new Date().toISOString(),
  };

  await Promise.allSettled([
    rtdbAdminPut(`apk_build_jobs/${jobId}`, jobPayload),
    upsertServerSecretDoc(`apk_build_jobs/${jobId}`, jobPayload),
  ]);

  const resolveAndVerifyVideoDispatch = async (
    rawUrl: string,
    slot: "first" | "repeat"
  ): Promise<{ url: string; verified: boolean; warning?: string }> => {
    const clean = String(rawUrl || "").trim();
    if (!clean) return { url: "", verified: false };

    const assetType = slot === "repeat" ? "boot_video_repeat" : "boot_video_first";
    const proxyUrl = `${assetOrigin}/api/school-asset?type=${assetType}&school=${encodeURIComponent(
      schoolId
    )}&jobId=${encodeURIComponent(jobId)}&strict=1`;

    const candidates: string[] = [];
    if (clean.includes("/api/telegram/file?")) {
      const idx = clean.indexOf("/api/telegram/file?");
      const relPath = clean.slice(idx);
      // Prefer /api/school-asset when live, with direct public /api/telegram/file fallback (works even on older deployments)
      candidates.push(proxyUrl, `${assetOrigin}${relPath}`);
    } else if (
      clean.startsWith("data:") ||
      clean.startsWith("/") ||
      clean.startsWith("fbmedia://") ||
      clean.startsWith("rtdbmedia://") ||
      clean.includes("api.telegram.org/file/bot") ||
      clean.includes("drive.google.com")
    ) {
      candidates.push(proxyUrl);
    } else if (isSafeHttpsUrl(clean)) {
      candidates.push(clean, proxyUrl);
    }

    if (candidates.length === 0) {
      return { url: "", verified: false, warning: `${slot} video URL unsupported` };
    }

    const warnings: string[] = [];
    for (const candidateUrl of candidates) {
      const probe = await probeVideoUrlReachable(candidateUrl);
      if (probe.ok) {
        return { url: candidateUrl, verified: true };
      }
      warnings.push(`${candidateUrl.includes("/school-asset") ? "school-asset" : "direct"}: ${probe.reason || probe.status}`);
    }

    // Still pass primary URL so workflow logs exact error, while surfacing clear preflight warning to Admin
    return {
      url: candidates[0],
      verified: false,
      warning: warnings.join(" | "),
    };
  };

  const [firstDispatch, repeatDispatch] = await Promise.all([
    resolveAndVerifyVideoDispatch(rawFirstVideo, "first"),
    repeatDistinct
      ? resolveAndVerifyVideoDispatch(rawRepeatVideo, "repeat")
      : Promise.resolve({ url: "", verified: false }),
  ]);

  const schoolFirstVideoUrl = firstDispatch.url;
  const schoolRepeatVideoUrl = repeatDispatch.url;
  const bootVideoWarnings = [firstDispatch.warning, repeatDispatch.warning].filter(Boolean) as string[];

  // Always ensure the remote workflow matches the latest template (so icon & video bundling stay up to date)
  const syncState = await ensureGithubWorkflowReady(cfg, cfg.branch, true);
  let targetBranch = syncState.branch || cfg.branch;
  if (inMemorySavedBuilderConfig && targetBranch && inMemorySavedBuilderConfig.branch !== targetBranch) {
    inMemorySavedBuilderConfig = { ...inMemorySavedBuilderConfig, branch: targetBranch };
  }

  let workflowSyncNote =
    syncState.syncError && syncState.needsWorkflowSync ? syncState.syncError : "";
  const androidDirMissing = syncState.hasAndroidDir === false;

  const dispatchInputs = {
    school_id: schoolId,
    school_name: schoolName,
    school_code: cleanDomain ? "" : schoolCode || schoolId,
    application_id: applicationId,
    app_base_url: appBaseUrl,
    school_logo_url: schoolLogoUrl,
    school_first_video_url: schoolFirstVideoUrl,
    school_repeat_video_url: schoolRepeatVideoUrl,
    bundled_first_video_ref: bundledFirstVideoRef,
    bundled_repeat_video_ref: bundledRepeatVideoRef,
    version_name: nextVersionName,
    version_code: String(nextVersionCode),
    callback_url: callbackUrl,
    job_id: jobId,
    developer_name: resolvedDeveloperName || "",
  };

  const filterInputs = (supported: Set<string> | null) => {
    if (!supported || supported.size === 0) return dispatchInputs;
    const filtered: Record<string, string> = {};
    for (const [k, v] of Object.entries(dispatchInputs)) {
      if (supported.has(k)) filtered[k] = v;
    }
    return filtered;
  };

  let dispatchRes: Response = new Response(null, { status: 400 });
  if (syncState.syncError && syncState.needsWorkflowSync && !syncState.supportedInputs) {
    await persistSchoolApkBuildPatch(schoolId, {
      apkBuildStatus: "failed",
      apkBuildError: syncState.syncError,
      apkBuildUpdatedAt: new Date().toISOString(),
    });
    return {
      status: 400,
      body: {
        ok: false,
        error: `GitHub repo me .github/workflows/${WORKFLOW_FILE} push nahi ho payi: ${syncState.syncError}`,
      },
    };
  }
  if (!androidDirMissing) {
    const safeInputs = filterInputs(syncState.supportedInputs);
    dispatchRes = await githubFetch(
      cfg,
      `/repos/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ref: targetBranch,
          inputs: safeInputs,
        }),
      }
    );

    // GitHub occasionally needs ~2.5s extra after pushing an updated workflow file before dispatches stops returning 422/404
    if (!dispatchRes.ok && (dispatchRes.status === 422 || dispatchRes.status === 404)) {
      await new Promise((r) => setTimeout(r, syncState.syncedWorkflow ? 2500 : 1200));
      dispatchRes = await githubFetch(
        cfg,
        `/repos/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ref: targetBranch,
            inputs: safeInputs,
          }),
        }
      );
    }
  }

  if (androidDirMissing) {
    const msg = `GitHub repo (${cfg.repo} @ ${targetBranch}) me 'android/' folder nahi mila. Pehle Developer tab se Full Project ZIP (~33 MB) download karke apne GitHub repo me push karein, phir Build dabayein.`;
    await persistSchoolApkBuildPatch(schoolId, {
      apkBuildStatus: "failed",
      apkBuildError: msg,
      apkBuildUpdatedAt: new Date().toISOString(),
    });
    return {
      status: 400,
      body: { ok: false, error: msg },
    };
  }

  if (!dispatchRes.ok) {
    const errText = await dispatchRes.text().catch(() => "");
    let ghMessage = errText.slice(0, 180);
    try {
      const parsedErr = JSON.parse(errText);
      if (parsedErr?.message) ghMessage = String(parsedErr.message);
    } catch {}
    const hint = workflowSyncNote
      ? ` — ${workflowSyncNote}`
      : dispatchRes.status === 401 || dispatchRes.status === 403
      ? " — Check karein ki GITHUB_TOKEN valid hai aur usme 'repo' + 'workflow' permission hai."
      : dispatchRes.status === 404
      ? ` — Check karein ki GITHUB_REPO (${cfg.repo}) sahi hai aur .github/workflows/${WORKFLOW_FILE} repo me pushed hai.`
      : dispatchRes.status === 422
      ? ` — Branch '${targetBranch}' par .github/workflows/${WORKFLOW_FILE} me 'workflow_dispatch:' check karein.`
      : "";
    await persistSchoolApkBuildPatch(schoolId, {
      apkBuildStatus: "failed",
      apkBuildError: `GitHub dispatch failed (${dispatchRes.status}): ${ghMessage}`,
      apkBuildUpdatedAt: new Date().toISOString(),
    });
    return {
      status: 502,
      body: {
        ok: false,
        error: `GitHub APK build start nahi ho paya (${dispatchRes.status}): ${ghMessage}${hint}`,
      },
    };
  }

  // Give GitHub ~1.5s to register the workflow run so we can store its runUrl right away
  let runId: number | undefined;
  let runUrl = `https://github.com/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}`;
  await new Promise((r) => setTimeout(r, 1400));
  try {
    const runsRes = await githubFetch(
      cfg,
      `/repos/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=3&branch=${encodeURIComponent(
        targetBranch
      )}`
    );
    if (runsRes.ok) {
      const runsData = await runsRes.json();
      const latestRun = Array.isArray(runsData?.workflow_runs) ? runsData.workflow_runs[0] : null;
      if (latestRun?.id) {
        runId = Number(latestRun.id);
        runUrl = String(latestRun.html_url || runUrl);
      }
    }
  } catch {}

  const hasAnyBootVideo = Boolean(schoolFirstVideoUrl || schoolRepeatVideoUrl);
  const bootVideoVerified =
    (Boolean(schoolFirstVideoUrl) && firstDispatch.verified) ||
    (Boolean(schoolRepeatVideoUrl) && repeatDispatch.verified);

  const nowIso = new Date().toISOString();
  await persistSchoolApkBuildPatch(schoolId, {
    androidPackageId: applicationId,
    apkBuildStatus: "building",
    apkBuildError: "",
    apkBuildRunUrl: runUrl,
    ...(runId ? { apkBuildRunId: runId } : {}),
    apkBootVideoNotice: hasAnyBootVideo
      ? bootVideoVerified
        ? "Loading screen video queued & verified for APK bundling."
        : `Video queued (${bootVideoWarnings.join("; ") || "verifying in GitHub Actions"})`
      : "No loading screen video set for this school.",
    apkBuildUpdatedAt: nowIso,
  });

  const videoSummarySuffix = hasAnyBootVideo
    ? bootVideoVerified
      ? " Loading screen video bhi APK me bundle ho raha hai (offline chalega)."
      : ` Loading video bheja gaya hai (${bootVideoWarnings[0] || "warning — server check karein"}).`
    : " (Abhi koi loading screen video set nahi mila — sirf app banega).";

  const logoIncluded = Boolean(schoolLogoUrl);
  const logoSummarySuffix = logoIncluded
    ? " School Logo app icon ke roop mein attach ho gaya hai."
    : "";
  const isCustomFcmPackage = applicationId !== "app.lifemaker.school";
  const fcmPackageNote = isCustomFcmPackage
    ? ` (Note: Package ${applicationId} ke liye ANDROID_GOOGLE_SERVICES_JSON me matching package hona chahiye; standard FCM Push ke liye 'app.lifemaker.school' best hai.)`
    : "";

  return {
    status: 200,
    body: {
      ok: true,
      jobId,
      schoolId,
      applicationId,
      appBaseUrl,
      versionCode: nextVersionCode,
      versionName: nextVersionName,
      status: "building",
      runId: runId || null,
      runUrl,
      logoIncluded,
      bootVideoIncluded: hasAnyBootVideo,
      bootVideoVerified,
      bootVideoSlots: {
        first: Boolean(schoolFirstVideoUrl),
        repeat: Boolean(schoolRepeatVideoUrl),
      },
      ...(bootVideoWarnings.length > 0 ? { bootVideoWarning: bootVideoWarnings.join(" | ") } : {}),
      message: `${schoolName} ka Native Android APK GitHub cloud par automatic ban raha hai (3–4 min lagenge).${logoSummarySuffix}${videoSummarySuffix}${fcmPackageNote}`,
    },
  };
}

export async function syncSchoolApkBuildStatus(schoolId: string) {
  const cleanId = String(schoolId || "").trim();
  if (!cleanId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }

  const profile =
    (await rtdbAdminFetch<Record<string, any>>(`schools_profiles/${cleanId}`).catch(() => null)) || {};

  const cfg = await resolveGithubBuilderConfig();
  if (!cfg.token || !validateGithubRepoSlug(cfg.repo)) {
    const fallbackStatus = profile.apkBuildStatus || (profile.websiteConfig?.customApkUrl ? "ready" : "idle");
    return {
      status: 200,
      body: {
        ok: true,
        configured: false,
        status: fallbackStatus,
        buildStatus: fallbackStatus,
        apkUrl: profile.websiteConfig?.customApkUrl || profile.erpAppUrl || "",
        runUrl: profile.apkBuildRunUrl || "",
        error: profile.apkBuildError || "",
      },
    };
  }

  // Check both stored runId and latest workflow run (so push/manual GitHub Actions builds are also picked up)
  let runId = Number(profile.apkBuildRunId || 0);
  let runData: any = null;
  const listRes = await githubFetch(
    cfg,
    `/repos/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=5`
  ).catch(() => null);
  let latestWorkflowRun: any = null;
  if (listRes?.ok) {
    const listJson = await listRes.json().catch(() => null);
    const runs = Array.isArray(listJson?.workflow_runs) ? listJson.workflow_runs : [];
    const updatedMs = Date.parse(String(profile.apkBuildUpdatedAt || "")) || 0;
    latestWorkflowRun =
      runs.find((r: any) => updatedMs > 0 && Date.parse(String(r?.created_at || "")) >= updatedMs - 15000) ||
      runs[0] ||
      null;
  }

  if (runId > 0) {
    const runRes = await githubFetch(cfg, `/repos/${cfg.repo}/actions/runs/${runId}`).catch(() => null);
    if (runRes?.ok) {
      runData = await runRes.json().catch(() => null);
    }
    if (
      latestWorkflowRun?.id &&
      Number(latestWorkflowRun.id) > runId &&
      (!runData || String(runData?.status || "").toLowerCase() === "completed")
    ) {
      // A newer build ran directly on GitHub (e.g. git push or manual Actions dispatch)
      runId = Number(latestWorkflowRun.id);
      runData = latestWorkflowRun;
    }
  } else if (latestWorkflowRun?.id) {
    runId = Number(latestWorkflowRun.id);
    runData = latestWorkflowRun;
  }

  const releasesListUrl = `https://github.com/${cfg.repo}/releases`;

  const tryMatchReleaseForSchool = async (targetRunData?: any) => {
    const releasesRes = await githubFetch(cfg, `/repos/${cfg.repo}/releases?per_page=15`).catch(
      () => null
    );
    if (!releasesRes?.ok) return null;
    const releases = (await releasesRes.json().catch(() => [])) as any[];
    if (!Array.isArray(releases) || releases.length === 0) return null;

    const cleanTagPrefix = `apk-${cleanId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)}-`;
    const runNumberSuffix = targetRunData?.run_number ? `-v${Number(targetRunData.run_number)}` : "";
    const withApkAsset = (r: any) =>
      Array.isArray(r?.assets) &&
      r.assets.some((a: any) => String(a?.name || "").toLowerCase().endsWith(".apk"));

    const matchedRel =
      releases.find(
        (r) =>
          withApkAsset(r) &&
          (String(r?.tag_name || "").startsWith(cleanTagPrefix) ||
            String(r?.body || "").includes(cleanId))
      ) ||
      (runNumberSuffix
        ? releases.find(
            (r) => withApkAsset(r) && String(r?.tag_name || "").endsWith(runNumberSuffix)
          )
        : null) ||
      releases.find(
        (r) => withApkAsset(r) && String(r?.tag_name || "").startsWith("apk-schoolplus-")
      ) ||
      releases.find((r) => withApkAsset(r)) ||
      null;

    if (!matchedRel) return null;
    const apkAsset = matchedRel.assets.find((a: any) =>
      String(a?.name || "").toLowerCase().endsWith(".apk")
    );
    if (!apkAsset?.browser_download_url) return null;
    return { matchedRel, apkAsset };
  };

  if (runData) {
    const ghStatus = String(runData?.status || "").toLowerCase();
    const conclusion = String(runData?.conclusion || "").toLowerCase();

    if (ghStatus === "completed" && conclusion !== "success") {
      const errMsg = `GitHub build ${conclusion || "failed"}`;
      await persistSchoolApkBuildPatch(cleanId, {
        apkBuildStatus: "failed",
        apkBuildError: errMsg,
        ...(runId ? { apkBuildRunId: runId } : {}),
        ...(runData?.html_url ? { apkBuildRunUrl: runData.html_url } : {}),
        apkBuildUpdatedAt: new Date().toISOString(),
      });
      return {
        status: 200,
        body: {
          ok: true,
          status: "failed",
          buildStatus: "failed",
          error: errMsg,
          runUrl: runData?.html_url || profile.apkBuildRunUrl || "",
          releasesListUrl,
        },
      };
    }

    if (ghStatus === "completed" && conclusion === "success") {
      const found = await tryMatchReleaseForSchool(runData);
      if (found) {
        const { matchedRel, apkAsset } = found;
        const apkUrl = String(apkAsset.browser_download_url);
        const fileName = String(apkAsset.name || "");
        const tagMatch = String(matchedRel?.tag_name || "").match(/-v(\d+)$/i);
        const tagVersionCode = tagMatch ? Number(tagMatch[1]) : 0;
        const relNameMatch = String(matchedRel?.name || "").match(/\bv([0-9]+(?:\.[0-9]+)*)\b/i);
        const tagVersionName = relNameMatch ? relNameMatch[1] : "";
        await persistSchoolApkBuildPatch(cleanId, {
          apkBuildStatus: "ready",
          apkBuildError: "",
          erpAppUrl: apkUrl,
          apkBuildTag: matchedRel.tag_name,
          ...(runId ? { apkBuildRunId: runId } : {}),
          ...(runData?.html_url ? { apkBuildRunUrl: runData.html_url } : {}),
          ...(tagVersionCode > 0 ? { latestApkVersionCode: tagVersionCode } : {}),
          ...(tagVersionName ? { latestApkVersionName: tagVersionName } : {}),
          apkBuildUpdatedAt: new Date().toISOString(),
          websiteConfigPatch: {
            customApkUrl: apkUrl,
            ...(fileName ? { customApkFileName: fileName } : {}),
          },
        });
        return {
          status: 200,
          body: {
            ok: true,
            status: "ready",
            buildStatus: "ready",
            apkUrl,
            fileName,
            releasePageUrl: matchedRel?.html_url || releasesListUrl,
            releasesListUrl,
            runUrl: runData?.html_url || profile.apkBuildRunUrl || "",
          },
        };
      }

      return {
        status: 200,
        body: {
          ok: true,
          status: profile.apkBuildStatus || "ready",
          buildStatus: profile.apkBuildStatus || "ready",
          apkUrl: profile.websiteConfig?.customApkUrl || profile.erpAppUrl || "",
          runUrl: runData?.html_url || profile.apkBuildRunUrl || "",
          releasesListUrl,
          error:
            profile.websiteConfig?.customApkUrl || profile.erpAppUrl
              ? ""
              : "GitHub build complete hua par Release me .apk asset nahi mila (Repo Settings -> Actions -> Workflow permissions me 'Read and write permissions' check karein).",
        },
      };
    }

    if (ghStatus && ghStatus !== "completed") {
      return {
        status: 200,
        body: {
          ok: true,
          status: "building",
          buildStatus: "building",
          runUrl: runData?.html_url || profile.apkBuildRunUrl || "",
          releasesListUrl,
        },
      };
    }
  }

  // Even without a matched runData, check if GitHub Releases already has an APK asset
  if (!profile.websiteConfig?.customApkUrl && !profile.erpAppUrl) {
    const found = await tryMatchReleaseForSchool();
    if (found) {
      const { matchedRel, apkAsset } = found;
      const apkUrl = String(apkAsset.browser_download_url);
      const fileName = String(apkAsset.name || "");
      await persistSchoolApkBuildPatch(cleanId, {
        apkBuildStatus: "ready",
        apkBuildError: "",
        erpAppUrl: apkUrl,
        apkBuildTag: matchedRel.tag_name,
        apkBuildUpdatedAt: new Date().toISOString(),
        websiteConfigPatch: {
          customApkUrl: apkUrl,
          ...(fileName ? { customApkFileName: fileName } : {}),
        },
      });
      return {
        status: 200,
        body: {
          ok: true,
          status: "ready",
          buildStatus: "ready",
          apkUrl,
          fileName,
          releasePageUrl: matchedRel?.html_url || releasesListUrl,
          releasesListUrl,
          runUrl: profile.apkBuildRunUrl || "",
        },
      };
    }
  }

  const finalStatus = profile.apkBuildStatus || (profile.websiteConfig?.customApkUrl ? "ready" : "idle");
  return {
    status: 200,
    body: {
      ok: true,
      status: finalStatus,
      buildStatus: finalStatus,
      apkUrl: profile.websiteConfig?.customApkUrl || profile.erpAppUrl || "",
      runUrl: profile.apkBuildRunUrl || "",
      releasesListUrl,
      error: profile.apkBuildError || "",
    },
  };
}

export async function handleApkBuildWebhook(req: any) {
  const body = req.body || {};
  const schoolId = String(body.schoolId || "").trim();
  const jobId = String(body.jobId || "").trim();
  const runId = Number(body.runId || 0);
  const tagName = String(body.tagName || "").trim();
  const rawStatus = String(body.status || "").trim().toLowerCase();
  const incomingApkUrl = String(body.apkUrl || "").trim();
  const incomingFileName = String(body.fileName || "").trim();
  const versionCode = Number(body.versionCode || 0) || undefined;
  const versionName = String(body.versionName || "").trim() || undefined;
  const errorMsg = String(body.error || "").trim();
  const fcmConfigured = typeof body.fcmConfigured === "boolean" ? body.fcmConfigured : undefined;
  const bootVideoFirstBundled = body.bootVideoFirstBundled === true;
  const bootVideoRepeatBundled = body.bootVideoRepeatBundled === true;
  const bootVideoNotice = String(body.bootVideoNotice || "").trim();

  if (!schoolId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }

  // Verify webhook authenticity via either APK_WEBHOOK_SECRET or GitHub API run verification
  const webhookSecret = String(process.env.APK_WEBHOOK_SECRET || "").trim();
  const providedSecret = String(req.headers?.["x-apk-webhook-secret"] || "").trim();
  let verified = false;

  if (webhookSecret && providedSecret) {
    const a = Buffer.from(webhookSecret, "utf8");
    const b = Buffer.from(providedSecret, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      verified = true;
    }
  }

  const cfg = await resolveGithubBuilderConfig();
  let resolvedApkUrl =
    isSafeHttpsUrl(incomingApkUrl) && incomingApkUrl.startsWith("https://github.com/")
      ? incomingApkUrl
      : "";
  let resolvedFileName = incomingFileName;

  if (!verified && cfg.token && validateGithubRepoSlug(cfg.repo) && runId > 0) {
    const runRes = await githubFetch(cfg, `/repos/${cfg.repo}/actions/runs/${runId}`).catch(() => null);
    if (runRes?.ok) {
      const runJson = await runRes.json().catch(() => null);
      if (runJson?.id === runId && (rawStatus !== "ready" || runJson?.conclusion === "success" || runJson?.status === "completed")) {
        verified = true;
      }
    }
  }

  // Fallback check against server-created job record only when GitHub token is not configured
  if (!verified && !cfg.token && jobId) {
    const jobDoc = await rtdbAdminFetch<any>(`apk_build_jobs/${jobId}`).catch(() => null);
    if (jobDoc?.schoolId === schoolId && jobDoc?.status === "queued") {
      verified = true;
    }
  }

  if (!verified) {
    return { status: 403, body: { ok: false, error: "Unauthorized APK build webhook" } };
  }

  // Fetch exact browser_download_url from GitHub Release if tagName provided
  if (tagName && cfg.token && validateGithubRepoSlug(cfg.repo)) {
    const relRes = await githubFetch(
      cfg,
      `/repos/${cfg.repo}/releases/tags/${encodeURIComponent(tagName)}`
    ).catch(() => null);
    if (relRes?.ok) {
      const rel = await relRes.json().catch(() => null);
      const asset = Array.isArray(rel?.assets)
        ? rel.assets.find((a: any) => String(a?.name || "").toLowerCase().endsWith(".apk"))
        : null;
      if (asset?.browser_download_url) {
        resolvedApkUrl = String(asset.browser_download_url);
        resolvedFileName = String(asset.name || resolvedFileName || "");
      }
    }
  }

  const nowIso = new Date().toISOString();
  if (rawStatus === "ready" && resolvedApkUrl) {
    await persistSchoolApkBuildPatch(schoolId, {
      apkBuildStatus: "ready",
      apkBuildError: "",
      erpAppUrl: resolvedApkUrl,
      ...(tagName ? { apkBuildTag: tagName } : {}),
      ...(runId ? { apkBuildRunId: runId } : {}),
      ...(versionCode ? { latestApkVersionCode: versionCode } : {}),
      ...(versionName ? { latestApkVersionName: versionName } : {}),
      ...(fcmConfigured !== undefined ? { apkFcmConfigured: fcmConfigured } : {}),
      apkBootVideoBundled: bootVideoFirstBundled || bootVideoRepeatBundled,
      ...(bootVideoNotice ? { apkBootVideoNotice: bootVideoNotice } : {}),
      apkBuildUpdatedAt: nowIso,
      websiteConfigPatch: {
        customApkUrl: resolvedApkUrl,
        ...(resolvedFileName ? { customApkFileName: resolvedFileName } : {}),
      },
    });
    if (jobId) {
      void rtdbAdminPut(`apk_build_jobs/${jobId}/status`, "ready");
    }
    return {
      status: 200,
      body: {
        ok: true,
        status: "ready",
        apkUrl: resolvedApkUrl,
        ...(fcmConfigured !== undefined ? { fcmConfigured } : {}),
        bootVideoFirstBundled,
        bootVideoRepeatBundled,
        bootVideoNotice,
      },
    };
  }

  await persistSchoolApkBuildPatch(schoolId, {
    apkBuildStatus: "failed",
    apkBuildError: errorMsg || "APK build failed on GitHub Actions",
    ...(runId ? { apkBuildRunId: runId } : {}),
    ...(bootVideoNotice ? { apkBootVideoNotice: bootVideoNotice } : {}),
    apkBuildUpdatedAt: nowIso,
  });
  if (jobId) {
    void rtdbAdminPut(`apk_build_jobs/${jobId}/status`, "failed");
  }
  return { status: 200, body: { ok: true, status: "failed" } };
}
