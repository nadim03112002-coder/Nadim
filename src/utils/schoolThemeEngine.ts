import type {
  School,
  SchoolBrandThemeConfig,
  SchoolThemeBaseMode,
  SchoolThemeCardRadius,
  SchoolThemeFontMood,
  SchoolThemePresetId,
  WebsiteThemeConfig,
} from "../school-types";

export interface SchoolThemePreset {
  id: Exclude<SchoolThemePresetId, "custom">;
  name: string;
  subtitle: string;
  primaryColor: string;
  accentColor: string;
  recommendedBaseMode: SchoolThemeBaseMode;
  recommendedWebsiteSurface: WebsiteThemeConfig["surfaceMode"];
  fontMood: SchoolThemeFontMood;
}

export const SCHOOL_THEME_PRESETS: SchoolThemePreset[] = [
  {
    id: "royal_navy",
    name: "Royal Navy & Gold",
    subtitle: "Flagship Academic",
    primaryColor: "#1E3A8A",
    accentColor: "#F59E0B",
    recommendedBaseMode: "white",
    recommendedWebsiteSurface: "dark_navy",
    fontMood: "classic",
  },
  {
    id: "heritage_maroon",
    name: "Heritage Maroon",
    subtitle: "Convent & Traditional",
    primaryColor: "#881337",
    accentColor: "#D97706",
    recommendedBaseMode: "white",
    recommendedWebsiteSurface: "clean_light",
    fontMood: "classic",
  },
  {
    id: "emerald_campus",
    name: "Emerald Campus",
    subtitle: "Modern CBSE & Eco",
    primaryColor: "#065F46",
    accentColor: "#10B981",
    recommendedBaseMode: "white",
    recommendedWebsiteSurface: "clean_light",
    fontMood: "modern",
  },
  {
    id: "saffron_slate",
    name: "Saffron & Slate",
    subtitle: "Warm Indian Campus",
    primaryColor: "#C2410C",
    accentColor: "#F59E0B",
    recommendedBaseMode: "white",
    recommendedWebsiteSurface: "clean_light",
    fontMood: "classic",
  },
  {
    id: "sapphire_sky",
    name: "Sapphire & Sky",
    subtitle: "Crisp Institutional",
    primaryColor: "#0369A1",
    accentColor: "#0EA5E9",
    recommendedBaseMode: "current",
    recommendedWebsiteSurface: "dark_navy",
    fontMood: "modern",
  },
  {
    id: "indigo_tech",
    name: "Indigo & Violet",
    subtitle: "Smart Digital Academy",
    primaryColor: "#4338CA",
    accentColor: "#6366F1",
    recommendedBaseMode: "current",
    recommendedWebsiteSurface: "dark_navy",
    fontMood: "modern",
  },
  {
    id: "teal_ocean",
    name: "Deep Teal & Mint",
    subtitle: "Fresh Public School",
    primaryColor: "#0F766E",
    accentColor: "#14B8A6",
    recommendedBaseMode: "white",
    recommendedWebsiteSurface: "clean_light",
    fontMood: "compact",
  },
  {
    id: "obsidian_gold",
    name: "Obsidian Brass",
    subtitle: "Executive Minimal",
    primaryColor: "#18181B",
    accentColor: "#EAB308",
    recommendedBaseMode: "black",
    recommendedWebsiteSurface: "dark_obsidian",
    fontMood: "modern",
  },
];

export const DEFAULT_ERP_THEME: SchoolThemeBaseMode = "white";
export const USER_EXPLICIT_THEME_FLAG = "nst_app_theme_user_selected_v2";

export function getInitialErpTheme(): SchoolThemeBaseMode {
  try {
    if (localStorage.getItem(USER_EXPLICIT_THEME_FLAG) === "1") {
      const saved =
        localStorage.getItem("nst_app_theme") || localStorage.getItem("nst_student_theme");
      if (saved === "white" || saved === "black" || saved === "current") {
        return saved;
      }
    }
  } catch {}
  return DEFAULT_ERP_THEME;
}

export function applyErpThemeToDocument(
  nextTheme: SchoolThemeBaseMode,
  rolePrefix: "admin" | "student" | "teacher" | "driver" | "accountant",
  options?: { userInitiated?: boolean }
): void {
  try {
    if (options?.userInitiated) {
      localStorage.setItem(USER_EXPLICIT_THEME_FLAG, "1");
      localStorage.setItem("nst_app_theme", nextTheme);
      localStorage.setItem("nst_student_theme", nextTheme);
      localStorage.setItem("nst_dark_mode", nextTheme === "white" ? "false" : "true");
    }
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.classList.remove(
        "student-theme-white",
        "student-theme-black",
        "student-theme-current",
        "admin-theme-white",
        "admin-theme-black",
        "admin-theme-current",
        "teacher-theme-white",
        "teacher-theme-black",
        "teacher-theme-current",
        "driver-theme-white",
        "driver-theme-black",
        "driver-theme-current",
        "accountant-theme-white",
        "accountant-theme-black",
        "accountant-theme-current",
        "app-theme-white",
        "app-theme-black",
        "app-theme-current",
        "dark-mode-black",
        "dark-mode-blue"
      );
      root.classList.add(`${rolePrefix}-theme-${nextTheme}`, `app-theme-${nextTheme}`);
      root.dataset.nstErpTheme = nextTheme;
      if (nextTheme === "white") {
        root.classList.remove("dark", "dark-mode");
        document.body.classList.remove("dark-mode");
        document.body.style.backgroundColor = "#eef2f7";
      } else if (nextTheme === "black") {
        root.classList.add("dark", "dark-mode", "dark-mode-black");
        document.body.classList.add("dark-mode");
        document.body.style.backgroundColor = "#000000";
      } else {
        root.classList.add("dark", "dark-mode", "dark-mode-blue");
        document.body.classList.add("dark-mode");
        document.body.style.backgroundColor = "#08142c";
      }
      let metaTheme = document.querySelector('meta[name="theme-color"]');
      if (!metaTheme) {
        metaTheme = document.createElement("meta");
        metaTheme.setAttribute("name", "theme-color");
        document.head.appendChild(metaTheme);
      }
      metaTheme.setAttribute(
        "content",
        nextTheme === "white" ? "#eef2f7" : nextTheme === "black" ? "#000000" : "#08142c"
      );
    }
    if (options?.userInitiated) {
      window.dispatchEvent(new Event("nst-dark-theme-change"));
    }
  } catch (e) {
    console.warn("Failed to apply ERP theme:", e);
  }
}

export function clearErpThemeFromDocument(): void {
  try {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.remove(
      "student-theme-white",
      "student-theme-black",
      "student-theme-current",
      "admin-theme-white",
      "admin-theme-black",
      "admin-theme-current",
      "teacher-theme-white",
      "teacher-theme-black",
      "teacher-theme-current",
      "driver-theme-white",
      "driver-theme-black",
      "driver-theme-current",
      "accountant-theme-white",
      "accountant-theme-black",
      "accountant-theme-current",
      "app-theme-white",
      "app-theme-black",
      "app-theme-current",
      "dark-mode-black",
      "dark-mode-blue"
    );
    delete root.dataset.nstErpTheme;
  } catch {}
}

export const DEFAULT_SCHOOL_BRAND_THEME: SchoolBrandThemeConfig = {
  enabled: true,
  presetId: "royal_navy",
  primaryColor: "#1E3A8A",
  accentColor: "#F59E0B",
  defaultBaseMode: "white",
  lockBaseModeForAll: false,
  headerStyle: "surface",
  cardRadius: "rounded",
  fontMood: "modern",
};

export const DEFAULT_WEBSITE_THEME: WebsiteThemeConfig = {
  sameAsAppTheme: true,
  presetId: "royal_navy",
  primaryColor: "#1E3A8A",
  accentColor: "#F59E0B",
  surfaceMode: "dark_navy",
  heroStyle: "split_editorial",
  cardRadius: "rounded",
  fontMood: "classic",
};

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  const s = String(raw || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const r = s[1];
    const g = s[2];
    const b = s[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = sanitizeHexColor(hex, "#1E3A8A").slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const chan = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

export function getContrastInk(bgHex: string): "#FFFFFF" | "#0F172A" {
  const lum = relativeLuminance(bgHex);
  return lum > 0.36 ? "#0F172A" : "#FFFFFF";
}

export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function darkenHex(hex: string, factor = 0.22): string {
  const { r, g, b } = hexToRgb(hex);
  const k = Math.max(0, Math.min(1, 1 - factor));
  const toHex = (n: number) => Math.round(n * k).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function resolveRadiusPx(radius?: SchoolThemeCardRadius): string {
  if (radius === "sharp") return "6px";
  if (radius === "soft") return "18px";
  return "12px";
}

export function resolveFontStacks(fontMood?: SchoolThemeFontMood): { display: string; body: string } {
  if (fontMood === "classic") {
    return {
      display: "'Playfair Display', Georgia, serif",
      body: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    };
  }
  if (fontMood === "compact") {
    return {
      display: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      body: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    };
  }
  return {
    display: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    body: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  };
}

export function resolveSchoolBrandTheme(raw?: Partial<SchoolBrandThemeConfig> | null): SchoolBrandThemeConfig {
  const preset = raw?.presetId && raw.presetId !== "custom"
    ? SCHOOL_THEME_PRESETS.find((p) => p.id === raw.presetId)
    : undefined;

  const primaryColor = sanitizeHexColor(
    raw?.primaryColor || preset?.primaryColor,
    DEFAULT_SCHOOL_BRAND_THEME.primaryColor
  );
  const accentColor = sanitizeHexColor(
    raw?.accentColor || preset?.accentColor,
    DEFAULT_SCHOOL_BRAND_THEME.accentColor
  );

  const validMode =
    raw?.defaultBaseMode === "white" || raw?.defaultBaseMode === "black" || raw?.defaultBaseMode === "current"
      ? raw.defaultBaseMode
      : preset?.recommendedBaseMode || DEFAULT_SCHOOL_BRAND_THEME.defaultBaseMode;

  const validHeader =
    raw?.headerStyle === "solid" || raw?.headerStyle === "gradient" || raw?.headerStyle === "surface"
      ? raw.headerStyle
      : DEFAULT_SCHOOL_BRAND_THEME.headerStyle;

  const validRadius =
    raw?.cardRadius === "sharp" || raw?.cardRadius === "soft" || raw?.cardRadius === "rounded"
      ? raw.cardRadius
      : DEFAULT_SCHOOL_BRAND_THEME.cardRadius;

  const validFont =
    raw?.fontMood === "classic" || raw?.fontMood === "compact" || raw?.fontMood === "modern"
      ? raw.fontMood
      : DEFAULT_SCHOOL_BRAND_THEME.fontMood;

  return {
    enabled: raw?.enabled !== false,
    presetId: raw?.presetId || "royal_navy",
    primaryColor,
    accentColor,
    defaultBaseMode: validMode,
    lockBaseModeForAll: Boolean(raw?.lockBaseModeForAll),
    headerStyle: validHeader,
    cardRadius: validRadius,
    fontMood: validFont,
    updatedAt: raw?.updatedAt,
    updatedBy: raw?.updatedBy,
  };
}

export function resolveWebsiteTheme(school?: Partial<School> | null): WebsiteThemeConfig {
  const brand = resolveSchoolBrandTheme(school?.brandTheme);
  const raw = school?.websiteConfig?.websiteTheme;
  const sameAsApp = raw?.sameAsAppTheme !== false;

  if (sameAsApp) {
    const surfaceMode: WebsiteThemeConfig["surfaceMode"] =
      raw?.surfaceMode ||
      (brand.defaultBaseMode === "white"
        ? "clean_light"
        : brand.defaultBaseMode === "black"
          ? "dark_obsidian"
          : "dark_navy");
    return {
      sameAsAppTheme: true,
      presetId: brand.presetId,
      primaryColor: brand.primaryColor,
      accentColor: brand.accentColor,
      surfaceMode,
      heroStyle: raw?.heroStyle || "split_editorial",
      cardRadius: brand.cardRadius,
      fontMood: raw?.fontMood || (brand.fontMood === "compact" ? "modern" : brand.fontMood),
      updatedAt: raw?.updatedAt || brand.updatedAt,
    };
  }

  const preset = raw?.presetId && raw.presetId !== "custom"
    ? SCHOOL_THEME_PRESETS.find((p) => p.id === raw.presetId)
    : undefined;

  return {
    sameAsAppTheme: false,
    presetId: raw?.presetId || "royal_navy",
    primaryColor: sanitizeHexColor(raw?.primaryColor || preset?.primaryColor, brand.primaryColor),
    accentColor: sanitizeHexColor(raw?.accentColor || preset?.accentColor, brand.accentColor),
    surfaceMode:
      raw?.surfaceMode === "clean_light" || raw?.surfaceMode === "dark_obsidian" || raw?.surfaceMode === "dark_navy"
        ? raw.surfaceMode
        : preset?.recommendedWebsiteSurface || "dark_navy",
    heroStyle:
      raw?.heroStyle === "centered_banner" || raw?.heroStyle === "heritage_crest" || raw?.heroStyle === "split_editorial"
        ? raw.heroStyle
        : "split_editorial",
    cardRadius:
      raw?.cardRadius === "sharp" || raw?.cardRadius === "soft" || raw?.cardRadius === "rounded"
        ? raw.cardRadius
        : "rounded",
    fontMood:
      raw?.fontMood === "classic" || raw?.fontMood === "compact" || raw?.fontMood === "modern"
        ? raw.fontMood
        : "classic",
    updatedAt: raw?.updatedAt,
  };
}

const THEME_CACHE_KEY = (schoolId: string) => `nst_school_brand_theme_v1_${schoolId}`;

export function persistSchoolThemeCache(schoolId: string, theme: SchoolBrandThemeConfig) {
  if (!schoolId || typeof window === "undefined") return;
  try {
    localStorage.setItem(THEME_CACHE_KEY(schoolId), JSON.stringify(resolveSchoolBrandTheme(theme)));
  } catch {}
}

export function loadCachedSchoolTheme(schoolId: string): SchoolBrandThemeConfig | null {
  if (!schoolId || typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(THEME_CACHE_KEY(schoolId));
    if (!raw) return null;
    return resolveSchoolBrandTheme(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function applySchoolBrandThemeToDocument(
  rawTheme?: Partial<SchoolBrandThemeConfig> | null,
  activeBaseMode?: SchoolThemeBaseMode
) {
  if (typeof document === "undefined") return;
  const resolved = resolveSchoolBrandTheme(rawTheme);
  const root = document.documentElement;

  const primary = resolved.primaryColor;
  const primaryDark = darkenHex(primary, 0.28);
  const primaryInk = getContrastInk(primary);
  const accent = resolved.accentColor;
  const accentInk = getContrastInk(accent);
  const radiusPx = resolveRadiusPx(resolved.cardRadius);
  const fonts = resolveFontStacks(resolved.fontMood);

  root.style.setProperty("--nst-brand-primary", primary);
  root.style.setProperty("--nst-brand-primary-dark", primaryDark);
  root.style.setProperty("--nst-brand-primary-ink", primaryInk);
  root.style.setProperty("--nst-brand-accent", accent);
  root.style.setProperty("--nst-brand-accent-ink", accentInk);
  root.style.setProperty("--nst-brand-gradient", `linear-gradient(135deg, ${primary} 0%, ${primaryDark} 58%, ${accent} 145%)`);
  root.style.setProperty("--nst-brand-soft", hexWithAlpha(primary, 0.14));
  root.style.setProperty("--nst-brand-accent-soft", hexWithAlpha(accent, 0.15));
  root.style.setProperty("--nst-card-radius", radiusPx);
  root.style.setProperty("--nst-font-display", fonts.display);
  root.style.setProperty("--nst-font-body", fonts.body);

  root.dataset.nstBrandActive = resolved.enabled !== false ? "true" : "false";
  root.dataset.nstBrandPreset = resolved.presetId;
  root.dataset.nstHeaderStyle = resolved.headerStyle;
  root.dataset.nstCardRadius = resolved.cardRadius;
  root.dataset.nstFontMood = resolved.fontMood;

  if (resolved.headerStyle === "solid" || resolved.headerStyle === "gradient") {
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement("meta");
      metaTheme.setAttribute("name", "theme-color");
      document.head.appendChild(metaTheme);
    }
    metaTheme.setAttribute("content", primary);
  } else if (activeBaseMode) {
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        "content",
        activeBaseMode === "white" ? "#eef2f7" : activeBaseMode === "black" ? "#000000" : "#08142c"
      );
    }
  }
}

export async function extractBrandThemeFromLogoUrl(
  logoUrl: string
): Promise<{ primaryColor: string; accentColor: string; suggestedPresetId: SchoolThemePresetId } | null> {
  if (!logoUrl || typeof document === "undefined") return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = logoUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 48, 48);
    const { data } = ctx.getImageData(0, 0, 48, 48);

    const buckets = new Map<string, { r: number; g: number; b: number; count: number; sat: number }>();
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 150) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const sat = max === 0 ? 0 : (max - min) / max;
      if (lum > 0.92 || lum < 0.08 || sat < 0.16) continue;
      const key = `${Math.round(r / 24) * 24},${Math.round(g / 24) * 24},${Math.round(b / 24) * 24}`;
      const existing = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0, sat: 0 };
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.sat += sat;
      existing.count += 1;
      buckets.set(key, existing);
    }

    const sorted = Array.from(buckets.values()).sort((x, y) => y.count * (y.sat / y.count + 0.3) - x.count * (x.sat / x.count + 0.3));
    if (sorted.length === 0) return null;

    const top = sorted[0];
    const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    const primaryColor = `#${toHex(top.r / top.count)}${toHex(top.g / top.count)}${toHex(top.b / top.count)}`.toUpperCase();

    let accentColor = "#F59E0B";
    if (sorted.length > 1) {
      for (let j = 1; j < Math.min(sorted.length, 6); j++) {
        const cand = sorted[j];
        const cHex = `#${toHex(cand.r / cand.count)}${toHex(cand.g / cand.count)}${toHex(cand.b / cand.count)}`.toUpperCase();
        if (getContrastRatio(primaryColor, cHex) >= 1.5) {
          accentColor = cHex;
          break;
        }
      }
    }

    // Find nearest preset for smart recommendation
    const pRgb = hexToRgb(primaryColor);
    let bestPreset = SCHOOL_THEME_PRESETS[0];
    let bestDist = Infinity;
    for (const preset of SCHOOL_THEME_PRESETS) {
      const cRgb = hexToRgb(preset.primaryColor);
      const dist = Math.hypot(pRgb.r - cRgb.r, pRgb.g - cRgb.g, pRgb.b - cRgb.b);
      if (dist < bestDist) {
        bestDist = dist;
        bestPreset = preset;
      }
    }

    return {
      primaryColor,
      accentColor,
      suggestedPresetId: bestPreset.id,
    };
  } catch {
    return null;
  }
}
