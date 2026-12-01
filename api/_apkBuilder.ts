import crypto from "crypto";
import { rtdbAdminFetch, rtdbAdminPut } from "./_firebaseAdminAuth.js";
import { fetchAllSchoolsFromSupabase, upsertSchoolInSupabase } from "./_supabaseServer.js";
import { buildAndroidPackageId, normalizeSchoolDomain } from "../src/utils/schoolDomainUtils.js";

const WORKFLOW_FILE = "build-android-apk.yml";

interface GithubConfig {
  token: string;
  repo: string;
  branch: string;
}

function getGithubBuilderConfig(): GithubConfig {
  const token = String(process.env.GITHUB_TOKEN || process.env.GH_ACTIONS_TOKEN || "").trim();
  const repo = String(process.env.GITHUB_REPO || process.env.GITHUB_REPOSITORY || "").trim();
  const branch = String(process.env.GITHUB_BRANCH || "main").trim() || "main";
  return { token, repo, branch };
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

export function getApkBuilderStatus() {
  const cfg = getGithubBuilderConfig();
  const repoValid = validateGithubRepoSlug(cfg.repo);
  const configured = Boolean(cfg.token && repoValid);
  return {
    ok: true,
    configured,
    hasToken: Boolean(cfg.token),
    repo: repoValid ? cfg.repo : "",
    branch: cfg.branch,
    workflow: WORKFLOW_FILE,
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
      message: cleanDev
        ? `APK Developer Credit "${cleanDev}" saved!`
        : "APK Developer Credit reset to default (NADIM ANWAR).",
    },
  };
}

export async function triggerSchoolApkBuild(input: {
  schoolId: string;
  schoolName?: string;
  schoolCode?: string;
  customDomain?: string;
  applicationId?: string;
  logoUrl?: string;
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

  const cfg = getGithubBuilderConfig();
  if (!cfg.token || !validateGithubRepoSlug(cfg.repo)) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        error:
          "Auto APK Builder server par configure nahi hai. Vercel Env me GITHUB_TOKEN aur GITHUB_REPO (e.g. username/repo) add karein.",
      },
    };
  }

  const profile =
    (await rtdbAdminFetch<Record<string, any>>(`schools_profiles/${schoolId}`).catch(() => null)) || {};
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
  const originBase = String(input.origin || process.env.PUBLIC_APP_ORIGIN || "https://lmps27.vercel.app")
    .trim()
    .replace(/\/+$/, "");

  const appBaseUrl = cleanDomain
    ? `https://${cleanDomain}`
    : isSafeHttpsUrl(originBase)
    ? originBase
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

  // Resolve public HTTPS URL for school logo so GitHub runner can fetch and render launcher icon
  const rawLogo = String(input.logoUrl || profile.logoUrl || "").trim();
  let schoolLogoUrl = "";
  if (rawLogo) {
    if (
      rawLogo.startsWith("data:") ||
      rawLogo.startsWith("/api/") ||
      rawLogo.includes("api.telegram.org/file/bot")
    ) {
      schoolLogoUrl = `${appBaseUrl}/api/school-asset?type=icon&school=${encodeURIComponent(
        schoolCode || schoolId
      )}&size=512`;
    } else if (isSafeHttpsUrl(rawLogo)) {
      schoolLogoUrl = rawLogo;
    }
  }

  const jobId = `apk_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const callbackUrl = isSafeHttpsUrl(originBase)
    ? `${originBase}/api/school-apk/build-webhook`
    : "https://lmps27.vercel.app/api/school-apk/build-webhook";

  await rtdbAdminPut(`apk_build_jobs/${jobId}`, {
    jobId,
    schoolId,
    schoolName,
    schoolCode,
    applicationId,
    appBaseUrl,
    versionCode: nextVersionCode,
    versionName: nextVersionName,
    status: "queued",
    createdAt: new Date().toISOString(),
  });

  const dispatchRes = await githubFetch(
    cfg,
    `/repos/${cfg.repo}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ref: cfg.branch,
        inputs: {
          school_id: schoolId,
          school_name: schoolName,
          school_code: cleanDomain ? "" : schoolCode || schoolId,
          application_id: applicationId,
          app_base_url: appBaseUrl,
          school_logo_url: schoolLogoUrl,
          version_name: nextVersionName,
          version_code: String(nextVersionCode),
          callback_url: callbackUrl,
          job_id: jobId,
          developer_name: resolvedDeveloperName || "",
        },
      }),
    }
  );

  if (!dispatchRes.ok) {
    const errText = await dispatchRes.text().catch(() => "");
    await persistSchoolApkBuildPatch(schoolId, {
      apkBuildStatus: "failed",
      apkBuildError: `GitHub dispatch failed (${dispatchRes.status})`,
      apkBuildUpdatedAt: new Date().toISOString(),
    });
    return {
      status: 502,
      body: {
        ok: false,
        error: `GitHub APK build start nahi ho paya (${dispatchRes.status}): ${errText.slice(0, 180)}`,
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
        cfg.branch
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

  const nowIso = new Date().toISOString();
  await persistSchoolApkBuildPatch(schoolId, {
    androidPackageId: applicationId,
    apkBuildStatus: "building",
    apkBuildError: "",
    apkBuildRunUrl: runUrl,
    ...(runId ? { apkBuildRunId: runId } : {}),
    apkBuildUpdatedAt: nowIso,
  });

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
      message: `${schoolName} ka Native Android APK GitHub cloud par automatic ban raha hai (3–4 min lagenge).`,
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

  const cfg = getGithubBuilderConfig();
  if (!cfg.token || !validateGithubRepoSlug(cfg.repo)) {
    return {
      status: 200,
      body: {
        ok: true,
        status: profile.apkBuildStatus || (profile.websiteConfig?.customApkUrl ? "ready" : "idle"),
        apkUrl: profile.websiteConfig?.customApkUrl || profile.erpAppUrl || "",
        runUrl: profile.apkBuildRunUrl || "",
        error: profile.apkBuildError || "",
      },
    };
  }

  // If we have a runId, check GitHub Actions run status
  const runId = Number(profile.apkBuildRunId || 0);
  if (runId > 0) {
    const runRes = await githubFetch(cfg, `/repos/${cfg.repo}/actions/runs/${runId}`).catch(() => null);
    if (runRes?.ok) {
      const runData = await runRes.json().catch(() => null);
      const ghStatus = String(runData?.status || "").toLowerCase();
      const conclusion = String(runData?.conclusion || "").toLowerCase();

      if (ghStatus === "completed" && conclusion !== "success") {
        const errMsg = `GitHub build ${conclusion || "failed"}`;
        await persistSchoolApkBuildPatch(cleanId, {
          apkBuildStatus: "failed",
          apkBuildError: errMsg,
          apkBuildUpdatedAt: new Date().toISOString(),
        });
        return {
          status: 200,
          body: {
            ok: true,
            status: "failed",
            error: errMsg,
            runUrl: runData?.html_url || profile.apkBuildRunUrl || "",
          },
        };
      }

      if (ghStatus === "completed" && conclusion === "success") {
        // Look up release matching this school if webhook hasn't updated yet
        const releasesRes = await githubFetch(cfg, `/repos/${cfg.repo}/releases?per_page=15`).catch(
          () => null
        );
        if (releasesRes?.ok) {
          const releases = (await releasesRes.json().catch(() => [])) as any[];
          const cleanTagPrefix = `apk-${cleanId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24)}-`;
          const matchedRel = Array.isArray(releases)
            ? releases.find(
                (r) =>
                  String(r?.tag_name || "").startsWith(cleanTagPrefix) ||
                  String(r?.body || "").includes(cleanId)
              )
            : null;
          const apkAsset = Array.isArray(matchedRel?.assets)
            ? matchedRel.assets.find((a: any) => String(a?.name || "").toLowerCase().endsWith(".apk"))
            : null;
          if (apkAsset?.browser_download_url) {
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
                apkUrl,
                fileName,
                runUrl: runData?.html_url || profile.apkBuildRunUrl || "",
              },
            };
          }
        }
      }

      if (ghStatus && ghStatus !== "completed") {
        return {
          status: 200,
          body: {
            ok: true,
            status: "building",
            runUrl: runData?.html_url || profile.apkBuildRunUrl || "",
          },
        };
      }
    }
  }

  return {
    status: 200,
    body: {
      ok: true,
      status: profile.apkBuildStatus || (profile.websiteConfig?.customApkUrl ? "ready" : "idle"),
      apkUrl: profile.websiteConfig?.customApkUrl || profile.erpAppUrl || "",
      runUrl: profile.apkBuildRunUrl || "",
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

  const cfg = getGithubBuilderConfig();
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
      apkBuildUpdatedAt: nowIso,
      websiteConfigPatch: {
        customApkUrl: resolvedApkUrl,
        ...(resolvedFileName ? { customApkFileName: resolvedFileName } : {}),
      },
    });
    if (jobId) {
      void rtdbAdminPut(`apk_build_jobs/${jobId}/status`, "ready");
    }
    return { status: 200, body: { ok: true, status: "ready", apkUrl: resolvedApkUrl } };
  }

  await persistSchoolApkBuildPatch(schoolId, {
    apkBuildStatus: "failed",
    apkBuildError: errorMsg || "APK build failed on GitHub Actions",
    ...(runId ? { apkBuildRunId: runId } : {}),
    apkBuildUpdatedAt: nowIso,
  });
  if (jobId) {
    void rtdbAdminPut(`apk_build_jobs/${jobId}/status`, "failed");
  }
  return { status: 200, body: { ok: true, status: "failed" } };
}
