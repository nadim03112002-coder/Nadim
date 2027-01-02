import jsPDF from "jspdf";
import { renderHtmlToCanvasSafe } from "./safePdfCapture";
import { mountAndPrintA4Sync, scopeCssToContainer } from "./a4PrintHelper";
import { saveJsPdfDocument } from "./universalPdfExport";
import { FORMAT_DISPLAY_LABEL } from "./entranceTestEngine";
import { cleanLogoUrl, getSavedSchoolLogo, isAppLogo } from "./schoolLogoUtils";
import { resolveTelegramUrl } from "../services/telegramStorageService";
import {
  renderPrePrimaryIconSvg,
  type PrePrimaryPaperSet,
  type PrePrimaryQuestion,
} from "../data/entrance/prePrimaryScreening20Sets";
import {
  renderPrePrimaryArtSvg,
  renderPrePrimarySectionCornerArtSvg,
  type PrePrimaryClassPaper,
  type PrePrimaryPaperBlock,
  type PrePrimaryPaperSection,
} from "../data/entrance/prePrimaryClassPapers";
import {
  formatEntranceClassLabel,
  type CbseBoardRulesMode,
  type EntranceClassNumber,
  type EntranceTestPaperSet,
  type EntranceTestQuestion,
  type PaperPrintOrientation,
  type School,
} from "../school-types";

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const TRUST_NAME_PATTERN = /\b(trust|society|foundation|welfare|samiti|charitable|ngo|parishad)\b/i;

export interface ResolvedPaperMasthead {
  logoUrl: string;
  schoolName: string;
  tagline: string;
  address: string;
  contactLine: string;
}

export interface PaperMastheadOverrides {
  schoolNameOverride?: string;
  schoolTaglineOverride?: string;
  schoolAddressOverride?: string;
  schoolContactOverride?: string;
  schoolSubHeaderOverride?: string;
}

function normalizeAddressDisplay(raw: string): string {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return "";
  // Format known all-caps address cleanly with punctuation & state
  if (/^dharaka\s+market[\s,]+affour[\s,]+nagra[\s,]+saran$/i.test(cleaned)) {
    return "Dharaka Market, Affour, Nagra, Saran (Bihar)";
  }
  return cleaned;
}

function normalizePhoneDisplay(raw: string): string {
  return String(raw || "")
    .split(/[,;/]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .join(", ");
}

const NON_WEBSITE_URL_PATTERN = /(mediafire\.com|\.apk\b|drive\.google\.com|dropbox\.com|mega\.nz|localhost|127\.0\.0\.1)/i;

function normalizeWebsiteDisplay(raw?: string, isLifeMaker = false): string {
  const val = String(raw || "").trim();
  if (!val || NON_WEBSITE_URL_PATTERN.test(val)) {
    return isLifeMaker ? "lmps27.vercel.app" : "";
  }
  return val.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

const LOGO_DATA_URI_CACHE = new Map<string, string>();
const LOGO_FAILED_CACHE = new Set<string>();
const LOGO_WARM_INFLIGHT = new Map<string, Promise<string>>();

function resolveCandidateSchoolLogoUrl(school?: Partial<School> | null): string {
  const preferredRaw =
    String(school?.logoUrl || "").trim() ||
    String((school as any)?.websiteConfig?.logoUrl || "").trim();
  const saved = getSavedSchoolLogo(preferredRaw, school?.id);
  const candidate = saved || cleanLogoUrl(preferredRaw);
  if (!candidate || isAppLogo(candidate)) return "";
  const resolved = resolveTelegramUrl(candidate).trim();
  if (!resolved || resolved.startsWith("fbmedia://") || resolved.startsWith("rtdbmedia://")) {
    return "";
  }
  if (
    resolved.startsWith("/") &&
    typeof window !== "undefined" &&
    window.location?.origin
  ) {
    return `${window.location.origin}${resolved}`;
  }
  return resolved;
}

export async function warmPaperLogoDataUri(
  rawUrl?: string,
  schoolId?: string
): Promise<string> {
  const syntheticSchool = { id: schoolId, logoUrl: rawUrl } as Partial<School>;
  const resolved = resolveCandidateSchoolLogoUrl(syntheticSchool) || String(rawUrl || "").trim();
  if (!resolved) return "";
  if (resolved.startsWith("data:image/")) {
    LOGO_DATA_URI_CACHE.set(resolved, resolved);
    return resolved;
  }
  const cached = LOGO_DATA_URI_CACHE.get(resolved);
  if (cached) return cached;
  if (LOGO_FAILED_CACHE.has(resolved)) return "";
  if (typeof window === "undefined" || typeof document === "undefined") return resolved;

  const existingInflight = LOGO_WARM_INFLIGHT.get(resolved);
  if (existingInflight) return existingInflight;

  const task = (async (): Promise<string> => {
    // Attempt 1: fetch blob directly (fast for same-origin /api/telegram/file and CORS-enabled CDNs)
    try {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3800) : null;
      const res = await fetch(resolved, {
        mode: resolved.startsWith(window.location.origin) ? "same-origin" : "cors",
        signal: controller?.signal,
      }).catch(() => null);
      if (timer) clearTimeout(timer);
      if (res && res.ok) {
        const blob = await res.blob();
        if (blob && blob.size > 32 && (!blob.type || blob.type.startsWith("image/"))) {
          const dataUri = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
            reader.onerror = () => resolve("");
            reader.readAsDataURL(blob);
          });
          if (dataUri.startsWith("data:image/")) {
            LOGO_DATA_URI_CACHE.set(resolved, dataUri);
            return dataUri;
          }
        }
      }
    } catch {
      // fall through to Image + canvas attempt
    }

    // Attempt 2: Image element + canvas serialization
    try {
      const dataUri = await new Promise<string>((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        let settled = false;
        const finish = (val: string) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };
        const timeout = setTimeout(() => finish(""), 3500);
        img.onload = () => {
          clearTimeout(timeout);
          try {
            if (!img.naturalWidth || !img.naturalHeight) return finish("");
            const maxDim = 256;
            const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
            const w = Math.max(1, Math.round(img.naturalWidth * scale));
            const h = Math.max(1, Math.round(img.naturalHeight * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            if (!ctx) return finish("");
            ctx.drawImage(img, 0, 0, w, h);
            const urlOut = canvas.toDataURL("image/png");
            finish(urlOut.startsWith("data:image/") ? urlOut : "");
          } catch {
            // Tainted cross-origin image still renders via original URL in browser
            finish("__URL_LOADED_TAINTED__");
          }
        };
        img.onerror = () => {
          clearTimeout(timeout);
          finish("");
        };
        img.src = resolved;
      });

      if (dataUri && dataUri.startsWith("data:image/")) {
        LOGO_DATA_URI_CACHE.set(resolved, dataUri);
        return dataUri;
      }
      if (dataUri === "__URL_LOADED_TAINTED__") {
        LOGO_DATA_URI_CACHE.set(resolved, resolved);
        return resolved;
      }
    } catch {
      // ignore
    }

    LOGO_FAILED_CACHE.add(resolved);
    return "";
  })();

  LOGO_WARM_INFLIGHT.set(resolved, task);
  try {
    return await task;
  } finally {
    LOGO_WARM_INFLIGHT.delete(resolved);
  }
}

export function buildSchoolMonogramCrestSvg(
  schoolName: string,
  sizePx = 76,
  navyTheme = false
): string {
  const words = String(schoolName || "SCHOOL")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(of|and|the|&)$/i.test(w));
  const initials = (
    words.length >= 2
      ? words.slice(0, 4).map((w) => w[0]).join("")
      : String(schoolName || "SC").slice(0, 3)
  ).toUpperCase();
  const stroke = navyTheme ? "#0f294a" : "#0f172a";
  const accent = navyTheme ? "#1e3a8a" : "#334155";
  const fontSize = initials.length >= 4 ? 17 : initials.length === 3 ? 20 : 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 80 80" style="display:block;margin:0 auto;">
    <circle cx="40" cy="40" r="37" fill="#ffffff" stroke="${stroke}" stroke-width="2.4"/>
    <circle cx="40" cy="40" r="31.5" fill="#f8fafc" stroke="${accent}" stroke-width="1" stroke-dasharray="2.5 1.8"/>
    <path d="M22 25 Q40 16 58 25" fill="none" stroke="${stroke}" stroke-width="1.3"/>
    <text x="40" y="47" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${fontSize}" font-weight="900" letter-spacing="0.8" fill="${stroke}">${escapeHtml(initials)}</text>
    <path d="M25 56 Q40 62 55 56" fill="none" stroke="${stroke}" stroke-width="1.4"/>
    <circle cx="40" cy="18" r="2.2" fill="${stroke}"/>
  </svg>`;
}

export function resolveExamPaperMasthead(
  school?: Partial<School> | null,
  overrides?: PaperMastheadOverrides
): ResolvedPaperMasthead {
  const rawSchoolName = String(school?.name || "").trim();
  const isLifeMaker = !rawSchoolName || /life\s*maker/i.test(rawSchoolName);

  const schoolName = (
    overrides?.schoolNameOverride?.trim() ||
    rawSchoolName ||
    "LIFE MAKER PUBLIC SCHOOL"
  ).toUpperCase();

  // Strictly exclude Trust / Society / Welfare names from Question Paper header
  const rawAff = String(school?.affiliation || "").trim();
  const safeAffiliation = rawAff && !TRUST_NAME_PATTERN.test(rawAff) ? rawAff : "";
  const rawTagline = String(school?.tagline || "").trim();
  const safeSchoolTagline = rawTagline && !TRUST_NAME_PATTERN.test(rawTagline) ? rawTagline : "";

  const defaultTagline =
    safeAffiliation || safeSchoolTagline || "(CBSE Pattern English Medium School)";
  const tagline =
    overrides?.schoolTaglineOverride !== undefined
      ? overrides.schoolTaglineOverride.trim()
      : defaultTagline;

  const fallbackAddress = isLifeMaker ? "Dharaka Market, Affour, Nagra, Saran (Bihar)" : "";
  const rawAddress =
    overrides?.schoolAddressOverride !== undefined
      ? overrides.schoolAddressOverride.trim()
      : normalizeAddressDisplay(school?.address || fallbackAddress);

  const fallbackPhone = isLifeMaker ? "9525400122, 9835763641" : "";
  const phoneFormatted = normalizePhoneDisplay(school?.phone || school?.mobile || fallbackPhone);
  // NEVER use school.erpAppUrl (which stores MediaFire APK download link) as the school website!
  const rawWebsite = String((school as any)?.website || (school as any)?.websiteUrl || "").trim();
  const webFormatted = normalizeWebsiteDisplay(rawWebsite, isLifeMaker);
  const defaultContactLine = [
    phoneFormatted ? `Ph: ${phoneFormatted}` : "",
    webFormatted ? `Web: ${webFormatted}` : "",
  ]
    .filter(Boolean)
    .join("  |  ");

  const contactLine =
    overrides?.schoolContactOverride !== undefined
      ? overrides.schoolContactOverride.trim()
      : defaultContactLine;

  const candidateLogo = resolveCandidateSchoolLogoUrl(school);
  let resolvedLogo = "";
  if (candidateLogo) {
    if (candidateLogo.startsWith("data:image/")) {
      resolvedLogo = candidateLogo;
    } else if (LOGO_DATA_URI_CACHE.has(candidateLogo)) {
      resolvedLogo = LOGO_DATA_URI_CACHE.get(candidateLogo) || "";
    } else if (!LOGO_FAILED_CACHE.has(candidateLogo)) {
      resolvedLogo = candidateLogo;
      if (typeof window !== "undefined") {
        void warmPaperLogoDataUri(candidateLogo, school?.id);
      }
    }
  }

  return {
    logoUrl: resolvedLogo,
    schoolName,
    tagline,
    address: rawAddress,
    contactLine,
  };
}

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

const SHARED_PDF_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    background: #ffffff;
    color: #0f172a;
    width: 794px;
  }
  .exam-sheet {
    width: 794px;
    min-height: 1120px;
    padding: 14px 18px 12px 18px;
    background: #ffffff;
    color: #0f172a;
    position: relative;
  }
  .page-header {
    border: 1.5px solid #0f172a;
    border-radius: 6px;
    padding: 8px 12px;
    margin-bottom: 8px;
    background: #ffffff;
  }
  .std-masthead-tbl {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  .std-logo {
    width: 68px;
    height: 68px;
    object-fit: contain;
    display: block;
    filter: grayscale(100%) contrast(1.25) brightness(0.96);
  }
  .school-title {
    font-size: 20px;
    font-weight: 900;
    letter-spacing: 0.55px;
    color: #0f172a;
    text-align: center;
    text-transform: uppercase;
    line-height: 1.18;
  }
  .school-tagline {
    font-size: 10.5px;
    font-weight: 700;
    font-style: italic;
    color: #1e293b;
    text-align: center;
    margin-top: 2px;
    line-height: 1.25;
  }
  .school-sub {
    font-size: 9.8px;
    font-weight: 600;
    color: #334155;
    text-align: center;
    margin-top: 2px;
    line-height: 1.28;
  }
  .school-contact {
    font-size: 9.5px;
    font-weight: 700;
    color: #0f172a;
    text-align: center;
    margin-top: 2px;
    line-height: 1.28;
  }
  .meta-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 7px;
    padding-top: 6px;
    border-top: 1px dashed #94a3b8;
    font-size: 10.5px;
    font-weight: 700;
    color: #0f172a;
  }
  .student-strip {
    display: flex;
    gap: 12px;
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px solid #cbd5e1;
    font-size: 10.5px;
    color: #1e293b;
  }
  .student-field { flex: 1; border-bottom: 1.2px dotted #64748b; padding-bottom: 4px; }
  .cont-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border: 1.2px solid #0f172a;
    border-radius: 5px;
    background: #f8fafc;
    padding: 5px 10px;
    margin-bottom: 8px;
    font-size: 9.5px;
    font-weight: 700;
    color: #0f172a;
  }
  .cont-school {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.25px;
  }
  .columns-wrap {
    display: table;
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
  }
  .exam-col {
    display: table-cell;
    width: 50%;
    vertical-align: top;
  }
  .exam-col-left {
    padding-right: 10px;
    border-right: 1px solid #cbd5e1;
  }
  .exam-col-right {
    padding-left: 10px;
  }
  .side-label {
    font-size: 8px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #475569;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 2px;
    margin-bottom: 4px;
  }
  .q-card {
    border-bottom: 1px dashed #e2e8f0;
    padding: 3px 2px 5px 2px;
    margin-bottom: 4px;
    background: #ffffff;
  }
  .q-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 2px;
    font-size: 8px;
    font-weight: 700;
    color: #475569;
  }
  .q-num {
    font-size: 9.5px;
    font-weight: 800;
    color: #0f172a;
  }
  .q-tag {
    background: #f1f5f9;
    color: #334155;
    padding: 1px 4px;
    border-radius: 3px;
    border: 1px solid #cbd5e1;
    font-size: 7.5px;
  }
  .q-passage {
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 4px;
    padding: 4px 6px;
    font-size: 8.5px;
    line-height: 1.3;
    color: #334155;
    margin-bottom: 3px;
  }
  .q-text {
    font-size: 9.5px;
    font-weight: 700;
    line-height: 1.3;
    color: #0f172a;
    margin-bottom: 3px;
  }
  .opt-grid {
    width: 100%;
    font-size: 0;
  }
  .opt-grid .opt-item {
    display: inline-block;
    vertical-align: top;
    width: 48.8%;
    margin-right: 2.2%;
    margin-bottom: 2px;
  }
  .opt-grid .opt-item:nth-child(2n) {
    margin-right: 0;
  }
  .opt-grid-single {
    width: 100%;
  }
  .opt-grid-single .opt-item {
    display: block;
    width: 100%;
    margin-bottom: 2px;
  }
  .opt-item {
    font-size: 8.6px;
    line-height: 1.25;
    color: #1e293b;
    padding: 2px 4px;
    border-radius: 3px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
  }
  .opt-letter {
    font-weight: 800;
    color: #0f172a;
    margin-right: 3px;
  }
  .key-banner {
    background: #0f172a;
    color: #ffffff;
    border-radius: 6px;
    padding: 9px 14px;
    margin-bottom: 9px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .key-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9px;
  }
  .key-table th {
    background: #f1f5f9;
    color: #0f172a;
    font-weight: 800;
    text-align: left;
    padding: 4px 6px;
    border: 1px solid #cbd5e1;
  }
  .key-table td {
    padding: 3.5px 6px;
    border: 1px solid #e2e8f0;
    vertical-align: top;
    line-height: 1.28;
    color: #1e293b;
  }
  .key-badge {
    display: inline-block;
    background: #dcfce7;
    color: #166534;
    border: 1px solid #86efac;
    border-radius: 3px;
    padding: 0.5px 5px;
    font-weight: 800;
    font-size: 9px;
  }
  .footer-note {
    margin-top: 8px;
    padding-top: 5px;
    border-top: 1px solid #cbd5e1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 8.5px;
    font-weight: 600;
    color: #475569;
  }
`;

function renderQuestionHtml(q: EntranceTestQuestion, index: number): string {
  const maxOptLen = Math.max(...q.options.map((o) => String(o || "").length));
  const useSingleColOpts = maxOptLen > 30;
  return `
    <div class="q-card">
      <div class="q-top">
        <span class="q-num">Q.${index + 1} <span style="font-weight:600;font-size:8px;color:#475569;">(${escapeHtml(q.subject)})</span></span>
        <span class="q-tag">${escapeHtml(FORMAT_DISPLAY_LABEL[q.format] || q.format)} · 1M</span>
      </div>
      ${
        q.passage
          ? `<div class="q-passage"><strong>Passage:</strong> ${escapeHtml(q.passage)}</div>`
          : ""
      }
      <div class="q-text">${escapeHtml(q.question)}</div>
      <div class="${useSingleColOpts ? "opt-grid-single" : "opt-grid"}">
        ${q.options
          .map(
            (opt, oi) =>
              `<div class="opt-item"><span class="opt-letter">(${OPTION_LETTERS[oi]})</span>${escapeHtml(
                opt
              )}</div>`
          )
          .join("")}
      </div>
    </div>
  `;
}

function estimateQuestionWeight(q: EntranceTestQuestion): number {
  const maxOptLen = Math.max(...q.options.map((o) => String(o || "").length));
  let w = 1.0;
  if (q.passage) w += Math.ceil(q.passage.length / 85) * 0.42 + 0.25;
  if (q.question.length > 85) w += 0.32;
  if (q.question.length > 165) w += 0.35;
  if (maxOptLen > 32) w += 0.4;
  return w;
}

function paginateQuestionsForA4(questions: EntranceTestQuestion[]): EntranceTestQuestion[][] {
  // Pack ~95% of each 2-column A4 page instead of stopping early at hardcoded counts
  const pages: EntranceTestQuestion[][] = [];
  let current: EntranceTestQuestion[] = [];
  let weight = 0;

  questions.forEach((q, idx) => {
    const isFirstPage = pages.length === 0;
    const maxWeight = isFirstPage ? 33.5 : 39.5;
    const itemWeight = estimateQuestionWeight(q);

    if (current.length > 0 && weight + itemWeight > maxWeight) {
      pages.push(current);
      current = [];
      weight = 0;
    }
    current.push(q);
    weight += itemWeight;
    if (idx === questions.length - 1 && current.length > 0) {
      pages.push(current);
    }
  });

  return pages;
}

function chunkAnswerRows<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

export interface StandardEntrancePaperExportParams {
  school?: Partial<School> | null;
  paper: EntranceTestPaperSet;
  mode: "full" | "questions_only";
  studentName?: string;
  sessionLabel?: string;
  scoreSummary?: {
    score: number;
    total: number;
    percentage: number;
    badge: string;
    headline: string;
    isDirectEligible: boolean;
  };
}

function buildEntrancePaperPagesHtml(params: StandardEntrancePaperExportParams): {
  pagesHtml: string[];
  docTitle: string;
} {
  const { school, paper, mode, studentName, sessionLabel, scoreSummary } = params;
  const masthead = resolveExamPaperMasthead(school);
  const schoolName = masthead.schoolName;
  const stdLogoHtml = masthead.logoUrl
    ? `<img src="${escapeHtml(masthead.logoUrl)}" alt="" class="std-logo" />`
    : buildSchoolMonogramCrestSvg(masthead.schoolName, 68, false);

  const questionPages = paginateQuestionsForA4(paper.questions);
  const totalPart1Pages = questionPages.length;
  const pagesHtml: string[] = [];

  let runningIndex = 0;
  for (let pIdx = 0; pIdx < questionPages.length; pIdx++) {
    const chunk = questionPages[pIdx];
    const startNumber = runningIndex + 1;
    const endNumber = runningIndex + chunk.length;
    const leftCount = Math.ceil(chunk.length / 2);
    const leftItems = chunk.slice(0, leftCount);
    const rightItems = chunk.slice(leftCount);

    const scoreBannerHtml = scoreSummary
      ? `
          <div style="margin-top:6px;padding:5px 8px;border-radius:4px;border:1px solid ${
            scoreSummary.isDirectEligible ? "#16a34a" : "#d97706"
          };background:${
            scoreSummary.isDirectEligible ? "#f0fdf4" : "#fffbeb"
          };display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:8.5px;">
            <div>
              <strong style="color:${
                scoreSummary.isDirectEligible ? "#166534" : "#92400e"
              };">${escapeHtml(scoreSummary.badge)}</strong>
              <span style="color:#1e293b;margin-left:6px;">${escapeHtml(scoreSummary.headline)}</span>
            </div>
            <div style="font-weight:800;color:#0f172a;white-space:nowrap;">
              Score: ${scoreSummary.score}/${scoreSummary.total} (${scoreSummary.percentage}%)
            </div>
          </div>
        `
      : "";

    const headerHtml =
      pIdx === 0
        ? `
        <div class="page-header">
          <table class="std-masthead-tbl">
            <tr>
              <td style="width:78px;vertical-align:middle;text-align:left;">${stdLogoHtml}</td>
              <td style="vertical-align:middle;text-align:center;">
                <div class="school-title">${escapeHtml(masthead.schoolName)}</div>
                ${masthead.tagline ? `<div class="school-tagline">${escapeHtml(masthead.tagline)}</div>` : ""}
                ${masthead.address ? `<div class="school-sub">${escapeHtml(masthead.address)}</div>` : ""}
                ${masthead.contactLine ? `<div class="school-contact">${escapeHtml(masthead.contactLine)}</div>` : ""}
              </td>
              <td style="width:78px;vertical-align:middle;text-align:right;"></td>
            </tr>
          </table>
          <div class="meta-bar">
            <span>ENTRANCE &amp; SCHOLARSHIP EXAM · ${escapeHtml(paper.classLabel.toUpperCase())}${sessionLabel ? ` · SESSION ${escapeHtml(sessionLabel)}` : ""}</span>
            <span>Code: ${escapeHtml(paper.setId)} · Page 1/${totalPart1Pages}</span>
            <span>Time: ${paper.durationMinutes} Min · Qs: ${paper.totalQuestions} · Marks: ${paper.maxMarks}</span>
          </div>
          <div class="student-strip">
            <div class="student-field"><strong>Student Name:</strong> ${escapeHtml(studentName || "")}</div>
            <div class="student-field"><strong>Mobile / Roll No:</strong> </div>
            <div class="student-field"><strong>Date:</strong> </div>
          </div>
          ${scoreBannerHtml}
        </div>
      `
        : `
        <div class="cont-bar">
          <span class="cont-school">${escapeHtml(schoolName)}</span>
          <span>${escapeHtml(paper.classLabel)} Entrance Test · ${escapeHtml(paper.setId)} (Q.${startNumber}–Q.${endNumber})</span>
          <span>Page ${pIdx + 1} of ${totalPart1Pages}</span>
        </div>
      `;

    const leftHtml = leftItems
      .map((q) => {
        const html = renderQuestionHtml(q, runningIndex);
        runningIndex += 1;
        return html;
      })
      .join("");

    const rightHtml = rightItems
      .map((q) => {
        const html = renderQuestionHtml(q, runningIndex);
        runningIndex += 1;
        return html;
      })
      .join("");

    pagesHtml.push(`
      <div class="exam-sheet">
        ${headerHtml}
        <div class="columns-wrap">
          <div class="exam-col exam-col-left">
            <div class="side-label">Side 1 · Q.${startNumber} – Q.${startNumber + leftItems.length - 1}</div>
            ${leftHtml}
          </div>
          <div class="exam-col exam-col-right">
            ${
              rightItems.length > 0
                ? `<div class="side-label">Side 2 · Q.${startNumber + leftItems.length} – Q.${endNumber}</div>${rightHtml}`
                : ""
            }
          </div>
        </div>
        <div class="footer-note">
          <span><strong>${escapeHtml(schoolName)}</strong> · ${escapeHtml(paper.classLabel)} (${escapeHtml(paper.setId)})</span>
          <span>All Qs carry 1 mark · No negative marking · Page ${pIdx + 1}/${totalPart1Pages}</span>
        </div>
      </div>
    `);
  }

  if (mode === "full") {
    const keyedItems = paper.questions.map((q, idx) => ({ q, qNo: idx + 1 }));
    const keyChunks = chunkAnswerRows(keyedItems, 28);

    for (let kIdx = 0; kIdx < keyChunks.length; kIdx++) {
      const rows = keyChunks[kIdx];
      pagesHtml.push(`
        <div class="exam-sheet">
          <div class="key-banner">
            <div>
              <div style="font-size:13px;font-weight:800;letter-spacing:0.3px;text-transform:uppercase;color:#fde68a;">${escapeHtml(schoolName)}</div>
              <div style="font-size:11.5px;font-weight:800;margin-top:2px;">PART 2: OFFICIAL ANSWER KEY &amp; SOLUTIONS · ${escapeHtml(paper.classLabel)} (${escapeHtml(paper.setId)})</div>
            </div>
            <div style="text-align:right;font-size:9.5px;color:#e2e8f0;font-weight:700;">
              Sheet ${kIdx + 1} / ${keyChunks.length}<br/>Total Qs: ${paper.totalQuestions} · ${paper.durationMinutes} Min
            </div>
          </div>

          <table class="key-table">
            <thead>
              <tr>
                <th style="width:38px;">Q.No</th>
                <th style="width:82px;">Subject</th>
                <th style="width:42px;">Ans</th>
                <th style="width:150px;">Correct Option</th>
                <th>Brief Explanation / Solution</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(({ q, qNo }) => {
                  const letter = OPTION_LETTERS[q.correctIndex] || "A";
                  const optText = q.options[q.correctIndex] || "";
                  return `
                    <tr>
                      <td style="font-weight:800;text-align:center;">Q.${qNo}</td>
                      <td style="font-weight:600;color:#334155;">${escapeHtml(q.subject)}</td>
                      <td style="text-align:center;"><span class="key-badge">${letter}</span></td>
                      <td style="font-weight:700;color:#0f172a;">${escapeHtml(optText)}</td>
                      <td>${escapeHtml(q.explanation)}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>

          <div class="footer-note">
            <span><strong>${escapeHtml(schoolName)}</strong> · Official Answer Key</span>
            <span>${escapeHtml(paper.classLabel)} (${escapeHtml(paper.setId)}) · Sheet ${kIdx + 1}/${keyChunks.length}</span>
          </div>
        </div>
      `);
    }
  }

  const safeCode = (school?.code || schoolName || "SCHOOL")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 18);
  const suffix = mode === "full" ? "Question_And_AnswerKey" : "QuestionPaper";
  const clsSlug = formatEntranceClassLabel(paper.classLevel).replace(/\s+/g, "");
  const docTitle = `${safeCode}_${clsSlug}_${paper.setId}_${suffix}`;

  return { pagesHtml, docTitle };
}

export function buildStandardPaperHtmlBundle(
  params: StandardEntrancePaperExportParams
): { pagesHtml: string[]; fullCss: string; docTitle: string } {
  const { pagesHtml, docTitle } = buildEntrancePaperPagesHtml(params);
  return { pagesHtml, fullCss: SHARED_PDF_CSS, docTitle };
}

export function printEntrancePaperA4(
  params: StandardEntrancePaperExportParams
): { invoked: boolean; insideIframe: boolean } {
  const { pagesHtml, docTitle } = buildEntrancePaperPagesHtml(params);
  return mountAndPrintA4Sync(pagesHtml, SHARED_PDF_CSS, docTitle);
}

export async function downloadEntrancePaperPdf(
  params: StandardEntrancePaperExportParams
): Promise<void> {
  const { pagesHtml, docTitle } = buildEntrancePaperPagesHtml(params);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < pagesHtml.length; i++) {
    if (i > 0) pdf.addPage();
    const canvas = await renderHtmlToCanvasSafe(pagesHtml[i], SHARED_PDF_CSS, {
      widthPx: 794,
      heightPx: 1122,
      scale: 2,
      backgroundColor: "#ffffff",
    });
    const imgData = canvas.toDataURL("image/jpeg", 0.94);
    const ratio = canvas.height / Math.max(1, canvas.width);
    const rawHeightMm = pageWidthMm * ratio;
    const fitScale = rawHeightMm > pageHeightMm ? pageHeightMm / rawHeightMm : 1;
    const drawW = pageWidthMm * fitScale;
    const drawH = rawHeightMm * fitScale;
    const offsetX = (pageWidthMm - drawW) / 2;
    const offsetY = (pageHeightMm - drawH) / 2;
    pdf.addImage(imgData, "JPEG", offsetX, offsetY, drawW, drawH);
  }

  saveJsPdfDocument(pdf, docTitle);
}

// ═════════════════════════════════════════════════════════════════════════════
// AUTHENTIC SCHOOL QUESTION PAPER ENGINE (ENTRANCE / PA 1-4 / HALF YEARLY / FINAL)
// - Class 1–3: 2-Page Question-cum-Answer Booklet with ruled writing space inside
// - Class 4–10: Max 10 Objective + Subjective Board-Style 2-Page Paper
// - Page 3+: Ink-friendly Examiner Marking Scheme & Combined Answer Key
// ═════════════════════════════════════════════════════════════════════════════

export type PaperPrintTheme = "classic_bw" | "heritage_navy";
export type SubjectiveWritingSpaceMode = "none" | "lines" | "box";

export const MIN_PAPER_FONT_PX = 5.5;
export const MAX_PAPER_FONT_PX = 30;

export function computeHeaderScaleForFontPx(fontSizePx: number): number {
  const fs = Math.min(MAX_PAPER_FONT_PX, Math.max(MIN_PAPER_FONT_PX, Number(fontSizePx || 10)));
  if (fs <= 10) return Math.max(0.84, Number((fs / 10).toFixed(3)));
  return Number(Math.min(1.78, 1 + (fs - 10) * 0.039).toFixed(3));
}

export function resolveSubjectiveWritingSpaceMode(
  showWritingLines?: boolean,
  writingSpaceMode?: SubjectiveWritingSpaceMode
): SubjectiveWritingSpaceMode {
  if (writingSpaceMode === "none" || writingSpaceMode === "lines" || writingSpaceMode === "box") {
    return writingSpaceMode;
  }
  return showWritingLines ? "lines" : "none";
}

export interface CustomPaperBuildInput {
  school: School;
  classLevel: EntranceClassNumber;
  paperTitle: string;
  examName?: string;
  sessionLabel?: string;
  subjectLabel?: string;
  schoolNameOverride?: string;
  schoolTaglineOverride?: string;
  schoolAddressOverride?: string;
  schoolContactOverride?: string;
  schoolSubHeaderOverride?: string;
  logoPosition?: "left" | "center";
  fullMarksOverride?: number | null;
  examDate?: string;
  paperCode?: string;
  generalInstructions?: string[];
  cbseRulesMode?: CbseBoardRulesMode;
  customBoardRulesHi?: string[];
  customBoardRulesEn?: string[];
  printOrientation?: PaperPrintOrientation;
  showStudentStrip?: boolean;
  paperTheme?: PaperPrintTheme;
  durationMinutes: number;
  objectiveQuestions: EntranceTestQuestion[];
  subjectiveQuestions: EntranceTestQuestion[];
  fontSizePx: number; // e.g., 5.5 to 30.0
  twoColObjective?: boolean;
  forceSingleColObjective?: boolean;
  twoColSubjective?: boolean;
  showWritingLines?: boolean;
  writingSpaceMode?: SubjectiveWritingSpaceMode;
  answerKeyStyle?: "detailed" | "compact_grid";
  manualPageOverrides?: Record<string, number>;
  mode?: "full" | "questions_only";
}

export interface BookletSpreadSide {
  sheetNumber: number; // Physical A4 sheet # (1, 2, 3...)
  side: "FRONT" | "BACK";
  leftPageNo: number; // 1-indexed page number placed on Left half
  rightPageNo: number; // 1-indexed page number placed on Right half
}

export type LandscapeImpositionMode = "two_up_copy" | "booklet_fold";

export interface BookletSpreadPlan {
  mode: LandscapeImpositionMode;
  paddedPageCount: number;
  physicalA4Sheets: number;
  sides: BookletSpreadSide[];
}

/**
 * Smart Landscape 2-Up / Booklet Imposition:
 * - 1-Page Paper ("two_up_copy" — 2 Copies from 1 A4 Sheet, Cut down center):
 *     Side 1 (Front): Left = Page 1 | Right = Page 1
 * - 2-Page Paper ("two_up_copy" — 2 Complete Papers from 1 A4 Sheet Front+Back, Cut down center):
 *     Side 1 (Front): Left = Page 1 (Pg-4 slot) | Right = Page 1 (Pg-1 slot)  [SAME]
 *     Side 2 (Back):  Left = Page 2 (Pg-2 slot) | Right = Page 2 (Pg-3 slot)  [SAME]
 * - 3–4+ Page Paper ("booklet_fold" — Saddle-Stitch Folded Booklet):
 *     4 Pages (1 A4 sheet): Front [Left: P4 (or Rough Work if 3P) | Right: P1], Back [Left: P2 | Right: P3]
 *     8 Pages (2 A4 sheets): Sheet 1 [8|1], [2|7]; Sheet 2 [6|3], [4|5], etc.
 */
export function computeBookletSpreadPlan(totalPages: number): BookletSpreadPlan {
  const safePages = Math.max(1, Math.round(totalPages || 1));

  if (safePages === 1) {
    return {
      mode: "two_up_copy",
      paddedPageCount: 1,
      physicalA4Sheets: 1,
      sides: [
        {
          sheetNumber: 1,
          side: "FRONT",
          leftPageNo: 1,
          rightPageNo: 1,
        },
      ],
    };
  }

  if (safePages === 2) {
    return {
      mode: "two_up_copy",
      paddedPageCount: 2,
      physicalA4Sheets: 1,
      sides: [
        {
          sheetNumber: 1,
          side: "FRONT",
          leftPageNo: 1,
          rightPageNo: 1,
        },
        {
          sheetNumber: 1,
          side: "BACK",
          leftPageNo: 2,
          rightPageNo: 2,
        },
      ],
    };
  }

  const paddedPageCount = Math.max(4, Math.ceil(safePages / 4) * 4);
  const physicalA4Sheets = paddedPageCount / 4;
  const sides: BookletSpreadSide[] = [];

  for (let s = 0; s < physicalA4Sheets; s++) {
    // Front side of physical sheet (s + 1): Left = N - 2s, Right = 2s + 1
    sides.push({
      sheetNumber: s + 1,
      side: "FRONT",
      leftPageNo: paddedPageCount - 2 * s,
      rightPageNo: 2 * s + 1,
    });
    // Back side of physical sheet (s + 1): Left = 2s + 2, Right = N - 2s - 1
    sides.push({
      sheetNumber: s + 1,
      side: "BACK",
      leftPageNo: 2 * s + 2,
      rightPageNo: paddedPageCount - 2 * s - 1,
    });
  }

  return { mode: "booklet_fold", paddedPageCount, physicalA4Sheets, sides };
}

function buildRoughWorkBookletPageHtml(params: {
  schoolName: string;
  examName: string;
  sessionLabel: string;
  classLabel: string;
  pageNo: number;
  totalBookletPages: number;
}): string {
  const { schoolName, examName, sessionLabel, classLabel, pageNo, totalBookletPages } = params;
  return `
    <div class="exam-sheet qp-sheet">
      <table class="qp-tbl qp-page-frame-tbl">
        <tr>
          <td class="qp-frame-top-cell">
            <table class="qp-tbl qp-cont-header-tbl">
              <tr>
                <td style="width:32%;text-align:left;" class="qp-cont-school">${escapeHtml(schoolName)}</td>
                <td style="width:48%;text-align:center;">${escapeHtml(examName)} (${escapeHtml(sessionLabel)}) &middot; ${escapeHtml(classLabel)}</td>
                <td style="width:20%;text-align:right;">Page ${pageNo} of ${totalBookletPages}</td>
              </tr>
            </table>
            <div class="qp-rough-wrap">
              <div class="qp-rough-title">SPACE FOR ROUGH WORK / रफ़ कार्य के लिए स्थान</div>
              <div class="qp-rough-sub">Students may use this space for rough calculations. Do not tear this sheet.</div>
              <div class="qp-rough-box"></div>
            </div>
          </td>
        </tr>
        <tr>
          <td class="qp-frame-foot-cell">
            <table class="qp-tbl qp-footer-tbl">
              <tr>
                <td style="text-align:left;"><strong>${escapeHtml(schoolName)}</strong> &middot; ${escapeHtml(classLabel)} (${escapeHtml(examName)})</td>
                <td style="text-align:right;">Rough Work &nbsp;|&nbsp; Page ${pageNo} of ${totalBookletPages}</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

function imposeLandscapeBookletSheets(params: {
  logicalPagesHtml: string[];
  schoolName: string;
  examName: string;
  sessionLabel: string;
  classLabel: string;
}): string[] {
  const { logicalPagesHtml, schoolName, examName, sessionLabel, classLabel } = params;
  const plan = computeBookletSpreadPlan(logicalPagesHtml.length);

  const getSlotHtml = (pageNo: number): string => {
    const idx = pageNo - 1;
    if (idx >= 0 && idx < logicalPagesHtml.length) {
      return logicalPagesHtml[idx];
    }
    return buildRoughWorkBookletPageHtml({
      schoolName,
      examName,
      sessionLabel,
      classLabel,
      pageNo,
      totalBookletPages: plan.paddedPageCount,
    });
  };

  return plan.sides.map((spread) => {
    const leftHtml = getSlotHtml(spread.leftPageNo);
    const rightHtml = getSlotHtml(spread.rightPageNo);
    const isCutCopy = plan.mode === "two_up_copy";
    return `
      <div class="booklet-sheet">
        <table class="booklet-spread-tbl">
          <tr>
            <td class="booklet-half-cell">
              <div class="booklet-slot">
                <div class="booklet-slot-scaler">${leftHtml}</div>
              </div>
            </td>
            <td class="booklet-fold-gutter">
              <div class="booklet-fold-line${isCutCopy ? " booklet-cut-line" : ""}"></div>
              ${isCutCopy ? `<div class="booklet-cut-mark">&#9986;</div>` : ""}
            </td>
            <td class="booklet-half-cell">
              <div class="booklet-slot">
                <div class="booklet-slot-scaler">${rightHtml}</div>
              </div>
            </td>
          </tr>
        </table>
      </div>
    `;
  });
}

export interface ResolvedCbseBoardRules {
  layout: "none" | "single" | "bilingual";
  hi: string[];
  en: string[];
}

const DEVANAGARI_CHAR_RE = /[\u0900-\u097F]/g;
const DEVANAGARI_TEST_RE = /[\u0900-\u097F]/;

function isPredominantlyHindiPaper(
  objectiveQuestions: EntranceTestQuestion[],
  subjectiveQuestions: EntranceTestQuestion[],
  subjectLabel?: string
): boolean {
  const sampleText = [
    subjectLabel || "",
    ...objectiveQuestions.slice(0, 8).map((q) => q.question || ""),
    ...subjectiveQuestions.slice(0, 8).map((q) => q.question || ""),
  ].join(" ");
  const devMatches = sampleText.match(DEVANAGARI_CHAR_RE);
  return Boolean(devMatches && devMatches.length >= 12);
}

function hydrateDynamicCountsInRule(
  rule: string,
  totalPages: number,
  totalQuestions: number
): string {
  let out = sanitizePaperText(rule);
  if (!out) return "";
  out = out
    .replace(/\{\s*(?:total_?pages|pages|printed_?pages)\s*\}/gi, String(totalPages))
    .replace(/\{\s*(?:total_?questions|questions|question_?count)\s*\}/gi, String(totalQuestions));
  if (totalPages > 0) {
    out = out
      .replace(/(मुद्रित\s*पृष्ठ\s*)\d+(\s*हैं)/gi, `$1${totalPages}$2`)
      .replace(/(contains\s+)\d+(\s+printed\s+pages?)/gi, `$1${totalPages}$2`);
  }
  if (totalQuestions > 0) {
    out = out
      .replace(/(इस\s*प्रश्न[- ]?पत्र\s*में\s*)\d+(\s*प्रश्न\s*हैं)/gi, `$1${totalQuestions}$2`)
      .replace(/(contains\s+)\d+(\s+questions?)/gi, `$1${totalQuestions}$2`);
  }
  return out;
}

export function buildDefaultCbseBoardRulesHi(params: {
  totalPages: number;
  totalQuestions: number;
  durationMinutes?: number;
}): string[] {
  const pages = Math.max(1, Math.round(params.totalPages || 1));
  const qs = Math.max(1, Math.round(params.totalQuestions || 1));
  const rules = [
    `कृपया जाँच कर लें कि इस प्रश्न-पत्र में मुद्रित पृष्ठ ${pages} हैं।`,
    `प्रश्न-पत्र में दाहिने हाथ की ओर दिए गए कोड नम्बर को छात्र उत्तर-पुस्तिका के मुख पृष्ठ पर लिखें।`,
    `कृपया जाँच कर लें कि इस प्रश्न-पत्र में ${qs} प्रश्न हैं।`,
    `कृपया प्रश्न का उत्तर लिखना शुरू करने से पहले, प्रश्न का क्रमांक अवश्य लिखें।`,
  ];
  if (Number(params.durationMinutes ?? 180) >= 90) {
    rules.push(
      `इस प्रश्न-पत्र को पढ़ने के लिए 15 मिनट का समय दिया गया है। प्रश्न-पत्र का वितरण पूर्वाह्न में 10.15 बजे किया जाएगा। 10.15 बजे से 10.30 बजे तक छात्र केवल प्रश्न-पत्र को पढ़ेंगे और इस अवधि के दौरान वे उत्तर-पुस्तिका पर कोई उत्तर नहीं लिखेंगे।`
    );
  }
  return rules;
}

export function buildDefaultCbseBoardRulesEn(params: {
  totalPages: number;
  totalQuestions: number;
  durationMinutes?: number;
}): string[] {
  const pages = Math.max(1, Math.round(params.totalPages || 1));
  const qs = Math.max(1, Math.round(params.totalQuestions || 1));
  const rules = [
    `Please check that this question paper contains ${pages} printed ${pages === 1 ? "page" : "pages"}.`,
    `Code number given on the right hand side of the question paper should be written on the title page of the answer-book by the candidate.`,
    `Please check that this question paper contains ${qs} ${qs === 1 ? "question" : "questions"}.`,
    `Please write down the Serial Number of the question before attempting it.`,
  ];
  if (Number(params.durationMinutes ?? 180) >= 90) {
    rules.push(
      `15 minute time has been allotted to read this question paper. The question paper will be distributed at 10.15 a.m. From 10.15 a.m. to 10.30 a.m., the students will read the question paper only and will not write any answer on the answer-book during this period.`
    );
  }
  return rules;
}

export function resolveCbseBoardRules(params: {
  classLevel?: EntranceClassNumber;
  cbseRulesMode?: CbseBoardRulesMode;
  customBoardRulesHi?: string[];
  customBoardRulesEn?: string[];
  objectiveQuestions: EntranceTestQuestion[];
  subjectiveQuestions: EntranceTestQuestion[];
  subjectLabel?: string;
  totalPages: number;
  totalQuestions: number;
  durationMinutes?: number;
}): ResolvedCbseBoardRules {
  const mode: CbseBoardRulesMode = params.cbseRulesMode || "auto";
  if (mode === "none") {
    return { layout: "none", hi: [], en: [] };
  }

  const cleanHiCustom = (params.customBoardRulesHi || [])
    .map((r) => hydrateDynamicCountsInRule(r, params.totalPages, params.totalQuestions))
    .filter(Boolean);
  const cleanEnCustom = (params.customBoardRulesEn || [])
    .map((r) => hydrateDynamicCountsInRule(r, params.totalPages, params.totalQuestions))
    .filter(Boolean);

  const defaultHi = () =>
    buildDefaultCbseBoardRulesHi({
      totalPages: params.totalPages,
      totalQuestions: params.totalQuestions,
      durationMinutes: params.durationMinutes,
    });
  const defaultEn = () =>
    buildDefaultCbseBoardRulesEn({
      totalPages: params.totalPages,
      totalQuestions: params.totalQuestions,
      durationMinutes: params.durationMinutes,
    });

  if (mode === "bilingual") {
    return {
      layout: "bilingual",
      hi: cleanHiCustom.length > 0 ? cleanHiCustom : defaultHi(),
      en: cleanEnCustom.length > 0 ? cleanEnCustom : defaultEn(),
    };
  }
  if (mode === "hi") {
    return {
      layout: "single",
      hi: cleanHiCustom.length > 0 ? cleanHiCustom : defaultHi(),
      en: [],
    };
  }
  if (mode === "en") {
    return {
      layout: "single",
      hi: [],
      en: cleanEnCustom.length > 0 ? cleanEnCustom : defaultEn(),
    };
  }

  // mode === "auto"
  if (cleanHiCustom.length > 0 && cleanEnCustom.length > 0) {
    return { layout: "bilingual", hi: cleanHiCustom, en: cleanEnCustom };
  }
  if (cleanHiCustom.length > 0) {
    return { layout: "single", hi: cleanHiCustom, en: [] };
  }
  if (cleanEnCustom.length > 0) {
    return { layout: "single", hi: [], en: cleanEnCustom };
  }

  // Nursery / LKG / UKG do not need Board Answer-Book rules by default unless explicitly requested
  if (params.classLevel !== undefined && params.classLevel <= 0) {
    return { layout: "none", hi: [], en: [] };
  }

  const hindiPaper = isPredominantlyHindiPaper(
    params.objectiveQuestions,
    params.subjectiveQuestions,
    params.subjectLabel
  );
  if (hindiPaper) {
    return { layout: "single", hi: defaultHi(), en: [] };
  }
  return { layout: "single", hi: [], en: defaultEn() };
}

function estimateCbseRulesBoxPx(resolved: ResolvedCbseBoardRules, fontSizePx = 10): number {
  if (resolved.layout === "none") return 0;
  const hScale = computeHeaderScaleForFontPx(fontSizePx);
  const lineHeightPx = 12.2 * hScale;
  const calcColHeight = (rules: string[], charsPerLine: number) =>
    rules.reduce((sum, r) => {
      const devCount = (r.match(DEVANAGARI_CHAR_RE) || []).length;
      const effLen = r.length + Math.round(devCount * 0.14);
      const lines = Math.max(1, Math.ceil((effLen + 4) / Math.max(18, charsPerLine / hScale)));
      return sum + lines * lineHeightPx + 2.0 * hScale;
    }, 0);

  if (resolved.layout === "bilingual") {
    const hiH = calcColHeight(resolved.hi, 46);
    const enH = calcColHeight(resolved.en, 50);
    return Math.ceil(Math.max(hiH, enH) + 20 * hScale);
  }
  const list = resolved.hi.length > 0 ? resolved.hi : resolved.en;
  const charsPerLine = resolved.hi.length > 0 ? 88 : 98;
  return Math.ceil(calcColHeight(list, charsPerLine) + 18 * hScale);
}

export interface CustomNumberedItem {
  q: EntranceTestQuestion;
  section: "A" | "B";
  displayNo: number; // Continuous Q.1 .. Q.N across the paper
  marks: number;
}

export interface CustomPaperSheetPlan {
  pageNumber: number;
  objectiveItems: CustomNumberedItem[];
  subjectiveItems: CustomNumberedItem[];
  usedHeightPx: number;
  capacityPx: number;
  utilizationPct: number;
  effectiveTwoColObjective?: boolean;
  effectiveFontSizePx?: number;
}

export interface CustomPaperLayoutSummary {
  fontSizePx: number;
  pages: CustomPaperSheetPlan[];
  questionPageCount: number; // 1, 2, 3, ... N pages
  overflowItems: CustomNumberedItem[];
  fitsInTwoPages: boolean;
  autoFitFontSizePx: number;
  totalMarks: number;
  objectiveMarks: number;
  subjectiveMarks: number;
  answerKeyPageNumber: number; // e.g., Page 2, Page 3, Page 5, etc.
}

/**
 * Strips decorative pictographs / emojis from formal printed exam paper text
 * while preserving intentional line breaks (for Assertion-Reason, Case-Based & subPoints).
 */
export function sanitizePaperText(raw: string): string {
  return String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").replace(/\(\s*\)/g, "").trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
    .join("\n")
    .trim();
}

function escapeHtmlMultiline(text: string): string {
  return escapeHtml(text).replace(/\n/g, "<br/>");
}

function estimateMultilineWrappedLines(text: string, charsPerLine: number): number {
  const clean = sanitizePaperText(text || "");
  if (!clean) return 0;
  return clean.split("\n").reduce((sum, line) => {
    const trimmed = line.trim();
    if (!trimmed) return sum + 0.5;
    const devCount = (trimmed.match(DEVANAGARI_CHAR_RE) || []).length;
    const effLen = trimmed.length + Math.round(devCount * 0.14);
    return sum + Math.max(1, Math.ceil((effLen + 4) / charsPerLine));
  }, 0);
}

function formatDurationDisplay(mins: number): string {
  const m = Math.max(15, Math.round(Number(mins || 60)));
  if (m < 60) return `${m} Mins`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} ${h === 1 ? "Hour" : "Hours"}` : `${h} Hr ${rem} Mins`;
}

export function getSubjectiveWritingLineCount(
  q: EntranceTestQuestion,
  marks: number,
  showWritingLines: boolean | SubjectiveWritingSpaceMode
): number {
  const active =
    typeof showWritingLines === "string"
      ? showWritingLines !== "none"
      : Boolean(showWritingLines);
  if (!active) return 0;
  const numMarks = Number(marks || 2);
  if (numMarks >= 5) return 5;
  return q.format === "LONG_ANSWER" || numMarks >= 3 ? 4 : 3;
}

export function resolveItemGroupHeading(
  q: EntranceTestQuestion,
  distinctSubjectCount: number
): string {
  const tag = String(q.topicTag || "").trim();
  if (/^(?:section|part|खंड|भाग)\b/i.test(tag)) {
    return tag;
  }
  if (distinctSubjectCount > 1) {
    return String(q.subject || "General").trim();
  }
  return "";
}

export function getObjectiveOptionGridThresholds(
  fontSizePx: number,
  twoCol: boolean
): {
  fourColThreshold: number;
  singleColThreshold: number;
  wrapThreshold: number;
} {
  const safeFs = Math.max(5.5, Number(fontSizePx || 9.5));
  const fsScale = Math.min(1.5, Math.max(0.28, 9.5 / safeFs));
  return {
    fourColThreshold: twoCol ? 0 : Math.round(18 * fsScale),
    singleColThreshold: Math.round((twoCol ? 28 : 42) * fsScale),
    wrapThreshold: Math.round((twoCol ? 17 : 31) * fsScale),
  };
}

function estimateObjectiveRowPx(
  pair: CustomNumberedItem[],
  fontSizePx: number,
  twoCol: boolean
): number {
  const charsPerLine = twoCol
    ? Math.max(12, Math.round(52 * (9.5 / fontSizePx)))
    : Math.max(24, Math.round(112 * (9.5 / fontSizePx)));
  const lineH = Math.max(7.2, fontSizePx * 1.38);
  const optLineH = Math.max(7.4, fontSizePx * 0.94 * 1.36 + 2.5);
  const { fourColThreshold, singleColThreshold, wrapThreshold } =
    getObjectiveOptionGridThresholds(fontSizePx, twoCol);

  const itemHeight = (item: CustomNumberedItem): number => {
    const q = item.q;
    const promptLines = Math.max(1, estimateMultilineWrappedLines(q.question || "", charsPerLine));
    const passageLines = q.passage
      ? estimateMultilineWrappedLines(q.passage, Math.round(charsPerLine * 1.05)) + 0.45
      : 0;
    const cleanOpts = q.options.map((o) => sanitizePaperText(String(o || "")));
    const maxOptLen = Math.max(...cleanOpts.map((o) => o.length), 4);
    const hasDevOpts = cleanOpts.some((o) => DEVANAGARI_TEST_RE.test(o));
    const effMaxOptLen = hasDevOpts ? Math.round(maxOptLen * 1.08) : maxOptLen;

    let optRows: number;
    if (!twoCol && effMaxOptLen <= fourColThreshold) {
      optRows = 1;
    } else if (effMaxOptLen > singleColThreshold) {
      optRows = 4;
    } else {
      const topWraps = Math.max(cleanOpts[0]?.length || 0, cleanOpts[1]?.length || 0) > wrapThreshold;
      const botWraps = Math.max(cleanOpts[2]?.length || 0, cleanOpts[3]?.length || 0) > wrapThreshold;
      optRows = 2 + (topWraps ? 0.85 : 0) + (botWraps ? 0.85 : 0);
    }
    const optHeight = optRows * optLineH + 2.5;
    const pad = Math.max(3.5, fontSizePx * 0.55);
    return (promptLines + passageLines) * lineH + optHeight + pad;
  };

  if (pair.length === 1) return itemHeight(pair[0]);
  return Math.max(itemHeight(pair[0]), itemHeight(pair[1])) + (twoCol ? 4 : 0);
}

function estimateSubjectiveRowPx(
  pair: CustomNumberedItem[],
  fontSizePx: number,
  twoCol: boolean,
  writingSpace: boolean | SubjectiveWritingSpaceMode
): number {
  const charsPerLine = twoCol
    ? Math.max(12, Math.round(52 * (9.5 / fontSizePx)))
    : Math.max(24, Math.round(112 * (9.5 / fontSizePx)));
  const lineH = Math.max(7.2, fontSizePx * 1.38);

  const itemHeight = (item: CustomNumberedItem): number => {
    const q = item.q;
    const promptLines = Math.max(1, estimateMultilineWrappedLines(q.question || "", charsPerLine));
    const passageLines = q.passage
      ? estimateMultilineWrappedLines(q.passage, Math.round(charsPerLine * 1.05)) + 0.45
      : 0;
    const cleanOrQ = q.orQuestion ? sanitizePaperText(q.orQuestion) : "";
    const orLines = cleanOrQ
      ? Math.max(1, estimateMultilineWrappedLines(cleanOrQ, charsPerLine)) +
        (q.orPassage
          ? estimateMultilineWrappedLines(q.orPassage, Math.round(charsPerLine * 1.05)) + 0.45
          : 0) +
        1.25
      : 0;
    const answerLineCount = getSubjectiveWritingLineCount(q, item.marks, writingSpace);
    const perLineSpacePx = Math.max(18, fontSizePx * 1.9);
    const answerLinesHeight = answerLineCount > 0 ? answerLineCount * perLineSpacePx + 7 : 0;
    const pad = Math.max(4.5, fontSizePx * 0.65);
    return (promptLines + passageLines + orLines) * lineH + answerLinesHeight + pad;
  };

  if (pair.length === 1) return itemHeight(pair[0]);
  return Math.max(itemHeight(pair[0]), itemHeight(pair[1])) + (twoCol ? 4 : 0);
}

function estimateItemsSectionHeight(params: {
  items: CustomNumberedItem[];
  isSubjective: boolean;
  fontSizePx: number;
  twoCol: boolean;
  showWritingLines: boolean | SubjectiveWritingSpaceMode;
  includeBanner: boolean;
  distinctSubjectCount: number;
}): number {
  const {
    items,
    isSubjective,
    fontSizePx,
    twoCol,
    showWritingLines,
    includeBanner,
    distinctSubjectCount,
  } = params;
  if (items.length === 0) return 0;
  const secScale = Math.min(2.4, Math.max(0.95, fontSizePx / 10));
  const SECTION_BANNER_H = Math.round(28 * secScale);
  const SUBJ_GROUP_H = Math.round(20 * secScale);
  let total = includeBanner ? SECTION_BANNER_H : 0;
  const step = twoCol ? 2 : 1;
  const groups = groupConsecutiveByHeading(items, distinctSubjectCount);
  for (const grp of groups) {
    if (grp.subject) total += SUBJ_GROUP_H;
    for (let i = 0; i < grp.items.length; i += step) {
      const row = grp.items.slice(i, i + step);
      total += isSubjective
        ? estimateSubjectiveRowPx(row, fontSizePx, twoCol, showWritingLines)
        : estimateObjectiveRowPx(row, fontSizePx, twoCol);
    }
  }
  return total;
}

function packIntoPagesInternal(params: {
  objectiveQuestions: EntranceTestQuestion[];
  subjectiveQuestions: EntranceTestQuestion[];
  fontSizePx: number;
  twoColObjective: boolean;
  forceSingleColObjective?: boolean;
  twoColSubjective: boolean;
  showWritingLines: boolean | SubjectiveWritingSpaceMode;
  printOrientation?: PaperPrintOrientation;
  hasInstructions?: boolean;
  hasStudentStrip?: boolean;
  cbseRulesOverheadPx?: number;
  manualPageOverrides?: Record<string, number>;
}): {
  pages: CustomPaperSheetPlan[];
  overflowItems: CustomNumberedItem[];
} {
  const {
    objectiveQuestions,
    subjectiveQuestions,
    fontSizePx,
    twoColObjective,
    forceSingleColObjective = false,
    twoColSubjective,
    showWritingLines,
    printOrientation = "portrait",
    hasInstructions = true,
    hasStudentStrip = true,
    cbseRulesOverheadPx = 0,
    manualPageOverrides,
  } = params;

  const hScale = computeHeaderScaleForFontPx(fontSizePx);
  const secScale = Math.min(2.4, Math.max(0.95, fontSizePx / 10));
  // True physical usable height inside .qp-frame-top-cell is ~1045px; keep clean bottom buffer
  const PAGE1_MASTHEAD_BASE_PX = Math.round(154 * hScale);
  const CONT_HEADER_PX = Math.round(35 * hScale);
  const TARGET_TOP_CELL_CONTENT_PX = printOrientation === "landscape_booklet" ? 990 : 982;
  const mastheadOverhead =
    PAGE1_MASTHEAD_BASE_PX +
    (hasStudentStrip ? Math.round(44 * hScale) : 0) +
    cbseRulesOverheadPx +
    (hasInstructions ? Math.round(34 * hScale) : 0);
  const PAGE1_CAPACITY = Math.max(220, TARGET_TOP_CELL_CONTENT_PX - mastheadOverhead);
  const CONT_PAGE_CAPACITY = Math.max(320, TARGET_TOP_CELL_CONTENT_PX - CONT_HEADER_PX);
  const SECTION_BANNER_H = Math.round(28 * secScale);
  const SUBJ_GROUP_H = Math.round(20 * secScale);

  const distinctSubjectCount = new Set(
    [...objectiveQuestions, ...subjectiveQuestions].map((q) => String(q.subject || "").trim())
  ).size;

  const objItems: CustomNumberedItem[] = objectiveQuestions.map((q, idx) => ({
    q,
    section: "A",
    displayNo: idx + 1,
    marks: Number(q.marks || 1),
  }));
  const subjItems: CustomNumberedItem[] = subjectiveQuestions.map((q, idx) => ({
    q,
    section: "B",
    displayNo: objItems.length + idx + 1,
    marks: Number(q.marks || (q.format === "LONG_ANSWER" ? 3 : 2)),
  }));

  // Uniform 2-col objective on Page 1 AND Page 2+ whenever 6+ MCQs exist (unless explicitly forced 1-col)
  const effectiveTwoColObj =
    twoColObjective || (!forceSingleColObjective && objItems.length >= 6);

  const makePage = (pageNum: number): CustomPaperSheetPlan => ({
    pageNumber: pageNum,
    objectiveItems: [],
    subjectiveItems: [],
    usedHeightPx: 0,
    capacityPx: pageNum === 1 ? PAGE1_CAPACITY : CONT_PAGE_CAPACITY,
    utilizationPct: 0,
    effectiveTwoColObjective: effectiveTwoColObj,
    effectiveFontSizePx: fontSizePx,
  });

  const activeOverrides = manualPageOverrides || {};
  const hasManualOverrides = Object.keys(activeOverrides).some((id) => {
    const pg = Number(activeOverrides[id]);
    return Number.isFinite(pg) && pg >= 1;
  });

  const getPinnedPage = (id: string): number | null => {
    const raw = Number(activeOverrides[id]);
    return Number.isFinite(raw) && raw >= 1 ? Math.round(raw) : null;
  };

  const flowObjItems: CustomNumberedItem[] = [];
  const pinnedObjByPage = new Map<number, CustomNumberedItem[]>();
  objItems.forEach((it) => {
    const pin = getPinnedPage(it.q.id);
    if (pin !== null) {
      const list = pinnedObjByPage.get(pin) || [];
      list.push(it);
      pinnedObjByPage.set(pin, list);
    } else {
      flowObjItems.push(it);
    }
  });

  const flowSubjItems: CustomNumberedItem[] = [];
  const pinnedSubjByPage = new Map<number, CustomNumberedItem[]>();
  subjItems.forEach((it) => {
    const pin = getPinnedPage(it.q.id);
    if (pin !== null) {
      const list = pinnedSubjByPage.get(pin) || [];
      list.push(it);
      pinnedSubjByPage.set(pin, list);
    } else {
      flowSubjItems.push(it);
    }
  });

  const maxPinnedPage = Math.max(
    1,
    ...Array.from(pinnedObjByPage.keys()),
    ...Array.from(pinnedSubjByPage.keys())
  );

  const pages: CustomPaperSheetPlan[] = [];
  for (let p = 1; p <= maxPinnedPage; p++) {
    pages.push(makePage(p));
  }

  // Reserve height on each target page for pinned questions so flowing items leave room cleanly
  const reservedHeightByPageIdx = new Map<number, number>();
  for (let p = 1; p <= maxPinnedPage; p++) {
    const pObj = pinnedObjByPage.get(p) || [];
    const pSubj = pinnedSubjByPage.get(p) || [];
    const rH =
      estimateItemsSectionHeight({
        items: pObj,
        isSubjective: false,
        fontSizePx,
        twoCol: effectiveTwoColObj,
        showWritingLines: false,
        includeBanner: pObj.length > 0,
        distinctSubjectCount,
      }) +
      estimateItemsSectionHeight({
        items: pSubj,
        isSubjective: true,
        fontSizePx,
        twoCol: twoColSubjective,
        showWritingLines,
        includeBanner: pSubj.length > 0,
        distinctSubjectCount,
      });
    reservedHeightByPageIdx.set(p - 1, rH);
  }

  let pageIdx = 0;

  // Pack flowing Section A rows greedily within consecutive heading groups up to ~95% capacity per page
  if (flowObjItems.length > 0) {
    const step = effectiveTwoColObj ? 2 : 1;
    const bannerAddedOnPage = new Set<number>();
    const lastGroupOnPage = new Map<number, string>();
    const objGroups = groupConsecutiveByHeading(flowObjItems, distinctSubjectCount);

    for (const grp of objGroups) {
      for (let i = 0; i < grp.items.length; i += step) {
        const row = grp.items.slice(i, i + step);
        const rowH = estimateObjectiveRowPx(row, fontSizePx, effectiveTwoColObj);
        const firstGroup = grp.subject;

        while (true) {
          const cur = pages[pageIdx];
          const reserved = reservedHeightByPageIdx.get(pageIdx) || 0;
          const extraBanner = !bannerAddedOnPage.has(pageIdx) ? SECTION_BANNER_H : 0;
          const prevGroup = lastGroupOnPage.get(pageIdx) || "";
          const groupExtra = firstGroup && firstGroup !== prevGroup ? SUBJ_GROUP_H : 0;
          const isPageEmpty =
            cur.objectiveItems.length === 0 &&
            cur.subjectiveItems.length === 0 &&
            reserved === 0;

          if (
            cur.usedHeightPx + reserved + extraBanner + groupExtra + rowH <= cur.capacityPx ||
            isPageEmpty
          ) {
            if (extraBanner > 0) {
              cur.usedHeightPx += SECTION_BANNER_H;
              bannerAddedOnPage.add(pageIdx);
            }
            cur.objectiveItems.push(...row);
            cur.usedHeightPx += groupExtra + rowH;
            if (firstGroup) lastGroupOnPage.set(pageIdx, firstGroup);
            break;
          }
          pageIdx++;
          if (!pages[pageIdx]) {
            pages.push(makePage(pageIdx + 1));
          }
        }
      }
    }
  }

  // Pack flowing Section B rows greedily within consecutive heading groups up to ~95% capacity per page
  if (flowSubjItems.length > 0) {
    const step = twoColSubjective ? 2 : 1;
    const bannerAddedOnPage = new Set<number>();
    const lastGroupOnPage = new Map<number, string>();
    const subjGroups = groupConsecutiveByHeading(flowSubjItems, distinctSubjectCount);

    for (const grp of subjGroups) {
      for (let i = 0; i < grp.items.length; i += step) {
        const row = grp.items.slice(i, i + step);
        const rowH = estimateSubjectiveRowPx(row, fontSizePx, twoColSubjective, showWritingLines);
        const firstGroup = grp.subject;

        while (true) {
          const cur = pages[pageIdx];
          const reserved = reservedHeightByPageIdx.get(pageIdx) || 0;
          const extraBanner = !bannerAddedOnPage.has(pageIdx) ? SECTION_BANNER_H : 0;
          const prevGroup = lastGroupOnPage.get(pageIdx) || "";
          const groupExtra = firstGroup && firstGroup !== prevGroup ? SUBJ_GROUP_H : 0;
          const isPageEmpty =
            cur.objectiveItems.length === 0 &&
            cur.subjectiveItems.length === 0 &&
            reserved === 0;

          if (
            cur.usedHeightPx + reserved + extraBanner + groupExtra + rowH <= cur.capacityPx ||
            isPageEmpty
          ) {
            if (extraBanner > 0) {
              cur.usedHeightPx += SECTION_BANNER_H;
              bannerAddedOnPage.add(pageIdx);
            }
            cur.subjectiveItems.push(...row);
            cur.usedHeightPx += groupExtra + rowH;
            if (firstGroup) lastGroupOnPage.set(pageIdx, firstGroup);
            break;
          }
          pageIdx++;
          if (!pages[pageIdx]) {
            pages.push(makePage(pageIdx + 1));
          }
        }
      }
    }
  }

  // Place pinned questions directly onto their target pages
  pinnedObjByPage.forEach((items, targetPageNum) => {
    const idx = Math.max(0, targetPageNum - 1);
    while (pages.length <= idx) {
      pages.push(makePage(pages.length + 1));
    }
    pages[idx].objectiveItems.push(...items);
  });

  pinnedSubjByPage.forEach((items, targetPageNum) => {
    const idx = Math.max(0, targetPageNum - 1);
    while (pages.length <= idx) {
      pages.push(makePage(pages.length + 1));
    }
    pages[idx].subjectiveItems.push(...items);
  });

  // Remove any completely empty pages after manual moves
  const nonEmptyPages = pages.filter(
    (pg) => pg.objectiveItems.length > 0 || pg.subjectiveItems.length > 0
  );
  const finalPages = nonEmptyPages.length > 0 ? nonEmptyPages : [makePage(1)];

  // Subject-cohesion pass for 2-page papers ONLY when Page 1 stays >= 82% full
  if (
    !hasManualOverrides &&
    finalPages.length === 2 &&
    finalPages[0].subjectiveItems.length > 0 &&
    finalPages[1].subjectiveItems.length > 0
  ) {
    const p1 = finalPages[0];
    const p2 = finalPages[1];
    const tailSubj = resolveItemGroupHeading(
      p1.subjectiveItems[p1.subjectiveItems.length - 1].q,
      distinctSubjectCount
    );
    const headP2Subj = resolveItemGroupHeading(p2.subjectiveItems[0].q, distinctSubjectCount);
    if (tailSubj && headP2Subj && tailSubj === headP2Subj) {
      let splitIdx = p1.subjectiveItems.length;
      while (
        splitIdx > 0 &&
        resolveItemGroupHeading(p1.subjectiveItems[splitIdx - 1].q, distinctSubjectCount) === tailSubj
      ) {
        splitIdx--;
      }
      if (splitIdx > 0 || p1.objectiveItems.length > 0) {
        const candP1Subj = p1.subjectiveItems.slice(0, splitIdx);
        const candP2Subj = [...p1.subjectiveItems.slice(splitIdx), ...p2.subjectiveItems];
        const newP1H =
          estimateItemsSectionHeight({
            items: p1.objectiveItems,
            isSubjective: false,
            fontSizePx,
            twoCol: effectiveTwoColObj,
            showWritingLines: false,
            includeBanner: p1.objectiveItems.length > 0,
            distinctSubjectCount,
          }) +
          estimateItemsSectionHeight({
            items: candP1Subj,
            isSubjective: true,
            fontSizePx,
            twoCol: twoColSubjective,
            showWritingLines,
            includeBanner: candP1Subj.length > 0,
            distinctSubjectCount,
          });
        const newP2H =
          estimateItemsSectionHeight({
            items: p2.objectiveItems,
            isSubjective: false,
            fontSizePx,
            twoCol: effectiveTwoColObj,
            showWritingLines: false,
            includeBanner: p2.objectiveItems.length > 0,
            distinctSubjectCount,
          }) +
          estimateItemsSectionHeight({
            items: candP2Subj,
            isSubjective: true,
            fontSizePx,
            twoCol: twoColSubjective,
            showWritingLines,
            includeBanner: true,
            distinctSubjectCount,
          });

        if (newP1H >= PAGE1_CAPACITY * 0.82 && newP2H <= CONT_PAGE_CAPACITY * 0.95) {
          p1.subjectiveItems = candP1Subj;
          p2.subjectiveItems = candP2Subj;
        }
      }
    }
  }

  // Re-index pages, recalculate utilization, and assign continuous serial numbers 1..N across all pages!
  let serialCounter = 1;
  finalPages.forEach((pg, idx) => {
    pg.pageNumber = idx + 1;
    pg.capacityPx = idx === 0 ? PAGE1_CAPACITY : CONT_PAGE_CAPACITY;
    pg.effectiveTwoColObjective = effectiveTwoColObj;
    pg.effectiveFontSizePx = fontSizePx;
    pg.objectiveItems.forEach((it) => {
      it.displayNo = serialCounter++;
    });
    pg.subjectiveItems.forEach((it) => {
      it.displayNo = serialCounter++;
    });
    pg.usedHeightPx =
      estimateItemsSectionHeight({
        items: pg.objectiveItems,
        isSubjective: false,
        fontSizePx,
        twoCol: effectiveTwoColObj,
        showWritingLines: false,
        includeBanner: pg.objectiveItems.length > 0,
        distinctSubjectCount,
      }) +
      estimateItemsSectionHeight({
        items: pg.subjectiveItems,
        isSubjective: true,
        fontSizePx,
        twoCol: twoColSubjective,
        showWritingLines,
        includeBanner: pg.subjectiveItems.length > 0,
        distinctSubjectCount,
      });
    pg.utilizationPct = Math.min(100, Math.round((pg.usedHeightPx / pg.capacityPx) * 100));
  });

  return { pages: finalPages, overflowItems: [] };
}

// ─────────────────────────────────────────────────────────────────────────────
// Cached Real-DOM 95% Page-Fill Measurer (Browser Only)
// Ensures Live Preview, A4 Print, and PDF Export share exact pixel-measured breaks
// ─────────────────────────────────────────────────────────────────────────────

const DOM_LAYOUT_CACHE = new Map<string, CustomPaperSheetPlan[]>();

function cloneSheetPlans(plans: CustomPaperSheetPlan[]): CustomPaperSheetPlan[] {
  return plans.map((pg) => ({
    ...pg,
    objectiveItems: pg.objectiveItems.map((it) => ({ ...it })),
    subjectiveItems: pg.subjectiveItems.map((it) => ({ ...it })),
  }));
}

function hashCustomQuestionsForDomCache(
  objs: EntranceTestQuestion[],
  subjs: EntranceTestQuestion[]
): string {
  let h = 2166136261;
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
  };
  for (const q of objs) {
    mix(q.id);
    mix(q.question || "");
    mix(q.passage || "");
    mix(q.subject || "");
    mix(q.topicTag || "");
    mix((q.options || []).join("|"));
  }
  mix("::S::");
  for (const q of subjs) {
    mix(q.id);
    mix(q.question || "");
    mix(q.passage || "");
    mix(q.orQuestion || "");
    mix(q.orPassage || "");
    mix(q.subject || "");
    mix(q.topicTag || "");
    mix(String(q.marks || ""));
  }
  return `${objs.length}_${subjs.length}_${(h >>> 0).toString(36)}`;
}

function renderObjectiveItemMarkup(params: {
  item: CustomNumberedItem;
  classLevel: EntranceClassNumber;
  effectiveFontPx: number;
  effectiveTwoColObj: boolean;
}): string {
  const { item, classLevel, effectiveFontPx, effectiveTwoColObj } = params;
  const q = item.q;
  const cleanQuestion = sanitizePaperText(q.question);
  const cleanPassage = q.passage ? sanitizePaperText(q.passage) : "";
  const optLettersLower = ["a", "b", "c", "d"] as const;
  const cleanOpts = q.options.map((o) => sanitizePaperText(o));
  const maxOptLen = Math.max(...cleanOpts.map((o) => o.length), 0);
  const { fourColThreshold, singleColThreshold } = getObjectiveOptionGridThresholds(
    effectiveFontPx,
    effectiveTwoColObj
  );
  const fourColOpts = !effectiveTwoColObj && maxOptLen <= fourColThreshold;
  const singleColOpts = maxOptLen > singleColThreshold;
  const svgTickBox = `<svg width="9" height="9" viewBox="0 0 10 10" style="display:inline-block;vertical-align:-1px;margin:0 4px 0 3px;"><rect x="0.8" y="0.8" width="8.4" height="8.4" fill="#ffffff" stroke="#334155" stroke-width="1.2"/></svg>`;

  const optCellHtml = (opt: string, oi: number) =>
    `<span class="qp-opt-key">(${optLettersLower[oi]})</span>${
      classLevel <= 0 ? svgTickBox : " "
    }${escapeHtml(opt)}`;

  const optsHtml = fourColOpts
    ? `<table class="qp-tbl qp-opt-tbl">
        <tr>
          ${cleanOpts
            .map(
              (opt, oi) =>
                `<td class="qp-opt-td" style="width:25%;padding-right:6px;">${optCellHtml(opt, oi)}</td>`
            )
            .join("")}
        </tr>
      </table>`
    : singleColOpts
    ? `<table class="qp-tbl qp-opt-tbl">
        ${cleanOpts
          .map((opt, oi) => `<tr><td class="qp-opt-td">${optCellHtml(opt, oi)}</td></tr>`)
          .join("")}
      </table>`
    : `<table class="qp-tbl qp-opt-tbl">
        <tr>
          <td class="qp-opt-td" style="width:50%;padding-right:8px;">${
            cleanOpts[0] !== undefined ? optCellHtml(cleanOpts[0], 0) : ""
          }</td>
          <td class="qp-opt-td" style="width:50%;">${
            cleanOpts[1] !== undefined ? optCellHtml(cleanOpts[1], 1) : ""
          }</td>
        </tr>
        <tr>
          <td class="qp-opt-td" style="width:50%;padding-right:8px;">${
            cleanOpts[2] !== undefined ? optCellHtml(cleanOpts[2], 2) : ""
          }</td>
          <td class="qp-opt-td" style="width:50%;">${
            cleanOpts[3] !== undefined ? optCellHtml(cleanOpts[3], 3) : ""
          }</td>
        </tr>
      </table>`;

  return `
    <table class="qp-tbl qp-item-tbl">
      <tr>
        <td class="qp-q-num">${item.displayNo}.</td>
        <td class="qp-q-body">
          ${cleanPassage ? `<div class="qp-passage"><em>Read carefully:</em> ${escapeHtmlMultiline(cleanPassage)}</div>` : ""}
          <div class="qp-q-prompt">${escapeHtmlMultiline(cleanQuestion)}</div>
          ${optsHtml}
        </td>
        <td class="qp-q-marks">[${item.marks}]</td>
      </tr>
    </table>
  `;
}

function renderSubjectiveItemMarkup(params: {
  item: CustomNumberedItem;
  showWritingLines: boolean;
  writingSpaceMode?: SubjectiveWritingSpaceMode;
}): string {
  const { item, showWritingLines, writingSpaceMode } = params;
  const resolvedMode = resolveSubjectiveWritingSpaceMode(showWritingLines, writingSpaceMode);
  const q = item.q;
  const cleanQuestion = sanitizePaperText(q.question);
  const cleanPassage = q.passage ? sanitizePaperText(q.passage) : "";
  const cleanOrQ = q.orQuestion ? sanitizePaperText(q.orQuestion) : "";
  const cleanOrPassage = q.orPassage ? sanitizePaperText(q.orPassage) : "";
  const lineCount = getSubjectiveWritingLineCount(q, item.marks, resolvedMode);
  const linesHtml =
    lineCount > 0
      ? resolvedMode === "box"
        ? `<div class="qp-ans-box" style="--ans-lines:${lineCount};"><span class="qp-ans-box-label">Ans.</span></div>`
        : `<div class="qp-ans-lines">
            ${Array.from({ length: lineCount })
              .map((_, li) =>
                li === 0
                  ? `<div class="qp-ans-line qp-ans-line-first"><span class="qp-ans-prefix">Ans.</span></div>`
                  : `<div class="qp-ans-line"></div>`
              )
              .join("")}
          </div>`
      : "";
  return `
    <table class="qp-tbl qp-item-tbl qp-subj-item-tbl">
      <tr>
        <td class="qp-q-num">${item.displayNo}.</td>
        <td class="qp-q-body">
          ${cleanPassage ? `<div class="qp-passage"><em>Read carefully:</em> ${escapeHtmlMultiline(cleanPassage)}</div>` : ""}
          <div class="qp-q-prompt">${escapeHtmlMultiline(cleanQuestion)}</div>
          ${
            cleanOrQ
              ? `<div class="qp-or-sep"><span>OR / अथवा</span></div>
                 ${cleanOrPassage ? `<div class="qp-passage"><em>Read carefully:</em> ${escapeHtmlMultiline(cleanOrPassage)}</div>` : ""}
                 <div class="qp-q-prompt">${escapeHtmlMultiline(cleanOrQ)}</div>`
              : ""
          }
          ${linesHtml}
        </td>
        <td class="qp-q-marks">[${item.marks}]</td>
      </tr>
    </table>
  `;
}

function buildPage1MastheadMarkup(params: {
  school?: Partial<School> | null;
  classLevel: EntranceClassNumber;
  paperTitle?: string;
  examName?: string;
  sessionLabel?: string;
  subjectLabel?: string;
  schoolNameOverride?: string;
  schoolTaglineOverride?: string;
  schoolAddressOverride?: string;
  schoolContactOverride?: string;
  schoolSubHeaderOverride?: string;
  logoPosition?: "left" | "center";
  fullMarksDisplay: number;
  examDate?: string;
  paperCode?: string;
  generalInstructions: string[];
  cbseBoardRules?: ResolvedCbseBoardRules;
  showStudentStrip: boolean;
  paperTheme: PaperPrintTheme;
  durationMinutes: number;
  distinctSubjectCount: number;
  fallbackSubject?: string;
}): string {
  const {
    school,
    classLevel,
    paperTitle,
    examName,
    sessionLabel,
    subjectLabel,
    schoolNameOverride,
    schoolTaglineOverride,
    schoolAddressOverride,
    schoolContactOverride,
    schoolSubHeaderOverride,
    logoPosition = "left",
    fullMarksDisplay,
    examDate,
    paperCode,
    generalInstructions,
    cbseBoardRules,
    showStudentStrip,
    paperTheme,
    durationMinutes,
    distinctSubjectCount,
    fallbackSubject,
  } = params;

  const masthead = resolveExamPaperMasthead(school, {
    schoolNameOverride,
    schoolTaglineOverride,
    schoolAddressOverride,
    schoolContactOverride,
    schoolSubHeaderOverride,
  });
  const displayExamName = (examName || paperTitle || "Academic Assessment").trim();
  const displaySession = (sessionLabel || "2026-27").trim();
  const displaySubject = (
    subjectLabel && subjectLabel.trim()
      ? subjectLabel.trim()
      : distinctSubjectCount === 1 && fallbackSubject
      ? fallbackSubject
      : "All Subjects (Combined)"
  ).trim();
  const displayTime = formatDurationDisplay(durationMinutes);
  const logoClass = paperTheme === "classic_bw" ? "qp-logo qp-logo-mono" : "qp-logo";
  const logoFallbackSvg = buildSchoolMonogramCrestSvg(
    masthead.schoolName,
    logoPosition === "center" ? 60 : 76,
    paperTheme === "heritage_navy"
  );
  const logoHtml = masthead.logoUrl
    ? `<img src="${escapeHtml(masthead.logoUrl)}" alt="" class="${logoClass}" />`
    : logoFallbackSvg;

  const centerTextBlockHtml = `
    ${logoPosition === "center" ? `<div class="qp-logo-center-wrap">${logoHtml}</div>` : ""}
    <div class="qp-school-name">${escapeHtml(masthead.schoolName)}</div>
    ${masthead.tagline ? `<div class="qp-school-tagline">${escapeHtml(masthead.tagline)}</div>` : ""}
    ${masthead.address ? `<div class="qp-school-address">${escapeHtml(masthead.address)}</div>` : ""}
    ${masthead.contactLine ? `<div class="qp-school-contact">${escapeHtml(masthead.contactLine)}</div>` : ""}
    <div class="qp-exam-banner-wrap">
      <span class="qp-exam-banner">${escapeHtml(displayExamName.toUpperCase())}${
        displaySession ? ` &bull; SESSION ${escapeHtml(displaySession)}` : ""
      }</span>
    </div>
  `;

  return `
    <div class="qp-masthead ${paperTheme === "heritage_navy" ? "qp-masthead-navy" : ""}">
      <table class="qp-tbl qp-masthead-top-tbl">
        <tr>
          <td style="width:calc(88px * min(var(--qhscale, 1), 1.35));vertical-align:middle;text-align:left;">
            ${logoPosition === "left" ? logoHtml : ""}
          </td>
          <td style="vertical-align:middle;text-align:center;">
            ${centerTextBlockHtml}
          </td>
          <td style="width:calc(88px * min(var(--qhscale, 1), 1.35));vertical-align:middle;text-align:right;">
            ${
              paperCode
                ? `<div class="qp-code-box"><span>CODE</span><strong>${escapeHtml(paperCode)}</strong></div>`
                : ""
            }
          </td>
        </tr>
      </table>

      <table class="qp-tbl qp-meta-tbl">
        <tr>
          <td style="text-align:left;"><strong>Class:</strong> ${escapeHtml(formatEntranceClassLabel(classLevel))}</td>
          <td style="text-align:center;"><strong>Subject:</strong> ${escapeHtml(displaySubject)}</td>
          ${examDate ? `<td style="text-align:center;"><strong>Date:</strong> ${escapeHtml(examDate)}</td>` : ""}
          <td style="text-align:center;"><strong>Time:</strong> ${escapeHtml(displayTime)}</td>
          <td style="text-align:right;"><strong>F.M.:</strong> ${fullMarksDisplay}</td>
        </tr>
      </table>

      ${
        showStudentStrip
          ? `
        <table class="qp-tbl qp-student-tbl">
          <tr>
            <td style="width:39%;padding-right:10px;vertical-align:middle;">
              <table class="qp-tbl"><tr>
                <td style="width:1%;padding-right:5px;font-weight:800;white-space:nowrap;vertical-align:bottom;">Name:</td>
                <td class="qp-dotted-fill"></td>
              </tr></table>
            </td>
            <td style="width:22%;padding-right:10px;vertical-align:middle;">
              <table class="qp-tbl"><tr>
                <td style="width:1%;padding-right:5px;font-weight:800;white-space:nowrap;vertical-align:bottom;">Roll No.:</td>
                <td class="qp-dotted-fill"></td>
              </tr></table>
            </td>
            <td style="width:13%;padding-right:10px;vertical-align:middle;">
              <table class="qp-tbl"><tr>
                <td style="width:1%;padding-right:5px;font-weight:800;white-space:nowrap;vertical-align:bottom;">Sec:</td>
                <td class="qp-dotted-fill"></td>
              </tr></table>
            </td>
            <td style="width:26%;vertical-align:middle;text-align:right;">
              <div class="qp-marks-obt">${
                classLevel <= 0
                  ? `Marks Obt.: _____ / ${fullMarksDisplay}`
                  : `Invigilator Sign: __________`
              }</div>
            </td>
          </tr>
        </table>
      `
          : ""
      }

      ${
        cbseBoardRules && cbseBoardRules.layout !== "none"
          ? cbseBoardRules.layout === "bilingual"
            ? `
        <div class="qp-cbse-rules-box">
          <table class="qp-tbl qp-cbse-rules-tbl">
            <tr>
              <td class="qp-cbse-rules-col qp-cbse-rules-col-left">
                <ul class="qp-cbse-rules-list">
                  ${cbseBoardRules.hi.map((rule) => `<li>${escapeHtml(rule)}</li>`).join("")}
                </ul>
              </td>
              <td class="qp-cbse-rules-col qp-cbse-rules-col-right">
                <ul class="qp-cbse-rules-list">
                  ${cbseBoardRules.en.map((rule) => `<li>${escapeHtml(rule)}</li>`).join("")}
                </ul>
              </td>
            </tr>
          </table>
        </div>
      `
            : `
        <div class="qp-cbse-rules-box">
          <ul class="qp-cbse-rules-list">
            ${(cbseBoardRules.hi.length > 0 ? cbseBoardRules.hi : cbseBoardRules.en)
              .map((rule) => `<li>${escapeHtml(rule)}</li>`)
              .join("")}
          </ul>
        </div>
      `
          : ""
      }

      ${
        generalInstructions.length > 0
          ? `
        <div class="qp-instructions">
          <strong>General Instructions:</strong>
          <span>${generalInstructions.map((line, i) => `(${i + 1}) ${escapeHtml(sanitizePaperText(line))}`).join(" &nbsp; ")}</span>
        </div>
      `
          : ""
      }
    </div>
  `;
}

function measureOuterBoxHeightPx(el: Element | null): number {
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  const cs = window.getComputedStyle(el);
  const mt = parseFloat(cs.marginTop || "0") || 0;
  const mb = parseFloat(cs.marginBottom || "0") || 0;
  return rect.height + mt + mb;
}

function refineCustomPaperLayoutWithDom(params: {
  school?: Partial<School> | null;
  classLevel: EntranceClassNumber;
  paperTitle?: string;
  examName?: string;
  sessionLabel?: string;
  subjectLabel?: string;
  schoolNameOverride?: string;
  schoolTaglineOverride?: string;
  schoolAddressOverride?: string;
  schoolContactOverride?: string;
  schoolSubHeaderOverride?: string;
  logoPosition?: "left" | "center";
  fullMarksDisplay: number;
  examDate?: string;
  paperCode?: string;
  generalInstructions: string[];
  cbseBoardRules: ResolvedCbseBoardRules;
  showStudentStrip: boolean;
  paperTheme: PaperPrintTheme;
  durationMinutes: number;
  objectiveQuestions: EntranceTestQuestion[];
  subjectiveQuestions: EntranceTestQuestion[];
  fontSizePx: number;
  effectiveTwoColObj: boolean;
  twoColSubjective: boolean;
  showWritingLines: boolean;
  writingSpaceMode?: SubjectiveWritingSpaceMode;
  printOrientation: PaperPrintOrientation;
  manualPageOverrides?: Record<string, number>;
}): CustomPaperSheetPlan[] | null {
  if (typeof document === "undefined" || !document.body) return null;
  const totalQs = params.objectiveQuestions.length + params.subjectiveQuestions.length;
  if (totalQs === 0) return null;

  const resolvedWritingMode = resolveSubjectiveWritingSpaceMode(
    params.showWritingLines,
    params.writingSpaceMode
  );
  const hScale = computeHeaderScaleForFontPx(params.fontSizePx);

  const mastheadSig = resolveExamPaperMasthead(params.school, {
    schoolNameOverride: params.schoolNameOverride,
    schoolTaglineOverride: params.schoolTaglineOverride,
    schoolAddressOverride: params.schoolAddressOverride,
    schoolContactOverride: params.schoolContactOverride,
    schoolSubHeaderOverride: params.schoolSubHeaderOverride,
  });

  const overrideSig = params.manualPageOverrides
    ? Object.entries(params.manualPageOverrides)
        .filter(([, v]) => Number.isFinite(Number(v)) && Number(v) >= 1)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`)
        .join(",")
    : "";

  const cacheKey = [
    params.fontSizePx,
    params.effectiveTwoColObj ? 1 : 0,
    params.twoColSubjective ? 1 : 0,
    resolvedWritingMode,
    params.printOrientation,
    params.classLevel,
    params.paperTheme,
    params.logoPosition || "left",
    params.showStudentStrip ? 1 : 0,
    params.cbseBoardRules.layout,
    params.cbseBoardRules.hi.length,
    params.cbseBoardRules.en.length,
    params.generalInstructions.join("|"),
    mastheadSig.schoolName,
    mastheadSig.tagline,
    mastheadSig.address,
    mastheadSig.contactLine,
    mastheadSig.logoUrl ? 1 : 0,
    params.paperTitle || "",
    params.examName || "",
    params.subjectLabel || "",
    params.examDate || "",
    params.paperCode || "",
    overrideSig,
    hashCustomQuestionsForDomCache(params.objectiveQuestions, params.subjectiveQuestions),
  ].join("::");

  const cached = DOM_LAYOUT_CACHE.get(cacheKey);
  if (cached) {
    return cloneSheetPlans(cached);
  }

  const distinctSubjectCount = new Set(
    [...params.objectiveQuestions, ...params.subjectiveQuestions].map((q) =>
      String(q.subject || "").trim()
    )
  ).size;

  const objItems: CustomNumberedItem[] = params.objectiveQuestions.map((q, idx) => ({
    q,
    section: "A",
    displayNo: idx + 1,
    marks: Number(q.marks || 1),
  }));
  const subjItems: CustomNumberedItem[] = params.subjectiveQuestions.map((q, idx) => ({
    q,
    section: "B",
    displayNo: objItems.length + idx + 1,
    marks: Number(q.marks || (q.format === "LONG_ANSWER" ? 3 : 2)),
  }));

  const activeOverrides = params.manualPageOverrides || {};
  const getPinnedPage = (id: string): number | null => {
    const raw = Number(activeOverrides[id]);
    return Number.isFinite(raw) && raw >= 1 ? Math.round(raw) : null;
  };

  const flowObjItems: CustomNumberedItem[] = [];
  const pinnedObjByPage = new Map<number, CustomNumberedItem[]>();
  objItems.forEach((it) => {
    const pin = getPinnedPage(it.q.id);
    if (pin !== null) {
      const list = pinnedObjByPage.get(pin) || [];
      list.push(it);
      pinnedObjByPage.set(pin, list);
    } else {
      flowObjItems.push(it);
    }
  });

  const flowSubjItems: CustomNumberedItem[] = [];
  const pinnedSubjByPage = new Map<number, CustomNumberedItem[]>();
  subjItems.forEach((it) => {
    const pin = getPinnedPage(it.q.id);
    if (pin !== null) {
      const list = pinnedSubjByPage.get(pin) || [];
      list.push(it);
      pinnedSubjByPage.set(pin, list);
    } else {
      flowSubjItems.push(it);
    }
  });

  const objStep = params.effectiveTwoColObj ? 2 : 1;
  const subjStep = params.twoColSubjective ? 2 : 1;

  interface MeasuredRowUnit {
    key: string;
    group: string;
    items: CustomNumberedItem[];
    html: string;
    heightPx: number;
  }

  const buildRowUnits = (
    items: CustomNumberedItem[],
    step: number,
    isSubj: boolean,
    prefix: string
  ): MeasuredRowUnit[] => {
    const units: MeasuredRowUnit[] = [];
    const groups = groupConsecutiveByHeading(items, distinctSubjectCount);
    groups.forEach((grp, gIdx) => {
      for (let i = 0; i < grp.items.length; i += step) {
        const pair = grp.items.slice(i, i + step);
        const key = `${prefix}_${gIdx}_${i}`;
        const cellMarkup = (it: CustomNumberedItem) =>
          isSubj
            ? renderSubjectiveItemMarkup({
                item: it,
                showWritingLines: params.showWritingLines,
                writingSpaceMode: resolvedWritingMode,
              })
            : renderObjectiveItemMarkup({
                item: it,
                classLevel: params.classLevel,
                effectiveFontPx: params.fontSizePx,
                effectiveTwoColObj: params.effectiveTwoColObj,
              });
        const html =
          step === 2
            ? `<table class="qp-tbl qp-grid-tbl" data-m="${key}">
                <tr>
                  <td style="width:50%;vertical-align:top;padding-right:10px;padding-bottom:3.5px;">${
                    pair[0] ? cellMarkup(pair[0]) : ""
                  }</td>
                  <td style="width:50%;vertical-align:top;padding-left:6px;padding-bottom:3.5px;">${
                    pair[1] ? cellMarkup(pair[1]) : ""
                  }</td>
                </tr>
              </table>`
            : `<div class="qp-row-1col" data-m="${key}">${cellMarkup(pair[0])}</div>`;
        units.push({
          key,
          group: grp.subject,
          items: pair,
          html,
          heightPx: 0,
        });
      }
    });
    return units;
  };

  const flowObjUnits = buildRowUnits(flowObjItems, objStep, false, "fobj");
  const flowSubjUnits = buildRowUnits(flowSubjItems, subjStep, true, "fsubj");

  // Also measure reserved pinned item groups if any manual pins are active
  const pinnedProbeBlocks: Array<{ key: string; html: string }> = [];
  const collectPinnedPageHtml = (
    items: CustomNumberedItem[],
    twoCol: boolean,
    isSubj: boolean,
    prefix: string
  ) => {
    if (items.length === 0) return "";
    const groups = groupConsecutiveByHeading(items, distinctSubjectCount);
    return groups
      .map((grp, gi) => {
        const heading = grp.subject
          ? `<div class="qp-subj-heading">${escapeHtml(grp.subject.toUpperCase())}</div>`
          : "";
        const rowsHtml = twoCol
          ? (() => {
              const rs: string[] = [];
              for (let i = 0; i < grp.items.length; i += 2) {
                const l = grp.items[i];
                const r = grp.items[i + 1];
                const cell = (it: CustomNumberedItem) =>
                  isSubj
                    ? renderSubjectiveItemMarkup({
                        item: it,
                        showWritingLines: params.showWritingLines,
                        writingSpaceMode: resolvedWritingMode,
                      })
                    : renderObjectiveItemMarkup({
                        item: it,
                        classLevel: params.classLevel,
                        effectiveFontPx: params.fontSizePx,
                        effectiveTwoColObj: params.effectiveTwoColObj,
                      });
                rs.push(`
                  <tr>
                    <td style="width:50%;vertical-align:top;padding-right:10px;padding-bottom:3.5px;">${
                      l ? cell(l) : ""
                    }</td>
                    <td style="width:50%;vertical-align:top;padding-left:6px;padding-bottom:3.5px;">${
                      r ? cell(r) : ""
                    }</td>
                  </tr>
                `);
              }
              return `<table class="qp-tbl qp-grid-tbl">${rs.join("")}</table>`;
            })()
          : grp.items
              .map(
                (it) =>
                  `<div class="qp-row-1col">${
                    isSubj
                      ? renderSubjectiveItemMarkup({
                          item: it,
                          showWritingLines: params.showWritingLines,
                          writingSpaceMode: resolvedWritingMode,
                        })
                      : renderObjectiveItemMarkup({
                          item: it,
                          classLevel: params.classLevel,
                          effectiveFontPx: params.fontSizePx,
                          effectiveTwoColObj: params.effectiveTwoColObj,
                        })
                  }</div>`
              )
              .join("");
        return `<div class="qp-subj-group" data-pin-grp="${prefix}_${gi}">${heading}${rowsHtml}</div>`;
      })
      .join("");
  };

  const maxPinnedPage = Math.max(
    1,
    ...Array.from(pinnedObjByPage.keys()),
    ...Array.from(pinnedSubjByPage.keys())
  );
  for (let p = 1; p <= maxPinnedPage; p++) {
    const pObj = pinnedObjByPage.get(p) || [];
    const pSubj = pinnedSubjByPage.get(p) || [];
    if (pObj.length > 0 || pSubj.length > 0) {
      pinnedProbeBlocks.push({
        key: `pin_${p}`,
        html: `<div data-m="pin_${p}">
          ${
            pObj.length > 0
              ? `<div class="qp-sec-wrap">
                   <table class="qp-tbl qp-sec-header-tbl"><tr><td>SECTION &ndash; A</td><td style="text-align:right;">[1M]</td></tr></table>
                   ${collectPinnedPageHtml(pObj, params.effectiveTwoColObj, false, `po_${p}`)}
                 </div>`
              : ""
          }
          ${
            pSubj.length > 0
              ? `<div class="qp-sec-wrap">
                   <table class="qp-tbl qp-sec-header-tbl"><tr><td>SECTION &ndash; B</td><td style="text-align:right;">[2M]</td></tr></table>
                   ${collectPinnedPageHtml(pSubj, params.twoColSubjective, true, `ps_${p}`)}
                 </div>`
              : ""
          }
        </div>`,
      });
    }
  }

  const probeHost = document.createElement("div");
  probeHost.id = "lmps-dom-measure-host";
  probeHost.style.cssText =
    "position:fixed;left:-14000px;top:0;width:794px;visibility:hidden;pointer-events:none;z-index:-1;";

  try {
    const rawCss = `${SHARED_PDF_CSS}\n${CUSTOM_PDF_EXTRA_CSS}`;
    const scopedCss = scopeCssToContainer(rawCss, "#lmps-dom-measure-host");
    const fallbackSubject =
      params.objectiveQuestions[0]?.subject || params.subjectiveQuestions[0]?.subject || "";

    const p1HeaderHtml = buildPage1MastheadMarkup({
      school: params.school,
      classLevel: params.classLevel,
      paperTitle: params.paperTitle,
      examName: params.examName,
      sessionLabel: params.sessionLabel,
      subjectLabel: params.subjectLabel,
      schoolNameOverride: params.schoolNameOverride,
      schoolTaglineOverride: params.schoolTaglineOverride,
      schoolAddressOverride: params.schoolAddressOverride,
      schoolContactOverride: params.schoolContactOverride,
      schoolSubHeaderOverride: params.schoolSubHeaderOverride,
      logoPosition: params.logoPosition,
      fullMarksDisplay: params.fullMarksDisplay,
      examDate: params.examDate,
      paperCode: params.paperCode,
      generalInstructions: params.generalInstructions,
      cbseBoardRules: params.cbseBoardRules,
      showStudentStrip: params.showStudentStrip,
      paperTheme: params.paperTheme,
      durationMinutes: params.durationMinutes,
      distinctSubjectCount,
      fallbackSubject,
    });

    const contHeaderHtml = `
      <table class="qp-tbl qp-cont-header-tbl" data-m="cont-header">
        <tr>
          <td style="width:28%;text-align:left;" class="qp-cont-school">${escapeHtml(mastheadSig.schoolName)}</td>
          <td style="width:52%;text-align:center;">${escapeHtml(
            (params.examName || params.paperTitle || "Examination").trim()
          )} &middot; ${escapeHtml(formatEntranceClassLabel(params.classLevel))}</td>
          <td style="width:20%;text-align:right;">Page 2 of 3</td>
        </tr>
      </table>
    `;

    const secBannerHtml = `
      <table class="qp-tbl qp-sec-header-tbl ${
        params.paperTheme === "heritage_navy" ? "qp-sec-header-navy" : ""
      }" data-m="sec-banner">
        <tr>
          <td style="text-align:left;">SECTION &ndash; A : OBJECTIVE TYPE QUESTIONS</td>
          <td style="text-align:right;white-space:nowrap;">[Marks]</td>
        </tr>
      </table>
    `;

    const subjHeadingSampleHtml = `<div class="qp-subj-heading" data-m="subj-heading">SUBJECT</div>`;

    const footerProbeHtml = `
      <table class="qp-tbl qp-page-frame-tbl" style="height:1092px;">
        <tr><td class="qp-frame-top-cell" data-m="top-cell"></td></tr>
        <tr>
          <td class="qp-frame-foot-cell" data-m="foot-cell">
            <table class="qp-tbl qp-footer-tbl">
              <tr>
                <td style="text-align:left;"><strong>${escapeHtml(mastheadSig.schoolName)}</strong></td>
                <td style="text-align:right;">Page 1 of 2</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    `;

    probeHost.innerHTML = `
      <style>${scopedCss}</style>
      <div class="exam-sheet qp-sheet" style="--qfs:${params.fontSizePx}px;--qhscale:${hScale};height:auto;min-height:0;overflow:visible;">
        ${footerProbeHtml}
        <table class="qp-tbl qp-page-frame-tbl" style="height:auto;">
          <tr>
            <td class="qp-frame-top-cell">
              <div data-m="p1-header">${p1HeaderHtml}</div>
              ${contHeaderHtml}
              <div class="qp-body">
                ${secBannerHtml}
                ${subjHeadingSampleHtml}
                ${flowObjUnits.map((u) => u.html).join("")}
                ${flowSubjUnits.map((u) => u.html).join("")}
                ${pinnedProbeBlocks.map((b) => b.html).join("")}
              </div>
            </td>
          </tr>
        </table>
      </div>
    `;

    document.body.appendChild(probeHost);

    // Measure exact frame geometry
    const footEl = probeHost.querySelector('[data-m="foot-cell"]');
    const footH = footEl ? footEl.getBoundingClientRect().height : 26;
    // .qp-page-frame-tbl is 1092px, borders ~3px, .qp-frame-top-cell padding top+bottom = 14px
    const usableTopContentPx = Math.max(820, 1092 - 3 - 14 - footH);
    const maxFrameTopCellOuterPx = Math.max(840, Math.floor(1092 - 3 - footH - 8));
    // Strict 94% usable area fill target before breaking to next page
    const TARGET_CONTENT_PX = Math.floor(usableTopContentPx * 0.94);

    const p1HeaderEl = probeHost.querySelector('[data-m="p1-header"]');
    const p1HeaderH = p1HeaderEl ? measureOuterBoxHeightPx(p1HeaderEl) : 180;
    const contHeaderEl = probeHost.querySelector('[data-m="cont-header"]');
    const contHeaderH = contHeaderEl ? measureOuterBoxHeightPx(contHeaderEl) : 34;
    const secBannerEl = probeHost.querySelector('[data-m="sec-banner"]');
    const secBannerH = secBannerEl ? measureOuterBoxHeightPx(secBannerEl) + 5 : 31;
    const subjHeadingEl = probeHost.querySelector('[data-m="subj-heading"]');
    const subjHeadingH = subjHeadingEl ? measureOuterBoxHeightPx(subjHeadingEl) + 4 : 23;

    const PAGE1_CAPACITY = Math.max(200, Math.floor(TARGET_CONTENT_PX - p1HeaderH));
    const CONT_PAGE_CAPACITY = Math.max(300, Math.floor(TARGET_CONTENT_PX - contHeaderH));

    for (const u of flowObjUnits) {
      const el = probeHost.querySelector(`[data-m="${u.key}"]`);
      u.heightPx = el ? Math.max(12, measureOuterBoxHeightPx(el)) : estimateObjectiveRowPx(u.items, params.fontSizePx, params.effectiveTwoColObj);
    }
    for (const u of flowSubjUnits) {
      const el = probeHost.querySelector(`[data-m="${u.key}"]`);
      u.heightPx = el ? Math.max(14, measureOuterBoxHeightPx(el)) : estimateSubjectiveRowPx(u.items, params.fontSizePx, params.twoColSubjective, resolvedWritingMode);
    }

    const reservedHeightByPageIdx = new Map<number, number>();
    for (let p = 1; p <= maxPinnedPage; p++) {
      const el = probeHost.querySelector(`[data-m="pin_${p}"]`);
      if (el) {
        reservedHeightByPageIdx.set(p - 1, Math.ceil(el.getBoundingClientRect().height));
      }
    }

    const makeSheet = (pageNumber: number): CustomPaperSheetPlan => ({
      pageNumber,
      objectiveItems: [],
      subjectiveItems: [],
      usedHeightPx: 0,
      capacityPx: pageNumber === 1 ? PAGE1_CAPACITY : CONT_PAGE_CAPACITY,
      utilizationPct: 0,
      effectiveTwoColObjective: params.effectiveTwoColObj,
      effectiveFontSizePx: params.fontSizePx,
    });

    const pages: CustomPaperSheetPlan[] = [];
    for (let p = 1; p <= maxPinnedPage; p++) {
      pages.push(makeSheet(p));
    }

    let pageIdx = 0;

    if (flowObjUnits.length > 0) {
      const bannerAdded = new Set<number>();
      const lastGroup = new Map<number, string>();
      for (const unit of flowObjUnits) {
        while (true) {
          const cur = pages[pageIdx];
          const reserved = reservedHeightByPageIdx.get(pageIdx) || 0;
          const bannerExtra = !bannerAdded.has(pageIdx) ? secBannerH : 0;
          const prevGrp = lastGroup.get(pageIdx) || "";
          const grpExtra = unit.group && unit.group !== prevGrp ? subjHeadingH : 0;
          const isPageEmpty =
            cur.objectiveItems.length === 0 &&
            cur.subjectiveItems.length === 0 &&
            reserved === 0;

          if (
            cur.usedHeightPx + reserved + bannerExtra + grpExtra + unit.heightPx <= cur.capacityPx ||
            isPageEmpty
          ) {
            if (bannerExtra > 0) {
              cur.usedHeightPx += bannerExtra;
              bannerAdded.add(pageIdx);
            }
            cur.objectiveItems.push(...unit.items);
            cur.usedHeightPx += grpExtra + unit.heightPx;
            if (unit.group) lastGroup.set(pageIdx, unit.group);
            break;
          }
          pageIdx++;
          if (!pages[pageIdx]) pages.push(makeSheet(pageIdx + 1));
        }
      }
    }

    if (flowSubjUnits.length > 0) {
      const bannerAdded = new Set<number>();
      const lastGroup = new Map<number, string>();
      for (const unit of flowSubjUnits) {
        while (true) {
          const cur = pages[pageIdx];
          const reserved = reservedHeightByPageIdx.get(pageIdx) || 0;
          const bannerExtra = !bannerAdded.has(pageIdx) ? secBannerH : 0;
          const prevGrp = lastGroup.get(pageIdx) || "";
          const grpExtra = unit.group && unit.group !== prevGrp ? subjHeadingH : 0;
          const isPageEmpty =
            cur.objectiveItems.length === 0 &&
            cur.subjectiveItems.length === 0 &&
            reserved === 0;

          if (
            cur.usedHeightPx + reserved + bannerExtra + grpExtra + unit.heightPx <= cur.capacityPx ||
            isPageEmpty
          ) {
            if (bannerExtra > 0) {
              cur.usedHeightPx += bannerExtra;
              bannerAdded.add(pageIdx);
            }
            cur.subjectiveItems.push(...unit.items);
            cur.usedHeightPx += grpExtra + unit.heightPx;
            if (unit.group) lastGroup.set(pageIdx, unit.group);
            break;
          }
          pageIdx++;
          if (!pages[pageIdx]) pages.push(makeSheet(pageIdx + 1));
        }
      }
    }

    pinnedObjByPage.forEach((items, targetPageNum) => {
      const idx = Math.max(0, targetPageNum - 1);
      while (pages.length <= idx) pages.push(makeSheet(pages.length + 1));
      pages[idx].objectiveItems.push(...items);
      pages[idx].usedHeightPx += reservedHeightByPageIdx.get(idx) || 0;
    });
    pinnedSubjByPage.forEach((items, targetPageNum) => {
      const idx = Math.max(0, targetPageNum - 1);
      while (pages.length <= idx) pages.push(makeSheet(pages.length + 1));
      pages[idx].subjectiveItems.push(...items);
    });

    const nonEmptyPages = pages.filter(
      (pg) => pg.objectiveItems.length > 0 || pg.subjectiveItems.length > 0
    );
    const finalPages = nonEmptyPages.length > 0 ? nonEmptyPages : [makeSheet(1)];

    // Real-Sheet Post-Pack Overflow Guard: render every assembled page at exact 723px frame width
    // and push trailing item(s) onto the next page if total rendered height exceeds A4 frame!
    const buildSheetSectionMarkup = (
      items: CustomNumberedItem[],
      twoCol: boolean,
      isSubj: boolean
    ) => {
      if (items.length === 0) return "";
      const groups = groupConsecutiveByHeading(items, distinctSubjectCount);
      const hasHeading = groups.some((g) => Boolean(g.subject));
      const renderRows = (list: CustomNumberedItem[]) => {
        if (!twoCol) {
          return list
            .map(
              (it) =>
                `<div class="qp-row-1col">${
                  isSubj
                    ? renderSubjectiveItemMarkup({
                        item: it,
                        showWritingLines: params.showWritingLines,
                        writingSpaceMode: resolvedWritingMode,
                      })
                    : renderObjectiveItemMarkup({
                        item: it,
                        classLevel: params.classLevel,
                        effectiveFontPx: params.fontSizePx,
                        effectiveTwoColObj: params.effectiveTwoColObj,
                      })
                }</div>`
            )
            .join("");
        }
        const rs: string[] = [];
        for (let i = 0; i < list.length; i += 2) {
          const l = list[i];
          const r = list[i + 1];
          const renderCell = (it: CustomNumberedItem) =>
            isSubj
              ? renderSubjectiveItemMarkup({
                  item: it,
                  showWritingLines: params.showWritingLines,
                  writingSpaceMode: resolvedWritingMode,
                })
              : renderObjectiveItemMarkup({
                  item: it,
                  classLevel: params.classLevel,
                  effectiveFontPx: params.fontSizePx,
                  effectiveTwoColObj: params.effectiveTwoColObj,
                });
          rs.push(`
            <tr>
              <td style="width:50%;vertical-align:top;padding-right:10px;padding-bottom:3.5px;">${l ? renderCell(l) : ""}</td>
              <td style="width:50%;vertical-align:top;padding-left:6px;padding-bottom:3.5px;">${r ? renderCell(r) : ""}</td>
            </tr>
          `);
        }
        return `<table class="qp-tbl qp-grid-tbl">${rs.join("")}</table>`;
      };
      const inner = !hasHeading
        ? renderRows(items)
        : groups
            .map(
              (grp) => `<div class="qp-subj-group">
                ${grp.subject ? `<div class="qp-subj-heading">${escapeHtml(grp.subject.toUpperCase())}</div>` : ""}
                ${renderRows(grp.items)}
              </div>`
            )
            .join("");
      return `<div class="qp-sec-wrap">
        <table class="qp-tbl qp-sec-header-tbl ${params.paperTheme === "heritage_navy" ? "qp-sec-header-navy" : ""}">
          <tr>
            <td style="text-align:left;">${isSubj ? "SECTION &ndash; B : SUBJECTIVE TYPE (SHORT &amp; LONG ANSWER)" : "SECTION &ndash; A : OBJECTIVE TYPE QUESTIONS"}</td>
            <td style="text-align:right;white-space:nowrap;">[Marks]</td>
          </tr>
        </table>
        ${inner}
      </div>`;
    };

    const maxVerifyIterations = totalQs + 12;
    let verifyIter = 0;
    for (let pIdx = 0; pIdx < finalPages.length && verifyIter < maxVerifyIterations; pIdx++) {
      while (verifyIter < maxVerifyIterations) {
        verifyIter++;
        const pg = finalPages[pIdx];
        const totalOnPg = pg.objectiveItems.length + pg.subjectiveItems.length;
        if (totalOnPg <= 1) break;

        const pgHeader = pIdx === 0 ? p1HeaderHtml : contHeaderHtml;
        const secA = buildSheetSectionMarkup(pg.objectiveItems, params.effectiveTwoColObj, false);
        const secB = buildSheetSectionMarkup(pg.subjectiveItems, params.twoColSubjective, true);
        probeHost.innerHTML = `
          <style>${scopedCss}</style>
          <div class="exam-sheet qp-sheet" style="--qfs:${params.fontSizePx}px;--qhscale:${hScale};height:auto;min-height:0;overflow:visible;">
            <table class="qp-tbl qp-page-frame-tbl" style="height:auto;">
              <tr>
                <td class="qp-frame-top-cell" data-m="verify-top">
                  ${pgHeader}
                  <div class="qp-body">${secA}${secB}</div>
                </td>
              </tr>
            </table>
          </div>
        `;
        const verifyTopEl = probeHost.querySelector('[data-m="verify-top"]');
        const renderedTopH = verifyTopEl ? verifyTopEl.getBoundingClientRect().height : 0;
        if (renderedTopH <= maxFrameTopCellOuterPx) {
          pg.usedHeightPx = Math.max(0, Math.round(renderedTopH - (pIdx === 0 ? p1HeaderH : contHeaderH)));
          break;
        }

        // Overflow detected! Move last unpinned item (or last item) onto next page
        if (pg.subjectiveItems.length > 0) {
          const moved = pg.subjectiveItems.pop()!;
          if (!finalPages[pIdx + 1]) {
            finalPages.push(makeSheet(finalPages.length + 1));
          }
          finalPages[pIdx + 1].subjectiveItems.unshift(moved);
        } else if (pg.objectiveItems.length > 0) {
          const moved = pg.objectiveItems.pop()!;
          if (!finalPages[pIdx + 1]) {
            finalPages.push(makeSheet(finalPages.length + 1));
          }
          finalPages[pIdx + 1].objectiveItems.unshift(moved);
        } else {
          break;
        }
      }
    }

    let serial = 1;
    finalPages.forEach((pg, idx) => {
      pg.pageNumber = idx + 1;
      pg.capacityPx = idx === 0 ? PAGE1_CAPACITY : CONT_PAGE_CAPACITY;
      pg.effectiveTwoColObjective = params.effectiveTwoColObj;
      pg.effectiveFontSizePx = params.fontSizePx;
      pg.objectiveItems.forEach((it) => {
        it.displayNo = serial++;
      });
      pg.subjectiveItems.forEach((it) => {
        it.displayNo = serial++;
      });
      pg.usedHeightPx = Math.round(pg.usedHeightPx);
      pg.utilizationPct = Math.min(100, Math.round((pg.usedHeightPx / pg.capacityPx) * 100));
    });

    if (DOM_LAYOUT_CACHE.size >= 36) {
      const oldestKey = DOM_LAYOUT_CACHE.keys().next().value;
      if (oldestKey !== undefined) DOM_LAYOUT_CACHE.delete(oldestKey);
    }
    DOM_LAYOUT_CACHE.set(cacheKey, cloneSheetPlans(finalPages));
    return finalPages;
  } catch {
    return null;
  } finally {
    probeHost.remove();
  }
}

export function findAutoFitFontSize(params: {
  objectiveQuestions: EntranceTestQuestion[];
  subjectiveQuestions: EntranceTestQuestion[];
  twoColObjective?: boolean;
  forceSingleColObjective?: boolean;
  twoColSubjective?: boolean;
  showWritingLines?: boolean;
  writingSpaceMode?: SubjectiveWritingSpaceMode;
  printOrientation?: PaperPrintOrientation;
  preferredFontSizePx?: number;
  cbseRulesOverheadPx?: number;
}): number {
  const start = Math.min(MAX_PAPER_FONT_PX, Math.max(MIN_PAPER_FONT_PX, params.preferredFontSizePx ?? 10.5));
  const resolvedMode = resolveSubjectiveWritingSpaceMode(params.showWritingLines, params.writingSpaceMode);
  for (let fs = start; fs >= MIN_PAPER_FONT_PX; fs = Math.round((fs - 0.5) * 10) / 10) {
    const res = packIntoPagesInternal({
      objectiveQuestions: params.objectiveQuestions,
      subjectiveQuestions: params.subjectiveQuestions,
      fontSizePx: fs,
      twoColObjective: params.twoColObjective ?? false,
      forceSingleColObjective: params.forceSingleColObjective ?? false,
      twoColSubjective: params.twoColSubjective ?? false,
      showWritingLines: resolvedMode,
      printOrientation: params.printOrientation,
      cbseRulesOverheadPx: params.cbseRulesOverheadPx ?? 0,
    });
    if (res.pages.length <= 2) return fs;
  }
  return start;
}

export function findMaximizeTwoPageFontSize(
  input: Omit<
    CustomPaperBuildInput,
    "school" | "classLevel" | "paperTitle" | "durationMinutes" | "mode" | "fontSizePx"
  > & {
    school?: Partial<School> | null;
    classLevel?: EntranceClassNumber;
    paperTitle?: string;
    durationMinutes?: number;
    useDomMeasure?: boolean;
  }
): { fontSizePx: number; questionPageCount: number } {
  const stepMin = Math.round(6.0 * 2);
  const stepMax = Math.round(MAX_PAPER_FONT_PX * 2);
  let low = stepMin;
  let high = stepMax;
  let bestStep = stepMin;
  let bestPageCount = 2;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const fs = mid / 2;
    const summary = estimateCustomPaperLayout({
      ...input,
      fontSizePx: fs,
    });
    if (summary.questionPageCount <= 2) {
      bestStep = mid;
      bestPageCount = summary.questionPageCount;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (bestStep === stepMin) {
    const check55 = estimateCustomPaperLayout({ ...input, fontSizePx: 5.5 });
    if (check55.questionPageCount <= 2) {
      return { fontSizePx: 5.5, questionPageCount: check55.questionPageCount };
    }
    const check60 = estimateCustomPaperLayout({ ...input, fontSizePx: 6.0 });
    return { fontSizePx: 6.0, questionPageCount: check60.questionPageCount };
  }

  return { fontSizePx: bestStep / 2, questionPageCount: bestPageCount };
}

export function estimateCustomPaperLayout(
  input: Omit<
    CustomPaperBuildInput,
    "school" | "classLevel" | "paperTitle" | "durationMinutes" | "mode"
  > & {
    school?: Partial<School> | null;
    classLevel?: EntranceClassNumber;
    paperTitle?: string;
    durationMinutes?: number;
    useDomMeasure?: boolean;
  }
): CustomPaperLayoutSummary {
  const twoColObjective = input.twoColObjective ?? false;
  const forceSingleColObjective = input.forceSingleColObjective ?? false;
  const twoColSubjective = input.twoColSubjective ?? false;
  const resolvedWritingMode = resolveSubjectiveWritingSpaceMode(
    input.showWritingLines,
    input.writingSpaceMode
  );
  const showWritingLines = resolvedWritingMode !== "none";
  const printOrientation = input.printOrientation ?? "portrait";
  const fontSizePx = Math.min(MAX_PAPER_FONT_PX, Math.max(MIN_PAPER_FONT_PX, Number(input.fontSizePx || 10.0)));
  const totalQs = input.objectiveQuestions.length + input.subjectiveQuestions.length;

  const resolvedCbseRules = resolveCbseBoardRules({
    classLevel: input.classLevel,
    cbseRulesMode: input.cbseRulesMode,
    customBoardRulesHi: input.customBoardRulesHi,
    customBoardRulesEn: input.customBoardRulesEn,
    objectiveQuestions: input.objectiveQuestions,
    subjectiveQuestions: input.subjectiveQuestions,
    subjectLabel: input.subjectLabel,
    totalPages: 4,
    totalQuestions: totalQs,
    durationMinutes: input.durationMinutes,
  });
  const cbseRulesOverheadPx = estimateCbseRulesBoxPx(resolvedCbseRules, fontSizePx);

  const mathPack = packIntoPagesInternal({
    objectiveQuestions: input.objectiveQuestions,
    subjectiveQuestions: input.subjectiveQuestions,
    fontSizePx,
    twoColObjective,
    forceSingleColObjective,
    twoColSubjective,
    showWritingLines: resolvedWritingMode,
    printOrientation,
    hasInstructions: (input.generalInstructions?.length ?? 2) > 0,
    hasStudentStrip: input.showStudentStrip !== false,
    cbseRulesOverheadPx,
    manualPageOverrides: input.manualPageOverrides,
  });

  const effectiveTwoColObj =
    twoColObjective || (!forceSingleColObjective && input.objectiveQuestions.length >= 6);

  const objectiveMarks = input.objectiveQuestions.reduce((s, q) => s + Number(q.marks || 1), 0);
  const subjectiveMarks = input.subjectiveQuestions.reduce(
    (s, q) => s + Number(q.marks || (q.format === "LONG_ANSWER" ? 3 : 2)),
    0
  );
  const fullMarksDisplay =
    input.fullMarksOverride && input.fullMarksOverride > 0
      ? input.fullMarksOverride
      : objectiveMarks + subjectiveMarks;

  const finalCbseForDom = resolveCbseBoardRules({
    classLevel: input.classLevel,
    cbseRulesMode: input.cbseRulesMode,
    customBoardRulesHi: input.customBoardRulesHi,
    customBoardRulesEn: input.customBoardRulesEn,
    objectiveQuestions: input.objectiveQuestions,
    subjectiveQuestions: input.subjectiveQuestions,
    subjectLabel: input.subjectLabel,
    totalPages: mathPack.pages.length,
    totalQuestions: totalQs,
    durationMinutes: input.durationMinutes,
  });

  const domPages =
    input.useDomMeasure !== false
      ? refineCustomPaperLayoutWithDom({
          school: input.school,
          classLevel: input.classLevel ?? 1,
          paperTitle: input.paperTitle,
          examName: input.examName,
          sessionLabel: input.sessionLabel,
          subjectLabel: input.subjectLabel,
          schoolNameOverride: input.schoolNameOverride,
          schoolTaglineOverride: input.schoolTaglineOverride,
          schoolAddressOverride: input.schoolAddressOverride,
          schoolContactOverride: input.schoolContactOverride,
          schoolSubHeaderOverride: input.schoolSubHeaderOverride,
          logoPosition: input.logoPosition,
          fullMarksDisplay,
          examDate: input.examDate,
          paperCode: input.paperCode,
          generalInstructions: input.generalInstructions ?? [
            "All questions are compulsory.",
            "Read every question carefully before answering.",
            "Marks are indicated against each question.",
          ],
          cbseBoardRules: finalCbseForDom,
          showStudentStrip: input.showStudentStrip !== false,
          paperTheme: input.paperTheme ?? "classic_bw",
          durationMinutes: input.durationMinutes ?? 60,
          objectiveQuestions: input.objectiveQuestions,
          subjectiveQuestions: input.subjectiveQuestions,
          fontSizePx,
          effectiveTwoColObj,
          twoColSubjective,
          showWritingLines,
          writingSpaceMode: resolvedWritingMode,
          printOrientation,
          manualPageOverrides: input.manualPageOverrides,
        })
      : null;

  const pages = domPages ?? mathPack.pages;
  const overflowItems = mathPack.overflowItems;

  const fitsInTwoPages = pages.length <= 2;
  const autoFitFontSizePx = fitsInTwoPages
    ? fontSizePx
    : findAutoFitFontSize({
        objectiveQuestions: input.objectiveQuestions,
        subjectiveQuestions: input.subjectiveQuestions,
        twoColObjective,
        forceSingleColObjective,
        twoColSubjective,
        showWritingLines,
        writingSpaceMode: resolvedWritingMode,
        printOrientation,
        preferredFontSizePx: fontSizePx,
        cbseRulesOverheadPx,
      });

  const qPageCount = pages.length;
  return {
    fontSizePx,
    pages,
    questionPageCount: qPageCount,
    overflowItems,
    fitsInTwoPages,
    autoFitFontSizePx,
    totalMarks: objectiveMarks + subjectiveMarks,
    objectiveMarks,
    subjectiveMarks,
    answerKeyPageNumber: qPageCount + 1,
  };
}

function groupConsecutiveByHeading(
  items: CustomNumberedItem[],
  distinctSubjectCount: number
): Array<{ subject: string; items: CustomNumberedItem[] }> {
  const groups: Array<{ subject: string; items: CustomNumberedItem[] }> = [];
  for (const it of items) {
    const heading = resolveItemGroupHeading(it.q, distinctSubjectCount);
    const last = groups[groups.length - 1];
    if (last && last.subject === heading) {
      last.items.push(it);
    } else {
      groups.push({ subject: heading, items: [it] });
    }
  }
  return groups;
}

function buildCustomQuestionPageHtml(params: {
  school: School;
  classLevel: EntranceClassNumber;
  paperTitle: string;
  examName?: string;
  sessionLabel?: string;
  subjectLabel?: string;
  schoolNameOverride?: string;
  schoolTaglineOverride?: string;
  schoolAddressOverride?: string;
  schoolContactOverride?: string;
  schoolSubHeaderOverride?: string;
  logoPosition?: "left" | "center";
  fullMarksDisplay: number;
  examDate?: string;
  paperCode?: string;
  generalInstructions: string[];
  cbseBoardRules?: ResolvedCbseBoardRules;
  showStudentStrip: boolean;
  paperTheme: PaperPrintTheme;
  durationMinutes: number;
  totalQuestionsCount: number;
  objectiveMarks: number;
  subjectiveMarks: number;
  sheet: CustomPaperSheetPlan;
  totalQuestionPages: number;
  fontSizePx: number;
  twoColObjective: boolean;
  twoColSubjective: boolean;
  showWritingLines: boolean;
  writingSpaceMode?: SubjectiveWritingSpaceMode;
  continuedObjFromPrevPage: boolean;
  continuedSubjFromPrevPage: boolean;
  distinctSubjectCount: number;
}): string {
  const {
    school,
    classLevel,
    paperTitle,
    examName,
    sessionLabel,
    subjectLabel,
    schoolNameOverride,
    schoolTaglineOverride,
    schoolAddressOverride,
    schoolContactOverride,
    schoolSubHeaderOverride,
    logoPosition = "left",
    fullMarksDisplay,
    examDate,
    paperCode,
    generalInstructions,
    cbseBoardRules,
    showStudentStrip,
    paperTheme,
    durationMinutes,
    objectiveMarks,
    subjectiveMarks,
    sheet,
    totalQuestionPages,
    fontSizePx,
    twoColObjective,
    twoColSubjective,
    showWritingLines,
    writingSpaceMode,
    continuedObjFromPrevPage,
    continuedSubjFromPrevPage,
    distinctSubjectCount,
  } = params;

  const masthead = resolveExamPaperMasthead(school, {
    schoolNameOverride,
    schoolTaglineOverride,
    schoolAddressOverride,
    schoolContactOverride,
    schoolSubHeaderOverride,
  });
  const schoolName = masthead.schoolName;
  const displayExamName = (examName || paperTitle || "Academic Assessment").trim();
  const displaySession = (sessionLabel || "2026-27").trim();
  const displaySubject = (
    subjectLabel && subjectLabel.trim()
      ? subjectLabel.trim()
      : distinctSubjectCount === 1 && sheet.objectiveItems[0]?.q.subject
      ? sheet.objectiveItems[0].q.subject
      : distinctSubjectCount === 1 && sheet.subjectiveItems[0]?.q.subject
      ? sheet.subjectiveItems[0].q.subject
      : "All Subjects (Combined)"
  ).trim();
  const effectiveFontPx = sheet.effectiveFontSizePx ?? fontSizePx;
  const effectiveHScale = computeHeaderScaleForFontPx(effectiveFontPx);
  const effectiveTwoColObj = sheet.effectiveTwoColObjective ?? twoColObjective;
  const headerHtml =
    sheet.pageNumber === 1
      ? buildPage1MastheadMarkup({
          school,
          classLevel,
          paperTitle,
          examName,
          sessionLabel,
          subjectLabel,
          schoolNameOverride,
          schoolTaglineOverride,
          schoolAddressOverride,
          schoolContactOverride,
          schoolSubHeaderOverride,
          logoPosition,
          fullMarksDisplay,
          examDate,
          paperCode,
          generalInstructions,
          cbseBoardRules,
          showStudentStrip,
          paperTheme,
          durationMinutes,
          distinctSubjectCount,
          fallbackSubject:
            sheet.objectiveItems[0]?.q.subject || sheet.subjectiveItems[0]?.q.subject || "",
        })
      : `
        <table class="qp-tbl qp-cont-header-tbl">
          <tr>
            <td style="width:28%;text-align:left;" class="qp-cont-school">${escapeHtml(schoolName)}</td>
            <td style="width:52%;text-align:center;">${escapeHtml(displayExamName)} (${escapeHtml(displaySession)}) &middot; ${escapeHtml(formatEntranceClassLabel(classLevel))} &middot; ${escapeHtml(displaySubject)}</td>
            <td style="width:20%;text-align:right;">Page ${sheet.pageNumber} of ${totalQuestionPages}</td>
          </tr>
        </table>
      `;

  const renderObjectiveItem = (item: CustomNumberedItem) =>
    renderObjectiveItemMarkup({
      item,
      classLevel,
      effectiveFontPx,
      effectiveTwoColObj,
    });

  const renderSubjectiveItem = (item: CustomNumberedItem) =>
    renderSubjectiveItemMarkup({
      item,
      showWritingLines,
      writingSpaceMode,
    });

  const renderItemsGridTable = (
    items: CustomNumberedItem[],
    twoCol: boolean,
    renderer: (item: CustomNumberedItem) => string
  ) => {
    if (!twoCol) {
      return items.map((it) => `<div class="qp-row-1col">${renderer(it)}</div>`).join("");
    }
    const rows: string[] = [];
    for (let i = 0; i < items.length; i += 2) {
      const left = items[i];
      const right = items[i + 1];
      rows.push(`
        <tr>
          <td style="width:50%;vertical-align:top;padding-right:10px;padding-bottom:3.5px;">
            ${left ? renderer(left) : ""}
          </td>
          <td style="width:50%;vertical-align:top;padding-left:6px;padding-bottom:3.5px;">
            ${right ? renderer(right) : ""}
          </td>
        </tr>
      `);
    }
    return `<table class="qp-tbl qp-grid-tbl">${rows.join("")}</table>`;
  };

  const renderGroupedSection = (
    items: CustomNumberedItem[],
    twoCol: boolean,
    renderer: (item: CustomNumberedItem) => string
  ) => {
    const groups = groupConsecutiveByHeading(items, distinctSubjectCount);
    const hasAnyHeading = groups.some((g) => Boolean(g.subject));
    if (!hasAnyHeading) {
      return renderItemsGridTable(items, twoCol, renderer);
    }
    return groups
      .map(
        (grp) => `
          <div class="qp-subj-group">
            ${grp.subject ? `<div class="qp-subj-heading">${escapeHtml(grp.subject.toUpperCase())}</div>` : ""}
            ${renderItemsGridTable(grp.items, twoCol, renderer)}
          </div>
        `
      )
      .join("");
  };

  const secAHtml =
    sheet.objectiveItems.length > 0
      ? `
        <div class="qp-sec-wrap">
          <table class="qp-tbl qp-sec-header-tbl ${paperTheme === "heritage_navy" ? "qp-sec-header-navy" : ""}">
            <tr>
              <td style="text-align:left;">SECTION &ndash; A : OBJECTIVE TYPE QUESTIONS${continuedObjFromPrevPage ? " (Continued)" : ""}</td>
              <td style="text-align:right;white-space:nowrap;">${continuedObjFromPrevPage ? "[Continued]" : `[${objectiveMarks} Marks]`}</td>
            </tr>
          </table>
          ${renderGroupedSection(sheet.objectiveItems, effectiveTwoColObj, renderObjectiveItem)}
        </div>
      `
      : "";

  const secBHtml =
    sheet.subjectiveItems.length > 0
      ? `
        <div class="qp-sec-wrap">
          <table class="qp-tbl qp-sec-header-tbl ${paperTheme === "heritage_navy" ? "qp-sec-header-navy" : ""}">
            <tr>
              <td style="text-align:left;">SECTION &ndash; B : SUBJECTIVE TYPE (SHORT &amp; LONG ANSWER)${continuedSubjFromPrevPage ? " (Continued)" : ""}</td>
              <td style="text-align:right;white-space:nowrap;">${continuedSubjFromPrevPage ? "[Continued]" : `[${subjectiveMarks} Marks]`}</td>
            </tr>
          </table>
          ${renderGroupedSection(sheet.subjectiveItems, twoColSubjective, renderSubjectiveItem)}
        </div>
      `
      : "";

  const isLastQPage = sheet.pageNumber === totalQuestionPages;

  return `
    <div class="exam-sheet qp-sheet" style="--qfs:${effectiveFontPx}px;--qhscale:${effectiveHScale};">
      <table class="qp-tbl qp-page-frame-tbl">
        <tr>
          <td class="qp-frame-top-cell">
            ${headerHtml}
            <div class="qp-body">
              ${secAHtml}
              ${secBHtml}
            </div>
          </td>
        </tr>
        <tr>
          <td class="qp-frame-foot-cell">
            <table class="qp-tbl qp-footer-tbl">
              <tr>
                <td style="text-align:left;"><strong>${escapeHtml(schoolName)}</strong> &middot; ${escapeHtml(formatEntranceClassLabel(classLevel))} (${escapeHtml(displayExamName)})</td>
                <td style="text-align:right;">${isLastQPage ? "*** Best of Luck ***  |  " : "P.T.O.  |  "}Page ${sheet.pageNumber} of ${totalQuestionPages}</td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

function buildCustomAnswerKeyPagesHtml(params: {
  school: School;
  classLevel: EntranceClassNumber;
  examName: string;
  sessionLabel: string;
  fullMarksDisplay: number;
  objectiveQuestions: EntranceTestQuestion[];
  subjectiveQuestions: EntranceTestQuestion[];
  orderedObjectiveItems?: CustomNumberedItem[];
  orderedSubjectiveItems?: CustomNumberedItem[];
  startPageNumber: number;
  answerKeyStyle?: "detailed" | "compact_grid";
}): string[] {
  const {
    school,
    classLevel,
    examName,
    sessionLabel,
    fullMarksDisplay,
    objectiveQuestions,
    subjectiveQuestions,
    orderedObjectiveItems,
    orderedSubjectiveItems,
    startPageNumber,
    answerKeyStyle = "detailed",
  } = params;
  const schoolName = resolveExamPaperMasthead(school).schoolName;
  const indexedObj = orderedObjectiveItems
    ? orderedObjectiveItems.map((it) => ({ q: it.q, qNo: it.displayNo }))
    : objectiveQuestions.map((q, idx) => ({ q, qNo: idx + 1 }));
  const objOffset = indexedObj.length;
  const isCompactGrid = answerKeyStyle === "compact_grid";

  // Estimate height of Objective table and Subjective rows so Key Pages never overflow or clip
  let objSectionPx = 0;
  if (indexedObj.length > 0) {
    if (isCompactGrid) {
      const cols = 4;
      const rowsCount = Math.ceil(indexedObj.length / cols);
      objSectionPx = 54 + rowsCount * 22;
    } else {
      objSectionPx = 56; // block heading + table thead
      for (const { q } of indexedObj) {
        const optLen = sanitizePaperText(q.options[q.correctIndex] || "").length;
        const expLen = sanitizePaperText(q.explanation || "").length;
        const lines = Math.max(1, Math.ceil(optLen / 28), Math.ceil(expLen / 46));
        objSectionPx += 12 + lines * 12;
      }
    }
  }

  const estimateSubjKeyRowPx = (q: EntranceTestQuestion): number => {
    const qLen = sanitizePaperText(q.question).length;
    const ansLen = sanitizePaperText(
      q.modelAnswer || q.explanation || "Evaluate on key concept & clarity."
    ).length;
    let lines = Math.max(1, Math.ceil(qLen / 35), Math.ceil(ansLen / 56));
    if (q.orQuestion) {
      const orQLen = sanitizePaperText(q.orQuestion).length;
      const orAnsLen = sanitizePaperText(
        q.orModelAnswer || "Evaluate alternative option on key concept accuracy."
      ).length;
      lines += 1 + Math.max(1, Math.ceil(orQLen / 33), Math.ceil(orAnsLen / 52));
    }
    return 14 + lines * 12;
  };

  const subjChunks: Array<Array<{ q: EntranceTestQuestion; qNo: number }>> = [];
  const indexedSubj = orderedSubjectiveItems
    ? orderedSubjectiveItems.map((it) => ({ q: it.q, qNo: it.displayNo }))
    : subjectiveQuestions.map((q, idx) => ({ q, qNo: objOffset + idx + 1 }));

  if (indexedSubj.length > 0) {
    const firstKeyRemainingPx = indexedObj.length > 0 ? Math.max(0, 900 - objSectionPx - 48) : 910;
    let cursor = 0;

    if (indexedObj.length > 0 && firstKeyRemainingPx < 70) {
      // Reserve Key Page 1 cleanly for the large Objective key table
      subjChunks.push([]);
    } else {
      const firstSlice: Array<{ q: EntranceTestQuestion; qNo: number }> = [];
      let usedPx = 0;
      while (cursor < indexedSubj.length) {
        const rowH = estimateSubjKeyRowPx(indexedSubj[cursor].q);
        if (firstSlice.length > 0 && usedPx + rowH > firstKeyRemainingPx) break;
        firstSlice.push(indexedSubj[cursor]);
        usedPx += rowH;
        cursor++;
      }
      subjChunks.push(firstSlice);
    }

    const CONT_KEY_BUDGET_PX = 910;
    while (cursor < indexedSubj.length) {
      const slice: Array<{ q: EntranceTestQuestion; qNo: number }> = [];
      let usedPx = 0;
      while (cursor < indexedSubj.length) {
        const rowH = estimateSubjKeyRowPx(indexedSubj[cursor].q);
        if (slice.length > 0 && usedPx + rowH > CONT_KEY_BUDGET_PX) break;
        slice.push(indexedSubj[cursor]);
        usedPx += rowH;
        cursor++;
      }
      subjChunks.push(slice);
    }
  } else {
    subjChunks.push([]);
  }

  const totalKeyPages = subjChunks.length;
  const pagesHtml: string[] = [];

  for (let kIdx = 0; kIdx < totalKeyPages; kIdx++) {
    const pageNo = startPageNumber + kIdx;
    const isFirstKeyPage = kIdx === 0;
    const subjSlice = subjChunks[kIdx];

    const compactGridRows = (() => {
      if (!isCompactGrid || !isFirstKeyPage || indexedObj.length === 0) return "";
      const cols = 4;
      const rowsCount = Math.ceil(indexedObj.length / cols);
      const trs: string[] = [];
      for (let r = 0; r < rowsCount; r++) {
        const tds: string[] = [];
        for (let c = 0; c < cols; c++) {
          const entry = indexedObj[r * cols + c];
          if (!entry) {
            tds.push(`<td class="ak-compact-empty" colspan="3"></td>`);
          } else {
            const letter = ["a", "b", "c", "d"][entry.q.correctIndex] || "a";
            const optText = sanitizePaperText(entry.q.options[entry.q.correctIndex] || "");
            const shortOpt = optText.length > 26 ? `${optText.slice(0, 24)}…` : optText;
            tds.push(`
              <td class="ak-compact-qno">Q.${entry.qNo}</td>
              <td class="ak-compact-ans"><span class="ak-opt-badge">(${letter})</span></td>
              <td class="ak-compact-opt">${escapeHtml(shortOpt)}</td>
            `);
          }
        }
        trs.push(`<tr>${tds.join("")}</tr>`);
      }
      return trs.join("");
    })();

    const objTableHtml =
      isFirstKeyPage && indexedObj.length > 0
        ? isCompactGrid
          ? `
          <div class="ak-block">
            <div class="ak-heading">PART A &mdash; OBJECTIVE ANSWER KEY (${indexedObj.length} Questions &bull; 4-Column Paper-Saver Grid)</div>
            <table class="ak-table ak-compact-table">
              <thead>
                <tr>
                  <th style="width:32px;text-align:center;">Q.</th>
                  <th style="width:26px;text-align:center;">Ans</th>
                  <th>Correct Option</th>
                  <th style="width:32px;text-align:center;">Q.</th>
                  <th style="width:26px;text-align:center;">Ans</th>
                  <th>Correct Option</th>
                  <th style="width:32px;text-align:center;">Q.</th>
                  <th style="width:26px;text-align:center;">Ans</th>
                  <th>Correct Option</th>
                  <th style="width:32px;text-align:center;">Q.</th>
                  <th style="width:26px;text-align:center;">Ans</th>
                  <th>Correct Option</th>
                </tr>
              </thead>
              <tbody>${compactGridRows}</tbody>
            </table>
          </div>
        `
          : `
          <div class="ak-block">
            <div class="ak-heading">PART A &mdash; OBJECTIVE ANSWER KEY (${indexedObj.length} Questions &bull; 1 Mark Each)</div>
            <table class="ak-table">
              <thead>
                <tr>
                  <th style="width:44px;text-align:center;">Q.No</th>
                  <th style="width:90px;">Subject</th>
                  <th style="width:42px;text-align:center;">Ans</th>
                  <th style="width:170px;">Correct Option</th>
                  <th>Explanation / Key Hint</th>
                </tr>
              </thead>
              <tbody>
                ${indexedObj
                  .map(({ q, qNo }) => {
                    const letter = ["a", "b", "c", "d"][q.correctIndex] || "a";
                    const optText = sanitizePaperText(q.options[q.correctIndex] || "");
                    const expText = sanitizePaperText(q.explanation || "");
                    return `
                      <tr>
                        <td style="font-weight:800;text-align:center;">Q.${qNo}</td>
                        <td style="font-weight:600;color:#334155;">${escapeHtml(q.subject)}</td>
                        <td style="text-align:center;"><span class="ak-opt-badge">(${letter})</span></td>
                        <td style="font-weight:700;color:#0f172a;">${escapeHtml(optText)}</td>
                        <td>${escapeHtml(expText)}</td>
                      </tr>
                    `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        `
        : "";

    const subjTableHtml =
      subjSlice.length > 0
        ? `
          <div class="ak-block" style="margin-top:${isFirstKeyPage && objectiveQuestions.length > 0 ? "12px" : "0"};">
            <div class="ak-heading">PART B &mdash; SUBJECTIVE MARKING SCHEME &amp; MODEL ANSWERS${kIdx > 0 ? " (Continued)" : ""}</div>
            <table class="ak-table">
              <thead>
                <tr>
                  <th style="width:44px;text-align:center;">Q.No</th>
                  <th style="width:86px;">Subject</th>
                  <th style="width:225px;">Question</th>
                  <th>Model Answer / Marking Value Points</th>
                  <th style="width:44px;text-align:center;">Marks</th>
                </tr>
              </thead>
              <tbody>
                ${subjSlice
                  .map(({ q, qNo }) => {
                    const m = Number(q.marks || (q.format === "LONG_ANSWER" ? 3 : 2));
                    const ans = sanitizePaperText(
                      q.modelAnswer || q.explanation || "Evaluate on key concept & clarity."
                    );
                    const orQText = q.orQuestion ? sanitizePaperText(q.orQuestion) : "";
                    const orAnsText = q.orModelAnswer
                      ? sanitizePaperText(q.orModelAnswer)
                      : "Evaluate alternative option on key concept accuracy.";
                    return `
                      <tr>
                        <td style="font-weight:800;text-align:center;">Q.${qNo}</td>
                        <td style="font-weight:600;color:#334155;">${escapeHtml(q.subject)}</td>
                        <td style="color:#1e293b;">
                          <div>${escapeHtml(sanitizePaperText(q.question))}</div>
                          ${
                            orQText
                              ? `<div style="margin-top:4px;padding-top:3px;border-top:1px dashed #cbd5e1;color:#334155;"><strong>[OR]:</strong> ${escapeHtml(orQText)}</div>`
                              : ""
                          }
                        </td>
                        <td style="color:#065f46;font-weight:600;">
                          <div>${escapeHtml(ans)}</div>
                          ${
                            orQText
                              ? `<div style="margin-top:4px;padding-top:3px;border-top:1px dashed #cbd5e1;color:#047857;"><strong>[OR Ans]:</strong> ${escapeHtml(orAnsText)}</div>`
                              : ""
                          }
                        </td>
                        <td style="text-align:center;font-weight:800;">[${m}]</td>
                      </tr>
                    `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        `
        : "";

    pagesHtml.push(`
      <div class="exam-sheet qp-sheet ak-sheet">
        <table class="qp-tbl qp-page-frame-tbl">
          <tr>
            <td class="qp-frame-top-cell">
              <table class="qp-tbl ak-masthead-tbl">
                <tr>
                  <td style="text-align:left;vertical-align:middle;">
                    <div class="ak-school">${escapeHtml(schoolName)}</div>
                    <div class="ak-title">OFFICIAL ANSWER KEY &amp; MARKING SCHEME &bull; ${escapeHtml(formatEntranceClassLabel(classLevel).toUpperCase())}</div>
                  </td>
                  <td style="text-align:right;vertical-align:middle;" class="ak-meta">
                    <div><strong>${escapeHtml(examName)}</strong> (${escapeHtml(sessionLabel)})</div>
                    <div>F.M.: ${fullMarksDisplay} Marks &bull; Key Page ${pageNo}</div>
                  </td>
                </tr>
              </table>
              <div class="qp-body">
                ${objTableHtml}
                ${subjTableHtml}
              </div>
            </td>
          </tr>
          <tr>
            <td class="qp-frame-foot-cell">
              <table class="qp-tbl qp-footer-tbl">
                <tr>
                  <td style="text-align:left;"><strong>${escapeHtml(schoolName)}</strong> &middot; Confidential Examiner Copy</td>
                  <td style="text-align:right;">Page ${pageNo} &middot; ${escapeHtml(formatEntranceClassLabel(classLevel))}</td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </div>
    `);
  }

  return pagesHtml;
}

const CUSTOM_PDF_EXTRA_CSS = `
  .qp-tbl {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  .qp-sheet {
    width: 794px;
    min-height: 1122px;
    height: 1122px;
    overflow: hidden;
    padding: 14px 20px 14px 20px;
    background: #ffffff;
    color: #0f172a;
    font-family: Georgia, 'Times New Roman', 'Noto Sans Devanagari', serif;
  }
  .qp-sheet.ak-sheet {
    height: auto;
    overflow: visible;
  }
  .booklet-sheet .qp-sheet {
    height: 1122px;
  }
  .qp-page-frame-tbl {
    width: 100%;
    height: 1092px;
    border: 1.5px solid #1e293b;
  }
  .ak-sheet .qp-page-frame-tbl {
    height: auto;
    min-height: 1088px;
  }
  .qp-frame-top-cell {
    vertical-align: top;
    padding: 10px 14px 4px 14px;
  }
  .qp-frame-foot-cell {
    vertical-align: bottom;
    height: 26px;
    padding: 3px 14px 7px 14px;
  }
  .qp-body {
    width: 100%;
  }
  .qp-masthead {
    border-bottom: 2px double #0f172a;
    padding-bottom: 9px;
    margin-bottom: 9px;
  }
  .qp-masthead-navy {
    border-bottom: 2px solid #0f294a;
  }
  .qp-masthead-top-tbl td {
    padding: 0;
  }
  .qp-logo {
    width: calc(76px * min(var(--qhscale, 1), 1.32));
    height: calc(76px * min(var(--qhscale, 1), 1.32));
    object-fit: contain;
    display: block;
  }
  .qp-logo-mono {
    filter: grayscale(100%) contrast(1.28) brightness(0.95);
  }
  .qp-logo-center-wrap {
    margin-bottom: 4px;
  }
  .qp-logo-center-wrap .qp-logo {
    margin: 0 auto;
    width: calc(60px * min(var(--qhscale, 1), 1.32));
    height: calc(60px * min(var(--qhscale, 1), 1.32));
  }
  .qp-school-name {
    font-family: Georgia, 'Times New Roman', 'Noto Sans Devanagari', serif;
    font-size: calc(23px * min(var(--qhscale, 1), 1.65));
    font-weight: 900;
    letter-spacing: 0.65px;
    text-transform: uppercase;
    color: #0f172a;
    line-height: 1.18;
  }
  .qp-masthead-navy .qp-school-name {
    color: #0f294a;
  }
  .qp-school-tagline {
    font-family: Georgia, 'Times New Roman', 'Noto Sans Devanagari', serif;
    font-size: calc(11px * var(--qhscale, 1));
    font-weight: 700;
    font-style: italic;
    color: #1e293b;
    margin-top: 2px;
    line-height: 1.25;
  }
  .qp-school-address {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(10px * var(--qhscale, 1));
    font-weight: 600;
    color: #334155;
    margin-top: 2.5px;
    line-height: 1.3;
  }
  .qp-school-contact {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(9.8px * var(--qhscale, 1));
    font-weight: 700;
    color: #0f172a;
    margin-top: 2px;
    line-height: 1.3;
  }
  .qp-school-sub {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(9.2px * var(--qhscale, 1));
    color: #475569;
    margin-top: 2px;
    line-height: 1.3;
  }
  .qp-exam-banner-wrap {
    margin-top: 6px;
  }
  .qp-exam-banner {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(11.5px * var(--qhscale, 1));
    font-weight: 800;
    letter-spacing: 0.6px;
    color: #0f172a;
    background: #f8fafc;
    border: 1.2px solid #475569;
    padding: calc(5px * min(var(--qhscale, 1), 1.35)) calc(14px * min(var(--qhscale, 1), 1.35));
    display: inline-block;
    line-height: 1.35;
  }
  .qp-masthead-navy .qp-exam-banner {
    background: #0f294a;
    color: #ffffff;
    border-color: #0f294a;
  }
  .qp-code-box {
    border: 1.3px solid #0f172a;
    padding: calc(4.5px * min(var(--qhscale, 1), 1.3)) calc(7px * min(var(--qhscale, 1), 1.3));
    text-align: center;
    font-family: Arial, Helvetica, sans-serif;
    font-size: calc(8.5px * var(--qhscale, 1));
    line-height: 1.3;
    display: inline-block;
  }
  .qp-code-box span { display: block; color: #475569; font-weight: 700; }
  .qp-code-box strong { font-size: calc(11px * var(--qhscale, 1)); color: #0f172a; }
  .qp-meta-tbl {
    margin-top: 8px;
    border-top: 1.2px solid #64748b;
    border-bottom: 1.2px solid #64748b;
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(11px * var(--qhscale, 1));
    color: #0f172a;
  }
  .qp-meta-tbl td {
    padding: calc(5.5px * min(var(--qhscale, 1), 1.35)) 3px;
    vertical-align: middle;
    line-height: 1.35;
  }
  .qp-student-tbl {
    margin-top: 7px;
    border: 1.2px solid #64748b;
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(10.8px * var(--qhscale, 1));
    color: #0f172a;
  }
  .qp-student-tbl > tbody > tr > td,
  .qp-student-tbl > tr > td {
    padding: calc(5.5px * min(var(--qhscale, 1), 1.35)) 8px;
  }
  .qp-dotted-fill {
    border-bottom: 1.2px dotted #334155;
    height: calc(18px * var(--qhscale, 1));
  }
  .qp-marks-obt {
    border: 1.3px solid #0f172a;
    padding: calc(4.5px * min(var(--qhscale, 1), 1.35)) calc(9px * min(var(--qhscale, 1), 1.35));
    font-weight: 800;
    font-size: calc(9.8px * min(var(--qhscale, 1), 1.45));
    line-height: 1.35;
    display: inline-block;
    white-space: nowrap;
    background: #f8fafc;
  }
  .qp-cbse-rules-box {
    margin-top: 6px;
    border: 1px solid #475569;
    background: #fafbfc;
    padding: calc(5px * min(var(--qhscale, 1), 1.35)) calc(8px * min(var(--qhscale, 1), 1.35));
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(8.8px * var(--qhscale, 1));
    color: #0f172a;
    line-height: 1.34;
  }
  .qp-cbse-rules-tbl {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  .qp-cbse-rules-col {
    width: 50%;
    vertical-align: top;
  }
  .qp-cbse-rules-col-left {
    padding-right: 7px;
    border-right: 1px solid #cbd5e1;
  }
  .qp-cbse-rules-col-right {
    padding-left: 7px;
  }
  .qp-cbse-rules-list {
    margin: 0;
    padding-left: calc(12px * min(var(--qhscale, 1), 1.45));
    list-style-type: disc;
  }
  .qp-cbse-rules-list li {
    margin-bottom: 1.8px;
  }
  .qp-cbse-rules-list li:last-child {
    margin-bottom: 0;
  }
  .qp-instructions {
    margin-top: 6px;
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(9.4px * var(--qhscale, 1));
    color: #1e293b;
    line-height: 1.42;
  }
  .qp-cont-header-tbl {
    border-bottom: 1.5px double #0f172a;
    margin-bottom: 8px;
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(9.8px * var(--qhscale, 1));
    font-weight: 700;
    color: #1e293b;
  }
  .qp-cont-header-tbl td {
    padding: 2px 0 6px 0;
    vertical-align: middle;
    line-height: 1.35;
  }
  .qp-cont-school {
    font-weight: 800;
    text-transform: uppercase;
    color: #0f172a;
  }
  .qp-sec-wrap {
    margin-bottom: 5px;
  }
  .qp-sec-header-tbl {
    border-top: 1.4px solid #0f172a;
    border-bottom: 1.4px solid #0f172a;
    background: #f1f5f9;
    color: #0f172a;
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: clamp(9.5px, calc(var(--qfs, 10px) * 0.96), 24px);
    font-weight: 800;
    letter-spacing: 0.35px;
    margin: 3px 0 5px 0;
  }
  .qp-sec-header-tbl td {
    padding: 3.5px 8px;
    vertical-align: middle;
    line-height: 1.3;
  }
  .qp-sec-header-navy {
    background: #0f294a;
    border-color: #0f294a;
    color: #ffffff;
  }
  .qp-subj-group {
    margin-bottom: 4px;
  }
  .qp-subj-heading {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: clamp(8.8px, calc(var(--qfs, 10px) * 0.92), 21px);
    font-weight: 800;
    letter-spacing: 0.45px;
    color: #0f172a;
    border-bottom: 1px solid #94a3b8;
    padding: 1px 0 2px 0;
    margin: 2px 0 3.5px 0;
    line-height: 1.25;
  }
  .qp-grid-tbl td {
    vertical-align: top;
  }
  .qp-row-1col {
    margin-bottom: 3px;
  }
  .qp-item-tbl {
    font-family: Georgia, 'Times New Roman', 'Noto Sans Devanagari', serif;
    font-size: var(--qfs, 10px);
    line-height: 1.36;
    break-inside: avoid;
  }
  .qp-subj-item-tbl {
    margin-bottom: 4px;
  }
  .qp-q-num {
    width: calc(max(22px, var(--qfs, 10px) * 2.35));
    font-weight: 800;
    color: #0f172a;
    vertical-align: top;
    padding-top: 1px;
  }
  .qp-q-body {
    vertical-align: top;
    padding-right: 4px;
  }
  .qp-q-marks {
    width: calc(max(32px, var(--qfs, 10px) * 3.1));
    text-align: right;
    vertical-align: top;
    font-family: Arial, Helvetica, sans-serif;
    font-weight: 800;
    font-size: calc(var(--qfs, 10px) * 0.88);
    color: #0f172a;
    white-space: nowrap;
    padding-top: 1px;
  }
  .qp-passage {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(var(--qfs, 10px) * 0.88);
    color: #334155;
    border-left: 2px solid #94a3b8;
    padding-left: 6px;
    margin-bottom: 3px;
  }
  .qp-q-prompt {
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 2.5px;
    line-height: 1.36;
  }
  .qp-opt-tbl {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(var(--qfs, 10px) * 0.93);
    color: #1e293b;
    line-height: 1.34;
  }
  .qp-opt-td {
    padding: 1.25px 0;
    vertical-align: middle;
  }
  .qp-opt-key {
    font-weight: 700;
    color: #0f172a;
  }
  .qp-or-sep {
    text-align: center;
    margin: 3px 0;
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(var(--qfs, 10px) * 0.82);
    font-weight: 800;
    letter-spacing: 0.55px;
    color: #0f172a;
  }
  .qp-or-sep span {
    display: inline-block;
    padding: 0 8px;
    border-top: 1px dashed #94a3b8;
    border-bottom: 1px dashed #94a3b8;
    background: #f8fafc;
  }
  .qp-ans-lines {
    margin-top: calc(max(4px, var(--qfs, 10px) * 0.35));
  }
  .qp-ans-line {
    border-bottom: 1px dashed #64748b;
    height: calc(max(18px, var(--qfs, 10px) * 1.9));
    font-family: Arial, Helvetica, sans-serif;
    font-size: clamp(8.5px, calc(var(--qfs, 10px) * 0.78), 15px);
    color: #334155;
  }
  .qp-ans-line-first {
    padding-top: calc(max(5px, var(--qfs, 10px) * 0.55));
    line-height: 1.1;
  }
  .qp-ans-prefix {
    font-weight: 700;
    font-style: italic;
    background: #ffffff;
    padding-right: 5px;
  }
  .qp-ans-box {
    margin-top: calc(max(4px, var(--qfs, 10px) * 0.35));
    border: 1.1px solid #94a3b8;
    border-radius: 3px;
    background: #ffffff;
    height: calc(var(--ans-lines, 3) * max(18px, var(--qfs, 10px) * 1.9));
    padding: 4px 7px;
    font-family: Arial, Helvetica, sans-serif;
    font-size: clamp(8.5px, calc(var(--qfs, 10px) * 0.78), 15px);
    color: #475569;
  }
  .qp-ans-box-label {
    font-weight: 700;
    font-style: italic;
  }
  .qp-footer-tbl {
    border-top: 1px solid #94a3b8;
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: calc(8.5px * min(var(--qhscale, 1), 1.45));
    color: #334155;
  }
  .qp-footer-tbl td {
    padding-top: 6px;
    vertical-align: middle;
    line-height: 1.35;
  }
  .ak-sheet {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
  }
  .ak-masthead-tbl {
    border-bottom: 2px double #0f172a;
    margin-bottom: 10px;
  }
  .ak-masthead-tbl td {
    padding-bottom: 7px;
  }
  .ak-school {
    font-size: 13px;
    font-weight: 800;
    text-transform: uppercase;
    color: #0f172a;
    line-height: 1.3;
  }
  .ak-title {
    font-size: 10px;
    font-weight: 800;
    color: #334155;
    margin-top: 2px;
    line-height: 1.3;
  }
  .ak-meta {
    font-size: 8.8px;
    color: #1e293b;
    line-height: 1.4;
  }
  .ak-heading {
    font-size: 9px;
    font-weight: 800;
    color: #0f172a;
    background: #f1f5f9;
    border: 1px solid #94a3b8;
    padding: 5px 8px;
    margin-bottom: 6px;
    text-transform: uppercase;
    line-height: 1.35;
  }
  .ak-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.5px;
  }
  .ak-table th {
    background: #f8fafc;
    color: #0f172a;
    font-weight: 800;
    text-align: left;
    padding: 5px 6px;
    border: 1px solid #94a3b8;
    line-height: 1.35;
    vertical-align: middle;
  }
  .ak-table td {
    padding: 5px 6px;
    border: 1px solid #cbd5e1;
    vertical-align: top;
    line-height: 1.35;
    color: #1e293b;
  }
  .ak-opt-badge {
    display: inline-block;
    font-weight: 800;
    color: #0f172a;
  }
  .ak-compact-table {
    font-size: 7.8px;
  }
  .ak-compact-table th {
    padding: 3.5px 4px;
    font-size: 7.6px;
  }
  .ak-compact-table td {
    padding: 3px 4px;
    line-height: 1.25;
  }
  .ak-compact-qno {
    font-weight: 800;
    text-align: center;
    background: #f8fafc;
    white-space: nowrap;
  }
  .ak-compact-ans {
    text-align: center;
    white-space: nowrap;
  }
  .ak-compact-opt {
    color: #0f172a;
    font-weight: 600;
  }
  .ak-compact-empty {
    background: #ffffff;
  }
  .qp-rough-wrap {
    padding: 8px 6px 4px 6px;
    text-align: center;
  }
  .qp-rough-title {
    font-family: Arial, Helvetica, 'Segoe UI', 'Noto Sans Devanagari', sans-serif;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.6px;
    color: #334155;
    border-bottom: 1px dashed #94a3b8;
    padding-bottom: 5px;
    margin-bottom: 4px;
  }
  .qp-rough-sub {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 8.5px;
    color: #64748b;
    margin-bottom: 10px;
  }
  .qp-rough-box {
    width: 100%;
    height: 920px;
    border: 1px dashed #cbd5e1;
    border-radius: 4px;
  }
  .booklet-sheet {
    width: 1122px;
    height: 794px;
    min-height: 794px;
    padding: 12px 12px;
    background: #ffffff;
    color: #0f172a;
    overflow: hidden;
  }
  .booklet-spread-tbl {
    width: 100%;
    height: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  .booklet-half-cell {
    width: 538px;
    vertical-align: top;
    padding: 0;
  }
  .booklet-fold-gutter {
    width: 22px;
    vertical-align: middle;
    text-align: center;
    padding: 0;
    position: relative;
  }
  .booklet-fold-line {
    width: 0;
    height: 750px;
    margin: 0 auto;
    border-left: 1px dashed #94a3b8;
  }
  .booklet-cut-line {
    border-left: 1.2px dashed #64748b;
  }
  .booklet-cut-mark {
    position: absolute;
    top: 4px;
    left: 0;
    right: 0;
    text-align: center;
    font-size: 11px;
    line-height: 1;
    color: #64748b;
    background: #ffffff;
  }
  .booklet-slot {
    width: 538px;
    height: 766px;
    overflow: hidden;
    position: relative;
  }
  .booklet-slot-scaler {
    width: 794px;
    height: 1122px;
    transform: scale(0.668);
    transform-origin: top left;
  }
`;

function buildCustomPaperPagesHtml(input: CustomPaperBuildInput): {
  pagesHtml: string[];
  logicalQuestionPagesHtml: string[];
  logicalKeyPagesHtml: string[];
  fullCss: string;
  docTitle: string;
  orientation: "portrait" | "landscape";
  schoolName: string;
  examTitle: string;
  sessionLabel: string;
  classLabel: string;
} {
  const {
    school,
    classLevel,
    paperTitle,
    examName,
    sessionLabel = "2026-27",
    subjectLabel,
    schoolNameOverride,
    schoolTaglineOverride,
    schoolAddressOverride,
    schoolContactOverride,
    schoolSubHeaderOverride,
    logoPosition = "left",
    fullMarksOverride,
    examDate,
    paperCode,
    generalInstructions = [
      "All questions are compulsory.",
      "Read every question carefully before answering.",
      "Marks are indicated against each question.",
    ],
    cbseRulesMode = "auto",
    customBoardRulesHi,
    customBoardRulesEn,
    printOrientation = "portrait",
    showStudentStrip = true,
    paperTheme = "classic_bw",
    durationMinutes,
    objectiveQuestions,
    subjectiveQuestions,
    fontSizePx,
    twoColObjective = false,
    forceSingleColObjective = false,
    twoColSubjective = false,
    showWritingLines: rawShowWritingLines,
    writingSpaceMode: rawWritingSpaceMode,
    answerKeyStyle = "detailed",
    manualPageOverrides,
    mode = "full",
  } = input;

  // Answer space on subjective questions works across ALL classes (Nursery-10) when toggled ON (Lines or Box).
  const resolvedWritingSpaceMode = resolveSubjectiveWritingSpaceMode(
    rawShowWritingLines ?? (classLevel <= 0),
    rawWritingSpaceMode
  );
  const showWritingLines = resolvedWritingSpaceMode !== "none";

  if (objectiveQuestions.length === 0 && subjectiveQuestions.length === 0) {
    throw new Error("Please select at least one question before printing.");
  }

  const sharedLayoutArgs = {
    school,
    classLevel,
    paperTitle,
    examName,
    sessionLabel,
    subjectLabel,
    schoolNameOverride,
    schoolTaglineOverride,
    schoolAddressOverride,
    schoolContactOverride,
    schoolSubHeaderOverride,
    logoPosition,
    fullMarksOverride,
    examDate,
    paperCode,
    paperTheme,
    durationMinutes,
    objectiveQuestions,
    subjectiveQuestions,
    twoColObjective,
    forceSingleColObjective,
    twoColSubjective,
    showWritingLines,
    writingSpaceMode: resolvedWritingSpaceMode,
    printOrientation,
    generalInstructions,
    cbseRulesMode,
    customBoardRulesHi,
    customBoardRulesEn,
    showStudentStrip,
    manualPageOverrides,
  };

  // Honor user's exact selected fontSizePx (up to 30px) so Preview & Printed PDF match 100%
  const layout = estimateCustomPaperLayout({
    ...sharedLayoutArgs,
    fontSizePx,
  });

  const fullMarksDisplay =
    fullMarksOverride && fullMarksOverride > 0 ? fullMarksOverride : layout.totalMarks;
  const distinctSubjects = new Set(
    [...objectiveQuestions, ...subjectiveQuestions].map((q) => String(q.subject || "").trim())
  );

  // Resolve final CBSE Board Rules with the EXACT computed totalQuestionPages & totalQuestionsCount!
  const finalCbseBoardRules = resolveCbseBoardRules({
    classLevel,
    cbseRulesMode,
    customBoardRulesHi,
    customBoardRulesEn,
    objectiveQuestions,
    subjectiveQuestions,
    subjectLabel,
    totalPages: layout.questionPageCount,
    totalQuestions: objectiveQuestions.length + subjectiveQuestions.length,
    durationMinutes,
  });

  const fullCss = `${SHARED_PDF_CSS}\n${CUSTOM_PDF_EXTRA_CSS}`;
  const pagesHtml: string[] = [];
  let seenObjEarlier = false;
  let seenSubjEarlier = false;

  for (let i = 0; i < layout.pages.length; i++) {
    const sheet = layout.pages[i];
    pagesHtml.push(
      buildCustomQuestionPageHtml({
        school,
        classLevel,
        paperTitle,
        examName,
        sessionLabel,
        subjectLabel,
        schoolNameOverride,
        schoolTaglineOverride,
        schoolAddressOverride,
        schoolContactOverride,
        schoolSubHeaderOverride,
        logoPosition,
        fullMarksDisplay,
        examDate,
        paperCode,
        generalInstructions,
        cbseBoardRules: i === 0 ? finalCbseBoardRules : undefined,
        showStudentStrip,
        paperTheme,
        durationMinutes,
        totalQuestionsCount: objectiveQuestions.length + subjectiveQuestions.length,
        objectiveMarks: layout.objectiveMarks,
        subjectiveMarks: layout.subjectiveMarks,
        sheet,
        totalQuestionPages: layout.questionPageCount,
        fontSizePx: layout.fontSizePx,
        twoColObjective,
        twoColSubjective,
        showWritingLines,
        writingSpaceMode: resolvedWritingSpaceMode,
        continuedObjFromPrevPage: seenObjEarlier && sheet.objectiveItems.length > 0,
        continuedSubjFromPrevPage: seenSubjEarlier && sheet.subjectiveItems.length > 0,
        distinctSubjectCount: distinctSubjects.size,
      })
    );
    if (sheet.objectiveItems.length > 0) seenObjEarlier = true;
    if (sheet.subjectiveItems.length > 0) seenSubjEarlier = true;
  }

  const keyPagesHtml: string[] = [];
  if (mode === "full") {
    const orderedObjItems = layout.pages.flatMap((pg) => pg.objectiveItems);
    const orderedSubjItems = layout.pages.flatMap((pg) => pg.subjectiveItems);
    const keyPages = buildCustomAnswerKeyPagesHtml({
      school,
      classLevel,
      examName: examName || paperTitle,
      sessionLabel,
      fullMarksDisplay,
      objectiveQuestions,
      subjectiveQuestions,
      orderedObjectiveItems: orderedObjItems,
      orderedSubjectiveItems: orderedSubjItems,
      startPageNumber: layout.answerKeyPageNumber,
      answerKeyStyle,
    });
    keyPagesHtml.push(...keyPages);
  }

  const isLandscapeBooklet = printOrientation === "landscape_booklet";
  const resolvedMasthead = resolveExamPaperMasthead(school, {
    schoolNameOverride,
    schoolTaglineOverride,
    schoolAddressOverride,
    schoolContactOverride,
    schoolSubHeaderOverride,
  });
  const classLabel = formatEntranceClassLabel(classLevel);
  const resolvedExamName = examName || paperTitle || "School Examination";

  // In Landscape mode, ALWAYS impose student question pages separately from Examiner Answer Key
  // so 2-page papers get clean [P1|P1] + [P2|P2] sheets without Answer Key bleeding onto student copies!
  const finalOutputPagesHtml = isLandscapeBooklet
    ? [
        ...imposeLandscapeBookletSheets({
          logicalPagesHtml: pagesHtml,
          schoolName: resolvedMasthead.schoolName,
          examName: resolvedExamName,
          sessionLabel,
          classLabel,
        }),
        ...(keyPagesHtml.length > 0
          ? imposeLandscapeBookletSheets({
              logicalPagesHtml: keyPagesHtml,
              schoolName: resolvedMasthead.schoolName,
              examName: `${resolvedExamName} (Answer Key)`,
              sessionLabel,
              classLabel,
            })
          : []),
      ]
    : [...pagesHtml, ...keyPagesHtml];

  const schoolName = schoolNameOverride || school?.name || "SCHOOL";
  const safeCode = (school?.code || schoolName)
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 18);
  const safeExam = (examName || paperTitle || "ExamPaper")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 20);
  const bookletTag = isLandscapeBooklet ? "_Booklet" : "";
  const suffix =
    mode === "full"
      ? `${safeExam}${bookletTag}_With_Key`
      : `${safeExam}${bookletTag}_QuestionPaper`;
  const clsSlug = classLabel.replace(/\s+/g, "");

  return {
    pagesHtml: finalOutputPagesHtml,
    logicalQuestionPagesHtml: pagesHtml,
    logicalKeyPagesHtml: keyPagesHtml,
    fullCss,
    docTitle: `${safeCode}_${clsSlug}_${suffix}`,
    orientation: isLandscapeBooklet ? "landscape" : "portrait",
    schoolName: resolvedMasthead.schoolName,
    examTitle: resolvedExamName,
    sessionLabel,
    classLabel,
  };
}

export function buildCustomPaperHtmlBundle(input: CustomPaperBuildInput): {
  pagesHtml: string[];
  fullCss: string;
  docTitle: string;
  orientation: "portrait" | "landscape";
} {
  const { pagesHtml, fullCss, docTitle, orientation } = buildCustomPaperPagesHtml(input);
  return { pagesHtml, fullCss, docTitle, orientation };
}

export function printCustomEntrancePaperA4(
  input: CustomPaperBuildInput
): { invoked: boolean; insideIframe: boolean } {
  const { pagesHtml, fullCss, docTitle, orientation } = buildCustomPaperPagesHtml(input);
  return mountAndPrintA4Sync(pagesHtml, fullCss, docTitle, orientation);
}

export async function downloadCustomEntrancePaperPdf(input: CustomPaperBuildInput): Promise<void> {
  const {
    pagesHtml,
    logicalQuestionPagesHtml,
    logicalKeyPagesHtml,
    fullCss,
    docTitle,
    orientation,
    schoolName,
    examTitle,
    sessionLabel,
    classLabel,
  } = buildCustomPaperPagesHtml(input);
  const isLandscape = orientation === "landscape";
  const pdf = new jsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  if (isLandscape) {
    // Render each unique logical portrait page ONCE at clean 794x1122 (no CSS transform scaling!),
    // then composite 2-up booklet spreads directly in jsPDF with crisp vector fold/cut line.
    const a4W = 297;
    const a4H = 210;
    const slotW = 142.5;
    const slotH = 202;
    const topPad = 4;
    const leftSlotX = 3.5;
    const rightSlotX = 151.0;

    let addedFirstPdfPage = false;

    const appendSpreadGroup = async (logicalPages: string[], groupExamLabel: string) => {
      if (logicalPages.length === 0) return;
      const plan = computeBookletSpreadPlan(logicalPages.length);
      const renderedByPageNo = new Map<number, { dataUrl: string; w: number; h: number }>();

      const getRenderedPage = async (pageNo: number) => {
        const cached = renderedByPageNo.get(pageNo);
        if (cached) return cached;
        const idx = pageNo - 1;
        const html =
          idx >= 0 && idx < logicalPages.length
            ? logicalPages[idx]
            : buildRoughWorkBookletPageHtml({
                schoolName,
                examName: groupExamLabel,
                sessionLabel,
                classLabel,
                pageNo,
                totalBookletPages: plan.paddedPageCount,
              });
        const canvas = await renderHtmlToCanvasSafe(html, fullCss, {
          widthPx: 794,
          heightPx: 1122,
          scale: 2,
          backgroundColor: "#ffffff",
        });
        const entry = {
          dataUrl: canvas.toDataURL("image/jpeg", 0.95),
          w: Math.max(1, canvas.width),
          h: Math.max(1, canvas.height),
        };
        renderedByPageNo.set(pageNo, entry);
        return entry;
      };

      const drawHalf = (
        entry: { dataUrl: string; w: number; h: number },
        boxX: number
      ) => {
        const ratio = Math.min(slotW / entry.w, slotH / entry.h);
        const drawW = entry.w * ratio;
        const drawH = entry.h * ratio;
        const x = boxX + (slotW - drawW) / 2;
        const y = topPad + (slotH - drawH) / 2;
        pdf.addImage(entry.dataUrl, "JPEG", x, y, drawW, drawH, undefined, "FAST");
      };

      for (const spread of plan.sides) {
        if (addedFirstPdfPage) {
          pdf.addPage("a4", "landscape");
        }
        addedFirstPdfPage = true;

        const leftEntry = await getRenderedPage(spread.leftPageNo);
        const rightEntry =
          spread.rightPageNo === spread.leftPageNo
            ? leftEntry
            : await getRenderedPage(spread.rightPageNo);

        drawHalf(leftEntry, leftSlotX);
        drawHalf(rightEntry, rightSlotX);

        // Crisp center fold / cut guide at x = 148.5mm
        pdf.setDrawColor(148, 163, 184);
        pdf.setLineWidth(plan.mode === "two_up_copy" ? 0.35 : 0.25);
        pdf.setLineDashPattern([2.2, 1.6], 0);
        pdf.line(a4W / 2, 4, a4W / 2, a4H - 4);
        pdf.setLineDashPattern([], 0);
      }
    };

    await appendSpreadGroup(logicalQuestionPagesHtml, examTitle);
    if (logicalKeyPagesHtml.length > 0) {
      await appendSpreadGroup(logicalKeyPagesHtml, `${examTitle} (Answer Key)`);
    }

    saveJsPdfDocument(pdf, docTitle);
    return;
  }

  const a4W = 210;
  const a4H = 297;
  for (let i = 0; i < pagesHtml.length; i++) {
    if (i > 0) pdf.addPage("a4", "portrait");
    const canvas = await renderHtmlToCanvasSafe(pagesHtml[i], fullCss, {
      widthPx: 794,
      heightPx: 1122,
      scale: 2,
      backgroundColor: "#ffffff",
    });
    const imgData = canvas.toDataURL("image/jpeg", 0.95);
    const ratio = canvas.height / Math.max(1, canvas.width);
    const rawHeightMm = a4W * ratio;
    const fitScale = rawHeightMm > a4H ? a4H / rawHeightMm : 1;
    const drawW = a4W * fitScale;
    const drawH = rawHeightMm * fitScale;
    const offsetX = (a4W - drawW) / 2;
    const offsetY = (a4H - drawH) / 2;
    pdf.addImage(imgData, "JPEG", offsetX, offsetY, drawW, drawH, undefined, "FAST");
  }

  saveJsPdfDocument(pdf, docTitle);
}

// ═════════════════════════════════════════════════════════════════════════════
// PRE-PRIMARY VISUAL SCREENING PDF (NURSERY / LKG / UKG · 20 SETS)
// - Page 1 & Page 2: Visual Kid-Friendly Activity Paper (Colour or B/W)
// - Page 3: Examiner Answer Key + Placement Rubric (Nursery / LKG / UKG)
// ═════════════════════════════════════════════════════════════════════════════

const PRE_PRIMARY_PDF_CSS = `
  .pp-sheet {
    padding: 13px 18px 16px 18px;
    font-size: var(--ppfs, 10.5px);
  }
  .pp-header {
    border: 2px solid #0f172a;
    border-radius: 7px;
    padding: 8px 12px;
    background: #f8fafc;
    margin-bottom: 8px;
  }
  .pp-placement-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    padding: 5px 8px;
    border: 1.5px dashed #334155;
    border-radius: 5px;
    background: #ffffff;
    font-size: 9px;
    font-weight: 700;
  }
  .pp-chk-box {
    display: inline-block;
    width: 11px;
    height: 11px;
    border: 1.5px solid #0f172a;
    border-radius: 2px;
    vertical-align: middle;
    margin-right: 3px;
  }
  .pp-q-card {
    border: 1.5px solid #cbd5e1;
    border-radius: 7px;
    padding: 7px 10px;
    margin-bottom: 7px;
    background: #ffffff;
    break-inside: avoid;
  }
  .pp-q-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 5px;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 3px;
  }
  .pp-q-title {
    font-size: var(--ppfs, 10.5px);
    font-weight: 800;
    color: #0f172a;
  }
  .pp-q-subhi {
    font-size: calc(var(--ppfs, 10.5px) * 0.88);
    font-weight: 600;
    color: #475569;
    margin-top: 1px;
  }
  .pp-q-meta {
    font-size: 8.5px;
    font-weight: 800;
    color: #0f172a;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 4px;
    padding: 2px 6px;
    white-space: nowrap;
  }
  .pp-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding-top: 2px;
  }
  .pp-picture-box {
    border: 1.5px solid #0f172a;
    border-radius: 6px;
    padding: 6px 10px;
    background: #f8fafc;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .pp-answer-box {
    width: 54px;
    height: 40px;
    border: 2px solid #0f172a;
    border-radius: 6px;
    background: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .pp-op-sign {
    font-size: 20px;
    font-weight: 900;
    color: #0f172a;
  }
  .pp-circle-opt {
    min-width: 66px;
    padding: 6px 12px;
    border: 1.5px dashed #94a3b8;
    border-radius: 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: calc(var(--ppfs, 10.5px) * 1.25);
    font-weight: 800;
    color: #0f172a;
    background: #ffffff;
  }
  .pp-match-grid {
    display: flex;
    justify-content: space-between;
    align-items: stretch;
    gap: 20px;
    padding: 2px 16px;
  }
  .pp-match-col {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .pp-match-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    border: 1.2px solid #cbd5e1;
    border-radius: 5px;
    padding: 4px 10px;
    background: #f8fafc;
    font-size: 9.5px;
    font-weight: 800;
  }
  .pp-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #0f172a;
    display: inline-block;
  }
  .pp-seq-box {
    width: 44px;
    height: 40px;
    border: 1.8px solid #0f172a;
    border-radius: 5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    font-weight: 800;
    background: #f8fafc;
  }
  .pp-seq-empty {
    background: #ffffff;
    border-style: dashed;
    border-width: 2px;
  }
  .pp-cmp-box {
    flex: 1;
    border: 1.5px solid #0f172a;
    border-radius: 6px;
    padding: 7px 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #f8fafc;
    min-height: 54px;
  }
  .pp-word-pill {
    padding: 5px 10px;
    border: 1.5px solid #0f172a;
    border-radius: 5px;
    font-size: 14px;
    font-weight: 800;
    background: #f8fafc;
  }
  .pp-word-ans {
    min-width: 115px;
    height: 36px;
    border: 2px solid #0f172a;
    border-radius: 6px;
    background: #ffffff;
  }
`;

function renderPrePrimaryQuestionBodyHtml(q: PrePrimaryQuestion, bw: boolean): string {
  switch (q.type) {
    case "count_write": {
      const icons = Array.from({ length: q.countValue || 4 })
        .map(() =>
          renderPrePrimaryIconSvg(q.countIcon || "apple", {
            size: 26,
            color: q.countColorHex,
            bw,
          })
        )
        .join("");
      return `
        <div class="pp-row">
          <div class="pp-picture-box">${icons}</div>
          <span class="pp-op-sign">=</span>
          <div class="pp-answer-box"></div>
        </div>
      `;
    }
    case "box_addition": {
      const leftIcons = Array.from({ length: q.addLeft || 2 })
        .map(() =>
          renderPrePrimaryIconSvg(q.addIcon || "apple", {
            size: 24,
            color: q.addColorHex,
            bw,
          })
        )
        .join("");
      const rightIcons = Array.from({ length: q.addRight || 2 })
        .map(() =>
          renderPrePrimaryIconSvg(q.addIcon || "apple", {
            size: 24,
            color: q.addColorHex,
            bw,
          })
        )
        .join("");
      return `
        <div class="pp-row">
          <div class="pp-picture-box">${leftIcons}</div>
          <span class="pp-op-sign">+</span>
          <div class="pp-picture-box">${rightIcons}</div>
          <span class="pp-op-sign">=</span>
          <div class="pp-answer-box"></div>
        </div>
      `;
    }
    case "color_match": {
      const pairs = q.matchColors || [];
      const rOrder = q.matchRightOrder || pairs.map((_, i) => i);
      const leftCol = pairs
        .map(
          (p) => `
          <div class="pp-match-item">
            <span style="display:inline-flex;align-items:center;gap:6px;">
              <span style="width:14px;height:14px;border-radius:50%;display:inline-block;border:1.5px solid #0f172a;background:${
                bw ? "#ffffff" : p.hex
              };"></span>
              <span>${escapeHtml(p.colorName)} (${escapeHtml(p.hindiName)})</span>
            </span>
            <span class="pp-dot"></span>
          </div>
        `
        )
        .join("");
      const rightCol = rOrder
        .map((idx) => {
          const p = pairs[idx];
          if (!p) return "";
          return `
            <div class="pp-match-item">
              <span class="pp-dot"></span>
              <span style="display:inline-flex;align-items:center;gap:6px;">
                ${renderPrePrimaryIconSvg(p.icon, { size: 22, color: p.hex, bw })}
                <span>${escapeHtml(p.objectLabel)}</span>
              </span>
            </div>
          `;
        })
        .join("");
      return `
        <div class="pp-match-grid">
          <div class="pp-match-col">${leftCol}</div>
          <div class="pp-match-col">${rightCol}</div>
        </div>
      `;
    }
    case "color_fill": {
      const shapes = Array.from({ length: q.fillTotalShapes || 6 })
        .map(() =>
          renderPrePrimaryIconSvg(q.fillIcon || "star", {
            size: 32,
            hollow: true,
            bw: true,
          })
        )
        .join("");
      return `
        <div class="pp-row" style="justify-content:space-between;">
          <div class="pp-picture-box" style="gap:12px;">${shapes}</div>
          <div style="font-size:9px;font-weight:700;color:#334155;">
            Target: <strong>${q.fillTargetCount}</strong> (${escapeHtml(q.fillTargetColorName || "")})
          </div>
        </div>
      `;
    }
    case "circle_correct": {
      const hintHtml = q.circlePictureHint
        ? `
          <div class="pp-picture-box" style="margin-right:6px;">
            ${renderPrePrimaryIconSvg(q.circlePictureHint.icon, {
              size: 32,
              color: q.circlePictureHint.colorHex,
              bw,
            })}
            ${
              q.circlePictureHint.label
                ? `<span style="font-size:10px;font-weight:800;">${escapeHtml(q.circlePictureHint.label)}</span>`
                : ""
            }
          </div>
        `
        : "";
      const choicesHtml = (q.circleChoices || [])
        .map((ch) => {
          const iconSvg = ch.icon
            ? renderPrePrimaryIconSvg(ch.icon, { size: 24, color: ch.colorHex, bw })
            : "";
          return `<div class="pp-circle-opt">${iconSvg}<span>${escapeHtml(ch.label)}</span></div>`;
        })
        .join("");
      return `<div class="pp-row">${hintHtml}${choicesHtml}</div>`;
    }
    case "missing_box": {
      const seqHtml = (q.missingSequence || [])
        .map((val) =>
          val === null
            ? `<div class="pp-seq-box pp-seq-empty"></div>`
            : `<div class="pp-seq-box">${escapeHtml(val)}</div>`
        )
        .join(`<span style="font-weight:800;color:#64748b;">→</span>`);
      return `<div class="pp-row">${seqHtml}</div>`;
    }
    case "compare_tick": {
      const renderSide = (side?: PrePrimaryQuestion["compareLeft"]) => {
        if (!side) return "";
        const iconSize = side.size === "big" ? 36 : 19;
        const icons = Array.from({ length: side.count })
          .map(() =>
            renderPrePrimaryIconSvg(side.icon, {
              size: iconSize,
              color: side.colorHex,
              bw,
            })
          )
          .join("");
        return `
          <div class="pp-cmp-box">
            <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">${icons}</div>
            <div style="width:24px;height:24px;border:2px solid #0f172a;border-radius:4px;background:#ffffff;shrink:0;"></div>
          </div>
        `;
      };
      return `<div class="pp-row" style="gap:14px;">${renderSide(q.compareLeft)}${renderSide(q.compareRight)}</div>`;
    }
    case "word_join": {
      const iconHtml = q.wordPromptIcon
        ? `<div class="pp-picture-box">${renderPrePrimaryIconSvg(q.wordPromptIcon, {
            size: 28,
            color: q.wordPromptColor,
            bw,
          })}</div>`
        : "";
      const partsHtml = (q.wordParts || [])
        .map((p) => `<span class="pp-word-pill">${escapeHtml(p)}</span>`)
        .join(`<span class="pp-op-sign">+</span>`);
      return `
        <div class="pp-row">
          ${iconHtml}
          ${partsHtml}
          <span class="pp-op-sign">=</span>
          <div class="pp-word-ans"></div>
        </div>
      `;
    }
    default:
      return "";
  }
}

export interface PrePrimaryScreeningBuildParams {
  school?: Partial<School> | null;
  paper: PrePrimaryPaperSet;
  mode: "full" | "questions_only";
  bwPrint?: boolean;
  fontSizePx?: number;
  sessionLabel?: string;
  lkgThresholdPct?: number;
  ukgThresholdPct?: number;
}

export function buildPrePrimaryScreeningHtmlBundle(
  params: PrePrimaryScreeningBuildParams
): { pagesHtml: string[]; fullCss: string; docTitle: string } {
  const {
    school,
    paper,
    mode,
    bwPrint = false,
    fontSizePx = 10.5,
    sessionLabel,
    lkgThresholdPct = 40,
    ukgThresholdPct = 70,
  } = params;

  const masthead = resolveExamPaperMasthead(school);
  const schoolName = masthead.schoolName;
  const ppLogoHtml = masthead.logoUrl
    ? `<img src="${escapeHtml(masthead.logoUrl)}" alt="" class="std-logo" style="${
        bwPrint ? "filter:grayscale(100%) contrast(1.3);" : "filter:grayscale(100%) contrast(1.22);"
      }" />`
    : buildSchoolMonogramCrestSvg(masthead.schoolName, 68, false);

  const p1Questions = paper.questions.slice(0, 6);
  const p2Questions = paper.questions.slice(6);

  const renderQCard = (q: PrePrimaryQuestion) => `
    <div class="pp-q-card">
      <div class="pp-q-head">
        <div>
          <div class="pp-q-title">Q.${q.qNo}. ${escapeHtml(q.instruction)}</div>
          ${q.instructionHi ? `<div class="pp-q-subhi">${escapeHtml(q.instructionHi)}</div>` : ""}
        </div>
        <div class="pp-q-meta">${escapeHtml(q.levelLabel)} · ${q.marks}M</div>
      </div>
      ${renderPrePrimaryQuestionBodyHtml(q, bwPrint)}
    </div>
  `;

  const page1Html = `
    <div class="exam-sheet pp-sheet" style="--ppfs:${fontSizePx}px;">
      <div class="pp-header">
        <table class="std-masthead-tbl">
          <tr>
            <td style="width:78px;vertical-align:middle;text-align:left;">${ppLogoHtml}</td>
            <td style="vertical-align:middle;text-align:center;">
              <div class="school-title">${escapeHtml(masthead.schoolName)}</div>
              ${masthead.tagline ? `<div class="school-tagline">${escapeHtml(masthead.tagline)}</div>` : ""}
              ${masthead.address ? `<div class="school-sub">${escapeHtml(masthead.address)}</div>` : ""}
              ${masthead.contactLine ? `<div class="school-contact">${escapeHtml(masthead.contactLine)}</div>` : ""}
            </td>
            <td style="width:78px;vertical-align:middle;text-align:right;"></td>
          </tr>
        </table>
        <div class="meta-bar">
          <span>PRE-PRIMARY LEVEL SCREENING TEST (NURSERY / LKG / UKG)${sessionLabel ? ` · SESSION ${escapeHtml(sessionLabel)}` : ""}</span>
          <span>Code: ${escapeHtml(paper.setId)} · Time: ${paper.durationMinutes} Min</span>
          <span>Max Marks: ${paper.totalMarks}</span>
        </div>
        <div class="student-strip">
          <div class="student-field"><strong>Child Name:</strong> </div>
          <div class="student-field"><strong>Father's Name:</strong> </div>
          <div class="student-field" style="max-width:85px;"><strong>Age:</strong> </div>
          <div class="student-field" style="max-width:110px;"><strong>Date:</strong> </div>
        </div>
        <div class="pp-placement-bar">
          <span>MARKS: _____ / ${paper.totalMarks} (____%)</span>
          <span>
            PLACEMENT:
            <span style="margin-left:6px;"><span class="pp-chk-box"></span>Nursery (&lt;${lkgThresholdPct}%)</span>
            <span style="margin-left:8px;"><span class="pp-chk-box"></span>LKG / KG-1 (${lkgThresholdPct}–${ukgThresholdPct - 1}%)</span>
            <span style="margin-left:8px;"><span class="pp-chk-box"></span>UKG / KG-2 (${ukgThresholdPct}%+)</span>
          </span>
        </div>
      </div>

      ${p1Questions.map(renderQCard).join("")}

      <div class="footer-note">
        <span><strong>${escapeHtml(schoolName)}</strong> · ${escapeHtml(paper.setId)} (Nursery / LKG / UKG Screening)</span>
        <span>Page 1 of 2 · Help child read instructions gently</span>
      </div>
    </div>
  `;

  const page2Html = `
    <div class="exam-sheet pp-sheet" style="--ppfs:${fontSizePx}px;">
      <div class="cont-bar">
        <span class="cont-school">${escapeHtml(schoolName)}</span>
        <span>Pre-Primary Activity Paper · ${escapeHtml(paper.setId)} (Q.${p1Questions.length + 1}–Q.${paper.questions.length})</span>
        <span>Page 2 of 2</span>
      </div>

      ${p2Questions.map(renderQCard).join("")}

      <div style="margin-top:8px;border:1.5px solid #0f172a;border-radius:6px;padding:7px 10px;background:#f8fafc;">
        <div style="font-size:9.5px;font-weight:800;color:#0f172a;margin-bottom:4px;">
          TEACHER / EXAMINER OBSERVATION &amp; FINAL CLASS ALLOTMENT
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;font-size:8.5px;color:#334155;">
          ${paper.oralChecklist
            .map(
              (c) =>
                `<div><span class="pp-chk-box"></span><strong>${escapeHtml(c.item)}</strong></div>`
            )
            .join("")}
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:8px;padding-top:5px;border-top:1px dashed #94a3b8;font-size:9px;font-weight:800;">
          <span>Allotted Class: ______________________</span>
          <span>Examiner Signature: ______________________</span>
        </div>
      </div>

      <div class="footer-note">
        <span><strong>${escapeHtml(schoolName)}</strong> · ${escapeHtml(paper.setId)}</span>
        <span>Page 2 of 2 · Student Sheet Complete</span>
      </div>
    </div>
  `;

  const pagesHtml: string[] = [page1Html, page2Html];

  if (mode === "full") {
    const keyPageHtml = `
      <div class="exam-sheet pp-sheet">
        <div class="key-banner">
          <div>
            <div style="font-size:12.5px;font-weight:800;letter-spacing:0.3px;text-transform:uppercase;color:#fde68a;">${escapeHtml(schoolName)}</div>
            <div style="font-size:11px;font-weight:800;margin-top:2px;">PAGE 3: EXAMINER ANSWER KEY &amp; LEVEL PLACEMENT GUIDE · ${escapeHtml(paper.setId)}</div>
          </div>
          <div style="text-align:right;font-size:9px;color:#e2e8f0;font-weight:700;">
            Max Marks: ${paper.totalMarks}<br/>Nursery · LKG (KG-1) · UKG (KG-2)
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;">
          <div style="border:1.5px solid #e2e8f0;border-radius:6px;padding:7px 9px;background:#fff1f2;">
            <div style="font-size:10px;font-weight:800;color:#be123c;">0% – ${lkgThresholdPct - 1}% → NURSERY</div>
            <div style="font-size:8.5px;color:#334155;margin-top:2px;">Up to ${Math.floor(((lkgThresholdPct - 0.1) * paper.totalMarks) / 100)}/${paper.totalMarks} Marks · Child needs initial pencil control &amp; basic identification.</div>
          </div>
          <div style="border:1.5px solid #bae6fd;border-radius:6px;padding:7px 9px;background:#f0f9ff;">
            <div style="font-size:10px;font-weight:800;color:#0369a1;">${lkgThresholdPct}% – ${ukgThresholdPct - 1}% → LKG (KG-1)</div>
            <div style="font-size:8.5px;color:#334155;margin-top:2px;">${Math.ceil((lkgThresholdPct * paper.totalMarks) / 100)}–${Math.floor(((ukgThresholdPct - 0.1) * paper.totalMarks) / 100)}/${paper.totalMarks} Marks · Recognizes letters, colours, comparison &amp; counting.</div>
          </div>
          <div style="border:1.5px solid #bbf7d0;border-radius:6px;padding:7px 9px;background:#f0fdf4;">
            <div style="font-size:10px;font-weight:800;color:#15803d;">${ukgThresholdPct}% – 100% → UKG (KG-2)</div>
            <div style="font-size:8.5px;color:#334155;margin-top:2px;">${Math.ceil((ukgThresholdPct * paper.totalMarks) / 100)}–${paper.totalMarks}/${paper.totalMarks} Marks · Confident with box addition, vowels &amp; 3-letter words.</div>
          </div>
        </div>

        <table class="key-table">
          <thead>
            <tr>
              <th style="width:42px;">Q.No</th>
              <th style="width:110px;">Target Level</th>
              <th style="width:95px;">Subject</th>
              <th style="width:42px;">Marks</th>
              <th>Official Answer &amp; Checking Note</th>
            </tr>
          </thead>
          <tbody>
            ${paper.questions
              .map(
                (q) => `
              <tr>
                <td style="font-weight:800;text-align:center;">Q.${q.qNo}</td>
                <td style="font-weight:700;">${escapeHtml(q.levelLabel)}</td>
                <td>${escapeHtml(q.subject)}</td>
                <td style="text-align:center;font-weight:800;">${q.marks}</td>
                <td><span class="key-badge">${escapeHtml(q.answerSummary)}</span> — <span style="color:#475569;">${escapeHtml(q.instruction)}</span></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>

        <div class="footer-note">
          <span><strong>${escapeHtml(schoolName)}</strong> · Official Pre-Primary Screening Key</span>
          <span>${escapeHtml(paper.setId)} · Nursery (${paper.levelMarks.NURSERY}M) + LKG (${paper.levelMarks.LKG}M) + UKG (${paper.levelMarks.UKG}M) = ${paper.totalMarks}M</span>
        </div>
      </div>
    `;
    pagesHtml.push(keyPageHtml);
  }

  const fullCss = `${SHARED_PDF_CSS}\n${PRE_PRIMARY_PDF_CSS}`;
  const safeCode = (school?.code || schoolName)
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 18);
  const suffix = mode === "full" ? "PrePrimary_Screening_And_Key" : "PrePrimary_StudentSheet";
  const docTitle = `${safeCode}_Nursery_LKG_UKG_${paper.setId}_${suffix}`;

  return { pagesHtml, fullCss, docTitle };
}

export function printPrePrimaryScreeningA4(
  params: PrePrimaryScreeningBuildParams
): { invoked: boolean; insideIframe: boolean } {
  const { pagesHtml, fullCss, docTitle } = buildPrePrimaryScreeningHtmlBundle(params);
  return mountAndPrintA4Sync(pagesHtml, fullCss, docTitle);
}

export async function downloadPrePrimaryScreeningPdf(
  params: PrePrimaryScreeningBuildParams
): Promise<void> {
  const { pagesHtml, fullCss, docTitle } = buildPrePrimaryScreeningHtmlBundle(params);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const a4W = pdf.internal.pageSize.getWidth();
  const a4H = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < pagesHtml.length; i++) {
    if (i > 0) pdf.addPage();
    const canvas = await renderHtmlToCanvasSafe(pagesHtml[i], fullCss, {
      widthPx: 794,
      heightPx: 1122,
      scale: 2,
      backgroundColor: "#ffffff",
    });
    const imgData = canvas.toDataURL("image/jpeg", 0.94);
    const ratio = canvas.height / Math.max(1, canvas.width);
    const rawHeightMm = a4W * ratio;
    const fitScale = rawHeightMm > a4H ? a4H / rawHeightMm : 1;
    const drawW = a4W * fitScale;
    const drawH = rawHeightMm * fitScale;
    const offsetX = (a4W - drawW) / 2;
    const offsetY = (a4H - drawH) / 2;
    pdf.addImage(imgData, "JPEG", offsetX, offsetY, drawW, drawH);
  }

  saveJsPdfDocument(pdf, docTitle);
}

// ═════════════════════════════════════════════════════════════════════════════
// ILLUSTRATED CLASS-WISE PRE-PRIMARY WORKSHEET (NURSERY / LKG / UKG · 100M)
// Rounded Outer Frame · Pastel Section Headers · Corner Art · Large Kids Pictures
// ═════════════════════════════════════════════════════════════════════════════

const PRE_PRIMARY_CLASS_CSS = `
.ppc-sheet {
  padding: 6px 12px;
  font-size: var(--ppcfs, 10px);
  color: #0f172a;
}
.ppc-frame {
  border: 2px solid #0f172a;
  border-radius: 12px;
  padding: 8px 12px;
  background: #ffffff;
}
.ppc-sheet-spacious {
  min-height: 996px;
  height: auto !important;
  padding: 5px 10px !important;
}
.ppc-sheet-spacious .ppc-frame {
  min-height: 982px;
  height: auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 8px 12px;
}
.ppc-page-stack {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 5px;
}
.ppc-masthead {
  text-align: center;
  padding-bottom: 1px;
  flex-shrink: 0;
}
.ppc-school-title {
  font-size: clamp(14px, calc(var(--ppcfs, 10px) * 1.5), 20px);
  font-weight: 900;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: #0f172a;
  line-height: 1.1;
}
.ppc-school-sub {
  font-size: clamp(8.5px, calc(var(--ppcfs, 10px) * 0.86), 11px);
  font-weight: 700;
  color: #334155;
  margin-top: 1px;
}
.ppc-exam-title {
  font-size: clamp(9.5px, calc(var(--ppcfs, 10px) * 1.02), 13px);
  font-weight: 800;
  color: #0f172a;
  margin-top: 2px;
}
.ppc-info-strip {
  margin-top: 3px;
  border: 1.4px solid #0f172a;
  border-radius: 7px;
  background: #eaf1f8;
  padding: 3.5px 9px;
  font-size: calc(var(--ppcfs, 10px) - 0.5px);
}
.ppc-bw .ppc-info-strip {
  background: #f8fafc;
}
.ppc-info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-weight: 800;
}
.ppc-info-row + .ppc-info-row {
  margin-top: 2.5px;
  padding-top: 2.5px;
  border-top: 1px dashed #94a3b8;
  font-weight: 700;
}
.ppc-fill-line {
  display: inline-block;
  border-bottom: 1.3px solid #0f172a;
  min-width: 140px;
  height: 11px;
  vertical-align: bottom;
}
.ppc-sec-card {
  margin-top: 3px;
  border: 0;
  border-radius: 0;
  background: transparent;
  break-inside: avoid;
}
.ppc-sheet-spacious .ppc-sec-card {
  margin-top: 1px;
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
}
.ppc-sec-head {
  background: #dce7f3;
  border-bottom: 1.6px solid #0f172a;
  border-radius: 5px;
  padding: 3px 9px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}
.ppc-bw .ppc-sec-head {
  background: #f1f5f9;
}
.ppc-sec-title {
  font-size: calc(var(--ppcfs, 10px) + 1.3px);
  font-weight: 900;
  color: #0f172a;
}
.ppc-sec-body {
  padding: 4px 2px 1px;
}
.ppc-sheet-spacious .ppc-sec-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px 2px 1px;
}
.ppc-block + .ppc-block {
  margin-top: 2px;
  padding-top: 4px;
  border-top: 1px dashed #cbd5e1;
}
.ppc-sheet-spacious .ppc-block + .ppc-block {
  margin-top: 1px;
  padding-top: 4px;
}
.ppc-block-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  font-weight: 800;
  font-size: var(--ppcfs, 10px);
  margin-bottom: 2.5px;
  color: #0f172a;
}
.ppc-block-marks {
  font-size: calc(var(--ppcfs, 10px) - 1px);
  font-weight: 800;
  white-space: nowrap;
  color: #1e293b;
}
.ppc-seq-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 2.5px 5.5px;
  align-items: center;
  font-weight: 900;
  font-size: calc(var(--ppcfs, 10px) + 1px);
  padding: 1px 2px;
}
.ppc-seq-tok {
  min-width: 16px;
  text-align: center;
}
.ppc-seq-blank {
  display: inline-block;
  min-width: 2.3em;
  height: 1.35em;
  border-bottom: 1.6px solid #0f172a;
  background: transparent;
}
.ppc-match-tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--ppcfs, 10px);
}
.ppc-match-tbl th {
  font-size: calc(var(--ppcfs, 10px) - 1px);
  font-weight: 800;
  text-align: left;
  padding: 1.5px 6px 2.5px;
  color: #334155;
  border-bottom: 1px solid #cbd5e1;
}
.ppc-match-tbl td {
  padding: 2px 6px;
  font-weight: 800;
  vertical-align: middle;
}
.ppc-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #0f172a;
}
.ppc-pic-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 3px;
}
.ppc-pic-grid-2 {
  grid-template-columns: 1fr 1fr;
  gap: 3px 12px;
}
.ppc-pic-grid-3 {
  grid-template-columns: repeat(3, 1fr);
  gap: 3px 10px;
}
.ppc-pic-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 0.14em 0.2em;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.ppc-sheet-spacious .ppc-pic-row {
  padding: 0.14em 0.2em;
}
.ppc-pic-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  flex-shrink: 0;
}
.ppc-ans-line {
  flex: 1;
  min-width: 34px;
  height: 1.35em;
  border-bottom: 1.35px solid #0f172a;
}
.ppc-ans-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3.4em;
  height: 2.0em;
  border: 1.6px solid #0f172a;
  border-radius: 5px;
  background: #ffffff;
  font-weight: 900;
}
.ppc-count-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0.18em 0.2em;
  border: 0;
  border-bottom: 1px dashed #e2e8f0;
  border-radius: 0;
  background: transparent;
  margin-bottom: 1px;
}
.ppc-count-row:last-child {
  border-bottom: 0;
  margin-bottom: 0;
}
.ppc-count-objs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}
.ppc-vowel-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  align-items: center;
  padding: 1px 2px;
}
.ppc-vowel-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.15em;
  height: 2.15em;
  border: 1.5px dashed #64748b;
  border-radius: 999px;
  font-weight: 900;
  font-size: calc(var(--ppcfs, 10px) + 1px);
}
.ppc-chip {
  display: inline-block;
  padding: 1px 5.5px;
  border: 1.25px solid #0f172a;
  border-radius: 4px;
  background: #ffffff;
  font-weight: 900;
}
.ppc-assess-box {
  margin-top: 4px;
  border: 1.6px solid #0f172a;
  border-radius: 8px;
  overflow: hidden;
  break-inside: avoid;
  flex-shrink: 0;
}
.ppc-assess-head {
  background: #dce7f3;
  padding: 3.5px 9px;
  font-weight: 900;
  font-size: calc(var(--ppcfs, 10px) + 0.3px);
  border-bottom: 1.4px solid #0f172a;
}
.ppc-bw .ppc-assess-head {
  background: #f1f5f9;
}
.ppc-assess-tbl {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--ppcfs, 10px);
}
.ppc-assess-tbl th,
.ppc-assess-tbl td {
  border: 1px solid #94a3b8;
  padding: 3px 8px;
}
.ppc-assess-tbl th {
  background: #f8fafc;
  font-weight: 800;
  text-align: left;
}
.ppc-sign-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  padding: 12px 12px 5px;
  font-weight: 800;
  font-size: var(--ppcfs, 10px);
}
.ppc-key-table {
  width: 100%;
  flex: 1;
  border-collapse: collapse;
  font-size: 10px;
}
.ppc-key-table th {
  background: #f1f5f9;
  color: #0f172a;
  font-weight: 800;
  text-align: left;
  padding: 6px 8px;
  border: 1px solid #cbd5e1;
}
.ppc-key-table td {
  padding: 5.5px 8px;
  border: 1px solid #cbd5e1;
  vertical-align: middle;
  line-height: 1.32;
  color: #1e293b;
}
.ppc-key-table .key-badge {
  font-size: 10px;
  padding: 1.5px 7px;
}
`;

export type PrePrimaryLayoutMode = "auto" | "2page" | "3page" | "1page";

export interface PrePrimaryPaginatedSectionChunk {
  section: PrePrimaryPaperSection;
  displayTitle: string;
  blocks: PrePrimaryPaperBlock[];
  startBlockIndex: number;
}

export interface PrePrimaryClassPagePlan {
  pageNumber: number;
  chunks: PrePrimaryPaginatedSectionChunk[];
  includeAssessBox: boolean;
}

export function computePrePrimaryArtSize(fontSizePx: number, spacious: boolean): number {
  const fs = Math.max(7.5, Math.min(13, Number(fontSizePx || 10.5)));
  return Math.round(spacious ? Math.max(18, Math.min(31, fs * 2.2)) : Math.max(16, Math.min(24, fs * 1.95)));
}

function estimatePrePrimaryBlockHeightPx(
  block: PrePrimaryPaperBlock,
  fontSizePx: number,
  spacious: boolean
): number {
  const fs = Math.max(7.5, Math.min(13, Number(fontSizePx || 10.5)));
  const artSize = computePrePrimaryArtSize(fs, spacious);
  const headH = Math.round(fs * 1.4 + 4);
  const rowH = Math.max(artSize + 4, Math.round(fs * 1.65 + 4));

  switch (block.kind) {
    case "missing_seq": {
      const approxRows = Math.max(1, Math.ceil(block.tokens.length / (fs >= 11.5 ? 9 : 11)));
      return headH + approxRows * Math.round(fs * 1.8 + 4) + 3;
    }
    case "match_pairs":
      return headH + 17 + block.rows.length * Math.max(artSize + 3, Math.round(fs * 1.65 + 4)) + 3;
    case "opposite_match":
      return headH + 17 + block.rows.length * Math.round(fs * 1.6 + 4) + 3;
    case "picture_prompts": {
      const cols = block.rows.length >= 4 || block.columns === 2 ? 2 : 1;
      return headH + Math.ceil(block.rows.length / cols) * (rowH + 3) + 2;
    }
    case "small_caps_map":
      return headH + Math.ceil(block.items.length / 3) * Math.round(fs * 1.8 + 6) + 2;
    case "circle_vowels": {
      const perRow = fs >= 11.5 ? 10 : 12;
      return headH + Math.ceil(block.letters.length / perRow) * Math.round(fs * 2.15 + 6) + 2;
    }
    case "join_words": {
      const cols = block.items.length >= 4 ? 2 : 1;
      return headH + Math.ceil(block.items.length / cols) * (rowH + 3) + 2;
    }
    case "rhyming_pair": {
      const cols = block.items.length >= 3 ? 2 : 1;
      return headH + Math.ceil(block.items.length / cols) * (rowH + 3) + 2;
    }
    case "count_objects":
    case "visual_add_sub":
      return headH + block.items.length * Math.max(artSize + 6, Math.round(fs * 1.9 + 6)) + 2;
    case "before_after_between":
    case "compare_sign": {
      const cols = block.items.length >= 5 ? 3 : 2;
      return headH + Math.ceil(block.items.length / cols) * Math.max(24, Math.round(fs * 1.95 + 6)) + 2;
    }
    case "matra_words": {
      const cols = block.items.length >= 4 ? 2 : 1;
      return headH + Math.ceil(block.items.length / cols) * (rowH + 3) + 2;
    }
    case "write_lines": {
      const cols =
        block.columns === 2 || block.items.length >= 3
          ? 2
          : block.items.length >= 5 && fs <= 9.5
          ? 3
          : 1;
      return headH + Math.ceil(block.items.length / cols) * (rowH + 3) + 2;
    }
  }
}

export function cleanPrePrimarySessionLabel(sessionLabel?: string): string {
  return String(sessionLabel || "")
    .trim()
    .replace(/^(?:(?:academic\s+)?session\s*[-–—:]*\s*)+/gi, "")
    .trim();
}

export function resolvePrePrimaryEffectiveTitle(
  paper: PrePrimaryClassPaper,
  examTitleOverride?: string,
  sessionLabel?: string
): string {
  const cleanSess = cleanPrePrimarySessionLabel(sessionLabel);
  let baseTitle = ((examTitleOverride || "").trim() || paper.examTitle)
    .replace(/(?:(?:academic\s+)?session\s*)+/gi, "Session ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!cleanSess) return baseTitle;
  if (/202[0-9][–-]2[0-9]/.test(baseTitle)) {
    baseTitle = baseTitle.replace(/202[0-9][–-]2[0-9]/g, cleanSess);
  } else if (!baseTitle.toLowerCase().includes("session")) {
    baseTitle = `${baseTitle} — Session ${cleanSess}`;
  } else if (!baseTitle.includes(cleanSess)) {
    baseTitle = `${baseTitle} ${cleanSess}`.trim();
  }
  return baseTitle
    .replace(/\bSession\s+(?:Academic\s+)?Session\b/gi, "Session")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function paginatePrePrimaryClassPaper(params: {
  paper: PrePrimaryClassPaper;
  layoutMode: PrePrimaryLayoutMode;
  fontSizePx: number;
  hasAddress?: boolean;
  hasContact?: boolean;
}): PrePrimaryClassPagePlan[] {
  const { paper, layoutMode, fontSizePx, hasAddress = true, hasContact = true } = params;
  const fs = Math.max(7.5, Math.min(13, Number(fontSizePx || 10.5)));

  if (layoutMode === "1page") {
    return [
      {
        pageNumber: 1,
        chunks: paper.sections.map((s) => ({
          section: s,
          displayTitle: `${s.title} (${s.marks} Marks)`,
          blocks: s.blocks,
          startBlockIndex: 0,
        })),
        includeAssessBox: true,
      },
    ];
  }

  const spacious = true;
  const PAGE_BODY_BUDGET = 932; // Safe content budget inside 982px-frame + footer on A4 (1122px)
  const mastheadH =
    108 +
    Math.round(Math.max(0, fs - 10) * 5) +
    (hasAddress ? 12 : 0) +
    (hasContact ? 11 : 0);
  const contBarH = 30;
  const assessBoxH = Math.round(80 + paper.sections.length * (13 + fs * 0.6) + fs * 1.0);

  const secHeadOverhead = Math.round(fs * 1.7 + 16);
  const getBlockH = (b: PrePrimaryPaperBlock) => estimatePrePrimaryBlockHeightPx(b, fs, spacious) + 4;
  const getSectionH = (s: PrePrimaryPaperSection) =>
    secHeadOverhead + s.blocks.reduce((sum, b) => sum + getBlockH(b), 0);

  // Put Teacher's Assessment Box cleanly on Page 1 for 2-page & auto modes (as well as UKG) so Page 1 (Section A + Marks) and Page 2 (Sections B+C) stay balanced
  const preferAssessOnPage1 =
    paper.classKey === "UKG" || layoutMode === "2page" || layoutMode === "auto";
  const page1Budget = preferAssessOnPage1
    ? Math.max(520, PAGE_BODY_BUDGET - assessBoxH - 6)
    : PAGE_BODY_BUDGET;
  const getPageBudget = (pageIdx: number) => (pageIdx === 0 ? page1Budget : PAGE_BODY_BUDGET);

  // Explicit spacious 3-page layout (1 section per page if each section fits on 1 page; else splits blocks safely)
  if (layoutMode === "3page") {
    const pages: Array<{
      chunks: PrePrimaryPaginatedSectionChunk[];
      usedH: number;
      includeAssessBox: boolean;
    }> = [];
    paper.sections.forEach((sec, idx) => {
      const targetIdx = pages.length;
      const startUsed = idx === 0 ? mastheadH : contBarH;
      const curBudget = getPageBudget(targetIdx);
      const fullH = getSectionH(sec);
      if (startUsed + fullH <= curBudget) {
        pages.push({
          chunks: [
            {
              section: sec,
              displayTitle: `${sec.title} (${sec.marks} Marks)`,
              blocks: sec.blocks,
              startBlockIndex: 0,
            },
          ],
          usedH: startUsed + fullH,
          includeAssessBox: targetIdx === 0 && preferAssessOnPage1,
        });
      } else {
        // Split oversized section cleanly across block boundaries
        let curBlocks: PrePrimaryPaperBlock[] = [];
        let curH = startUsed + secHeadOverhead;
        let partIdx = 0;
        let startIdx = 0;
        sec.blocks.forEach((blk, bi) => {
          const bh = getBlockH(blk);
          const activeBudget = getPageBudget(pages.length);
          if (curBlocks.length > 0 && curH + bh > activeBudget) {
            const pIdx = pages.length;
            pages.push({
              chunks: [
                {
                  section: sec,
                  displayTitle:
                    partIdx === 0
                      ? `${sec.title} (${sec.marks} Marks)`
                      : `${sec.title} (Contd.)`,
                  blocks: curBlocks,
                  startBlockIndex: startIdx,
                },
              ],
              usedH: curH,
              includeAssessBox: pIdx === 0 && preferAssessOnPage1,
            });
            curBlocks = [];
            startIdx = bi;
            partIdx += 1;
            curH = contBarH + secHeadOverhead;
          }
          curBlocks.push(blk);
          curH += bh;
        });
        if (curBlocks.length > 0) {
          const pIdx = pages.length;
          pages.push({
            chunks: [
              {
                section: sec,
                displayTitle:
                  partIdx === 0
                    ? `${sec.title} (${sec.marks} Marks)`
                    : `${sec.title} (Contd.)`,
                blocks: curBlocks,
                startBlockIndex: startIdx,
              },
            ],
            usedH: curH,
            includeAssessBox: pIdx === 0 && preferAssessOnPage1,
          });
        }
      }
    });

    if (preferAssessOnPage1 && pages[0]) {
      pages[0].includeAssessBox = true;
    } else if (pages.length > 0) {
      const lastPage = pages[pages.length - 1];
      if (lastPage.usedH + assessBoxH + 6 <= PAGE_BODY_BUDGET) {
        lastPage.includeAssessBox = true;
      } else if (pages[0].usedH + assessBoxH + 6 <= PAGE_BODY_BUDGET) {
        pages[0].includeAssessBox = true;
      } else {
        pages.push({
          chunks: [],
          usedH: contBarH + assessBoxH,
          includeAssessBox: true,
        });
      }
    }
    return pages.map((p, i) => ({
      pageNumber: i + 1,
      chunks: p.chunks,
      includeAssessBox: p.includeAssessBox,
    }));
  }

  // Smart Auto / 2-Page Flow: box-free layout puts Section A + Marks Box on Page 1 and Sections B + C on Page 2 cleanly
  const forceMaxTwoPages = layoutMode === "2page";
  const pages: Array<{
    chunks: PrePrimaryPaginatedSectionChunk[];
    usedH: number;
    includeAssessBox: boolean;
  }> = [{ chunks: [], usedH: mastheadH, includeAssessBox: preferAssessOnPage1 }];

  const canAddPage = () => !forceMaxTwoPages || pages.length < 2;
  const startNewPage = () => {
    pages.push({ chunks: [], usedH: contBarH, includeAssessBox: false });
  };

  for (const sec of paper.sections) {
    const wholeH = getSectionH(sec) + 4;
    let current = pages[pages.length - 1];
    let currentBudget = getPageBudget(pages.length - 1);

    // Fits whole on current page?
    if (current.usedH + wholeH <= currentBudget) {
      current.chunks.push({
        section: sec,
        displayTitle: `${sec.title} (${sec.marks} Marks)`,
        blocks: sec.blocks,
        startBlockIndex: 0,
      });
      current.usedH += wholeH;
      continue;
    }

    // Doesn't fit on current page: if current page has content & we can open a new page where whole section fits, move whole section there
    if (
      canAddPage() &&
      current.chunks.length > 0 &&
      contBarH + wholeH <= PAGE_BODY_BUDGET
    ) {
      startNewPage();
      current = pages[pages.length - 1];
      current.chunks.push({
        section: sec,
        displayTitle: `${sec.title} (${sec.marks} Marks)`,
        blocks: sec.blocks,
        startBlockIndex: 0,
      });
      current.usedH += wholeH;
      continue;
    }

    // If strict 2-page mode & already on page 2, append section cleanly on page 2 without spawning page 3
    if (!canAddPage()) {
      current.chunks.push({
        section: sec,
        displayTitle: `${sec.title} (${sec.marks} Marks)`,
        blocks: sec.blocks,
        startBlockIndex: 0,
      });
      current.usedH += wholeH;
      continue;
    }

    // Otherwise split cleanly across block boundaries
    let curBlocks: PrePrimaryPaperBlock[] = [];
    let partIdx = 0;
    let startIdx = 0;

    if (
      canAddPage() &&
      current.chunks.length > 0 &&
      current.usedH + secHeadOverhead + getBlockH(sec.blocks[0]) > currentBudget
    ) {
      startNewPage();
      current = pages[pages.length - 1];
      currentBudget = getPageBudget(pages.length - 1);
    }

    current.usedH += secHeadOverhead;

    sec.blocks.forEach((blk, bi) => {
      const bh = getBlockH(blk);
      currentBudget = getPageBudget(pages.length - 1);
      if (canAddPage() && curBlocks.length > 0 && current.usedH + bh > currentBudget) {
        current.chunks.push({
          section: sec,
          displayTitle:
            partIdx === 0 ? `${sec.title} (${sec.marks} Marks)` : `${sec.title} (Contd.)`,
          blocks: curBlocks,
          startBlockIndex: startIdx,
        });
        curBlocks = [];
        startIdx = bi;
        partIdx += 1;
        startNewPage();
        current = pages[pages.length - 1];
        current.usedH += secHeadOverhead;
      }
      curBlocks.push(blk);
      current.usedH += bh;
    });

    if (curBlocks.length > 0) {
      current.chunks.push({
        section: sec,
        displayTitle:
          partIdx === 0 ? `${sec.title} (${sec.marks} Marks)` : `${sec.title} (Contd.)`,
        blocks: curBlocks,
        startBlockIndex: startIdx,
      });
      current.usedH += 4;
    }
  }

  if (preferAssessOnPage1 && pages[0]) {
    pages[0].includeAssessBox = true;
  } else {
    const last = pages[pages.length - 1];
    if (last.usedH + assessBoxH + 6 <= PAGE_BODY_BUDGET) {
      last.includeAssessBox = true;
    } else if (pages[0] && pages[0].usedH + assessBoxH + 6 <= PAGE_BODY_BUDGET) {
      pages[0].includeAssessBox = true;
    } else if (canAddPage()) {
      pages.push({ chunks: [], usedH: contBarH + assessBoxH, includeAssessBox: true });
    } else if (pages[0]) {
      pages[0].includeAssessBox = true;
    }
  }

  return pages.map((p, i) => ({
    pageNumber: i + 1,
    chunks: p.chunks,
    includeAssessBox: p.includeAssessBox,
  }));
}

function renderPrePrimaryBlockHtml(
  block: PrePrimaryPaperBlock,
  bwPrint: boolean,
  spacious: boolean,
  fontSizePx = 10.5
): string {
  const artSize = computePrePrimaryArtSize(fontSizePx, spacious);
  const header = `
    <div class="ppc-block-head">
      <span>${escapeHtml(block.title)}</span>
      <span class="ppc-block-marks">(${block.marks} Marks)</span>
    </div>
  `;

  switch (block.kind) {
    case "missing_seq": {
      const items = block.tokens
        .map((t) =>
          t.blank
            ? `<span class="ppc-seq-blank"></span>`
            : `<span class="ppc-seq-tok">${escapeHtml(t.value)}</span>`
        )
        .join(`<span style="color:#64748b;font-weight:700;">,</span>`);
      return `<div class="ppc-block">${header}<div class="ppc-seq-wrap">${items}</div></div>`;
    }

    case "match_pairs": {
      const rows = block.rows
        .map(
          (r) => `
          <tr>
            <td style="width:40%;">
              <span style="display:inline-flex;align-items:center;gap:6px;">
                ${r.leftArt ? `<span class="ppc-pic-box">${renderPrePrimaryArtSvg(r.leftArt, { size: Math.max(16, artSize - 4), color: r.leftColor, bw: bwPrint })}</span>` : ""}
                <span>${escapeHtml(r.leftText)}</span>
              </span>
            </td>
            <td style="width:10%;text-align:center;"><span class="ppc-dot"></span></td>
            <td style="width:10%;text-align:center;"><span class="ppc-dot"></span></td>
            <td style="width:40%;">
              <span style="display:inline-flex;align-items:center;gap:6px;">
                ${r.rightArt ? `<span class="ppc-pic-box">${renderPrePrimaryArtSvg(r.rightArt, { size: Math.max(16, artSize - 4), color: r.rightColor, bw: bwPrint })}</span>` : ""}
                <span>${escapeHtml(r.rightText)}</span>
              </span>
            </td>
          </tr>
        `
        )
        .join("");
      return `
        <div class="ppc-block">
          ${header}
          <table class="ppc-match-tbl">
            <thead>
              <tr>
                <th>${escapeHtml(block.leftHeader)}</th>
                <th></th>
                <th></th>
                <th>${escapeHtml(block.rightHeader)}</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    }

    case "picture_prompts": {
      const colsClass =
        block.rows.length >= 4 || block.columns === 2
          ? "ppc-pic-grid ppc-pic-grid-2"
          : "ppc-pic-grid";
      const rows = block.rows
        .map(
          (r) => `
          <div class="ppc-pic-row">
            <span class="ppc-pic-box">${renderPrePrimaryArtSvg(r.art, { size: artSize, color: r.color, bw: bwPrint })}</span>
            <strong style="white-space:nowrap;">${escapeHtml(r.prompt)}</strong>
            <div class="ppc-ans-line"></div>
          </div>
        `
        )
        .join("");
      return `<div class="ppc-block">${header}<div class="${colsClass}">${rows}</div></div>`;
    }

    case "small_caps_map": {
      const rows = block.items
        .map(
          (it) => `
          <div class="ppc-pic-row">
            <strong style="font-size:1.12em;min-width:20px;">${escapeHtml(it.capital)}</strong>
            <span>→</span>
            <div class="ppc-ans-line"></div>
          </div>
        `
        )
        .join("");
      return `<div class="ppc-block">${header}<div class="ppc-pic-grid ppc-pic-grid-3">${rows}</div></div>`;
    }

    case "circle_vowels": {
      const pills = block.letters
        .map((l) => `<span class="ppc-vowel-pill">${escapeHtml(l.letter)}</span>`)
        .join("");
      return `<div class="ppc-block">${header}<div class="ppc-vowel-row">${pills}</div></div>`;
    }

    case "join_words": {
      const colsClass = block.items.length >= 4 ? "ppc-pic-grid ppc-pic-grid-2" : "ppc-pic-grid";
      const rows = block.items
        .map(
          (it) => `
          <div class="ppc-pic-row">
            ${it.art ? `<span class="ppc-pic-box">${renderPrePrimaryArtSvg(it.art, { size: Math.max(16, artSize - 2), color: it.color, bw: bwPrint })}</span>` : ""}
            <div style="display:flex;align-items:center;gap:3px;flex-wrap:nowrap;">
              ${it.parts.map((p) => `<span class="ppc-chip">${escapeHtml(p)}</span>`).join(`<strong>+</strong>`)}
              <strong>=</strong>
            </div>
            <div class="ppc-ans-line"></div>
          </div>
        `
        )
        .join("");
      return `<div class="ppc-block">${header}<div class="${colsClass}">${rows}</div></div>`;
    }

    case "rhyming_pair": {
      const colsClass = block.items.length >= 3 ? "ppc-pic-grid ppc-pic-grid-2" : "ppc-pic-grid";
      const rows = block.items
        .map(
          (it) => `
          <div class="ppc-pic-row">
            <span class="ppc-pic-box">${renderPrePrimaryArtSvg(it.art, { size: Math.max(16, artSize - 2), color: it.color, bw: bwPrint })}</span>
            <strong style="white-space:nowrap;">${escapeHtml(it.baseWord)} →</strong>
            <div class="ppc-ans-line"></div>
            <span>,</span>
            <div class="ppc-ans-line"></div>
          </div>
        `
        )
        .join("");
      return `<div class="ppc-block">${header}<div class="${colsClass}">${rows}</div></div>`;
    }

    case "opposite_match": {
      const rows = block.rows
        .map(
          (r) => `
          <tr>
            <td style="width:40%;">${escapeHtml(r.word)}</td>
            <td style="width:10%;text-align:center;"><span class="ppc-dot"></span></td>
            <td style="width:10%;text-align:center;"><span class="ppc-dot"></span></td>
            <td style="width:40%;">${escapeHtml(r.rightWord)}</td>
          </tr>
        `
        )
        .join("");
      return `
        <div class="ppc-block">
          ${header}
          <table class="ppc-match-tbl">
            <thead><tr><th>Word</th><th></th><th></th><th>Opposite</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    }

    case "count_objects": {
      const items = block.items
        .map((it) => {
          const svgs = Array.from({ length: it.count })
            .map(() =>
              renderPrePrimaryArtSvg(it.art, {
                size: Math.min(34, artSize + 3),
                color: it.color,
                bw: bwPrint,
              })
            )
            .join("");
          return `
            <div class="ppc-count-row">
              <div class="ppc-count-objs">${svgs}</div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <strong style="font-size:1.15em;">=</strong>
                <div class="ppc-ans-box"></div>
              </div>
            </div>
          `;
        })
        .join("");
      return `<div class="ppc-block">${header}${items}</div>`;
    }

    case "visual_add_sub": {
      const items = block.items
        .map((it) => {
          const leftIcons =
            it.art && it.left <= 6
              ? Array.from({ length: it.left })
                  .map(() =>
                    renderPrePrimaryArtSvg(it.art!, {
                      size: Math.max(15, artSize - 4),
                      color: it.color,
                      bw: bwPrint,
                    })
                  )
                  .join("")
              : "";
          const rightIcons =
            it.art && it.right <= 6
              ? Array.from({ length: it.right })
                  .map(() =>
                    renderPrePrimaryArtSvg(it.art!, {
                      size: Math.max(15, artSize - 4),
                      color: it.color,
                      bw: bwPrint,
                    })
                  )
                  .join("")
              : "";
          return `
            <div class="ppc-count-row">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="ppc-chip">${it.left}</span>
                ${leftIcons ? `<span style="display:inline-flex;gap:2px;">${leftIcons}</span>` : ""}
                <strong style="font-size:1.2em;">${escapeHtml(it.op)}</strong>
                <span class="ppc-chip">${it.right}</span>
                ${rightIcons ? `<span style="display:inline-flex;gap:2px;">${rightIcons}</span>` : ""}
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <strong style="font-size:1.15em;">=</strong>
                <div class="ppc-ans-box"></div>
              </div>
            </div>
          `;
        })
        .join("");
      return `<div class="ppc-block">${header}${items}</div>`;
    }

    case "before_after_between": {
      const rows = block.items
        .map((it) => {
          const blankBox = `<span class="ppc-ans-box" style="height:2.1em;width:3.8em;"></span>`;
          const cell = (val?: string, isBlank?: boolean) =>
            isBlank ? blankBox : `<span class="ppc-chip">${escapeHtml(val || "")}</span>`;
          return `
            <div class="ppc-pic-row" style="justify-content:center;gap:10px;">
              ${it.blankPos === "left" ? blankBox : it.left ? cell(it.left) : ""}
              ${it.blankPos === "middle" ? blankBox : it.middle ? cell(it.middle) : ""}
              ${it.blankPos === "right" ? blankBox : it.right ? cell(it.right) : ""}
            </div>
          `;
        })
        .join("");
      const colsClass = block.items.length >= 5 ? "ppc-pic-grid ppc-pic-grid-3" : "ppc-pic-grid ppc-pic-grid-2";
      return `<div class="ppc-block">${header}<div class="${colsClass}">${rows}</div></div>`;
    }

    case "compare_sign": {
      const rows = block.items
        .map(
          (it) => `
          <div class="ppc-pic-row" style="justify-content:center;gap:10px;">
            <strong style="font-size:1.1em;">${it.left}</strong>
            <span class="ppc-ans-box" style="width:3.0em;height:2.0em;"></span>
            <strong style="font-size:1.1em;">${it.right}</strong>
          </div>
        `
        )
        .join("");
      const colsClass = block.items.length >= 5 ? "ppc-pic-grid ppc-pic-grid-3" : "ppc-pic-grid ppc-pic-grid-2";
      return `<div class="ppc-block">${header}<div class="${colsClass}">${rows}</div></div>`;
    }

    case "matra_words": {
      const colsClass = block.items.length >= 4 ? "ppc-pic-grid ppc-pic-grid-2" : "ppc-pic-grid";
      const rows = block.items
        .map(
          (it) => `
          <div class="ppc-pic-row">
            ${it.art ? `<span class="ppc-pic-box">${renderPrePrimaryArtSvg(it.art, { size: Math.max(16, artSize - 2), color: it.color, bw: bwPrint })}</span>` : ""}
            <strong style="white-space:nowrap;">${escapeHtml(it.matraLabel)} →</strong>
            <div class="ppc-ans-line"></div>
          </div>
        `
        )
        .join("");
      return `<div class="ppc-block">${header}<div class="${colsClass}">${rows}</div></div>`;
    }

    case "write_lines": {
      const colsClass =
        block.columns === 2 || block.items.length >= 3
          ? "ppc-pic-grid ppc-pic-grid-2"
          : block.items.length >= 5 && fontSizePx <= 9.5
          ? "ppc-pic-grid ppc-pic-grid-3"
          : "ppc-pic-grid";
      const rows = block.items
        .map(
          (it) => `
          <div class="ppc-pic-row">
            ${it.art ? `<span class="ppc-pic-box">${renderPrePrimaryArtSvg(it.art, { size: artSize, color: it.color, bw: bwPrint })}</span>` : ""}
            <strong style="white-space:nowrap;">${escapeHtml(it.prompt)}</strong>
            <div class="ppc-ans-line"></div>
          </div>
        `
        )
        .join("");
      return `<div class="ppc-block">${header}<div class="${colsClass}">${rows}</div></div>`;
    }
  }
}

function renderPrePrimarySectionChunkHtml(
  chunk: PrePrimaryPaginatedSectionChunk,
  bwPrint: boolean,
  spacious: boolean,
  fontSizePx: number
): string {
  const cornerArt = renderPrePrimarySectionCornerArtSvg(chunk.section.key, { bw: bwPrint });
  const blocksHtml = chunk.blocks
    .map((b) => renderPrePrimaryBlockHtml(b, bwPrint, spacious, fontSizePx))
    .join("");
  return `
    <div class="ppc-sec-card">
      <div class="ppc-sec-head">
        <div class="ppc-sec-title">${escapeHtml(chunk.displayTitle)}</div>
        <div>${cornerArt}</div>
      </div>
      <div class="ppc-sec-body">${blocksHtml}</div>
    </div>
  `;
}

export interface PrePrimaryClassPaperBuildParams {
  school?: Partial<School> | null;
  paper: PrePrimaryClassPaper;
  mode: "full" | "questions_only";
  layoutMode?: PrePrimaryLayoutMode;
  bwPrint?: boolean;
  fontSizePx?: number;
  sessionLabel?: string;
  examTitleOverride?: string;
  schoolNameOverride?: string;
  schoolAddressOverride?: string;
}

export function buildPrePrimaryClassPaperHtmlBundle(
  params: PrePrimaryClassPaperBuildParams
): { pagesHtml: string[]; fullCss: string; docTitle: string } {
  const {
    school,
    paper,
    mode,
    layoutMode = "auto",
    bwPrint = false,
    fontSizePx = layoutMode === "1page" ? 8.5 : 10.5,
    sessionLabel,
    examTitleOverride,
    schoolNameOverride,
    schoolAddressOverride,
  } = params;

  const masthead = resolveExamPaperMasthead(school, {
    schoolNameOverride,
    schoolAddressOverride,
  });
  const schoolName = masthead.schoolName;
  const displaySession = cleanPrePrimarySessionLabel(sessionLabel) || cleanPrePrimarySessionLabel(paper.session);
  const examTitle = resolvePrePrimaryEffectiveTitle(paper, examTitleOverride, displaySession);
  const logoHtml = masthead.logoUrl
    ? `<img src="${escapeHtml(masthead.logoUrl)}" alt="" class="std-logo" style="${
        bwPrint ? "filter:grayscale(100%) contrast(1.25);" : ""
      }" />`
    : buildSchoolMonogramCrestSvg(schoolName, 60, false);

  const mastheadHtml = `
    <div class="ppc-masthead">
      <table class="std-masthead-tbl">
        <tr>
          <td style="width:68px;vertical-align:middle;text-align:left;">${logoHtml}</td>
          <td style="vertical-align:middle;text-align:center;">
            <div class="ppc-school-title">${escapeHtml(schoolName)}</div>
            ${masthead.address ? `<div class="ppc-school-sub">${escapeHtml(masthead.address)}</div>` : ""}
            ${masthead.contactLine ? `<div class="ppc-school-sub">${escapeHtml(masthead.contactLine)}</div>` : ""}
            <div class="ppc-exam-title">${escapeHtml(examTitle)}</div>
          </td>
          <td style="width:68px;vertical-align:middle;text-align:right;"></td>
        </tr>
      </table>
      <div class="ppc-info-strip">
        <div class="ppc-info-row">
          <span>Class: ${escapeHtml(paper.classLabel)}${displaySession ? ` · Session ${escapeHtml(displaySession)}` : ""}</span>
          <span>Time: ${escapeHtml(paper.timeAllowed)}</span>
          <span>Full Marks: ${paper.fullMarks}</span>
        </div>
        <div class="ppc-info-row">
          <span>Student&apos;s Name: <span class="ppc-fill-line"></span></span>
          <span>Roll No.: <span class="ppc-fill-line" style="min-width:65px;"></span></span>
          <span>Date: ____ / ____ / 202___</span>
        </div>
      </div>
    </div>
  `;

  const assessBoxHtml = `
    <div class="ppc-assess-box">
      <div class="ppc-assess-head">Teacher&apos;s Assessment Box</div>
      <table class="ppc-assess-tbl">
        <thead>
          <tr>
            <th>Subject</th>
            <th style="width:110px;text-align:center;">Max Marks</th>
            <th style="width:140px;text-align:center;">Marks Obtained</th>
          </tr>
        </thead>
        <tbody>
          ${paper.sections
            .map(
              (s) => `
            <tr>
              <td><strong>${escapeHtml(s.title.replace(/^Section [A-C]:\s*/i, ""))}</strong></td>
              <td style="text-align:center;font-weight:700;">${s.marks}</td>
              <td></td>
            </tr>
          `
            )
            .join("")}
          <tr>
            <td><strong>Total</strong></td>
            <td style="text-align:center;font-weight:900;">${paper.fullMarks}</td>
            <td></td>
          </tr>
        </tbody>
      </table>
      <div class="ppc-sign-row">
        <span>Teacher&apos;s Signature: _____________________</span>
        <span>Principal&apos;s Signature: _____________________</span>
      </div>
    </div>
  `;

  const bwCls = bwPrint ? "ppc-bw" : "";
  const pagesHtml: string[] = [];

  const pagePlans = paginatePrePrimaryClassPaper({
    paper,
    layoutMode,
    fontSizePx,
    hasAddress: Boolean(masthead.address),
    hasContact: Boolean(masthead.contactLine),
  });
  const totalQPages = pagePlans.length;
  const spacious = layoutMode !== "1page";

  for (const plan of pagePlans) {
    const isFirst = plan.pageNumber === 1;
    const isLast = plan.pageNumber === totalQPages;
    const topBarHtml = isFirst
      ? mastheadHtml
      : `
        <div class="cont-bar">
          <span class="cont-school">${escapeHtml(schoolName)}</span>
          <span>Class: ${escapeHtml(paper.classLabel)} · ${escapeHtml(examTitle)}</span>
          <span>Page ${plan.pageNumber} of ${totalQPages}</span>
        </div>
      `;
    const chunksHtml = plan.chunks
      .map((ch) => renderPrePrimarySectionChunkHtml(ch, bwPrint, spacious, fontSizePx))
      .join("");
    const sheetClass = spacious
      ? `exam-sheet ppc-sheet ppc-sheet-spacious ${bwCls}`
      : `exam-sheet ppc-sheet ${bwCls}`;

    pagesHtml.push(`
      <div class="${sheetClass}" style="--ppcfs:${fontSizePx}px;">
        <div class="ppc-frame">
          <div class="ppc-page-stack">
            ${topBarHtml}
            ${chunksHtml}
            ${plan.includeAssessBox ? assessBoxHtml : ""}
          </div>
          <div class="footer-note">
            <span><strong>${escapeHtml(schoolName)}</strong> · Class: ${escapeHtml(paper.classLabel)} · Session ${escapeHtml(displaySession)}</span>
            <span>Page ${plan.pageNumber} of ${totalQPages}${isLast ? ` · Full Marks: ${paper.fullMarks}` : " · Turn Over (P.T.O.)"}</span>
          </div>
        </div>
      </div>
    `);
  }

  if (mode === "full") {
    const answerRowsHtml = paper.sections
      .map((sec) => {
        const lines = sec.blocks
          .map((b) => {
            let ansText = "";
            if (b.kind === "missing_seq") {
              ansText = b.tokens
                .filter((t) => t.blank)
                .map((t) => t.answer)
                .join(", ");
            } else if (b.kind === "match_pairs") {
              ansText = b.rows.map((r) => r.answerText).join(" | ");
            } else if (b.kind === "picture_prompts") {
              ansText = b.rows.map((r) => `${r.prompt} ${r.answer}`).join(" | ");
            } else if (b.kind === "small_caps_map") {
              ansText = b.items.map((i) => `${i.capital}→${i.answer}`).join(", ");
            } else if (b.kind === "circle_vowels") {
              ansText = b.answerSummary;
            } else if (b.kind === "join_words") {
              ansText = b.items.map((i) => `${i.parts.join("+")}=${i.answer}`).join(" | ");
            } else if (b.kind === "rhyming_pair") {
              ansText = b.items.map((i) => `${i.baseWord}: ${i.answerExamples}`).join(" | ");
            } else if (b.kind === "opposite_match") {
              ansText = b.rows.map((r) => r.answer).join(" | ");
            } else if (b.kind === "count_objects") {
              ansText = b.items.map((i) => `${i.label}: ${i.count}`).join(", ");
            } else if (b.kind === "visual_add_sub") {
              ansText = b.items.map((i) => `${i.left}${i.op}${i.right}=${i.answer}`).join(" | ");
            } else if (b.kind === "before_after_between") {
              ansText = b.items.map((i) => i.answer).join(", ");
            } else if (b.kind === "compare_sign") {
              ansText = b.items.map((i) => `${i.left} ${i.answer} ${i.right}`).join(" | ");
            } else if (b.kind === "matra_words") {
              ansText = b.items.map((i) => `${i.matraLabel}: ${i.sampleAnswer}`).join(" | ");
            } else if (b.kind === "write_lines") {
              ansText = b.items.map((i) => `${i.prompt} ${i.answer}`).join(" | ");
            }
            return `
              <tr>
                <td style="font-weight:700;">${escapeHtml(b.title)}</td>
                <td style="text-align:center;font-weight:800;">${b.marks}</td>
                <td><span class="key-badge">${escapeHtml(ansText)}</span></td>
              </tr>
            `;
          })
          .join("");
        return `
          <tr>
            <th colspan="3" style="background:#e2e8f0;color:#0f172a;text-align:left;padding:6px 8px;">
              ${escapeHtml(sec.title)} (${sec.marks} Marks)
            </th>
          </tr>
          ${lines}
        `;
      })
      .join("");

    pagesHtml.push(`
      <div class="exam-sheet ppc-sheet ppc-sheet-spacious">
        <div class="ppc-frame">
          <div class="ppc-page-stack">
            <div class="key-banner" style="margin-bottom:4px;">
              <div>
                <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#fde68a;">${escapeHtml(schoolName)}</div>
                <div style="font-size:11px;font-weight:800;margin-top:2px;">EXAMINER ANSWER KEY &amp; MARKING GUIDE · CLASS ${escapeHtml(paper.classLabel.toUpperCase())}</div>
              </div>
              <div style="text-align:right;font-size:9.5px;color:#e2e8f0;font-weight:700;">
                Full Marks: ${paper.fullMarks}<br/>Session ${escapeHtml(displaySession)}
              </div>
            </div>
            <table class="ppc-key-table">
              <thead>
                <tr>
                  <th style="width:38%;">Question Item</th>
                  <th style="width:54px;text-align:center;">Marks</th>
                  <th>Official Model Answer</th>
                </tr>
              </thead>
              <tbody>${answerRowsHtml}</tbody>
            </table>
          </div>
          <div class="footer-note">
            <span><strong>${escapeHtml(schoolName)}</strong> · Official Examiner Key</span>
            <span>Class ${escapeHtml(paper.classLabel)} · Session ${escapeHtml(displaySession)} · ${paper.fullMarks} Marks</span>
          </div>
        </div>
      </div>
    `);
  }

  const fullCss = `${SHARED_PDF_CSS}\n${PRE_PRIMARY_PDF_CSS}\n${PRE_PRIMARY_CLASS_CSS}`;
  const safeCode = (school?.code || schoolName)
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 18);
  const docTitle = `${safeCode}_Class_${paper.classLabel}_PicturePaper_${mode === "full" ? "FullKey" : "Student"}`;

  return { pagesHtml, fullCss, docTitle };
}

export function printPrePrimaryClassPaperA4(
  params: PrePrimaryClassPaperBuildParams
): { invoked: boolean; insideIframe: boolean } {
  const { pagesHtml, fullCss, docTitle } = buildPrePrimaryClassPaperHtmlBundle(params);
  return mountAndPrintA4Sync(pagesHtml, fullCss, docTitle);
}

export async function downloadPrePrimaryClassPaperPdf(
  params: PrePrimaryClassPaperBuildParams
): Promise<void> {
  const { pagesHtml, fullCss, docTitle } = buildPrePrimaryClassPaperHtmlBundle(params);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const a4W = pdf.internal.pageSize.getWidth();
  const a4H = pdf.internal.pageSize.getHeight();

  for (let i = 0; i < pagesHtml.length; i++) {
    if (i > 0) pdf.addPage();
    const canvas = await renderHtmlToCanvasSafe(pagesHtml[i], fullCss, {
      widthPx: 794,
      heightPx: 1122,
      scale: 2,
      backgroundColor: "#ffffff",
    });
    const imgData = canvas.toDataURL("image/jpeg", 0.94);
    const ratio = canvas.height / Math.max(1, canvas.width);
    const rawHeightMm = a4W * ratio;
    const fitScale = rawHeightMm > a4H ? a4H / rawHeightMm : 1;
    const drawW = a4W * fitScale;
    const drawH = rawHeightMm * fitScale;
    pdf.addImage(imgData, "JPEG", (a4W - drawW) / 2, (a4H - drawH) / 2, drawW, drawH);
  }

  saveJsPdfDocument(pdf, docTitle);
}



