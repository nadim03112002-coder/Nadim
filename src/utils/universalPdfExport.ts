// @ts-nocheck
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { renderHtmlToCanvasSafe } from "./safePdfCapture";
import { printHtmlDocumentViaAndroidApk } from "./a4PrintHelper";

export type PdfExportFormat = "a4" | "cr80";
export type PdfExportOrientation = "portrait" | "landscape";

export interface ExportElementPdfOptions {
  filename: string;
  format?: PdfExportFormat;
  orientation?: PdfExportOrientation;
  /** Fixed logical capture width in CSS px (auto-detected if omitted) */
  widthPx?: number;
  /** Fixed logical capture height in CSS px (optional, mainly for CR80 cards) */
  heightPx?: number;
  /** Margin in mm (defaults to 0 for cr80, 6 for a4) */
  marginMm?: number;
  /** Scale factor for crisp text & QR codes (defaults to 3 for cr80, 2 for a4) */
  scale?: number;
  /** How tall A4 documents split: "fit_single" shrinks onto 1 page; "auto_slice" splits tall docs across pages */
  pageMode?: "fit_single" | "auto_slice";
  backgroundColor?: string;
}

export interface MultiPagePdfOptions {
  filename: string;
  orientation?: PdfExportOrientation;
  widthPx?: number;
  marginMm?: number;
  scale?: number;
  backgroundColor?: string;
}

const imageDataUriCache = new Map<string, string>();

export function isNativeAndroidApp(): boolean {
  if (typeof window === "undefined") return false;
  const bridge = (window as any).LifeMakerAndroid;
  return Boolean(
    bridge &&
      (typeof bridge.isNativeApp === "function" ? bridge.isNativeApp() : true)
  );
}

/**
 * Pure deterministic CSS Color 4 OKLCH -> sRGB converter (handles Tailwind v4 color tokens cleanly).
 */
export function oklchFunctionToRgba(rawOklch: string): string {
  const inner = rawOklch
    .replace(/^oklch\(/i, "")
    .replace(/\)$/, "")
    .trim();
  const [coordsPart, alphaPart] = inner.split("/");
  const parts = (coordsPart || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length < 3) return "#1e3a8a";

  const lRaw = parts[0];
  const cRaw = parts[1];
  const hRaw = parts[2];

  let L = parseFloat(lRaw);
  if (lRaw.endsWith("%")) L = L / 100;
  let C = parseFloat(cRaw);
  if (cRaw.endsWith("%")) C = (C / 100) * 0.4;
  let hDeg = parseFloat(hRaw);
  if (!Number.isFinite(hDeg)) hDeg = 0;
  if (hRaw.endsWith("rad")) hDeg = (hDeg * 180) / Math.PI;
  else if (hRaw.endsWith("turn")) hDeg = hDeg * 360;
  else if (hRaw.endsWith("grad")) hDeg = hDeg * 0.9;

  if (!Number.isFinite(L) || !Number.isFinite(C)) return "#1e3a8a";

  const hRad = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const linR = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const linG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const linB = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  const toSrgbByte = (v: number) => {
    const c = Math.max(0, Math.min(1, v));
    const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(srgb * 255);
  };

  const r = toSrgbByte(linR);
  const g = toSrgbByte(linG);
  const bl = toSrgbByte(linB);

  if (alphaPart !== undefined) {
    const aTrim = alphaPart.trim();
    const alpha = aTrim.endsWith("%") ? parseFloat(aTrim) / 100 : parseFloat(aTrim);
    const safeAlpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
    return `rgba(${r}, ${g}, ${bl}, ${Number(safeAlpha.toFixed(3))})`;
  }
  return `rgb(${r}, ${g}, ${bl})`;
}

let cachedNormalizeCtx: CanvasRenderingContext2D | null = null;
function getColorCanvasCtx(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (cachedNormalizeCtx) return cachedNormalizeCtx;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    cachedNormalizeCtx = canvas.getContext("2d");
  } catch {
    cachedNormalizeCtx = null;
  }
  return cachedNormalizeCtx;
}

/**
 * Replaces oklch(...) / oklab(...) / color-mix(...) / lab(...) functions inside any CSS string
 * with crisp rgb(...) / rgba(...) strings compatible with html2canvas v1.4.
 */
const UNSUPPORTED_COLOR_FN_RE = /(?:oklch|oklab|color-mix|lab|lch)\(/i;

export function normalizeCssColorFunctions(value: string): string {
  if (!value) return "";
  if (!UNSUPPORTED_COLOR_FN_RE.test(value)) return value;
  let out = value.replace(/oklch\([^)]+\)/gi, (match) => {
    const ctx = getColorCanvasCtx();
    if (ctx) {
      try {
        ctx.fillStyle = "#010203";
        ctx.fillStyle = match;
        const resolved = ctx.fillStyle;
        if (resolved && !/oklch|oklab|color\(/i.test(resolved)) {
          return resolved;
        }
      } catch {}
    }
    return oklchFunctionToRgba(match);
  });

  // Fallback for oklab / lch / lab / color-mix nested functions
  if (/oklab\(|color-mix\(|lab\(|lch\(/i.test(out)) {
    out = out.replace(/(?:oklab|color-mix|lab|lch)\([^()]*(?:\([^()]*\)[^()]*)*\)/gi, (match) => {
      const ctx = getColorCanvasCtx();
      if (ctx) {
        try {
          ctx.fillStyle = "#010203";
          ctx.fillStyle = match;
          const resolved = ctx.fillStyle;
          if (resolved && !/oklch|oklab|color-mix|lab\(|lch\(/i.test(resolved)) {
            return resolved;
          }
        } catch {}
      }
      return "rgba(30, 58, 138, 0.9)";
    });
  }
  return out;
}

const COMPUTED_PROPS_TO_COPY: string[] = [
  "display",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "z-index",
  "float",
  "clear",
  "box-sizing",
  "width",
  "min-width",
  "max-width",
  "height",
  "min-height",
  "max-height",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "flex-direction",
  "flex-wrap",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "align-items",
  "align-self",
  "align-content",
  "justify-content",
  "justify-items",
  "justify-self",
  "gap",
  "row-gap",
  "column-gap",
  "grid-template-columns",
  "grid-template-rows",
  "grid-column",
  "grid-row",
  "overflow",
  "overflow-x",
  "overflow-y",
  "background-color",
  "background-image",
  "background-size",
  "background-position",
  "background-repeat",
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "text-align",
  "text-transform",
  "text-decoration",
  "vertical-align",
  "white-space",
  "word-break",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "box-shadow",
  "opacity",
  "object-fit",
  "object-position",
  "border-collapse",
  "table-layout",
];

const SVG_PROPS_TO_COPY: string[] = ["fill", "stroke", "stroke-width", "opacity", "color"];

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  if (!url || url.startsWith("data:") || url.startsWith("blob:")) return url;
  if (imageDataUriCache.has(url)) return imageDataUriCache.get(url) || null;

  const readBlobAsDataUrl = (blob: Blob) =>
    new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });

  const tryFetch = async (targetUrl: string, mode: RequestMode): Promise<string | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(targetUrl, { mode, signal: controller.signal });
      clearTimeout(timer);
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!blob.type.startsWith("image/")) return null;
      return await readBlobAsDataUrl(blob);
    } catch {
      clearTimeout(timer);
      return null;
    }
  };

  let dataUrl = await tryFetch(url, "cors");
  if (!dataUrl && /^https:\/\//i.test(url)) {
    dataUrl = await tryFetch(`/api/image-proxy?url=${encodeURIComponent(url)}`, "same-origin");
  }
  if (dataUrl) {
    if (imageDataUriCache.size > 120) imageDataUriCache.clear();
    imageDataUriCache.set(url, dataUrl);
  }
  return dataUrl;
}

function scaleGridTemplateTracks(rawGrid: string): string {
  const trimmed = String(rawGrid || "").trim();
  if (!trimmed || trimmed === "none") return trimmed;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((t) => /^\d+(?:\.\d+)?px$/i.test(t))) {
    const nums = tokens.map((t) => Math.max(1, Math.round(parseFloat(t))));
    if (nums.every((n) => Math.abs(n - nums[0]) <= 2)) {
      return `repeat(${nums.length}, minmax(0, 1fr))`;
    }
    return nums.map((n) => `${n}fr`).join(" ");
  }
  return trimmed;
}

export interface CloneMaterializeOptions {
  targetWidthPx?: number;
  sourceWidthPx?: number;
  isCr80?: boolean;
}

/**
 * Deeply clones a live DOM subtree and materializes all computed CSS styles inline with
 * color functions normalized so an isolated, Tailwind-free iframe renders pixel-identical output.
 */
export async function cloneElementWithMaterializedStyles(
  sourceRoot: HTMLElement,
  options: CloneMaterializeOptions = {}
): Promise<HTMLElement> {
  const clonedRoot = sourceRoot.cloneNode(true) as HTMLElement;
  const srcNodes: Element[] = [sourceRoot, ...Array.from(sourceRoot.querySelectorAll("*"))];
  const dstNodes: Element[] = [clonedRoot, ...Array.from(clonedRoot.querySelectorAll("*"))];
  const isPdfLockLightRoot =
    sourceRoot.getAttribute("data-pdf-lock-light") === "true" ||
    sourceRoot.classList.contains("nst-isolated-print-light") ||
    sourceRoot.classList.contains("cr80-id-card");

  const sourceRootWidth = Math.max(1, options.sourceWidthPx || sourceRoot.getBoundingClientRect().width || sourceRoot.offsetWidth || 794);
  const targetWidthPx = options.targetWidthPx || sourceRootWidth;
  const widthMismatchForA4 = !options.isCr80 && Math.abs(targetWidthPx - sourceRootWidth) > 10;

  const imgTasks: Promise<void>[] = [];

  for (let i = 0; i < srcNodes.length && i < dstNodes.length; i++) {
    const src = srcNodes[i] as HTMLElement;
    const dst = dstNodes[i] as HTMLElement;

    try {
      const cs = window.getComputedStyle(src);
      const dstStyle = (dst as HTMLElement).style;
      const tag = dst.tagName.toUpperCase();
      const isReplacedOrGraphic =
        dst instanceof SVGElement ||
        tag === "IMG" ||
        tag === "SVG" ||
        tag === "CANVAS" ||
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT";
      const isTableCell = tag === "TD" || tag === "TH";
      const hasExplicitInlineW = Boolean((src as HTMLElement).style?.width);
      const hasExplicitInlineH = Boolean((src as HTMLElement).style?.height);

      if (dstStyle) {
        const isSvg = dst instanceof SVGElement;
        const propList = isSvg ? SVG_PROPS_TO_COPY : COMPUTED_PROPS_TO_COPY;
        const parentW = src.parentElement ? src.parentElement.getBoundingClientRect().width : sourceRootWidth;
        const srcRectW = src.getBoundingClientRect().width;
        const isFluidContainerWidth =
          !isReplacedOrGraphic &&
          !hasExplicitInlineW &&
          parentW > 0 &&
          (srcRectW >= parentW * 0.88 || srcRectW >= sourceRootWidth * 0.85);

        for (const prop of propList) {
          // Inside light-locked printable cards, avoid copying horizontal/vertical ellipsis overflow on text tags so html2canvas never clips glyph descenders
          if (
            isPdfLockLightRoot &&
            (prop === "overflow" || prop === "overflow-x" || prop === "overflow-y") &&
            /^(H1|H2|H3|H4|H5|H6|P|SPAN|STRONG|TD|TH)$/i.test(dst.tagName)
          ) {
            dstStyle.setProperty(prop, "visible");
            continue;
          }

          // When expanding a narrow tablet/mobile container to crisp A4 desktop width (794/1122px),
          // avoid locking fluid boxes/tables/text heights to narrow tablet pixel dimensions.
          if (widthMismatchForA4 && !isReplacedOrGraphic) {
            if (prop === "width") {
              if (i === 0) {
                dstStyle.setProperty("width", `${targetWidthPx}px`);
                continue;
              }
              if (isTableCell && parentW > 0 && srcRectW > 0) {
                const pct = Math.min(100, Math.round((srcRectW / parentW) * 1000) / 10);
                dstStyle.setProperty("width", `${pct}%`);
                continue;
              }
              if (tag === "TABLE" || isFluidContainerWidth) {
                dstStyle.setProperty("width", "100%");
                continue;
              }
              if (srcRectW > 220) {
                // Non-small layout block: let flex/grid/block flow naturally at A4 width
                continue;
              }
            }
            if ((prop === "min-width" || prop === "max-width") && (i === 0 || isFluidContainerWidth || srcRectW > 220)) {
              continue;
            }
            if ((prop === "height" || prop === "min-height" || prop === "max-height") && !hasExplicitInlineH && i > 0) {
              continue;
            }
            if (prop === "grid-template-columns") {
              const gridVal = cs.getPropertyValue(prop);
              if (gridVal && gridVal !== "none") {
                dstStyle.setProperty(prop, scaleGridTemplateTracks(gridVal));
              }
              continue;
            }
          }

          const val = cs.getPropertyValue(prop);
          if (!val || val === "none" || val === "normal" || val === "auto") {
            if (prop === "display" || prop === "position" || prop === "background-image") {
              dstStyle.setProperty(prop, val);
            }
            continue;
          }
          dstStyle.setProperty(prop, normalizeCssColorFunctions(val));
        }

        // Preserve explicit transforms only when non-identity (e.g. rotated watermark)
        const transform = cs.getPropertyValue("transform");
        if (transform && transform !== "none") {
          dstStyle.setProperty("transform", transform);
        }

        // Hide screen-only controls marked print:hidden / no-print
        const cls = typeof src.className === "string" ? src.className : "";
        if (/\b(?:print:hidden|no-print)\b/.test(cls)) {
          dstStyle.setProperty("display", "none", "important");
        }
      }

      // Preserve live <canvas> pixel contents (QR codes, charts, signatures)
      if (src instanceof HTMLCanvasElement && dst instanceof HTMLCanvasElement && src.width > 0 && src.height > 0) {
        try {
          dst.width = src.width;
          dst.height = src.height;
          const dCtx = dst.getContext("2d");
          if (dCtx) dCtx.drawImage(src, 0, 0);
        } catch {
          // Skip tainted canvas
        }
      }

      if (dst instanceof HTMLImageElement && src instanceof HTMLImageElement) {
        const rawSrc = src.currentSrc || src.src || dst.getAttribute("src") || "";
        const fallbackInitials = src.getAttribute("data-fallback-initials") || "";
        dst.setAttribute("crossorigin", "anonymous");
        if (rawSrc && !rawSrc.startsWith("data:") && !rawSrc.startsWith("blob:")) {
          imgTasks.push(
            fetchImageAsDataUrl(rawSrc).then((dataUri) => {
              if (dataUri) {
                dst.src = dataUri;
              } else if (fallbackInitials && dst.parentElement) {
                const badge = document.createElement("div");
                badge.textContent = fallbackInitials.slice(0, 3).toUpperCase();
                badge.style.width = dst.style.width || `${src.clientWidth || 32}px`;
                badge.style.height = dst.style.height || `${src.clientHeight || 32}px`;
                badge.style.borderRadius = dst.style.borderRadius || "9999px";
                badge.style.backgroundColor = "#0f172a";
                badge.style.color = "#ffffff";
                badge.style.border = "2px solid #fbbf24";
                badge.style.display = "flex";
                badge.style.alignItems = "center";
                badge.style.justifyContent = "center";
                badge.style.fontWeight = "900";
                badge.style.fontSize = src.clientWidth >= 48 ? "16px" : "10px";
                badge.style.flexShrink = "0";
                dst.parentElement.replaceChild(badge, dst);
              } else {
                // Keep clean alt placeholder instead of letting tainted canvas crash pdf.output
                dst.removeAttribute("src");
                dst.style.background = "#f1f5f9";
                dst.style.color = "#64748b";
                dst.style.fontSize = "8px";
              }
            })
          );
        }
      }
    } catch {
      // Skip restricted node
    }
  }

  if (imgTasks.length > 0) {
    await Promise.race([
      Promise.allSettled(imgTasks),
      new Promise<void>((resolve) => setTimeout(resolve, 4000)),
    ]);
  }

  return clonedRoot;
}

/**
 * Captures a live React-rendered DOM element into a crisp HTMLCanvasElement
 * inside an isolated, oklch-safe iframe at exact logical width/height (independent of mobile zoom!).
 */
export async function captureElementCrispCanvas(
  element: HTMLElement,
  options: {
    widthPx?: number;
    heightPx?: number;
    scale?: number;
    backgroundColor?: string;
    isCr80?: boolean;
  } = {}
): Promise<HTMLCanvasElement> {
  const rect = element.getBoundingClientRect();
  const sourceWidthPx = Math.max(200, Math.round(rect.width || element.offsetWidth || 794));
  const widthPx = Math.max(200, Math.round(options.widthPx || sourceWidthPx));
  const bgColor = options.backgroundColor || "#ffffff";
  const scale = options.scale || 2;

  const materializedClone = await cloneElementWithMaterializedStyles(element, {
    targetWidthPx: widthPx,
    sourceWidthPx,
    isCr80: options.isCr80,
  });
  materializedClone.style.margin = "0";
  materializedClone.style.boxShadow = "none";
  if (options.widthPx) {
    materializedClone.style.width = `${widthPx}px`;
    materializedClone.style.maxWidth = `${widthPx}px`;
  }
  if (options.heightPx) {
    materializedClone.style.height = `${options.heightPx}px`;
    materializedClone.style.minHeight = `${options.heightPx}px`;
  }

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-100000px";
  iframe.style.top = "0";
  iframe.style.width = `${widthPx + 32}px`;
  iframe.style.height = `${Math.max(400, Math.round(options.heightPx || rect.height || 800) + 40)}px`;
  iframe.style.border = "0";
  iframe.style.opacity = "1";
  iframe.style.pointerEvents = "none";
  iframe.style.zIndex = "-9999";
  document.body.appendChild(iframe);

  try {
    const iDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iDoc) throw new Error("Unable to create PDF capture stage");

    iDoc.open();
    iDoc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: ${bgColor} !important;
        width: ${widthPx}px !important;
        overflow-x: hidden !important;
        -webkit-font-smoothing: antialiased;
      }
    </style>
  </head>
  <body></body>
</html>`);
    iDoc.close();

    iDoc.body.appendChild(materializedClone);

    const imgs = Array.from(iDoc.images || []);
    const allComplete = imgs.every((img) => img.complete);
    if (!allComplete) {
      await Promise.all([
        Promise.all(
          imgs.map(
            (img) =>
              new Promise<void>((resolve) => {
                if (img.complete) return resolve();
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
                setTimeout(() => resolve(), 800);
              })
          )
        ),
        (iDoc as any).fonts?.ready?.catch?.(() => {}) || Promise.resolve(),
      ]);
    } else {
      await ((iDoc as any).fonts?.ready?.catch?.(() => {}) || Promise.resolve());
    }

    const measuredH = Math.max(
      options.heightPx || 0,
      materializedClone.scrollHeight || 0,
      200
    );
    iframe.style.height = `${measuredH + 24}px`;

    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

    return await html2canvas(materializedClone, {
      scale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: bgColor,
      logging: false,
      width: widthPx,
      height: measuredH,
      windowWidth: widthPx,
      windowHeight: measuredH + 24,
      x: 0,
      y: 0,
      scrollX: 0,
      scrollY: 0,
    });
  } finally {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  }
}

/**
 * Scans upward slightly from targetY to locate a clean white/blank gap row so multi-page
 * auto_slice PDFs break between lines/questions instead of cutting straight through text.
 */
function findCleanSliceBoundary(
  canvas: HTMLCanvasElement,
  startY: number,
  idealSliceH: number
): number {
  const targetY = startY + idealSliceH;
  if (targetY >= canvas.height) return canvas.height - startY;

  const searchWindow = Math.min(130, Math.floor(idealSliceH * 0.14));
  const minCutY = startY + Math.floor(idealSliceH * 0.55);
  const scanTop = Math.max(minCutY, targetY - searchWindow);
  const bandH = targetY - scanTop;
  if (bandH < 8) return idealSliceH;

  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return idealSliceH;
    const width = canvas.width;
    const imgData = ctx.getImageData(0, scanTop, width, bandH).data;
    const stepX = Math.max(2, Math.floor(width / 220));

    // Look from bottom (closest to targetY) upward for a horizontal row of >= 4 consecutive clean white scanlines
    let consecutiveWhite = 0;
    let bestSingleWhiteY = -1;

    for (let dy = bandH - 1; dy >= 0; dy--) {
      let darkPixels = 0;
      const rowOffset = dy * width * 4;
      for (let x = 12; x < width - 12; x += stepX) {
        const idx = rowOffset + x * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        const a = imgData[idx + 3];
        if (a > 20 && (r < 242 || g < 242 || b < 242)) {
          darkPixels++;
          if (darkPixels > 2) break;
        }
      }

      if (darkPixels <= 2) {
        consecutiveWhite++;
        if (bestSingleWhiteY < 0) bestSingleWhiteY = scanTop + dy;
        if (consecutiveWhite >= 5) {
          // Cut in the middle of the clean white gap
          return Math.max(120, scanTop + dy + 2 - startY);
        }
      } else {
        consecutiveWhite = 0;
      }
    }

    if (bestSingleWhiteY > minCutY) {
      return Math.max(120, bestSingleWhiteY - startY);
    }
  } catch {
    // Fallback to exact geometric slice
  }

  return idealSliceH;
}

function sanitizePdfFilename(filename: string): string {
  const cleaned = String(filename || "SCHOOL_Document")
    .trim()
    .replace(/[<>:"/\\|?*]+/g, "_")
    .replace(/\s+/g, "_");
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

/**
 * Saves a jsPDF instance cleanly on BOTH Desktop/Mobile Web AND Native Android APK
 * (via LifeMakerAndroid.saveBase64Download into Downloads/).
 */
export function saveJsPdfDocument(pdf: jsPDF, filename: string): void {
  const safeName = sanitizePdfFilename(filename);
  const bridge = typeof window !== "undefined" ? (window as any).LifeMakerAndroid : null;
  if (bridge && typeof bridge.saveBase64Download === "function") {
    const dataUri = pdf.output("datauristring");
    bridge.saveBase64Download(dataUri, safeName, "application/pdf");
    return;
  }
  pdf.save(safeName);
}

/**
 * Exports any single DOM element (ID card, Admit card, Certificate, Marksheet, Report, Receipt)
 * to a crisp, uncropped PDF file.
 */
export async function exportElementToPdf(
  element: HTMLElement | null,
  options: ExportElementPdfOptions
): Promise<boolean> {
  if (!element) return false;
  const format = options.format || "a4";
  const orientation = options.orientation || (format === "cr80" ? "landscape" : "portrait");
  const isCr80 = format === "cr80";

  const rect = element.getBoundingClientRect();
  const defaultWidth = isCr80
    ? orientation === "landscape"
      ? Math.max(340, Math.round(rect.width) || 360)
      : Math.max(230, Math.round(rect.width) || 240)
    : orientation === "landscape"
    ? 1122
    : 794;

  const canvas = await captureElementCrispCanvas(element, {
    widthPx: options.widthPx || defaultWidth,
    heightPx: options.heightPx,
    scale: options.scale ?? (isCr80 ? 3.5 : 2),
    backgroundColor: options.backgroundColor || "#ffffff",
    isCr80,
  });

  if (isCr80) {
    const cardWmm = orientation === "landscape" ? 85.6 : 54;
    const cardHmm = orientation === "landscape" ? 54 : 85.6;
    const margin = options.marginMm ?? 0;
    const pdf = new jsPDF({
      orientation,
      unit: "mm",
      format: [cardWmm + margin * 2, cardHmm + margin * 2],
      compress: true,
    });
    const ratio = Math.min(cardWmm / canvas.width, cardHmm / canvas.height);
    const drawW = canvas.width * ratio;
    const drawH = canvas.height * ratio;
    const x = margin + (cardWmm - drawW) / 2;
    const y = margin + (cardHmm - drawH) / 2;
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", x, y, drawW, drawH, undefined, "FAST");
    saveJsPdfDocument(pdf, options.filename);
    return true;
  }

  const pageWmm = orientation === "landscape" ? 297 : 210;
  const pageHmm = orientation === "landscape" ? 210 : 297;
  const margin = options.marginMm ?? 6;
  const printableW = pageWmm - margin * 2;
  const printableH = pageHmm - margin * 2;

  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageMode = options.pageMode || "auto_slice";
  const naturalHeightMm = (canvas.height * printableW) / canvas.width;

  if (pageMode === "fit_single" || naturalHeightMm <= printableH * 1.04) {
    const ratio = Math.min(printableW / canvas.width, printableH / canvas.height);
    const drawW = canvas.width * ratio;
    const drawH = canvas.height * ratio;
    const x = (pageWmm - drawW) / 2;
    const y = margin;
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", x, y, drawW, drawH, undefined, "FAST");
  } else {
    // Auto-slice across multiple A4 pages cleanly at whitespace boundaries without slicing lines
    const sliceHeightPx = Math.floor((canvas.width * printableH) / printableW);
    let offsetPx = 0;
    let pageIdx = 0;

    while (offsetPx < canvas.height) {
      const remainingH = canvas.height - offsetPx;
      const currentSliceH =
        remainingH <= sliceHeightPx
          ? remainingH
          : findCleanSliceBoundary(canvas, offsetPx, sliceHeightPx);
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = currentSliceH;
      const ctx = sliceCanvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          offsetPx,
          canvas.width,
          currentSliceH,
          0,
          0,
          canvas.width,
          currentSliceH
        );
      }
      if (pageIdx > 0) pdf.addPage("a4", orientation);
      const drawH = (currentSliceH * printableW) / canvas.width;
      pdf.addImage(
        sliceCanvas.toDataURL("image/jpeg", 0.95),
        "JPEG",
        margin,
        margin,
        printableW,
        drawH,
        undefined,
        "FAST"
      );
      offsetPx += currentSliceH;
      pageIdx++;
    }
  }

  saveJsPdfDocument(pdf, options.filename);
  return true;
}

/**
 * Exports an array of separate DOM page elements (e.g., bulk ID card sheets, bulk Admit cards,
 * bulk Marksheets) into one unified multi-page A4 PDF.
 */
export async function exportMultiPageElementsToPdf(
  pageElements: HTMLElement[],
  options: MultiPagePdfOptions
): Promise<boolean> {
  const valid = (pageElements || []).filter(Boolean);
  if (valid.length === 0) return false;

  const orientation = options.orientation || "portrait";
  const pageWmm = orientation === "landscape" ? 297 : 210;
  const pageHmm = orientation === "landscape" ? 210 : 297;
  const margin = options.marginMm ?? 6;
  const printableW = pageWmm - margin * 2;
  const printableH = pageHmm - margin * 2;
  const widthPx = options.widthPx || (orientation === "landscape" ? 1122 : 794);

  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
    compress: true,
  });

  for (let i = 0; i < valid.length; i++) {
    const el = valid[i];
    const canvas = await captureElementCrispCanvas(el, {
      widthPx,
      scale: options.scale ?? 1.8,
      backgroundColor: options.backgroundColor || "#ffffff",
    });
    if (i > 0) pdf.addPage("a4", orientation);
    const ratio = Math.min(printableW / canvas.width, printableH / canvas.height);
    const drawW = canvas.width * ratio;
    const drawH = canvas.height * ratio;
    const x = (pageWmm - drawW) / 2;
    const y = margin;
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", x, y, drawW, drawH, undefined, "FAST");
  }

  saveJsPdfDocument(pdf, options.filename);
  return true;
}

/**
 * Exports a self-contained HTML + CSS document string directly into a multi-page A4 PDF
 * via the isolated safe renderer (used by StudentQuickActionModal ID card & report cards).
 */
export async function exportHtmlDocumentToPdf(
  htmlBody: string,
  cssText: string,
  options: {
    filename: string;
    format?: PdfExportFormat;
    orientation?: PdfExportOrientation;
    widthPx?: number;
    heightPx?: number;
    marginMm?: number;
  }
): Promise<boolean> {
  const format = options.format || "a4";
  const orientation = options.orientation || "portrait";
  const isCr80 = format === "cr80";
  const widthPx =
    options.widthPx ||
    (isCr80
      ? orientation === "landscape"
        ? 360
        : 240
      : orientation === "landscape"
      ? 1122
      : 794);

  const canvas = await renderHtmlToCanvasSafe(htmlBody, cssText, {
    widthPx,
    heightPx: options.heightPx,
    scale: isCr80 ? 3.5 : 2,
    backgroundColor: "#ffffff",
  });

  if (isCr80) {
    const cardWmm = orientation === "landscape" ? 85.6 : 54;
    const cardHmm = orientation === "landscape" ? 54 : 85.6;
    const pdf = new jsPDF({
      orientation,
      unit: "mm",
      format: [cardWmm, cardHmm],
      compress: true,
    });
    const ratio = Math.min(cardWmm / canvas.width, cardHmm / canvas.height);
    const drawW = canvas.width * ratio;
    const drawH = canvas.height * ratio;
    pdf.addImage(
      canvas.toDataURL("image/png"),
      "PNG",
      (cardWmm - drawW) / 2,
      (cardHmm - drawH) / 2,
      drawW,
      drawH,
      undefined,
      "FAST"
    );
    saveJsPdfDocument(pdf, options.filename);
    return true;
  }

  const pageWmm = orientation === "landscape" ? 297 : 210;
  const pageHmm = orientation === "landscape" ? 210 : 297;
  const margin = options.marginMm ?? 6;
  const printableW = pageWmm - margin * 2;
  const printableH = pageHmm - margin * 2;
  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const sliceHeightPx = Math.floor((canvas.width * printableH) / printableW);
  let offsetPx = 0;
  let pageIdx = 0;

  while (offsetPx < canvas.height) {
    const remainingH = canvas.height - offsetPx;
    const currentSliceH =
      remainingH <= sliceHeightPx
        ? remainingH
        : findCleanSliceBoundary(canvas, offsetPx, sliceHeightPx);
    const sliceCanvas = document.createElement("canvas");
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = currentSliceH;
    const ctx = sliceCanvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(canvas, 0, offsetPx, canvas.width, currentSliceH, 0, 0, canvas.width, currentSliceH);
    }
    if (pageIdx > 0) pdf.addPage("a4", orientation);
    const drawH = (currentSliceH * printableW) / canvas.width;
    pdf.addImage(
      sliceCanvas.toDataURL("image/jpeg", 0.95),
      "JPEG",
      margin,
      margin,
      printableW,
      drawH,
      undefined,
      "FAST"
    );
    offsetPx += currentSliceH;
    pageIdx++;
  }

  saveJsPdfDocument(pdf, options.filename);
  return true;
}

/**
 * Splits a full standalone HTML document into head <style> CSS + <body> content
 * so it can be sent cleanly to `/api/print-document` for uncropped Chrome printing inside Android APK.
 */
function parseHtmlDocParts(htmlDocument: string): { css: string; bodyHtml: string } {
  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(htmlDocument, "text/html");
    const stylesCss = Array.from(parsed.querySelectorAll("style"))
      .map((s) => s.textContent || "")
      .filter(Boolean)
      .join("\n");
    const bodyHtml = parsed.body ? parsed.body.innerHTML : htmlDocument;
    return { css: stylesCss, bodyHtml };
  } catch {
    return { css: "", bodyHtml: htmlDocument };
  }
}

/**
 * Routes print requests cleanly:
 * - On Native Android APK: invokes native Android PrintManager directly via printHtmlDocumentViaAndroidApk
 *   (desktop-width WebView on new APKs, or clean #lmps-a4-print-portal on existing APKs),
 *   with binary PDF download & Chrome `/api/print-document` fallbacks.
 * - On Desktop / Mobile Browser: handled by caller's offscreen isolated iframe with `@page`.
 */
export async function smartPrintHtmlDocument(
  htmlDocument: string,
  title = "SCHOOL_Document",
  orientation: PdfExportOrientation = "portrait"
): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") return false;

  const bridge = (window as any).LifeMakerAndroid;
  const inNativeApk = isNativeAndroidApp();

  if (inNativeApk && bridge) {
    // 1. Primary APK Path: Direct Android PrintManager (instant native Print / Save PDF dialog)
    try {
      const printedNatively = await printHtmlDocumentViaAndroidApk(
        htmlDocument,
        title,
        orientation
      );
      if (printedNatively) {
        return true;
      }
    } catch {
      // fall through to secondary PDF / Chrome fallbacks
    }

    // 2. Secondary Fallback: Generate clean offline PDF directly into Downloads
    try {
      const { css, bodyHtml } = parseHtmlDocParts(htmlDocument);
      await exportHtmlDocumentToPdf(bodyHtml, css, {
        filename: title,
        format: "a4",
        orientation,
      });
      return true;
    } catch {
      // fall through to Chrome endpoint
    }

    // 3. Final Fallback: External Chrome via /api/print-document
    try {
      const { css, bodyHtml } = parseHtmlDocParts(htmlDocument);
      const res = await fetch("/api/print-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pagesHtml: [bodyHtml],
          css,
          title,
          orientation,
          autoPrint: true,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.url) {
        const absoluteUrl = new URL(data.url, window.location.origin).toString();
        if (typeof bridge.openInChrome === "function") {
          bridge.openInChrome(absoluteUrl);
          return true;
        }
      }
    } catch {
      // ignore Chrome fallback error
    }
  }

  return false;
}
