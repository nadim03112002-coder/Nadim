import DOMPurify from "dompurify";
import { safeOpenExternalUrl } from "./safeBrowserActions";

/**
 * Native A4 Portrait & Landscape Vector Print Utility.
 * Supports:
 * 1. Isolated hidden-iframe vector printing (zero app UI / zero Tailwind interference)
 * 2. Standalone Chrome tab / external Chrome browser printing via /api/print-document
 * 3. Android WebView PrintManager with explicit A4 Landscape / Portrait PrintAttributes
 * 4. Fallback #lmps-a4-print-portal on document.body for Ctrl+P / browser menu print
 */

const PORTAL_ID = "lmps-a4-print-portal";
const STYLE_ID = "lmps-a4-print-style";
const HIDDEN_IFRAME_ID = "lmps-hidden-print-iframe";

let activeCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let activeAfterPrintHandler: (() => void) | null = null;
let activeFocusHandler: (() => void) | null = null;

const scopedCssCache = new Map<string, string>();
const sanitizedHtmlCache = new Map<string, string>();

function fastStringHash(str: string): string {
  let h = 2166136261;
  const len = str.length;
  const step = len > 4000 ? Math.floor(len / 2000) : 1;
  for (let i = 0; i < len; i += step) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${len}_${(h >>> 0).toString(36)}`;
}

function sanitizePrintPagesCached(pagesHtml: string[]): string {
  const joined = pagesHtml.join("\n");
  const key = fastStringHash(joined);
  const cached = sanitizedHtmlCache.get(key);
  if (cached !== undefined) return cached;
  const clean = DOMPurify.sanitize(joined, {
    USE_PROFILES: { html: true, svg: true },
    ADD_ATTR: ["style", "class"],
    FORBID_TAGS: ["script", "iframe", "object", "embed"],
  });
  if (sanitizedHtmlCache.size > 16) sanitizedHtmlCache.clear();
  sanitizedHtmlCache.set(key, clean);
  return clean;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function splitTopLevelSelectors(selectorText: string): string[] {
  const result: string[] = [];
  let current = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote: string | null = null;

  for (let i = 0; i < selectorText.length; i++) {
    const ch = selectorText[i];
    if (quote) {
      current += ch;
      if (ch === "\\" && i + 1 < selectorText.length) {
        current += selectorText[++i];
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
    } else if (ch === "(") {
      parenDepth++;
      current += ch;
    } else if (ch === ")" && parenDepth > 0) {
      parenDepth--;
      current += ch;
    } else if (ch === "[") {
      bracketDepth++;
      current += ch;
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth--;
      current += ch;
    } else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      if (current.trim()) result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) result.push(current.trim());
  return result;
}

function scopeRegularSelector(sel: string, containerSelector: string): string | null {
  const s = sel.trim();
  if (!s) return null;
  if (
    s.includes("#root") ||
    s.includes("#pre-react-splash") ||
    s.includes('[role="dialog"]') ||
    s.includes("[data-sonner") ||
    /^body\s*>/.test(s)
  ) {
    return null;
  }
  if (s === "*" || s === "*, ::before, ::after" || s === "*, :before, :after") {
    return `${containerSelector}, ${containerSelector} *`;
  }
  if (s === ":root" || s === "html" || s === "body") {
    return containerSelector;
  }
  if (/^(html|body)(\.[A-Za-z0-9_-]+|\[[^\]]+\])+$/i.test(s)) {
    return containerSelector;
  }
  if (/^(html|body)\s+/i.test(s)) {
    return `${containerSelector} ${s.replace(/^(html|body)\s+/i, "")}`;
  }
  if (/^:root\s+/i.test(s)) {
    return `${containerSelector} ${s.replace(/^:root\s+/i, "")}`;
  }
  return `${containerSelector} ${s}`;
}

function scopeCssBlocksInternal(css: string, containerSelector: string): string {
  const rules: string[] = [];
  const len = css.length;
  let i = 0;

  while (i < len) {
    while (i < len && /\s/.test(css[i])) i++;
    if (i >= len) break;

    // Scan prelude until '{' or ';' (respecting quotes/parens)
    let preludeStart = i;
    let quote: string | null = null;
    let parenDepth = 0;
    let foundChar = "";
    while (i < len) {
      const ch = css[i];
      if (quote) {
        if (ch === "\\") i++;
        else if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"') {
        quote = ch;
      } else if (ch === "(") {
        parenDepth++;
      } else if (ch === ")" && parenDepth > 0) {
        parenDepth--;
      } else if (parenDepth === 0 && (ch === "{" || ch === ";")) {
        foundChar = ch;
        break;
      }
      i++;
    }

    const prelude = css.slice(preludeStart, i).trim();
    if (!foundChar) break;
    i++; // consume '{' or ';'

    if (foundChar === ";") {
      // Skip @charset, @import, @namespace, @layer ordering statements
      continue;
    }

    // Read balanced '{ ... }' block body
    const bodyStart = i;
    let braceDepth = 1;
    quote = null;
    while (i < len && braceDepth > 0) {
      const ch = css[i];
      if (quote) {
        if (ch === "\\") i++;
        else if (ch === quote) quote = null;
      } else if (ch === "'" || ch === '"') {
        quote = ch;
      } else if (ch === "{") {
        braceDepth++;
      } else if (ch === "}") {
        braceDepth--;
        if (braceDepth === 0) break;
      }
      i++;
    }
    const body = css.slice(bodyStart, i);
    if (i < len && css[i] === "}") i++;

    if (!prelude) continue;

    if (prelude.startsWith("@")) {
      const lower = prelude.toLowerCase();
      if (lower.startsWith("@page") || lower.startsWith("@property")) {
        continue;
      }
      if (
        lower.startsWith("@font-face") ||
        lower.startsWith("@keyframes") ||
        lower.startsWith("@-webkit-keyframes")
      ) {
        rules.push(`${prelude} {${body}}`);
        continue;
      }
      if (lower.startsWith("@media")) {
        if (/\bscreen\b/i.test(lower) && !/\bprint\b/i.test(lower)) {
          continue;
        }
        const innerScoped = scopeCssBlocksInternal(body, containerSelector);
        if (!innerScoped.trim()) continue;
        // Unwrap @media print directly (caller places output inside @media print)
        if (/^@media\s+print\b/i.test(lower)) {
          rules.push(innerScoped);
        } else {
          rules.push(`${prelude} {\n${innerScoped}\n}`);
        }
        continue;
      }
      if (lower.startsWith("@supports") || lower.startsWith("@layer")) {
        const innerScoped = scopeCssBlocksInternal(body, containerSelector);
        if (innerScoped.trim()) {
          rules.push(`${prelude} {\n${innerScoped}\n}`);
        }
        continue;
      }
      continue;
    }

    const scopedSelectors = splitTopLevelSelectors(prelude)
      .map((sel) => scopeRegularSelector(sel, containerSelector))
      .filter((sel): sel is string => Boolean(sel))
      .join(", ");

    if (scopedSelectors) {
      rules.push(`${scopedSelectors} {${body}}`);
    }
  }

  return rules.join("\n");
}

export function scopeCssToContainer(rawCss: string, containerSelector: string): string {
  const cleanInput = String(rawCss || "");
  if (!cleanInput.trim()) return "";
  const cacheKey = `${containerSelector}::${fastStringHash(cleanInput)}`;
  const cached = scopedCssCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const out = scopeCssBlocksInternal(stripCssComments(cleanInput), containerSelector);
  if (scopedCssCache.size > 24) scopedCssCache.clear();
  scopedCssCache.set(cacheKey, out);
  return out;
}

function clearPendingCleanupListeners() {
  if (activeCleanupTimer) {
    clearTimeout(activeCleanupTimer);
    activeCleanupTimer = null;
  }
  if (activeAfterPrintHandler && typeof window !== "undefined") {
    window.removeEventListener("afterprint", activeAfterPrintHandler);
    activeAfterPrintHandler = null;
  }
  if (activeFocusHandler && typeof window !== "undefined") {
    window.removeEventListener("focus", activeFocusHandler);
    activeFocusHandler = null;
  }
}

export function unmountA4PrintPortal(prevTitle?: string) {
  clearPendingCleanupListeners();
  try {
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("lmps-print-portal-mounted");
    }
    const portal = document.getElementById(PORTAL_ID);
    if (portal && portal.parentNode) portal.parentNode.removeChild(portal);
    const style = document.getElementById(STYLE_ID);
    if (style && style.parentNode) style.parentNode.removeChild(style);
    if (typeof prevTitle === "string") {
      document.title = prevTitle;
    }
  } catch {
    // ignore cleanup errors
  }
}

export function isRunningInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isNativeAndroidWebView(): boolean {
  try {
    return typeof window !== "undefined" && Boolean((window as any).LifeMakerAndroid);
  } catch {
    return false;
  }
}

export interface A4PrintPortalOptions {
  managedByOverlay?: boolean;
  preferChromeTabInIframe?: boolean;
}

function getOrientationPrintRules(
  orientation: "portrait" | "landscape",
  scopePrefix: string
): string {
  const prefix = scopePrefix ? `${scopePrefix} ` : "";
  if (orientation === "landscape") {
    return `
      ${prefix}.booklet-sheet {
        width: 100% !important;
        max-width: 289mm !important;
        height: 196mm !important;
        min-height: 0 !important;
        max-height: 198mm !important;
        padding: 0 !important;
        margin: 0 auto !important;
        background: #ffffff !important;
        overflow: hidden !important;
        page-break-after: always !important;
        break-after: page !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      ${prefix}.booklet-sheet:last-child {
        page-break-after: auto !important;
        break-after: auto !important;
      }
      ${prefix}.booklet-spread-tbl {
        width: 100% !important;
        height: 194mm !important;
        border-collapse: collapse !important;
        table-layout: fixed !important;
      }
      ${prefix}.booklet-half-cell {
        width: 49% !important;
        height: 194mm !important;
        vertical-align: top !important;
        padding: 0 !important;
        overflow: hidden !important;
      }
      ${prefix}.booklet-fold-gutter {
        width: 2% !important;
        height: 194mm !important;
        vertical-align: middle !important;
        text-align: center !important;
        padding: 0 !important;
        position: relative !important;
      }
      ${prefix}.booklet-fold-line {
        height: 190mm !important;
        border-left: 1px dashed #64748b !important;
        margin: 0 auto !important;
      }
      ${prefix}.booklet-slot {
        width: 100% !important;
        max-width: 135mm !important;
        height: 192mm !important;
        overflow: hidden !important;
        margin: 0 auto !important;
        position: relative !important;
      }
      ${prefix}.booklet-slot-scaler {
        width: 794px !important;
        height: 1122px !important;
        transform: scale(0.642) !important;
        transform-origin: top left !important;
      }
      ${prefix}.booklet-sheet .qp-sheet {
        width: 794px !important;
        height: 1122px !important;
        min-height: 1122px !important;
        padding: 14px 20px !important;
        page-break-after: auto !important;
        break-after: auto !important;
      }
      ${prefix}.booklet-sheet .qp-page-frame-tbl {
        width: 100% !important;
        height: 1090px !important;
        min-height: 1090px !important;
      }
      ${prefix}.booklet-sheet .exam-sheet {
        page-break-after: auto !important;
        break-after: auto !important;
      }
    `;
  }

  return `
    ${prefix}.exam-sheet {
      width: 100% !important;
      min-height: 0 !important;
      height: auto !important;
      padding: 0 !important;
      margin: 0 !important;
      background: #ffffff !important;
      page-break-after: always !important;
      break-after: page !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    ${prefix}.exam-sheet:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    ${prefix}.qp-sheet {
      width: 100% !important;
      height: 280mm !important;
      min-height: 280mm !important;
      max-height: 282mm !important;
      padding: 0 !important;
      overflow: hidden !important;
    }
    ${prefix}.ak-sheet,
    ${prefix}.qp-sheet.ak-sheet {
      height: auto !important;
      min-height: 262mm !important;
      max-height: none !important;
      overflow: visible !important;
      page-break-inside: auto !important;
      break-inside: auto !important;
    }
    ${prefix}.qp-page-frame-tbl {
      width: 100% !important;
      height: 279mm !important;
      min-height: 279mm !important;
      max-height: 280mm !important;
    }
    ${prefix}.ak-sheet .qp-page-frame-tbl {
      height: auto !important;
      min-height: 262mm !important;
      max-height: none !important;
    }
  `;
}

export function mountA4PrintPortal(
  pagesHtml: string[],
  rawCss: string,
  documentTitle?: string,
  orientation: "portrait" | "landscape" = "portrait",
  options?: A4PrintPortalOptions
): { previousTitle: string; portalEl: HTMLDivElement } {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("Print is only supported in browser environment.");
  }
  if (!pagesHtml || pagesHtml.length === 0) {
    throw new Error("No pages generated to print.");
  }

  (window as any).__lmNextPrintOrientation = orientation;
  (window as any).__lmNextPrintTitle = documentTitle || document.title || "";

  const existingPortal = document.getElementById(PORTAL_ID) as HTMLDivElement | null;
  const existingStyle = document.getElementById(STYLE_ID);
  const previousTitle =
    existingPortal?.dataset.prevTitle !== undefined
      ? existingPortal.dataset.prevTitle
      : document.title;

  const joinedPages = pagesHtml.join("\n");
  const signature = `${orientation}:${documentTitle || ""}:${pagesHtml.length}:${fastStringHash(joinedPages)}:${fastStringHash(rawCss || "")}`;
  if (existingPortal && existingStyle && existingPortal.dataset.signature === signature) {
    clearPendingCleanupListeners();
    if (options?.managedByOverlay) {
      existingPortal.dataset.managedByOverlay = "1";
    }
    return { previousTitle, portalEl: existingPortal };
  }

  unmountA4PrintPortal();

  const scopedCss = scopeCssToContainer(rawCss, `#${PORTAL_ID}`);
  const isLandscape = orientation === "landscape";

  const topLevelPageRule = isLandscape
    ? `@page { size: A4 landscape; margin: 4mm; background: #ffffff; }`
    : `@page { size: A4 portrait; margin: 5mm; background: #ffffff; }`;

  const orientationSpecificRules = getOrientationPrintRules(orientation, `#${PORTAL_ID}`);

  const styleEl = document.createElement("style");
  styleEl.id = STYLE_ID;
  styleEl.textContent = `
    ${topLevelPageRule}
    #${PORTAL_ID} {
      display: none !important;
    }
    @media print {
      :root:not(#__lmps_never__),
      html:not(#__lmps_never__),
      body:not(#__lmps_never__) {
        display: block !important;
        overflow: visible !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: none !important;
        height: auto !important;
        min-height: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        background-color: #ffffff !important;
        background-image: none !important;
        color: #0f172a !important;
        color-scheme: light !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #root,
      #pre-react-splash,
      body > *:not(#${PORTAL_ID}),
      body.lmps-print-portal-mounted > *:not(#${PORTAL_ID}),
      [role="dialog"],
      [data-sonner-toaster],
      [data-sonner-toast],
      .no-print {
        display: none !important;
        visibility: hidden !important;
      }
      #${PORTAL_ID} {
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
        overflow: visible !important;
        position: static !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: none !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #0f172a !important;
        color-scheme: light !important;
      }
      #${PORTAL_ID}, #${PORTAL_ID} * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        box-sizing: border-box;
      }
      #${PORTAL_ID} .no-print,
      #${PORTAL_ID} .print\\:hidden {
        display: none !important;
        visibility: hidden !important;
      }
      ${scopedCss}
      ${orientationSpecificRules}
    }
  `;

  const portalEl = document.createElement("div");
  portalEl.id = PORTAL_ID;
  // Exempt portal from Dark Mode and White Theme CSS overrides in src/app.css
  portalEl.className = "nst-isolated-print-light nst-isolated-modal nst-doc-preview";
  portalEl.dataset.prevTitle = previousTitle;
  portalEl.dataset.managedByOverlay = options?.managedByOverlay ? "1" : "0";
  portalEl.dataset.signature = signature;
  portalEl.innerHTML = sanitizePrintPagesCached(pagesHtml);
  Array.from(portalEl.querySelectorAll("img")).forEach((imgEl) => {
    const img = imgEl as HTMLImageElement;
    if (img.complete && img.naturalWidth === 0) {
      img.style.display = "none";
    } else {
      img.addEventListener(
        "error",
        () => {
          img.style.display = "none";
        },
        { once: true }
      );
    }
  });

  document.head.appendChild(styleEl);
  document.body.appendChild(portalEl);
  document.body.classList.add("lmps-print-portal-mounted");

  if (documentTitle) {
    document.title = documentTitle;
  }

  return { previousTitle, portalEl };
}

function buildIsolatedIframeHtml(
  pagesHtml: string[],
  rawCss: string,
  documentTitle: string,
  orientation: "portrait" | "landscape"
): string {
  const isLandscape = orientation === "landscape";
  const safeTitle = String(documentTitle || "Question_Paper_A4")
    .replace(/[<>&"]/g, " ")
    .trim();
  const pageRule = isLandscape
    ? `@page { size: A4 landscape; margin: 4mm; background: #ffffff; }`
    : `@page { size: A4 portrait; margin: 5mm; background: #ffffff; }`;
  const orientationRules = getOrientationPrintRules(orientation, "");

  const safeCss = String(rawCss || "").replace(/<\/style/gi, "/* style-end */");
  const safeBodyHtml = sanitizePrintPagesCached(pagesHtml);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="color-scheme" content="light" />
    <meta name="viewport" content="width=${isLandscape ? "1160" : "860"}, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <style>
      ${pageRule}
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      ${safeCss}
      :root:not(#__lmps_never__),
      html:not(#__lmps_never__),
      body:not(#__lmps_never__) {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        height: auto !important;
        background: #ffffff !important;
        background-color: #ffffff !important;
        background-image: none !important;
        color: #0f172a !important;
        color-scheme: light !important;
        font-family: Arial, Helvetica, "Noto Sans Devanagari", sans-serif;
      }
      .no-print, .print\\:hidden { display: none !important; }
      @media print {
        :root:not(#__lmps_never__),
        html:not(#__lmps_never__),
        body:not(#__lmps_never__) {
          overflow: visible !important;
          background: #ffffff !important;
          background-color: #ffffff !important;
        }
        ${orientationRules}
      }
    </style>
  </head>
  <body>
    ${safeBodyHtml}
  </body>
</html>`;
}

/**
 * Waits briefly for images inside the mounted portal + 2 animation frames so
 * Android WebView layout & bitmaps settle before PrintManager snapshots pages.
 */
async function waitForPortalImagesAndPaint(
  portalEl: HTMLElement,
  maxImgWaitMs = 650
): Promise<void> {
  try {
    const imgs = Array.from(portalEl.querySelectorAll("img")) as HTMLImageElement[];
    const pending = imgs.filter((img) => !img.complete);
    if (pending.length > 0) {
      await Promise.race([
        Promise.all(
          pending.map(
            (img) =>
              new Promise<void>((resolve) => {
                if (img.complete) return resolve();
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
              })
          )
        ),
        new Promise<void>((resolve) => setTimeout(resolve, maxImgWaitMs)),
      ]);
    }
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
  } catch {
    // ignore wait error
  }
}

function armPortalCleanupListeners(
  previousTitle: string,
  isOverlayManaged: boolean,
  invokedAt: number
): void {
  if (isOverlayManaged) return;

  let cleaned = false;
  const finishCleanup = () => {
    if (cleaned) return;
    const portal = document.getElementById(PORTAL_ID);
    if (portal?.dataset.managedByOverlay === "1") return;
    cleaned = true;
    unmountA4PrintPortal(previousTitle);
  };

  activeAfterPrintHandler = () => {
    const elapsed = Date.now() - invokedAt;
    if (elapsed < 3500) {
      if (activeCleanupTimer) clearTimeout(activeCleanupTimer);
      activeCleanupTimer = setTimeout(finishCleanup, 5000);
      return;
    }
    finishCleanup();
  };
  window.addEventListener("afterprint", activeAfterPrintHandler);

  activeFocusHandler = () => {
    const elapsed = Date.now() - invokedAt;
    if (elapsed >= 3500) {
      if (activeCleanupTimer) clearTimeout(activeCleanupTimer);
      activeCleanupTimer = setTimeout(finishCleanup, 1200);
    }
  };
  window.addEventListener("focus", activeFocusHandler);

  activeCleanupTimer = setTimeout(finishCleanup, 120000);
}

function invokeNativePrintBridge(
  orientation: "portrait" | "landscape",
  documentTitle?: string
): boolean {
  try {
    const bridge = (window as any).LifeMakerAndroid;
    const cleanTitle = documentTitle || "SCHOOL+ Document";
    (window as any).__lmNextPrintOrientation = orientation;
    (window as any).__lmNextPrintTitle = cleanTitle;

    if (typeof bridge?.printCurrentPageWithOptions === "function") {
      bridge.printCurrentPageWithOptions(orientation, cleanTitle);
      return true;
    }
    if (typeof bridge?.printCurrentPage === "function") {
      bridge.printCurrentPage();
      return true;
    }
    window.print();
    return true;
  } catch {
    return false;
  }
}

function ensureStandaloneHtmlViewportAndPrintCss(
  htmlDocument: string,
  orientation: "portrait" | "landscape"
): string {
  const isLandscape = orientation === "landscape";
  const injectHead = `<meta name="color-scheme" content="light" />
<meta name="viewport" content="width=${isLandscape ? "1160" : "860"}, initial-scale=1.0" />
<style>@page { size: A4 ${orientation}; background: #ffffff; } :root:not(#__lmps_never__), html:not(#__lmps_never__), body:not(#__lmps_never__) { background: #ffffff !important; background-color: #ffffff !important; color: #0f172a !important; color-scheme: light !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }</style>`;

  if (/<head[^>]*>/i.test(htmlDocument)) {
    return htmlDocument.replace(/<head([^>]*)>/i, `<head$1>\n${injectHead}`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />${injectHead}</head><body>${htmlDocument}</body></html>`;
}

/**
 * Unified Android APK printer for any full standalone HTML document (receipts, marksheets,
 * quick ID cards, reports, entrance forms, etc.).
 * 1. New APKs: uses isolated offscreen desktop WebView via LifeMakerAndroid.printHtml(...)
 * 2. Already-installed APKs: mounts clean portal into #lmps-a4-print-portal, waits for images
 *    & layout paint, and triggers Android PrintManager (printCurrentPageWithOptions / printCurrentPage).
 */
export async function printHtmlDocumentViaAndroidApk(
  htmlDocument: string,
  title = "SCHOOL_Document",
  orientation: "portrait" | "landscape" = "portrait"
): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const bridge = (window as any).LifeMakerAndroid;
  if (!bridge) return false;

  if (typeof bridge.printHtml === "function") {
    try {
      const normalizedHtml = ensureStandaloneHtmlViewportAndPrintCss(htmlDocument, orientation);
      bridge.printHtml(normalizedHtml, orientation, title);
      return true;
    } catch {
      // fall through to in-page portal
    }
  }

  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(htmlDocument, "text/html");
    const stylesCss = Array.from(parsed.querySelectorAll("style"))
      .map((s) => s.textContent || "")
      .filter(Boolean)
      .join("\n");
    const bodyStyle = parsed.body?.getAttribute("style") || "";
    const bodyClass = parsed.body?.getAttribute("class") || "";
    const rawBodyInner = parsed.body ? parsed.body.innerHTML : htmlDocument;
    const wrappedBody =
      bodyStyle || bodyClass
        ? `<div class="${bodyClass.replace(/"/g, "")}" style="${bodyStyle.replace(/"/g, "&quot;")}">${rawBodyInner}</div>`
        : rawBodyInner;

    const { previousTitle, portalEl } = mountA4PrintPortal(
      [wrappedBody],
      stylesCss,
      title,
      orientation
    );
    const invokedAt = Date.now();
    armPortalCleanupListeners(previousTitle, false, invokedAt);
    await waitForPortalImagesAndPaint(portalEl, 700);
    return invokeNativePrintBridge(orientation, title);
  } catch {
    return false;
  }
}

/**
 * Android APK printer for a DOM element already styled by the app's active Tailwind stylesheets
 * (avoiding re-parsing 300KB+ of Tailwind CSS when mounting in-page on already-installed APKs).
 */
export async function printDomHtmlViaAndroidApk(
  elementOuterHtml: string,
  fullStandaloneHtml: string,
  extraCss = "",
  title = "SCHOOL_Document",
  orientation: "portrait" | "landscape" = "portrait"
): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const bridge = (window as any).LifeMakerAndroid;
  if (!bridge) return false;

  if (typeof bridge.printHtml === "function") {
    try {
      bridge.printHtml(fullStandaloneHtml, orientation, title);
      return true;
    } catch {
      // fall through to in-page portal
    }
  }

  try {
    const stageHtml = `<div class="print-center-stage" style="display:flex;flex-direction:column;align-items:center;justify-content:flex-start;width:100%;">${elementOuterHtml}</div>`;
    const { previousTitle, portalEl } = mountA4PrintPortal(
      [stageHtml],
      extraCss,
      title,
      orientation
    );
    const invokedAt = Date.now();
    armPortalCleanupListeners(previousTitle, false, invokedAt);
    await waitForPortalImagesAndPaint(portalEl, 700);
    return invokeNativePrintBridge(orientation, title);
  } catch {
    return false;
  }
}

/**
 * Prints cleanly from an isolated off-screen iframe so #root, Tailwind CSS v4,
 * and A4PrintPreviewOverlay chrome NEVER appear in the printed output.
 */
function printCleanA4InIframe(
  pagesHtml: string[],
  rawCss: string,
  documentTitle: string,
  orientation: "portrait" | "landscape"
): boolean {
  if (typeof document === "undefined") return false;
  try {
    const existing = document.getElementById(HIDDEN_IFRAME_ID);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    const iframe = document.createElement("iframe");
    iframe.id = HIDDEN_IFRAME_ID;
    iframe.title = documentTitle || "A4 Print Document";
    iframe.style.position = "fixed";
    iframe.style.left = "-14000px";
    iframe.style.top = "0";
    iframe.style.width = orientation === "landscape" ? "1180px" : "840px";
    iframe.style.height = orientation === "landscape" ? "840px" : "1180px";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    const win = iframe.contentWindow;
    if (!doc || !win) return false;

    const htmlDoc = buildIsolatedIframeHtml(pagesHtml, rawCss, documentTitle, orientation);
    doc.open();
    doc.write(htmlDoc);
    doc.close();

    const cleanup = () => {
      try {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      } catch {}
    };

    const imgs = Array.from(doc.images || []);
    for (const img of imgs) {
      if (img.complete && img.naturalWidth === 0) {
        img.style.display = "none";
      } else {
        img.addEventListener(
          "error",
          () => {
            img.style.display = "none";
          },
          { once: true }
        );
      }
    }

    let triggered = false;
    const invokePrint = () => {
      if (triggered) return;
      triggered = true;
      try {
        for (const img of imgs) {
          if (!img.complete || img.naturalWidth === 0) {
            img.style.display = "none";
          }
        }
        win.onafterprint = () => {
          setTimeout(cleanup, 600);
        };
        win.focus();
        win.print();
      } catch {
        // fallback handled by caller
      } finally {
        setTimeout(cleanup, 90000);
      }
    };

    const allImgsReady = imgs.length === 0 || imgs.every((img) => img.complete);

    if (allImgsReady) {
      // Synchronous call preserves mobile Chrome user gesture
      invokePrint();
    } else {
      Promise.all(
        imgs.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) return resolve();
              img.addEventListener("load", () => resolve(), { once: true });
              img.addEventListener("error", () => resolve(), { once: true });
            })
        )
      ).finally(invokePrint);
      setTimeout(invokePrint, 750);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens the clean standalone A4 paper directly in Chrome (new browser tab via synchronous form POST,
 * or external Chrome Intent inside Android WebView APK) so the user gets full vector Chrome Print / Save as PDF.
 */
export async function openA4PrintInChrome(
  pagesHtml: string[],
  rawCss: string,
  documentTitle?: string,
  orientation: "portrait" | "landscape" = "portrait"
): Promise<{ opened: boolean; mode: "android_chrome" | "form_tab" | "failed" }> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { opened: false, mode: "failed" };
  }
  if (!pagesHtml || pagesHtml.length === 0) {
    return { opened: false, mode: "failed" };
  }

  const title = documentTitle || "Question_Paper_A4";
  const payloadObj = {
    pagesHtml,
    css: rawCss,
    title,
    orientation,
    autoPrint: true,
  };

  // Android WebView APK: upload payload to get a clean URL and launch Chrome browser Intent
  if (isNativeAndroidWebView()) {
    try {
      const res = await fetch("/api/print-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadObj),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.url) {
        const absoluteUrl = new URL(data.url, window.location.origin).toString();
        const bridge = (window as any).LifeMakerAndroid;
        if (typeof bridge?.openInChrome === "function") {
          bridge.openInChrome(absoluteUrl);
          return { opened: true, mode: "android_chrome" };
        }
        const ok = safeOpenExternalUrl(absoluteUrl);
        return { opened: ok, mode: ok ? "android_chrome" : "failed" };
      }
    } catch {
      // fall through to form POST attempt
    }
  }

  // Browser / PWA / Preview Iframe: synchronous <form target="_blank" method="POST"> never trips popup blockers
  try {
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/print-document?direct=1";
    form.target = "_blank";
    form.style.display = "none";

    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "payload";
    input.value = JSON.stringify(payloadObj);
    form.appendChild(input);

    document.body.appendChild(form);
    form.submit();
    setTimeout(() => {
      try {
        if (form.parentNode) form.parentNode.removeChild(form);
      } catch {}
    }, 300);
    return { opened: true, mode: "form_tab" };
  } catch {
    return { opened: false, mode: "failed" };
  }
}

/**
 * Synchronous print trigger inside user click stack.
 * - Native Android APK:
 *   - New APKs with printHtml: sends isolated desktop-width HTML directly to Android PrintManager
 *   - Already-installed APKs: mounts #lmps-a4-print-portal, waits briefly for images & paint,
 *     and triggers printCurrentPageWithOptions(orientation, docTitle) / printCurrentPage()
 * - Preview Iframe (when preferChromeTabInIframe !== false): opens clean Chrome print tab so Print always works
 * - Regular Browser / Chrome / PWA: prints via isolated off-screen iframe (zero app UI)
 */
export function mountAndPrintA4Sync(
  pagesHtml: string[],
  rawCss: string,
  documentTitle?: string,
  orientation: "portrait" | "landscape" = "portrait",
  options?: A4PrintPortalOptions
): { invoked: boolean; insideIframe: boolean; openedChromeTab?: boolean } {
  const isOverlayManaged = Boolean(options?.managedByOverlay);
  const insideIframe = isRunningInsideIframe();
  const inNativeApk = isNativeAndroidWebView();
  const docTitle = documentTitle || "SCHOOL+ Document";

  if (inNativeApk) {
    const bridge = (window as any).LifeMakerAndroid;
    if (typeof bridge?.printHtml === "function") {
      try {
        const standaloneHtml = buildIsolatedIframeHtml(pagesHtml, rawCss, docTitle, orientation);
        bridge.printHtml(standaloneHtml, orientation, docTitle);
        return { invoked: true, insideIframe };
      } catch {
        // fall through to portal mount
      }
    }

    const { previousTitle, portalEl } = mountA4PrintPortal(
      pagesHtml,
      rawCss,
      docTitle,
      orientation,
      options
    );
    const invokedAt = Date.now();
    armPortalCleanupListeners(previousTitle, isOverlayManaged, invokedAt);
    void waitForPortalImagesAndPaint(portalEl, 650).then(() => {
      invokeNativePrintBridge(orientation, docTitle);
    });
    return { invoked: true, insideIframe };
  }

  const { previousTitle } = mountA4PrintPortal(
    pagesHtml,
    rawCss,
    docTitle,
    orientation,
    options
  );
  armPortalCleanupListeners(previousTitle, isOverlayManaged, Date.now());

  // Inside sandboxed preview iframes, window.print() is commonly ignored; open clean Chrome tab when allowed
  if (insideIframe && options?.preferChromeTabInIframe) {
    void openA4PrintInChrome(pagesHtml, rawCss, documentTitle, orientation);
    return { invoked: true, insideIframe: true, openedChromeTab: true };
  }

  // Desktop / Mobile Chrome / PWA: isolated hidden iframe guarantees 0% app UI bleed
  const iframeInvoked = printCleanA4InIframe(
    pagesHtml,
    rawCss,
    documentTitle || "Question_Paper_A4",
    orientation
  );
  if (iframeInvoked) {
    return { invoked: true, insideIframe };
  }

  let invoked = false;
  try {
    window.print();
    invoked = true;
  } catch {
    invoked = false;
  }

  return { invoked, insideIframe };
}

export async function printHtmlPagesA4(
  pagesHtml: string[],
  rawCss: string,
  documentTitle?: string,
  orientation: "portrait" | "landscape" = "portrait"
): Promise<void> {
  mountAndPrintA4Sync(pagesHtml, rawCss, documentTitle, orientation);
}
