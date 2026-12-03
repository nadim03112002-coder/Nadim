import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Globe,
  Layers,
  Lock,
  Moon,
  Palette,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Sun,
  Type,
  Wand2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  School,
  SchoolBrandThemeConfig,
  SchoolThemeBaseMode,
  SchoolThemeCardRadius,
  SchoolThemeFontMood,
  SchoolThemeHeaderStyle,
  WebsiteHeroStyle,
  WebsiteSurfaceMode,
  WebsiteThemeConfig,
} from "../../school-types";
import { updateSchool } from "../../school-firebase";
import { getSavedSchoolLogo, isAppLogo } from "../../utils/schoolLogoUtils";
import {
  applySchoolBrandThemeToDocument,
  DEFAULT_SCHOOL_BRAND_THEME,
  DEFAULT_WEBSITE_THEME,
  extractBrandThemeFromLogoUrl,
  getContrastInk,
  getContrastRatio,
  persistSchoolThemeCache,
  resolveFontStacks,
  resolveRadiusPx,
  resolveSchoolBrandTheme,
  resolveWebsiteTheme,
  sanitizeHexColor,
  SCHOOL_THEME_PRESETS,
} from "../../utils/schoolThemeEngine";

interface Props {
  school: School;
  isOpen: boolean;
  initialTab?: "app" | "website";
  onClose: () => void;
  onSaved?: (updated: School) => void;
  onApplyBaseMode?: (mode: SchoolThemeBaseMode) => void;
}

export const SchoolThemeStudioModal: React.FC<Props> = ({
  school,
  isOpen,
  initialTab = "app",
  onClose,
  onSaved,
  onApplyBaseMode,
}) => {
  const [activeTab, setActiveTab] = useState<"app" | "website">(initialTab);
  const [brandTheme, setBrandTheme] = useState<SchoolBrandThemeConfig>(() =>
    resolveSchoolBrandTheme(school?.brandTheme)
  );
  const [websiteTheme, setWebsiteTheme] = useState<WebsiteThemeConfig>(() =>
    resolveWebsiteTheme(school)
  );
  const [saving, setSaving] = useState(false);
  const [matchingLogo, setMatchingLogo] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setBrandTheme(resolveSchoolBrandTheme(school?.brandTheme));
    setWebsiteTheme(resolveWebsiteTheme(school));
  }, [isOpen, initialTab, school?.id]);

  const resolvedWebsitePreview = useMemo<WebsiteThemeConfig>(() => {
    if (websiteTheme.sameAsAppTheme) {
      return {
        ...websiteTheme,
        presetId: brandTheme.presetId,
        primaryColor: brandTheme.primaryColor,
        accentColor: brandTheme.accentColor,
        cardRadius: brandTheme.cardRadius,
        fontMood: brandTheme.fontMood === "compact" ? "modern" : brandTheme.fontMood,
      };
    }
    return websiteTheme;
  }, [websiteTheme, brandTheme]);

  if (!isOpen) return null;

  const schoolLogoUrl = school?.id ? getSavedSchoolLogo(school.logoUrl, school.id) : school?.logoUrl || "";
  const hasLogo = Boolean(schoolLogoUrl && !isAppLogo(schoolLogoUrl));

  const handleSelectAppPreset = (presetId: (typeof SCHOOL_THEME_PRESETS)[number]["id"]) => {
    const preset = SCHOOL_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setBrandTheme((prev) => ({
      ...prev,
      enabled: true,
      presetId: preset.id,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      defaultBaseMode: preset.recommendedBaseMode,
      fontMood: preset.fontMood,
    }));
    if (websiteTheme.sameAsAppTheme) {
      setWebsiteTheme((prev) => ({
        ...prev,
        surfaceMode: preset.recommendedWebsiteSurface,
      }));
    }
  };

  const handleSelectWebsitePreset = (presetId: (typeof SCHOOL_THEME_PRESETS)[number]["id"]) => {
    const preset = SCHOOL_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setWebsiteTheme((prev) => ({
      ...prev,
      sameAsAppTheme: false,
      presetId: preset.id,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      surfaceMode: preset.recommendedWebsiteSurface,
      fontMood: preset.fontMood === "compact" ? "modern" : preset.fontMood,
    }));
  };

  const handleMatchLogoColors = async () => {
    if (!hasLogo) {
      toast.error("Pehle School Profile ya Website CMS me School Logo upload karein.");
      return;
    }
    setMatchingLogo(true);
    try {
      const detected = await extractBrandThemeFromLogoUrl(schoolLogoUrl);
      if (!detected) {
        toast.error("Logo se clear color detect nahi ho paya — kripya niche Color Picker se chunein.");
        return;
      }
      if (activeTab === "app") {
        setBrandTheme((prev) => ({
          ...prev,
          enabled: true,
          presetId: "custom",
          primaryColor: detected.primaryColor,
          accentColor: detected.accentColor,
        }));
      } else {
        setWebsiteTheme((prev) => ({
          ...prev,
          sameAsAppTheme: false,
          presetId: "custom",
          primaryColor: detected.primaryColor,
          accentColor: detected.accentColor,
        }));
      }
      toast.success(`Logo se color match ho gaya (${detected.primaryColor})`);
    } finally {
      setMatchingLogo(false);
    }
  };

  const handleResetDefaults = () => {
    if (activeTab === "app") {
      setBrandTheme({ ...DEFAULT_SCHOOL_BRAND_THEME });
      toast.success("App Theme default Royal Navy par reset ho gayi");
    } else {
      setWebsiteTheme({ ...DEFAULT_WEBSITE_THEME });
      toast.success("Website Theme default par reset ho gayi");
    }
  };

  const handleSaveAndApply = async () => {
    if (!school?.id) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const nextBrandTheme: SchoolBrandThemeConfig = {
        ...resolveSchoolBrandTheme(brandTheme),
        enabled: true,
        updatedAt: nowIso,
      };
      const nextWebsiteTheme: WebsiteThemeConfig = {
        ...websiteTheme,
        primaryColor: sanitizeHexColor(
          websiteTheme.sameAsAppTheme ? nextBrandTheme.primaryColor : websiteTheme.primaryColor,
          nextBrandTheme.primaryColor
        ),
        accentColor: sanitizeHexColor(
          websiteTheme.sameAsAppTheme ? nextBrandTheme.accentColor : websiteTheme.accentColor,
          nextBrandTheme.accentColor
        ),
        presetId: websiteTheme.sameAsAppTheme ? nextBrandTheme.presetId : websiteTheme.presetId,
        updatedAt: nowIso,
      };
      const nextWebsiteConfig = {
        ...(school.websiteConfig || {}),
        websiteTheme: nextWebsiteTheme,
        updatedAt: nowIso,
      };

      await updateSchool(school.id, {
        brandTheme: nextBrandTheme,
        websiteConfig: nextWebsiteConfig,
      });

      persistSchoolThemeCache(school.id, nextBrandTheme);
      applySchoolBrandThemeToDocument(nextBrandTheme, nextBrandTheme.defaultBaseMode);
      if (onApplyBaseMode) {
        onApplyBaseMode(nextBrandTheme.defaultBaseMode);
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("nst-school-theme-updated", {
            detail: {
              schoolId: school.id,
              brandTheme: nextBrandTheme,
              websiteTheme: nextWebsiteTheme,
            },
          })
        );
      }

      const updatedSchool: School = {
        ...school,
        brandTheme: nextBrandTheme,
        websiteConfig: nextWebsiteConfig,
      };
      onSaved?.(updatedSchool);
      toast.success("Theme save ho gayi! Admin, Teacher, Student App aur Website sab par apply ho rahi hai.");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Theme save karne me problem aayi");
    } finally {
      setSaving(false);
    }
  };

  const activeBrandContrast = getContrastRatio(
    brandTheme.primaryColor,
    getContrastInk(brandTheme.primaryColor)
  ).toFixed(1);
  const activeWebContrast = getContrastRatio(
    resolvedWebsitePreview.primaryColor,
    getContrastInk(resolvedWebsitePreview.primaryColor)
  ).toFixed(1);

  const previewRadius = resolveRadiusPx(
    activeTab === "app" ? brandTheme.cardRadius : resolvedWebsitePreview.cardRadius
  );
  const previewFonts = resolveFontStacks(
    activeTab === "app" ? brandTheme.fontMood : resolvedWebsitePreview.fontMood
  );

  const isLightPreview = brandTheme.defaultBaseMode === "white";
  const isBlackPreview = brandTheme.defaultBaseMode === "black";

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="School App and Website Theme Studio"
    >
      <div className="w-full max-w-6xl bg-white dark:bg-[#0B1324] text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#081020]">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/20"
              style={{
                backgroundColor:
                  activeTab === "app" ? brandTheme.primaryColor : resolvedWebsitePreview.primaryColor,
                color: getContrastInk(
                  activeTab === "app" ? brandTheme.primaryColor : resolvedWebsitePreview.primaryColor
                ),
              }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                School Theme Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {school?.name || "School"} · App, All Portals &amp; Website Branding
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-800/80 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab("app")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "app"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>App &amp; Portals</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("website")}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "website"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Public Website</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Theme Studio"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Grid: Controls Left + Live Preview Right */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Column */}
          <div className="lg:col-span-7 space-y-6">
            {activeTab === "website" && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101A31]">
                <div>
                  <p className="text-sm font-semibold">Same as App Brand Theme</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ON rakhne par App ke colors Website par automatically sync rahenge
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setWebsiteTheme((prev) => ({
                      ...prev,
                      sameAsAppTheme: !prev.sameAsAppTheme,
                    }))
                  }
                  className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    websiteTheme.sameAsAppTheme
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {websiteTheme.sameAsAppTheme ? "Synced with App · ON" : "Custom Website Theme"}
                </button>
              </div>
            )}

            {/* 1. Ready-Made Designer Presets */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>1-Click School Theme Presets</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ready-made readable color pairs — ya niche apni pasand ka custom color chunein
                  </p>
                </div>

                {hasLogo && (
                  <button
                    type="button"
                    onClick={handleMatchLogoColors}
                    disabled={matchingLogo}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-amber-500" />
                    <span>{matchingLogo ? "Detecting..." : "Logo se Color Match Karein"}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SCHOOL_THEME_PRESETS.map((preset) => {
                  const selectedId =
                    activeTab === "app"
                      ? brandTheme.presetId
                      : resolvedWebsitePreview.presetId;
                  const isActive = selectedId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        activeTab === "app"
                          ? handleSelectAppPreset(preset.id)
                          : handleSelectWebsitePreset(preset.id)
                      }
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        isActive
                          ? "border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800/80"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-[#0F172A]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1">
                          <span
                            className="w-5 h-5 rounded-md border border-black/10"
                            style={{ backgroundColor: preset.primaryColor }}
                          />
                          <span
                            className="w-5 h-5 rounded-md border border-black/10"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                        </div>
                        {isActive && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                      </div>
                      <p className="text-xs font-semibold truncate">{preset.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {preset.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Custom Color Pickers */}
            {(activeTab === "app" || !websiteTheme.sameAsAppTheme) && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Primary Brand Color (Header, Active Tabs, Main Buttons)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={
                        activeTab === "app"
                          ? brandTheme.primaryColor
                          : websiteTheme.primaryColor
                      }
                      onChange={(e) => {
                        const val = sanitizeHexColor(e.target.value, "#1E3A8A");
                        if (activeTab === "app") {
                          setBrandTheme((p) => ({ ...p, presetId: "custom", primaryColor: val }));
                        } else {
                          setWebsiteTheme((p) => ({
                            ...p,
                            sameAsAppTheme: false,
                            presetId: "custom",
                            primaryColor: val,
                          }));
                        }
                      }}
                      className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent p-0.5 shrink-0"
                    />
                    <input
                      type="text"
                      value={
                        activeTab === "app"
                          ? brandTheme.primaryColor
                          : websiteTheme.primaryColor
                      }
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (activeTab === "app") {
                          setBrandTheme((p) => ({
                            ...p,
                            presetId: "custom",
                            primaryColor: /^#[0-9a-fA-F]{0,6}$/.test(raw) ? raw : p.primaryColor,
                          }));
                        } else {
                          setWebsiteTheme((p) => ({
                            ...p,
                            sameAsAppTheme: false,
                            presetId: "custom",
                            primaryColor: /^#[0-9a-fA-F]{0,6}$/.test(raw) ? raw : p.primaryColor,
                          }));
                        }
                      }}
                      className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono uppercase tabular-nums"
                      placeholder="#1E3A8A"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Accent Color (Highlights, Callout Buttons, Ribbons)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={
                        activeTab === "app"
                          ? brandTheme.accentColor
                          : websiteTheme.accentColor
                      }
                      onChange={(e) => {
                        const val = sanitizeHexColor(e.target.value, "#F59E0B");
                        if (activeTab === "app") {
                          setBrandTheme((p) => ({ ...p, presetId: "custom", accentColor: val }));
                        } else {
                          setWebsiteTheme((p) => ({
                            ...p,
                            sameAsAppTheme: false,
                            presetId: "custom",
                            accentColor: val,
                          }));
                        }
                      }}
                      className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent p-0.5 shrink-0"
                    />
                    <input
                      type="text"
                      value={
                        activeTab === "app"
                          ? brandTheme.accentColor
                          : websiteTheme.accentColor
                      }
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (activeTab === "app") {
                          setBrandTheme((p) => ({
                            ...p,
                            presetId: "custom",
                            accentColor: /^#[0-9a-fA-F]{0,6}$/.test(raw) ? raw : p.accentColor,
                          }));
                        } else {
                          setWebsiteTheme((p) => ({
                            ...p,
                            sameAsAppTheme: false,
                            presetId: "custom",
                            accentColor: /^#[0-9a-fA-F]{0,6}$/.test(raw) ? raw : p.accentColor,
                          }));
                        }
                      }}
                      className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono uppercase tabular-nums"
                      placeholder="#F59E0B"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 3. App vs Website Layout & Surface Options */}
            {activeTab === "app" ? (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Default Base Surface (Background)
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                      {([
                        { id: "white", label: "White", Icon: Sun },
                        { id: "current", label: "Midnight", Icon: Sparkles },
                        { id: "black", label: "AMOLED", Icon: Moon },
                      ] as const).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setBrandTheme((p) => ({ ...p, defaultBaseMode: m.id }))}
                          className={`py-2 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                            brandTheme.defaultBaseMode === m.id
                              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          <m.Icon className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Top Bar / Header Appearance
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                      {([
                        { id: "surface", label: "Clean" },
                        { id: "solid", label: "Solid Brand" },
                        { id: "gradient", label: "Gradient" },
                      ] as Array<{ id: SchoolThemeHeaderStyle; label: string }>).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setBrandTheme((p) => ({ ...p, headerStyle: h.id }))}
                          className={`py-2 px-2 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            brandTheme.headerStyle === h.id
                              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {h.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Card &amp; Button Corners</span>
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                      {([
                        { id: "sharp", label: "Sharp" },
                        { id: "rounded", label: "Rounded" },
                        { id: "soft", label: "Soft" },
                      ] as Array<{ id: SchoolThemeCardRadius; label: string }>).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setBrandTheme((p) => ({ ...p, cardRadius: r.id }))}
                          className={`py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                            brandTheme.cardRadius === r.id
                              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
                      <Type className="w-3.5 h-3.5" />
                      <span>Typography Style</span>
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                      {([
                        { id: "modern", label: "Modern" },
                        { id: "classic", label: "Classic" },
                        { id: "compact", label: "Compact" },
                      ] as Array<{ id: SchoolThemeFontMood; label: string }>).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setBrandTheme((p) => ({ ...p, fontMood: f.id }))}
                          className={`py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                            brandTheme.fontMood === f.id
                              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Base mode lock option */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101A31]">
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold">
                        Lock Base Mode (White / Midnight / Black) for Teachers &amp; Parents
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        OFF par users apni comfort se Light/Dark switch kar sakte hain (Brand colors phir bhi school ke hi rahenge)
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setBrandTheme((p) => ({ ...p, lockBaseModeForAll: !p.lockBaseModeForAll }))
                    }
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      brandTheme.lockBaseModeForAll
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {brandTheme.lockBaseModeForAll ? "Locked ON" : "User Choice"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Website Canvas Mood
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                      {([
                        { id: "dark_navy", label: "Midnight" },
                        { id: "clean_light", label: "Light" },
                        { id: "dark_obsidian", label: "Obsidian" },
                      ] as Array<{ id: WebsiteSurfaceMode; label: string }>).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setWebsiteTheme((p) => ({ ...p, surfaceMode: m.id }))}
                          className={`py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                            websiteTheme.surfaceMode === m.id
                              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5">
                      Website Hero Layout
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                      {([
                        { id: "split_editorial", label: "Split" },
                        { id: "centered_banner", label: "Centered" },
                        { id: "heritage_crest", label: "Crest" },
                      ] as Array<{ id: WebsiteHeroStyle; label: string }>).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setWebsiteTheme((p) => ({ ...p, heroStyle: h.id }))}
                          className={`py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                            websiteTheme.heroStyle === h.id
                              ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                              : "text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {h.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {!websiteTheme.sameAsAppTheme && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Website Card Corners</label>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                        {([
                          { id: "sharp", label: "Sharp" },
                          { id: "rounded", label: "Rounded" },
                          { id: "soft", label: "Soft" },
                        ] as Array<{ id: SchoolThemeCardRadius; label: string }>).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setWebsiteTheme((p) => ({ ...p, cardRadius: r.id }))}
                            className={`py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                              websiteTheme.cardRadius === r.id
                                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                                : "text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Website Typography</label>
                      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                        {([
                          { id: "classic", label: "Academic" },
                          { id: "modern", label: "Modern" },
                          { id: "compact", label: "Compact" },
                        ] as Array<{ id: SchoolThemeFontMood; label: string }>).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setWebsiteTheme((p) => ({ ...p, fontMood: f.id }))}
                            className={`py-2 px-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                              websiteTheme.fontMood === f.id
                                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                                : "text-slate-600 dark:text-slate-400"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Preview Column */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Live Preview ({activeTab === "app" ? "App & Portals" : "Public Website"})
              </span>
              <span className="font-mono tabular-nums">
                Contrast {activeTab === "app" ? activeBrandContrast : activeWebContrast}:1
              </span>
            </div>

            {activeTab === "app" ? (
              <div
                className="overflow-hidden border"
                style={{
                  borderRadius: previewRadius,
                  fontFamily: previewFonts.body,
                  backgroundColor: isLightPreview
                    ? "#EEF2F7"
                    : isBlackPreview
                      ? "#000000"
                      : "#08142C",
                  borderColor: isLightPreview ? "#CBD5E1" : "#1E293B",
                  color: isLightPreview ? "#0F172A" : "#F8FAFC",
                }}
              >
                {/* Simulated Portal Header */}
                <div
                  className="px-4 py-3 flex items-center justify-between gap-2 border-b"
                  style={{
                    background:
                      brandTheme.headerStyle === "gradient"
                        ? `linear-gradient(135deg, ${brandTheme.primaryColor}, ${brandTheme.accentColor})`
                        : brandTheme.headerStyle === "solid"
                          ? brandTheme.primaryColor
                          : isLightPreview
                            ? "#FFFFFF"
                            : isBlackPreview
                              ? "#09090B"
                              : "#0D1E3D",
                    color:
                      brandTheme.headerStyle === "surface"
                        ? isLightPreview
                          ? "#0F172A"
                          : "#FFFFFF"
                        : getContrastInk(brandTheme.primaryColor),
                    borderColor: isLightPreview ? "#E2E8F0" : "rgba(255,255,255,0.12)",
                  }}
                >
                  <div className="min-w-0">
                    <p
                      className="text-sm font-bold truncate"
                      style={{ fontFamily: previewFonts.display }}
                    >
                      {school?.name || "School Campus"}
                    </p>
                    <p className="text-[11px] opacity-80 truncate">
                      Admin · Teacher · Student Sync
                    </p>
                  </div>
                  <span
                    className="px-2.5 py-1 text-[11px] font-bold shrink-0"
                    style={{
                      backgroundColor: brandTheme.accentColor,
                      color: getContrastInk(brandTheme.accentColor),
                      borderRadius: previewRadius,
                    }}
                  >
                    Notice
                  </span>
                </div>

                {/* Simulated Portal Content */}
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: "Students", val: "482" },
                      { label: "Present", val: "94%" },
                      { label: "Fee Due", val: "₹18,500" },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="p-2.5 border"
                        style={{
                          borderRadius: previewRadius,
                          backgroundColor: isLightPreview
                            ? "#FFFFFF"
                            : isBlackPreview
                              ? "#09090B"
                              : "#0F2142",
                          borderColor: isLightPreview ? "#E2E8F0" : "#1E3A5F",
                        }}
                      >
                        <p className="text-[10px] opacity-70">{stat.label}</p>
                        <p className="text-sm font-bold tabular-nums mt-0.5">{stat.val}</p>
                      </div>
                    ))}
                  </div>

                  {/* Action row */}
                  <div className="flex items-center gap-2 pt-1">
                    <div
                      className="flex-1 py-2 px-3 text-center text-xs font-bold"
                      style={{
                        backgroundColor: brandTheme.primaryColor,
                        color: getContrastInk(brandTheme.primaryColor),
                        borderRadius: previewRadius,
                      }}
                    >
                      Collect Fee / Receipt
                    </div>
                    <div
                      className="py-2 px-3 text-xs font-bold"
                      style={{
                        backgroundColor: brandTheme.accentColor,
                        color: getContrastInk(brandTheme.accentColor),
                        borderRadius: previewRadius,
                      }}
                    >
                      Admit Card
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="overflow-hidden border"
                style={{
                  borderRadius: previewRadius,
                  fontFamily: previewFonts.body,
                  backgroundColor:
                    resolvedWebsitePreview.surfaceMode === "clean_light"
                      ? "#FFFFFF"
                      : resolvedWebsitePreview.surfaceMode === "dark_obsidian"
                        ? "#09090B"
                        : "#070D19",
                  borderColor:
                    resolvedWebsitePreview.surfaceMode === "clean_light"
                      ? "#CBD5E1"
                      : "#1E293B",
                  color:
                    resolvedWebsitePreview.surfaceMode === "clean_light"
                      ? "#0F172A"
                      : "#FFFFFF",
                }}
              >
                {/* Ticker preview */}
                <div
                  className="px-3 py-1.5 text-[10px] font-semibold flex items-center justify-between"
                  style={{
                    backgroundColor: resolvedWebsitePreview.primaryColor,
                    color: getContrastInk(resolvedWebsitePreview.primaryColor),
                  }}
                >
                  <span className="truncate">Admissions Open · Online Portal Active</span>
                  <span className="shrink-0 opacity-85">Live Ticker</span>
                </div>

                {/* Nav preview */}
                <div className="px-4 py-2.5 flex items-center justify-between border-b border-current/10">
                  <span
                    className="text-xs font-bold truncate"
                    style={{ fontFamily: previewFonts.display }}
                  >
                    {school?.name || "School Website"}
                  </span>
                  <span
                    className="px-2.5 py-1 text-[10px] font-bold"
                    style={{
                      backgroundColor: resolvedWebsitePreview.accentColor,
                      color: getContrastInk(resolvedWebsitePreview.accentColor),
                      borderRadius: previewRadius,
                    }}
                  >
                    Apply Now
                  </span>
                </div>

                {/* Hero preview */}
                <div
                  className={`p-5 space-y-3 ${
                    resolvedWebsitePreview.heroStyle === "centered_banner" ||
                    resolvedWebsitePreview.heroStyle === "heritage_crest"
                      ? "text-center"
                      : "text-left"
                  }`}
                >
                  <p className="text-[11px] opacity-75">
                    Admissions · Result Verification · Fee Desk
                  </p>
                  <h4
                    className="text-lg font-bold leading-snug"
                    style={{ fontFamily: previewFonts.display }}
                  >
                    {school?.websiteConfig?.heroHeadline || "Shaping Confident Scholars For Tomorrow."}
                  </h4>
                  <div
                    className={`flex flex-wrap gap-2 pt-1 ${
                      resolvedWebsitePreview.heroStyle === "centered_banner" ||
                      resolvedWebsitePreview.heroStyle === "heritage_crest"
                        ? "justify-center"
                        : ""
                    }`}
                  >
                    <span
                      className="px-3 py-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: resolvedWebsitePreview.accentColor,
                        color: getContrastInk(resolvedWebsitePreview.accentColor),
                        borderRadius: previewRadius,
                      }}
                    >
                      Online Admission
                    </span>
                    <span
                      className="px-3 py-1.5 text-[11px] font-bold border"
                      style={{
                        backgroundColor: resolvedWebsitePreview.primaryColor,
                        color: getContrastInk(resolvedWebsitePreview.primaryColor),
                        borderColor: "transparent",
                        borderRadius: previewRadius,
                      }}
                    >
                      Check Exam Result
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D162B] space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-white">
                Kahan-Kahan Theme Apply Hogi?
              </p>
              <p>
                • Admin, Teacher, Accountant aur Student/Parent portals + APK Header
              </p>
              <p>
                • Public Website (Hero, Navigation, Check Result &amp; Admission Buttons)
              </p>
              <p>
                • Printed Slips/Marksheets readable white paper par rahengi (sirf accent sync)
              </p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#081020]">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAndApply}
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer transition-opacity disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving Theme..." : "Save & Apply Everywhere"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
