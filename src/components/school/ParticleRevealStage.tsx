import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Upload,
  X,
  Maximize2,
  Minimize2,
  UserCheck,
  Wand2,
  Eye,
  Award,
} from "lucide-react";
import { resolveTelegramUrl } from "../../services/telegramStorageService";
import { useBackHandler } from "../../utils/backNavigation";

export interface ParticleRevealSubject {
  id: string;
  name: string;
  subtitle?: string;
  experience?: string;
  photoUrl?: string;
}

interface ParticlePoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  ty: number;
  color: string;
  sphereColor: string;
  size: number;
  ringKind: "sphere" | "ringA" | "ringB";
  ringAngle: number;
  ringRadius: number;
  isNameTracer?: boolean;
  nameOrder?: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  gold: boolean;
}

interface HitRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

interface HitSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

interface TargetPoint {
  x: number;
  y: number;
  color: string;
}

type AnimationPhase = "ROAM" | "NAME_WRITE" | "EXPLODE" | "CONVERGE" | "REVEAL";

/**
 * Generates an editorial monogram portrait when a photo is unavailable
 * or blocked by cross-origin pixel inspection.
 */
function buildMonogramPortraitCanvas(name: string): HTMLCanvasElement {
  const w = 480;
  const h = 600;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) return c;

  const bg = g.createRadialGradient(w * 0.5, h * 0.36, 20, w * 0.5, h * 0.48, w * 0.82);
  bg.addColorStop(0, "#1f273d");
  bg.addColorStop(0.55, "#111624");
  bg.addColorStop(1, "#090b12");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // Architectural circular crest
  g.strokeStyle = "rgba(251, 191, 36, 0.45)";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(w / 2, h * 0.44, 148, 0, Math.PI * 2);
  g.stroke();

  g.strokeStyle = "rgba(255, 255, 255, 0.14)";
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(w / 2, h * 0.44, 132, 0, Math.PI * 2);
  g.stroke();

  const initials =
    (name || "LM")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("") || "LM";

  const textGrad = g.createLinearGradient(0, h * 0.32, 0, h * 0.56);
  textGrad.addColorStop(0, "#fffbeb");
  textGrad.addColorStop(0.55, "#fde68a");
  textGrad.addColorStop(1, "#f59e0b");
  g.fillStyle = textGrad;
  g.font = "800 138px 'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(initials, w / 2, h * 0.45);

  return c;
}

/**
 * Flood-fills connected exterior neutral checkerboard / flat-white cutout pixels
 * from image edges (including both light and medium-gray tiles) and replaces
 * them with a warm studio dark spotlight backdrop so PNG cutouts look crisp.
 */
function neutralizeBakedCheckerboard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): boolean {
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    const isNeutralBackdrop = (idx: number) => {
      const a = d[idx + 3];
      if (a < 32) return true;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Covers white, light gray, and medium-gray PNG checkerboard squares + JPEG compression variance
      return sat <= 28 && lum >= 108;
    };

    let borderTotal = 0;
    let borderNeutral = 0;
    const sideLimit = Math.floor(h * 0.88);
    for (let x = 0; x < w; x += 2) {
      borderTotal++;
      if (isNeutralBackdrop(x * 4)) borderNeutral++;
    }
    for (let y = 0; y < sideLimit; y += 2) {
      borderTotal += 2;
      if (isNeutralBackdrop(y * w * 4)) borderNeutral++;
      if (isNeutralBackdrop((y * w + (w - 1)) * 4)) borderNeutral++;
    }

    if (borderTotal === 0 || borderNeutral / borderTotal < 0.3) {
      return false;
    }

    const total = w * h;
    const mask = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const trySeed = (px: number, py: number) => {
      const p = py * w + px;
      if (mask[p]) return;
      if (isNeutralBackdrop(p * 4)) {
        mask[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < w; x++) {
      trySeed(x, 0);
    }
    for (let y = 1; y < sideLimit; y++) {
      trySeed(0, y);
      trySeed(w - 1, y);
    }
    // Bottom-left and bottom-right corner seeds (leaves bottom-center collars/shirts intact)
    const cornerSpan = Math.floor(w * 0.16);
    for (let x = 0; x < cornerSpan; x++) {
      trySeed(x, h - 1);
      trySeed(w - 1 - x, h - 1);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) {
        const n = p - 1;
        if (!mask[n] && isNeutralBackdrop(n * 4)) {
          mask[n] = 1;
          queue[tail++] = n;
        }
      }
      if (x < w - 1) {
        const n = p + 1;
        if (!mask[n] && isNeutralBackdrop(n * 4)) {
          mask[n] = 1;
          queue[tail++] = n;
        }
      }
      if (y > 0) {
        const n = p - w;
        if (!mask[n] && isNeutralBackdrop(n * 4)) {
          mask[n] = 1;
          queue[tail++] = n;
        }
      }
      if (y < h - 1) {
        const n = p + w;
        if (!mask[n] && isNeutralBackdrop(n * 4)) {
          mask[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    // Studio spotlight gradient + subtle warm amber aura behind subject
    const cx = w * 0.5;
    const cy = h * 0.36;
    const maxDist = Math.hypot(w * 0.65, h * 0.65);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        const idx = p * 4;
        const distNorm = Math.min(1, Math.hypot(x - cx, y - cy) / maxDist);
        const halo = Math.max(0, 1 - distNorm * 1.45);
        const bgR = Math.round(22 - distNorm * 14 + halo * 28);
        const bgG = Math.round(27 - distNorm * 17 + halo * 20);
        const bgB = Math.round(44 - distNorm * 26 + halo * 8);

        if (mask[p]) {
          d[idx] = bgR;
          d[idx + 1] = bgG;
          d[idx + 2] = bgB;
          d[idx + 3] = 255;
        } else {
          let maskedNeighbors = 0;
          if (x > 0 && mask[p - 1]) maskedNeighbors++;
          if (x < w - 1 && mask[p + 1]) maskedNeighbors++;
          if (y > 0 && mask[p - w]) maskedNeighbors++;
          if (y < h - 1 && mask[p + w]) maskedNeighbors++;
          if (maskedNeighbors > 0) {
            const blend = Math.min(0.85, maskedNeighbors * 0.22);
            d[idx] = Math.round(d[idx] * (1 - blend) + bgR * blend);
            d[idx + 1] = Math.round(d[idx + 1] * (1 - blend) + bgG * blend);
            d[idx + 2] = Math.round(d[idx + 2] * (1 - blend) + bgB * blend);
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return true;
  } catch {
    return false;
  }
}

interface StageCanvasProps {
  name: string;
  subtitle?: string;
  experience?: string;
  photoUrl?: string;
  badgeText?: string;
  speedMode?: "normal" | "fast";
  replayNonce: number;
  heightClassName?: string;
  onRevealReached?: () => void;
}

export const ParticleRevealCanvas: React.FC<StageCanvasProps> = ({
  name,
  subtitle,
  experience,
  photoUrl,
  speedMode = "normal",
  replayNonce,
  heightClassName = "h-[420px] sm:h-[520px]",
  onRevealReached,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skipToRevealFnRef = useRef<(() => void) | null>(null);
  const onRevealReachedRef = useRef(onRevealReached);
  onRevealReachedRef.current = onRevealReached;

  const [pointerTilt, setPointerTilt] = useState<{
    active: boolean;
    rx: number;
    ry: number;
    px: number;
    py: number;
  }>({
    active: false,
    rx: 0,
    ry: 0,
    px: 50,
    py: 35,
  });

  // Auto-breathing 3D holographic tilt when revealed so mobile also sees continuous 3D depth
  const [autoTilt, setAutoTilt] = useState<{ rx: number; ry: number; sheenPct: number }>({
    rx: 0,
    ry: 0,
    sheenPct: 50,
  });

  const [nameRevealOverlay, setNameRevealOverlay] = useState<{
    visible: boolean;
    progress: number;
    fadeOut: number;
    displayName: string;
    subtitleText: string;
  }>({
    visible: false,
    progress: 0,
    fadeOut: 1,
    displayName: "",
    subtitleText: "",
  });

  const [revealOverlay, setRevealOverlay] = useState<{
    visible: boolean;
    alpha: number;
    rect: { x: number; y: number; w: number; h: number } | null;
    src: string;
    processedDataUrl: string;
    isFallbackMonogram: boolean;
    textTopY: number;
    fontSize: number;
    displayName: string;
  }>({
    visible: false,
    alpha: 0,
    rect: null,
    src: "",
    processedDataUrl: "",
    isFallbackMonogram: false,
    textTopY: 0,
    fontSize: 32,
    displayName: "",
  });

  const [overlayImgFailed, setOverlayImgFailed] = useState(false);

  const resolvedPhotoSrc = photoUrl ? resolveTelegramUrl(photoUrl) : "";

  useEffect(() => {
    setOverlayImgFailed(false);
    setNameRevealOverlay({
      visible: false,
      progress: 0,
      fadeOut: 1,
      displayName: "",
      subtitleText: "",
    });
    setRevealOverlay((prev) => ({
      ...prev,
      visible: false,
      alpha: 0,
      processedDataUrl: "",
    }));
  }, [resolvedPhotoSrc, replayNonce]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    let cancelled = false;
    let rafId = 0;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // 5-stage cinematic timing: Roaming 3D Gola with hits -> Name Write -> Scatter Explosion -> Converge into Portrait -> 3D Reveal
    const timing = prefersReducedMotion
      ? { roam: 0, nameWrite: 0, explode: 0, converge: 0 }
      : speedMode === "fast"
      ? { roam: 1750, nameWrite: 1120, explode: 780, converge: 1050 }
      : { roam: 2300, nameWrite: 1380, explode: 950, converge: 1220 };

    const getCanvasBox = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(300, Math.floor(rect.width || container.clientWidth || 360));
      const height = Math.max(340, Math.floor(rect.height || container.clientHeight || 480));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      return { width, height, dpr };
    };

    let { width, height, dpr } = getCanvasBox();
    const isCompactViewport = width < 520;
    const PARTICLE_COUNT = isCompactViewport ? 4600 : 6600;

    let particles: ParticlePoint[] = [];
    let ambientMotes: AmbientMote[] = [];
    let hitRipples: HitRipple[] = [];
    let hitSparks: HitSpark[] = [];
    let photoTargets: TargetPoint[] = [];
    let nameTargets: TargetPoint[] = [];
    let state: AnimationPhase = prefersReducedMotion ? "REVEAL" : "ROAM";
    let startTime = performance.now();
    let angleY = 0;
    let angleX = 0.28;
    let revealAlpha = prefersReducedMotion ? 1 : 0;
    let revealNotified = false;
    let explodeTriggered = false;
    let nameHitTriggered = false;
    let drawRect = { x: 0, y: 0, w: 0, h: 0 };
    let cleanSourceCanvas: HTMLCanvasElement | null = null;
    let cleanedPortraitUrl = "";
    let useOverlayElementOnly = false;
    let textTopY = 0;
    let computedFontSize = 32;
    const displayName = (name || "NADIM").trim().toUpperCase();

    // Roaming 3D sphere state ("jo gola aata hai wo thora der tak rahega idhar se udhar jayega")
    const sphereBaseRadius = Math.min(width, height) * 0.165;
    let sphereX = width * 0.25;
    let sphereY = height * 0.32;
    let sphereVx = Math.max(2.9, width * 0.0082);
    let sphereVy = Math.max(2.1, height * 0.0052);
    let sphereScale = 1;
    let impactFlash = 0;
    let lastFrameTime = performance.now();
    let lastAutoTiltPush = 0;

    const spawnHitEffect = (hx: number, hy: number, strength = 1) => {
      hitRipples.push({
        x: hx,
        y: hy,
        r: 8,
        maxR: Math.min(width, height) * (0.34 * strength),
        alpha: 0.92,
        color: strength > 1.1 ? "#fbbf24" : "#fde68a",
      });
      if (strength > 1.1) {
        hitRipples.push({
          x: hx,
          y: hy,
          r: 4,
          maxR: Math.min(width, height) * 0.52,
          alpha: 0.65,
          color: "#ffffff",
        });
      }
      const sparkCount = Math.round(18 * strength);
      for (let i = 0; i < sparkCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (2.2 + Math.random() * 5.2) * strength;
        hitSparks.push({
          x: hx,
          y: hy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0,
          maxLife: 24 + Math.random() * 18,
          r: 1.4 + Math.random() * 2.1,
          color: i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? "#fbbf24" : "#fde68a",
        });
      }
      impactFlash = Math.min(1, 0.35 * strength);
      sphereScale = 0.84;
    };

    const createAmbientMotes = (w: number, h: number): AmbientMote[] => {
      const motes: AmbientMote[] = [];
      const count = isCompactViewport ? 42 : 70;
      for (let i = 0; i < count; i++) {
        motes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.26,
          vy: -0.14 - Math.random() * 0.28,
          r: 0.8 + Math.random() * 1.5,
          alpha: 0.16 + Math.random() * 0.38,
          gold: i % 2 === 0,
        });
      }
      return motes;
    };

    const createParticles = (w: number, h: number) => {
      const list: ParticlePoint[] = [];
      const radius = Math.min(w, h) * 0.165;
      const sphereCount = Math.floor(PARTICLE_COUNT * 0.76);
      const ringACount = Math.floor(PARTICLE_COUNT * 0.13);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        let ringKind: ParticlePoint["ringKind"] = "sphere";
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let ringAngle = 0;
        let ringRadius = radius;
        let sphereColor = "#fef3c7";

        if (i < sphereCount) {
          const phi = Math.acos(1 - (2 * (i + 0.5)) / sphereCount);
          const theta = Math.PI * (1 + Math.sqrt(5)) * i;
          sx = radius * Math.sin(phi) * Math.cos(theta);
          sy = radius * Math.sin(phi) * Math.sin(theta);
          sz = radius * Math.cos(phi);
          sphereColor = i % 4 === 0 ? "#fbbf24" : i % 3 === 0 ? "#fef08a" : "#f8fafc";
        } else if (i < sphereCount + ringACount) {
          ringKind = "ringA";
          ringAngle = ((i - sphereCount) / Math.max(1, ringACount)) * Math.PI * 2;
          ringRadius = radius * (1.32 + (Math.random() - 0.5) * 0.08);
          sx = Math.cos(ringAngle) * ringRadius;
          sy = (Math.random() - 0.5) * 5;
          sz = Math.sin(ringAngle) * ringRadius;
          sphereColor = "#f59e0b";
        } else {
          ringKind = "ringB";
          ringAngle =
            ((i - sphereCount - ringACount) / Math.max(1, PARTICLE_COUNT - sphereCount - ringACount)) *
            Math.PI *
            2;
          ringRadius = radius * (1.5 + (Math.random() - 0.5) * 0.09);
          sx = Math.cos(ringAngle) * ringRadius;
          sy = (Math.random() - 0.5) * 5;
          sz = Math.sin(ringAngle) * ringRadius;
          sphereColor = "#e2e8f0";
        }

        // Start cleanly clustered near initial sphere entry point
        const startX = sphereX + sx;
        const startY = sphereY + sy;

        list.push({
          x: startX,
          y: startY,
          vx: 0,
          vy: 0,
          sx,
          sy,
          sz,
          tx: w / 2,
          ty: h / 2,
          color: sphereColor,
          sphereColor,
          size: ringKind === "sphere" ? 1.5 : 1.25,
          ringKind,
          ringAngle,
          ringRadius,
        });
      }
      return list;
    };

    const sampleTargetsFromCanvas = (
      sourceCanvas: HTMLCanvasElement | HTMLImageElement,
      srcW: number,
      srcH: number,
      w: number,
      h: number,
      pixelRatio: number
    ) => {
      const maxW = Math.min(w * 0.72, 285);
      const maxH = Math.min(h * 0.54, 330);
      const aspect = srcW / Math.max(1, srcH);
      let imgDrawW = maxW;
      let imgDrawH = imgDrawW / aspect;
      if (imgDrawH > maxH) {
        imgDrawH = maxH;
        imgDrawW = imgDrawH * aspect;
      }

      const offCanvas = document.createElement("canvas");
      offCanvas.width = w;
      offCanvas.height = h;
      const offCtx = offCanvas.getContext("2d");
      if (!offCtx) return false;
      offCtx.imageSmoothingEnabled = true;
      offCtx.imageSmoothingQuality = "high";

      let fontSize = Math.min(Math.max(24, w * 0.072), 42);
      offCtx.font = `800 ${fontSize}px 'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif`;
      const maxTextWidth = w * 0.84;
      while (offCtx.measureText(displayName).width > maxTextWidth && fontSize > 18) {
        fontSize -= 2;
        offCtx.font = `800 ${fontSize}px 'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif`;
      }
      computedFontSize = fontSize;

      const metaExtra = subtitle || experience ? 36 : 0;
      const lockupGap = 32;
      const totalGroupHeight = imgDrawH + lockupGap + fontSize + metaExtra;
      const imgX = Math.floor((w - imgDrawW) / 2);
      const imgY = Math.max(20, Math.floor((h - totalGroupHeight) / 2));

      drawRect = {
        x: imgX,
        y: imgY,
        w: Math.round(imgDrawW),
        h: Math.round(imgDrawH),
      };

      const portraitW = Math.max(1, Math.round(imgDrawW * pixelRatio));
      const portraitH = Math.max(1, Math.round(imgDrawH * pixelRatio));
      const portraitCanvas = document.createElement("canvas");
      portraitCanvas.width = portraitW;
      portraitCanvas.height = portraitH;
      const portraitCtx = portraitCanvas.getContext("2d");
      if (!portraitCtx) return false;
      portraitCtx.imageSmoothingEnabled = true;
      portraitCtx.imageSmoothingQuality = "high";
      portraitCtx.drawImage(sourceCanvas, 0, 0, portraitW, portraitH);

      try {
        const hadCheckerCleaned = neutralizeBakedCheckerboard(portraitCtx, portraitW, portraitH);
        if (hadCheckerCleaned) {
          cleanedPortraitUrl = portraitCanvas.toDataURL("image/jpeg", 0.92);
        }
      } catch {
        // External image without CORS headers will still display cleanly in DOM overlay
      }

      const cleanImgCanvas = document.createElement("canvas");
      cleanImgCanvas.width = Math.max(1, Math.round(w * pixelRatio));
      cleanImgCanvas.height = Math.max(1, Math.round(h * pixelRatio));
      const cleanImgCtx = cleanImgCanvas.getContext("2d");
      if (!cleanImgCtx) return false;
      cleanImgCtx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      cleanImgCtx.imageSmoothingEnabled = true;
      cleanImgCtx.imageSmoothingQuality = "high";

      const cornerRadius = Math.min(22, Math.min(imgDrawW, imgDrawH) * 0.12);
      const traceRoundedRect = (
        c2d: CanvasRenderingContext2D,
        rx: number,
        ry: number,
        rw: number,
        rh: number,
        r: number
      ) => {
        c2d.beginPath();
        c2d.moveTo(rx + r, ry);
        c2d.lineTo(rx + rw - r, ry);
        c2d.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
        c2d.lineTo(rx + rw, ry + rh - r);
        c2d.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
        c2d.lineTo(rx + r, ry + rh);
        c2d.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
        c2d.lineTo(rx, ry + r);
        c2d.quadraticCurveTo(rx, ry, rx + r, ry);
        c2d.closePath();
      };

      cleanImgCtx.save();
      traceRoundedRect(cleanImgCtx, imgX, imgY, imgDrawW, imgDrawH, cornerRadius);
      cleanImgCtx.clip();
      cleanImgCtx.drawImage(portraitCanvas, imgX, imgY, imgDrawW, imgDrawH);
      cleanImgCtx.restore();

      cleanImgCtx.save();
      traceRoundedRect(cleanImgCtx, imgX, imgY, imgDrawW, imgDrawH, cornerRadius);
      cleanImgCtx.strokeStyle = "rgba(253, 230, 138, 0.55)";
      cleanImgCtx.lineWidth = 1.6;
      cleanImgCtx.stroke();
      cleanImgCtx.restore();

      cleanSourceCanvas = cleanImgCanvas;

      offCtx.clearRect(0, 0, w, h);
      offCtx.drawImage(cleanImgCanvas, 0, 0, w, h);

      let imgData: ImageData;
      try {
        imgData = offCtx.getImageData(0, 0, w, h);
      } catch {
        return false;
      }

      const data = imgData.data;
      const pTargets: TargetPoint[] = [];
      const step = isCompactViewport ? 3 : 2;

      for (let y = Math.max(0, imgY); y < Math.min(h, imgY + imgDrawH); y += step) {
        for (let x = Math.max(0, imgX); x < Math.min(w, imgX + imgDrawW); x += step) {
          const idx = (y * w + x) * 4;
          const a = data[idx + 3];
          if (a > 70) {
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const outR = Math.min(255, Math.round(r * 1.06 + (lum < 70 ? 14 : 0)));
            const outG = Math.min(255, Math.round(g * 1.05 + (lum < 70 ? 12 : 0)));
            const outB = Math.min(255, Math.round(b * 1.03 + (lum < 70 ? 10 : 0)));
            pTargets.push({
              x,
              y,
              color: `rgb(${outR},${outG},${outB})`,
            });
          }
        }
      }

      // Sample NAME points in lower-center stage for Phase 2 ("jaise hi hit karega aur naam likhayega")
      textTopY = imgY + imgDrawH + lockupGap;
      const nameWriteY = Math.round(h * 0.62);
      const writeFontSize = Math.min(Math.max(28, w * 0.088), 52);
      offCtx.clearRect(0, 0, w, h);
      let tunedNameSize = writeFontSize;
      offCtx.font = `900 ${tunedNameSize}px 'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif`;
      while (offCtx.measureText(displayName).width > w * 0.86 && tunedNameSize > 20) {
        tunedNameSize -= 2;
        offCtx.font = `900 ${tunedNameSize}px 'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif`;
      }
      const nameGrad = offCtx.createLinearGradient(w * 0.18, nameWriteY, w * 0.82, nameWriteY + tunedNameSize);
      nameGrad.addColorStop(0, "#fffbeb");
      nameGrad.addColorStop(0.5, "#fde68a");
      nameGrad.addColorStop(1, "#f59e0b");
      offCtx.fillStyle = nameGrad;
      offCtx.textAlign = "center";
      offCtx.textBaseline = "top";
      offCtx.fillText(displayName, w / 2, nameWriteY);

      const textData = offCtx.getImageData(0, 0, w, h).data;
      const tTargets: TargetPoint[] = [];
      const textStartY = Math.max(0, Math.floor(nameWriteY - 2));
      const textEndY = Math.min(h, Math.ceil(nameWriteY + tunedNameSize + 8));

      // Scan column-by-column (x ascending) so name particles illuminate cleanly left-to-right!
      for (let x = 0; x < w; x += 2) {
        for (let y = textStartY; y < textEndY; y += 2) {
          const idx = (y * w + x) * 4;
          if (textData[idx + 3] > 110) {
            tTargets.push({
              x,
              y,
              color: `rgb(${textData[idx]},${textData[idx + 1]},${textData[idx + 2]})`,
            });
          }
        }
      }

      photoTargets = pTargets;
      nameTargets = tTargets;
      return true;
    };

    const assignTargetsToParticles = () => {
      photoTargets.sort(() => Math.random() - 0.5);

      // Reserve first ~24% of particles as "Name Writers" during NAME_WRITE, while ALL converge on photoTargets during CONVERGE
      const tracerCap =
        nameTargets.length > 0 ? Math.min(Math.floor(PARTICLE_COUNT * 0.28), nameTargets.length * 2) : 0;

      for (let i = 0; i < particles.length; i++) {
        if (photoTargets.length > 0) {
          const p = photoTargets[i % photoTargets.length];
          particles[i].tx = p.x;
          particles[i].ty = p.y;
          particles[i].color = p.color;
        } else {
          particles[i].tx = width / 2 + (Math.random() - 0.5) * 160;
          particles[i].ty = height * 0.4 + (Math.random() - 0.5) * 180;
          particles[i].color = "#fde68a";
        }

        if (i < tracerCap && nameTargets.length > 0) {
          particles[i].isNameTracer = true;
          particles[i].nameOrder = i / Math.max(1, tracerCap);
        } else {
          particles[i].isNameTracer = false;
          particles[i].nameOrder = 0;
        }
      }
    };

    const beginAnimationWithSource = (
      source: HTMLCanvasElement | HTMLImageElement,
      srcW: number,
      srcH: number,
      isFallbackMonogram: boolean,
      corsOverlayOnly = false
    ) => {
      if (cancelled) return;
      ({ width, height, dpr } = getCanvasBox());
      sphereX = width * 0.26;
      sphereY = height * 0.34;
      sphereVx = Math.max(2.9, width * 0.0085);
      sphereVy = Math.max(2.1, height * 0.0054);

      particles = createParticles(width, height);
      ambientMotes = createAmbientMotes(width, height);
      hitRipples = [];
      hitSparks = [];

      useOverlayElementOnly = corsOverlayOnly;
      const sampled = sampleTargetsFromCanvas(source, srcW, srcH, width, height, dpr);
      if (!sampled) {
        const mono = buildMonogramPortraitCanvas(name || "NADIM");
        sampleTargetsFromCanvas(mono, mono.width, mono.height, width, height, dpr);
        useOverlayElementOnly = Boolean(resolvedPhotoSrc);
      }

      assignTargetsToParticles();
      state = prefersReducedMotion ? "REVEAL" : "ROAM";
      startTime = performance.now();
      lastFrameTime = startTime;
      revealAlpha = prefersReducedMotion ? 1 : 0;
      revealNotified = false;
      explodeTriggered = false;
      nameHitTriggered = false;

      if (prefersReducedMotion) {
        for (let i = 0; i < particles.length; i++) {
          particles[i].x = particles[i].tx;
          particles[i].y = particles[i].ty;
        }
        revealNotified = true;
        onRevealReachedRef.current?.();
      }

      setRevealOverlay({
        visible: prefersReducedMotion,
        alpha: prefersReducedMotion ? 1 : 0,
        rect: drawRect,
        src: resolvedPhotoSrc,
        processedDataUrl: cleanedPortraitUrl,
        isFallbackMonogram: isFallbackMonogram && !useOverlayElementOnly,
        textTopY,
        fontSize: computedFontSize,
        displayName,
      });

      skipToRevealFnRef.current = () => {
        if (cancelled) return;
        state = "REVEAL";
        revealAlpha = 1;
        for (let i = 0; i < particles.length; i++) {
          particles[i].x = particles[i].tx;
          particles[i].y = particles[i].ty;
          particles[i].vx = 0;
          particles[i].vy = 0;
        }
        setNameRevealOverlay({
          visible: false,
          progress: 1,
          fadeOut: 0,
          displayName,
          subtitleText: subtitle || "",
        });
        if (!revealNotified) {
          revealNotified = true;
          onRevealReachedRef.current?.();
        }
        setRevealOverlay({
          visible: true,
          alpha: 1,
          rect: drawRect,
          src: resolvedPhotoSrc,
          processedDataUrl: cleanedPortraitUrl,
          isFallbackMonogram: isFallbackMonogram && !useOverlayElementOnly,
          textTopY,
          fontSize: computedFontSize,
          displayName,
        });
      };

      const tNameStart = timing.roam;
      const tExplodeStart = timing.roam + timing.nameWrite;
      const tConvergeStart = timing.roam + timing.nameWrite + timing.explode;
      const tRevealStart = timing.roam + timing.nameWrite + timing.explode + timing.converge;

      const tick = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(2.2, Math.max(0.5, (now - lastFrameTime) / 16.67));
        lastFrameTime = now;
        const elapsed = now - startTime;

        // Determine current phase
        if (!prefersReducedMotion) {
          if (elapsed < tNameStart) {
            state = "ROAM";
          } else if (elapsed < tExplodeStart) {
            state = "NAME_WRITE";
          } else if (elapsed < tConvergeStart) {
            state = "EXPLODE";
          } else if (elapsed < tRevealStart) {
            state = "CONVERGE";
          } else {
            state = "REVEAL";
          }
        }

        // Phase transitions & triggers
        if (state === "NAME_WRITE" && !nameHitTriggered) {
          nameHitTriggered = true;
          spawnHitEffect(sphereX, sphereY, 1.45);
        }

        if (state === "EXPLODE" && !explodeTriggered) {
          explodeTriggered = true;
          spawnHitEffect(sphereX, sphereY, 1.75);
          setNameRevealOverlay((prev) => ({ ...prev, fadeOut: 0 }));

          // Scatter ALL dots of the sphere outward across the screen ("pura gola ka dot idhar udhar ho ja raha hai")
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const dx = p.x - sphereX;
            const dy = p.y - sphereY;
            const baseAng = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.9;
            const blastSpeed = 5.5 + Math.random() * (isCompactViewport ? 11 : 15.5);
            p.vx = Math.cos(baseAng) * blastSpeed;
            p.vy = Math.sin(baseAng) * blastSpeed;
          }
        }

        if (state === "REVEAL") {
          if (!revealNotified) {
            revealNotified = true;
            onRevealReachedRef.current?.();
          }
          if (revealAlpha < 1) {
            revealAlpha = Math.min(1, revealAlpha + 0.055 * dt);
          }
          if (now - lastAutoTiltPush > 34) {
            lastAutoTiltPush = now;
            setAutoTilt({
              rx: Math.sin(now * 0.00145) * 4.8,
              ry: Math.cos(now * 0.00115) * 5.2,
              sheenPct: 50 + Math.sin(now * 0.0018) * 32,
            });
          }
        }

        // Deep Obsidian Studio Backdrop with smooth motion-trail fade during explode/roam
        if (state === "REVEAL") {
          ctx.fillStyle = "#06080d";
        } else if (state === "CONVERGE") {
          ctx.fillStyle = "rgba(6, 8, 13, 0.54)";
        } else if (state === "EXPLODE") {
          ctx.fillStyle = "rgba(6, 8, 13, 0.28)";
        } else {
          ctx.fillStyle = "rgba(6, 8, 13, 0.36)";
        }
        ctx.fillRect(0, 0, width, height);

        // Ambient studio radial depth & impact flash
        const bgCx = state === "ROAM" || state === "NAME_WRITE" ? sphereX : width * 0.5;
        const bgCy =
          state === "REVEAL" || state === "CONVERGE"
            ? drawRect.y + drawRect.h * 0.45
            : state === "ROAM" || state === "NAME_WRITE"
            ? sphereY
            : height * 0.46;

        const bgGlow = ctx.createRadialGradient(
          bgCx,
          bgCy,
          12,
          bgCx,
          bgCy,
          Math.max(width, height) * 0.72
        );
        const glowBoost = impactFlash * 0.16;
        bgGlow.addColorStop(
          0,
          state === "REVEAL"
            ? "rgba(251, 191, 36, 0.14)"
            : `rgba(251, 191, 36, ${(0.11 + glowBoost).toFixed(2)})`
        );
        bgGlow.addColorStop(0.45, "rgba(30, 41, 59, 0.24)");
        bgGlow.addColorStop(1, "rgba(6, 8, 13, 0)");
        ctx.fillStyle = bgGlow;
        ctx.fillRect(0, 0, width, height);

        if (impactFlash > 0.01) {
          impactFlash *= 0.88;
        } else {
          impactFlash = 0;
        }

        // Architectural halo rings behind portrait in REVEAL so 3D card stays alive
        if (state === "REVEAL") {
          const rx = width * 0.5;
          const ry = drawRect.y + drawRect.h * 0.48;
          const baseRad = Math.min(width, height) * 0.36;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(now * 0.00028);
          ctx.strokeStyle = "rgba(251, 191, 36, 0.14)";
          ctx.lineWidth = 1.2;
          ctx.setLineDash([10, 14]);
          ctx.beginPath();
          ctx.arc(0, 0, baseRad, 0, Math.PI * 2);
          ctx.stroke();

          ctx.rotate(-now * 0.00048);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
          ctx.setLineDash([6, 18]);
          ctx.beginPath();
          ctx.arc(0, 0, baseRad * 1.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Gentle drifting ambient stardust motes
        if (!prefersReducedMotion) {
          for (let i = 0; i < ambientMotes.length; i++) {
            const m = ambientMotes[i];
            m.x += m.vx * dt;
            m.y += m.vy * dt;
            if (m.y < -6) {
              m.y = height + 6;
              m.x = Math.random() * width;
            }
            if (m.x < -6) m.x = width + 6;
            if (m.x > width + 6) m.x = -6;
            ctx.globalAlpha = m.alpha;
            ctx.fillStyle = m.gold ? "#fde68a" : "#cbd5e1";
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // Update sphere movement during ROAM & NAME_WRITE
        if (state === "ROAM") {
          const roamProgress = Math.min(1, elapsed / Math.max(1, timing.roam));
          angleY += 0.042 * dt;
          angleX = 0.28 + Math.sin(elapsed * 0.0028) * 0.22;

          const padX = sphereBaseRadius * 1.15 + 14;
          const padTop = sphereBaseRadius * 1.15 + 18;
          const padBot = height - sphereBaseRadius * 1.15 - 28;

          if (roamProgress < 0.78) {
            // Roam freely idhar se udhar and hit screen boundaries with visible impact ripples
            sphereX += sphereVx * dt;
            sphereY += sphereVy * dt;

            if (sphereX <= padX) {
              sphereX = padX;
              sphereVx = Math.abs(sphereVx);
              spawnHitEffect(8, sphereY, 1.0);
            } else if (sphereX >= width - padX) {
              sphereX = width - padX;
              sphereVx = -Math.abs(sphereVx);
              spawnHitEffect(width - 8, sphereY, 1.0);
            }

            if (sphereY <= padTop) {
              sphereY = padTop;
              sphereVy = Math.abs(sphereVy);
              spawnHitEffect(sphereX, 8, 1.0);
            } else if (sphereY >= padBot) {
              sphereY = padBot;
              sphereVy = -Math.abs(sphereVy);
              spawnHitEffect(sphereX, height - 8, 1.0);
            }
          } else {
            // Swoop decisively toward upper-center lock position ready for the Name Hit
            const targetLockX = width * 0.5;
            const targetLockY = height * 0.35;
            sphereX += (targetLockX - sphereX) * 0.14 * dt;
            sphereY += (targetLockY - sphereY) * 0.14 * dt;
          }
          sphereScale += (1 - sphereScale) * 0.18 * dt;
        } else if (state === "NAME_WRITE") {
          angleY += 0.036 * dt;
          angleX = 0.25 + Math.sin(elapsed * 0.003) * 0.15;
          sphereX += (width * 0.5 - sphereX) * 0.2 * dt;
          sphereY += (height * 0.35 - sphereY) * 0.2 * dt;
          sphereScale += (1.04 - sphereScale) * 0.16 * dt;

          const phaseElapsed = elapsed - tNameStart;
          const writeProg = Math.min(1, phaseElapsed / Math.max(1, timing.nameWrite * 0.65));
          const fadeOut =
            phaseElapsed > timing.nameWrite * 0.86
              ? Math.max(0, 1 - (phaseElapsed - timing.nameWrite * 0.86) / (timing.nameWrite * 0.14))
              : 1;

          setNameRevealOverlay({
            visible: true,
            progress: writeProg,
            fadeOut,
            displayName,
            subtitleText: subtitle || "",
          });
        }

        // Particle physics & rendering across phases
        const convergeProgress =
          state === "CONVERGE"
            ? Math.min(1, (elapsed - tConvergeStart) / Math.max(1, timing.converge))
            : state === "REVEAL"
            ? 1
            : 0;

        // Keep particles visibly forming the image through end of CONVERGE, then fade smoothly as sharp 3D card appears
        const particleFade =
          state === "REVEAL" ? Math.max(0, 1 - Math.max(0, (revealAlpha - 0.18) * 1.25)) : 1;

        if (particleFade > 0.01) {
          const cosY = Math.cos(angleY);
          const sinY = Math.sin(angleY);
          const cosX = Math.cos(angleX);
          const sinX = Math.sin(angleX);

          const nameWriteProg =
            state === "NAME_WRITE"
              ? Math.min(1, (elapsed - tNameStart) / Math.max(1, timing.nameWrite * 0.68))
              : 0;

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];

            if (state === "ROAM" || state === "NAME_WRITE") {
              if (
                state === "NAME_WRITE" &&
                p.isNameTracer &&
                nameTargets.length > 0 &&
                (p.nameOrder || 0) <= nameWriteProg
              ) {
                // Tracer particles stream down from sphere to write out the NAME left-to-right!
                const tIdx = Math.floor(((p.nameOrder || 0) * (nameTargets.length - 1)) % nameTargets.length);
                const target = nameTargets[tIdx];
                p.x += (target.x - p.x) * 0.28 * dt;
                p.y += (target.y - p.y) * 0.28 * dt;
                p.size = 1.65;
                ctx.globalAlpha = particleFade;
                ctx.fillStyle = target.color;
                ctx.fillRect(p.x, p.y, 1.8, 1.8);
                continue;
              }

              // 3D Sphere + dual orbital rings
              let px = p.sx * sphereScale;
              let py = p.sy * sphereScale;
              let pz = p.sz * sphereScale;

              if (p.ringKind === "ringA") {
                const ra = p.ringAngle + angleY * 1.5;
                px = Math.cos(ra) * p.ringRadius * sphereScale;
                pz = Math.sin(ra) * p.ringRadius * sphereScale;
                const ty = py * 0.83 - pz * 0.56;
                const tz = py * 0.56 + pz * 0.83;
                py = ty;
                pz = tz;
              } else if (p.ringKind === "ringB") {
                const rb = p.ringAngle - angleY * 1.15;
                px = Math.cos(rb) * p.ringRadius * sphereScale;
                pz = Math.sin(rb) * p.ringRadius * sphereScale;
                const ty = py * 0.74 + pz * 0.67;
                const tz = -py * 0.67 + pz * 0.74;
                py = ty;
                pz = tz;
              } else {
                const rx = px * cosY - pz * sinY;
                const rz = pz * cosY + px * sinY;
                const ry = py * cosX - rz * sinX;
                const rz2 = py * sinX + rz * cosX;
                px = rx;
                py = ry;
                pz = rz2;
              }

              const scale = 420 / (420 + pz);
              const targetX = sphereX + px * scale;
              const targetY = sphereY + py * scale;
              p.x += (targetX - p.x) * 0.28 * dt;
              p.y += (targetY - p.y) * 0.28 * dt;
              p.size = Math.max(0.85, (p.ringKind === "sphere" ? 1.85 : 1.5) * scale);

              ctx.globalAlpha = particleFade * (0.65 + scale * 0.35);
              ctx.fillStyle = p.sphereColor;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
              ctx.fill();
            } else if (state === "EXPLODE") {
              // All sphere dots scatter freely idhar udhar across the screen with soft air drag & edge bounce
              p.vx *= Math.pow(0.975, dt);
              p.vy *= Math.pow(0.975, dt);
              p.x += p.vx * dt;
              p.y += p.vy * dt;

              if (p.x < 4) {
                p.x = 4;
                p.vx = Math.abs(p.vx) * 0.75;
              } else if (p.x > width - 4) {
                p.x = width - 4;
                p.vx = -Math.abs(p.vx) * 0.75;
              }
              if (p.y < 4) {
                p.y = 4;
                p.vy = Math.abs(p.vy) * 0.75;
              } else if (p.y > height - 4) {
                p.y = height - 4;
                p.vy = -Math.abs(p.vy) * 0.75;
              }

              p.size = 1.45;
              ctx.globalAlpha = particleFade;
              ctx.fillStyle = i % 3 === 0 ? p.color : p.sphereColor;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // CONVERGE / final blend into REVEAL: ALL dots pull together into one place to build the picture
              const pull = 0.1 + convergeProgress * 0.24;
              const dx = p.tx - p.x;
              const dy = p.ty - p.y;
              // Slight magnetic swirl early in converge, snapping strictly onto picture pixels near the end
              const swirlFactor = Math.max(0, 1 - convergeProgress * 1.4) * 0.085;
              p.x += (dx * pull - dy * swirlFactor) * dt;
              p.y += (dy * pull + dx * swirlFactor) * dt;

              ctx.globalAlpha = particleFade;
              ctx.fillStyle = p.color;
              const dotSize = convergeProgress > 0.72 ? 1.85 : 1.55;
              ctx.fillRect(p.x, p.y, dotSize, dotSize);
            }
          }
          ctx.globalAlpha = 1;
        }

        // Render active Hit Shockwaves & Sparks
        for (let i = hitRipples.length - 1; i >= 0; i--) {
          const rp = hitRipples[i];
          rp.r += (rp.maxR - rp.r) * 0.14 * dt + 2.5 * dt;
          rp.alpha *= Math.pow(0.9, dt);
          if (rp.alpha < 0.02 || rp.r >= rp.maxR) {
            hitRipples.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = rp.alpha;
          ctx.strokeStyle = rp.color;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        for (let i = hitSparks.length - 1; i >= 0; i--) {
          const sp = hitSparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vx *= Math.pow(0.94, dt);
          sp.vy *= Math.pow(0.94, dt);
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            hitSparks.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - sp.life / sp.maxLife);
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (state === "REVEAL") {
          if (cleanSourceCanvas && (!resolvedPhotoSrc || (isFallbackMonogram && !useOverlayElementOnly))) {
            ctx.save();
            ctx.globalAlpha = revealAlpha;
            ctx.drawImage(cleanSourceCanvas, 0, 0, width, height);
            ctx.restore();
          }

          setRevealOverlay((prev) => {
            const done = revealAlpha >= 0.99;
            if (
              prev.visible &&
              Math.abs(prev.alpha - revealAlpha) < 0.05 &&
              !(done && prev.alpha < 1)
            ) {
              return prev;
            }
            return {
              visible: true,
              alpha: done ? 1 : revealAlpha,
              rect: drawRect,
              src: resolvedPhotoSrc,
              processedDataUrl: cleanedPortraitUrl,
              isFallbackMonogram: isFallbackMonogram && !useOverlayElementOnly,
              textTopY,
              fontSize: computedFontSize,
              displayName,
            };
          });
        }

        rafId = requestAnimationFrame(tick);
      };

      ctx.fillStyle = "#06080d";
      ctx.fillRect(0, 0, width, height);
      rafId = requestAnimationFrame(tick);
    };

    if (!resolvedPhotoSrc) {
      const mono = buildMonogramPortraitCanvas(name || "NADIM");
      beginAnimationWithSource(mono, mono.width, mono.height, true, false);
    } else {
      const img = new Image();
      const isDataOrBlob =
        resolvedPhotoSrc.startsWith("data:") || resolvedPhotoSrc.startsWith("blob:");
      if (!isDataOrBlob) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => {
        if (cancelled) return;
        const w0 = img.naturalWidth || 320;
        const h0 = img.naturalHeight || 400;
        beginAnimationWithSource(img, w0, h0, false, false);
      };
      img.onerror = () => {
        if (cancelled) return;
        const mono = buildMonogramPortraitCanvas(name || "NADIM");
        beginAnimationWithSource(mono, mono.width, mono.height, true, false);
      };
      img.src = resolvedPhotoSrc;
    }

    return () => {
      cancelled = true;
      skipToRevealFnRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [name, subtitle, experience, resolvedPhotoSrc, speedMode, replayNonce]);

  const isFullyRevealed = revealOverlay.visible && revealOverlay.alpha >= 0.95;
  const activeImgSrc = revealOverlay.processedDataUrl || revealOverlay.src;

  const effectiveTilt = pointerTilt.active
    ? { rx: pointerTilt.rx, ry: pointerTilt.ry, px: pointerTilt.px, py: pointerTilt.py }
    : {
        rx: isFullyRevealed ? autoTilt.rx : 0,
        ry: isFullyRevealed ? autoTilt.ry : 0,
        px: autoTilt.sheenPct,
        py: 34,
      };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isFullyRevealed || !containerRef.current) return;
    const box = containerRef.current.getBoundingClientRect();
    const nx = ((e.clientX - box.left) / Math.max(1, box.width) - 0.5) * 2;
    const ny = ((e.clientY - box.top) / Math.max(1, box.height) - 0.5) * 2;
    setPointerTilt({
      active: true,
      rx: Math.max(-10, Math.min(10, -ny * 8.5)),
      ry: Math.max(-10, Math.min(10, nx * 8.5)),
      px: 50 + nx * 32,
      py: 35 + ny * 24,
    });
  };

  const handlePointerLeave = () => {
    setPointerTilt({ active: false, rx: 0, ry: 0, px: 50, py: 35 });
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={() => {
        if (!isFullyRevealed) {
          skipToRevealFnRef.current?.();
        }
      }}
      className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden bg-[#06080d] border border-white/10 shadow-2xl select-none touch-none`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Phase 2: Crisp Name Writing Calligraphy Reveal right after Sphere Hit */}
      {nameRevealOverlay.visible && nameRevealOverlay.fadeOut > 0.02 && !revealOverlay.visible && (
        <div
          className="absolute inset-x-4 bottom-[22%] sm:bottom-[20%] z-10 pointer-events-none flex flex-col items-center text-center"
          style={{
            opacity: nameRevealOverlay.fadeOut,
          }}
        >
          <div
            className="overflow-hidden whitespace-nowrap font-black tracking-wide uppercase bg-gradient-to-b from-white via-amber-100 to-amber-300 bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(251,191,36,0.65)]"
            style={{
              fontSize: "clamp(1.6rem, 5.5vw, 3rem)",
              lineHeight: 1.15,
              clipPath: `inset(0 ${Math.max(0, 100 - nameRevealOverlay.progress * 105)}% 0 0)`,
            }}
          >
            {nameRevealOverlay.displayName}
          </div>
          <div
            className="mt-2 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-400 to-transparent transition-all duration-150"
            style={{
              width: `${Math.round(Math.min(1, nameRevealOverlay.progress) * 180)}px`,
            }}
          />
          {nameRevealOverlay.subtitleText && (
            <div
              className="mt-2 text-xs sm:text-sm font-semibold text-amber-100/80 tracking-wider"
              style={{
                opacity: Math.max(0, (nameRevealOverlay.progress - 0.35) * 1.6),
              }}
            >
              {nameRevealOverlay.subtitleText}
            </div>
          )}
        </div>
      )}

      {/* Phase 5: Crisp 3D Studio Portrait Card with Auto-Float + Interactive Tilt & Specular Sheen */}
      {revealOverlay.visible && revealOverlay.rect && (
        <div
          className="absolute pointer-events-none"
          style={{
            left: `${revealOverlay.rect.x}px`,
            top: `${revealOverlay.rect.y}px`,
            width: `${revealOverlay.rect.w}px`,
            height: `${revealOverlay.rect.h}px`,
            opacity: revealOverlay.alpha,
            perspective: "1100px",
          }}
        >
          {/* Soft warm champagne floor shadow & aura */}
          <div
            className="absolute -inset-4 rounded-3xl blur-2xl pointer-events-none"
            style={{
              background:
                "radial-gradient(circle at 50% 42%, rgba(251,191,36,0.28) 0%, rgba(15,23,42,0) 72%)",
            }}
          />

          <div
            className="relative w-full h-full rounded-[22px] overflow-hidden border border-amber-200/45 shadow-[0_28px_60px_-14px_rgba(0,0,0,0.92)] transition-transform duration-150 ease-out flex items-center justify-center"
            style={{
              background:
                "radial-gradient(circle at 50% 34%, #1e2638 0%, #0d111a 100%)",
              transform: `rotateX(${effectiveTilt.rx.toFixed(2)}deg) rotateY(${effectiveTilt.ry.toFixed(2)}deg) scale(${
                (0.95 + revealOverlay.alpha * 0.05).toFixed(3)
              })`,
              transformStyle: "preserve-3d",
            }}
          >
            {activeImgSrc && !overlayImgFailed && !revealOverlay.isFallbackMonogram ? (
              <img
                src={activeImgSrc}
                alt={name}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setOverlayImgFailed(true)}
                className="w-full h-full object-cover object-top"
                style={{
                  transform: "translateZ(18px) scale(1.03)",
                }}
              />
            ) : (
              <div className="relative flex flex-col items-center justify-center w-full h-full">
                <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full border border-amber-300/45 flex items-center justify-center bg-white/[0.03] shadow-inner">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full border border-white/15 flex items-center justify-center">
                    <span className="text-4xl sm:text-5xl font-extrabold tracking-tight bg-gradient-to-b from-amber-50 via-amber-200 to-amber-400 bg-clip-text text-transparent">
                      {(name || "LM")
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p) => p.charAt(0).toUpperCase())
                        .join("") || "LM"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Holographic specular spotlight sheen + bottom studio vignette */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle at ${effectiveTilt.px}% ${effectiveTilt.py}%, rgba(255,255,255,0.2) 0%, transparent 46%), linear-gradient(180deg, rgba(6,8,13,0) 64%, rgba(6,8,13,0.58) 100%)`,
              }}
            />

            {/* Double metallic hairline bevel */}
            <div className="absolute inset-[1px] rounded-[21px] border border-white/15 pointer-events-none" />
            <div className="absolute inset-[5px] rounded-[17px] border border-amber-300/20 pointer-events-none" />
          </div>
        </div>
      )}

      {/* Unified Editorial Name + Role Lockup directly below Portrait */}
      {revealOverlay.visible && revealOverlay.displayName && (
        <div
          className="absolute inset-x-5 z-10 pointer-events-none flex flex-col items-center text-center"
          style={{
            top: `${revealOverlay.textTopY - 10}px`,
            opacity: revealOverlay.alpha,
            transform: `translateY(${(1 - revealOverlay.alpha) * 10}px)`,
            transition: "transform 300ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          <div className="w-12 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-300/85 to-transparent mb-2.5" />
          <div
            className="font-extrabold tracking-tight uppercase bg-gradient-to-b from-white via-amber-50 to-amber-200/90 bg-clip-text text-transparent max-w-full truncate"
            style={{
              fontSize: `${revealOverlay.fontSize}px`,
              lineHeight: 1.1,
            }}
          >
            {revealOverlay.displayName}
          </div>
          {(subtitle || experience) && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs sm:text-sm font-medium text-slate-300/85 tracking-wide max-w-md">
              {subtitle && <span>{subtitle}</span>}
              {subtitle && experience && (
                <span aria-hidden="true" className="text-amber-300/60">
                  ·
                </span>
              )}
              {experience && (
                <span className="text-amber-200/90 tabular-nums">{experience}</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Subtle Skip Control while animation plays */}
      {!isFullyRevealed && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            skipToRevealFnRef.current?.();
          }}
          className="absolute top-3.5 right-3.5 z-20 min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 text-xs font-semibold text-white cursor-pointer transition whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5 text-amber-300" />
          <span>View Portrait</span>
        </button>
      )}
    </div>
  );
};

interface SuperAdminStudioProps {
  defaultName?: string;
  defaultPhotoUrl?: string;
  schoolTeachers?: Array<{
    schoolName: string;
    teachers: ParticleRevealSubject[];
  }>;
}

export const SuperAdminParticleStudio: React.FC<SuperAdminStudioProps> = ({
  defaultName = "NADIM",
  defaultPhotoUrl = "",
  schoolTeachers = [],
}) => {
  const [name, setName] = useState<string>(defaultName);
  const [subtitle, setSubtitle] = useState<string>("LIFE MAKER · CREATOR");
  const [photoUrl, setPhotoUrl] = useState<string>(defaultPhotoUrl);
  const [speedMode, setSpeedMode] = useState<"normal" | "fast">("normal");
  const [replayNonce, setReplayNonce] = useState<number>(1);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedSchoolIdx, setSelectedSchoolIdx] = useState<number>(0);

  useBackHandler(isFullscreen, () => setIsFullscreen(false), 35);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoUrl(reader.result);
        setReplayNonce((n) => n + 1);
      }
    };
    reader.readAsDataURL(file);
  };

  const activeSchoolPool = schoolTeachers[selectedSchoolIdx];

  return (
    <div className="space-y-4">
      <div className="bg-[#090c14] border border-white/10 rounded-2xl p-4 sm:p-6 text-white shadow-xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Wand2 className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold tracking-tight text-white">
                3D Particle Reveal Studio
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Roaming Sphere · Impact Name Reveal · Burst &amp; 3D Portrait Morph
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSpeedMode((s) => (s === "normal" ? "fast" : "normal"))}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap transition"
            >
              Speed: {speedMode === "normal" ? "Normal" : "Fast"}
            </button>
            <button
              type="button"
              onClick={() => setReplayNonce((n) => n + 1)}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay</span>
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="min-h-[38px] w-10 rounded-lg bg-white/[0.06] hover:bg-white/15 border border-white/10 text-white inline-flex items-center justify-center cursor-pointer transition"
              title="Fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Controls Column */}
          <div className="lg:col-span-4 space-y-3.5 bg-white/[0.03] border border-white/10 rounded-xl p-4">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 tracking-wide block mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="NADIM"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#06080d] border border-white/15 text-white font-bold uppercase tracking-wider text-sm focus:outline-none focus:border-amber-400/70"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 tracking-wide block mb-1.5">
                Designation / Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="LIFE MAKER · CREATOR"
                className="w-full px-3.5 py-2 rounded-lg bg-[#06080d] border border-white/15 text-slate-200 font-medium text-xs focus:outline-none focus:border-amber-400/70"
              />
            </div>

            <div className="space-y-2 pt-1">
              <label className="w-full min-h-[40px] py-2 px-4 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition">
                <Upload className="w-4 h-4 text-amber-300" />
                <span>Photo Chunein (Gallery / Camera)</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
              </label>

              <input
                type="url"
                value={photoUrl.startsWith("data:") ? "" : photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="Ya direct Image URL paste karein..."
                className="w-full px-3 py-2 rounded-lg bg-[#06080d] border border-white/15 text-slate-200 text-xs focus:outline-none focus:border-amber-400/70"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setReplayNonce((n) => n + 1)}
                  className="flex-1 min-h-[38px] py-2 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Animate Now</span>
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUrl("");
                      setReplayNonce((n) => n + 1);
                    }}
                    className="min-h-[38px] py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 border border-white/15 text-slate-200 font-semibold text-xs cursor-pointer whitespace-nowrap transition"
                  >
                    Clear Pic
                  </button>
                )}
              </div>
            </div>

            {/* Quick pick any school teacher to test */}
            {schoolTeachers.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-amber-300 tracking-wide">
                    Test School Teachers
                  </span>
                  <select
                    value={selectedSchoolIdx}
                    onChange={(e) => setSelectedSchoolIdx(Number(e.target.value))}
                    className="max-w-[155px] px-2 py-1 rounded-md bg-[#06080d] border border-white/15 text-[11px] text-white"
                  >
                    {schoolTeachers.map((st, idx) => (
                      <option key={idx} value={idx}>
                        {st.schoolName} ({st.teachers.length})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {activeSchoolPool?.teachers?.slice(0, 12).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setName(t.name);
                        setSubtitle(t.subtitle || "Faculty");
                        setPhotoUrl(t.photoUrl || "");
                        setReplayNonce((n) => n + 1);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 flex items-center gap-2 text-xs cursor-pointer transition"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="font-semibold text-white truncate flex-1">{t.name}</span>
                      <span className="text-[10px] text-slate-400 truncate max-w-[90px]">
                        {t.photoUrl ? "Photo OK" : "Monogram"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live Stage Column */}
          <div className="lg:col-span-8">
            <ParticleRevealCanvas
              name={name || defaultName}
              subtitle={subtitle}
              photoUrl={photoUrl}
              speedMode={speedMode}
              replayNonce={replayNonce}
              heightClassName="h-[420px] sm:h-[520px]"
            />
          </div>
        </div>
      </div>

      {/* Fullscreen Overlay for Studio */}
      {isFullscreen && (
        <div className="fixed inset-0 z-[220] bg-[#05070b] flex flex-col p-3 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white truncate">
              <Award className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">{name || defaultName} · 3D Showcase</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReplayNonce((n) => n + 1)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="min-h-[38px] w-10 rounded-lg bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center cursor-pointer"
                aria-label="Exit fullscreen"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0">
            <ParticleRevealCanvas
              name={name || defaultName}
              subtitle={subtitle}
              photoUrl={photoUrl}
              speedMode={speedMode}
              replayNonce={replayNonce}
              heightClassName="h-full"
            />
          </div>
        </div>
      )}
    </div>
  );
};

interface TeacherRevealModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolName: string;
  teachers: ParticleRevealSubject[];
  initialTeacherId?: string | null;
  autoPlayAll?: boolean;
}

export const TeacherParticleRevealModal: React.FC<TeacherRevealModalProps> = ({
  isOpen,
  onClose,
  schoolName,
  teachers,
  initialTeacherId,
  autoPlayAll = true,
}) => {
  const safeList = teachers.length > 0 ? teachers : [{ id: "default", name: schoolName || "FACULTY" }];

  const resolveInitialIdx = useCallback(() => {
    if (!initialTeacherId) return 0;
    const found = safeList.findIndex((t) => t.id === initialTeacherId);
    return found >= 0 ? found : 0;
  }, [initialTeacherId, safeList]);

  const [currentIndex, setCurrentIndex] = useState<number>(resolveInitialIdx);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(autoPlayAll && safeList.length > 1);
  const [replayNonce, setReplayNonce] = useState<number>(1);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  useBackHandler(isOpen, onClose, 40);

  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(resolveInitialIdx());
      setIsAutoPlaying(autoPlayAll && safeList.length > 1);
      setReplayNonce((n) => n + 1);
    }
    return () => {
      if (autoAdvanceTimerRef.current) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
  }, [isOpen, resolveInitialIdx, autoPlayAll, safeList.length]);

  const activeTeacher = safeList[currentIndex % safeList.length] || safeList[0];

  const handlePrev = () => {
    if (autoAdvanceTimerRef.current) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setCurrentIndex((prev) => (prev - 1 + safeList.length) % safeList.length);
    setReplayNonce((n) => n + 1);
  };

  const handleNext = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setCurrentIndex((prev) => (prev + 1) % safeList.length);
    setReplayNonce((n) => n + 1);
  }, [safeList.length]);

  const handleRevealReached = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (!isAutoPlaying || safeList.length <= 1) return;
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      handleNext();
    }, 3200);
  }, [isAutoPlaying, safeList.length, handleNext]);

  useEffect(() => {
    if (!isAutoPlaying && autoAdvanceTimerRef.current) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, [isAutoPlaying]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[210] bg-[#05070b]/95 backdrop-blur-md flex flex-col p-3 sm:p-6">
      {/* Clean Unboxed Header Bar */}
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between gap-4 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
            <span className="font-semibold text-amber-300/90 truncate">{schoolName}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Faculty 3D Showcase</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold text-white truncate mt-0.5 tracking-tight">
            {activeTeacher.name}{" "}
            <span className="text-xs font-medium text-slate-400 tabular-nums ml-1">
              {currentIndex + 1} / {safeList.length}
            </span>
          </h3>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 text-slate-200 hover:text-white inline-flex items-center justify-center cursor-pointer transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Canvas Stage */}
      <div className="max-w-4xl w-full mx-auto flex-1 min-h-0 flex flex-col">
        <ParticleRevealCanvas
          name={activeTeacher.name}
          subtitle={activeTeacher.subtitle || "Subject Faculty"}
          experience={activeTeacher.experience}
          photoUrl={activeTeacher.photoUrl}
          speedMode={safeList.length > 1 ? "fast" : "normal"}
          replayNonce={replayNonce}
          heightClassName="flex-1 min-h-[380px]"
          onRevealReached={handleRevealReached}
        />

        {/* Balanced Controls Footer */}
        <div
          className={`mt-3 flex flex-wrap items-center gap-2.5 bg-white/[0.04] border border-white/10 rounded-xl px-3.5 py-2.5 ${
            safeList.length > 1 ? "justify-between" : "justify-center"
          }`}
        >
          {safeList.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/[0.08] hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsAutoPlaying((v) => !v)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border whitespace-nowrap transition ${
                  isAutoPlaying
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                    : "bg-white/[0.06] border-white/10 text-slate-300"
                }`}
              >
                {isAutoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isAutoPlaying ? "Auto-Slide ON" : "Auto-Slide OFF"}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setReplayNonce((n) => n + 1)}
            className="min-h-[40px] px-5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition shadow-sm"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Replay 3D</span>
          </button>
        </div>
      </div>
    </div>
  );
};
