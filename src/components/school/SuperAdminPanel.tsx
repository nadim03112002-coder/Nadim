// @ts-nocheck
import React, { Suspense, useState, useEffect } from "react";
import { lazyWithRetry, LazyPanelBoundary } from "../../utils/lazyWithRetry";
import {
  subscribeToAllSchools, saveSchool, updateSchool, generateId, setSchoolLockCode,
  assignSchoolAdminByEmail, checkEmailSchoolAllotment, updateSchoolEmail, lockSchool, deleteSchool,
  getLocalTeachers
} from "../../school-firebase";
import {
  isSchoolEliteCurriculum,
  LITE_YEARLY_PRICES,
  ELITE_YEARLY_PRICING,
  ULTRA_YEARLY_PRICING,
  ULTRA_AGENT_SCHEDULE,
  YEARLY_STUDENT_SLABS,
  formatStudentSlabLabel,
  getElitePricingForSlab,
  getLitePriceForSlab,
  type InstituteType,
  type School,
  type SchoolSubscription,
} from "../../school-types";
import { getDefaultCoachingConfig, isCoachingInstitute } from "../../utils/instituteMode";
const SchoolAdminPanel = lazyWithRetry(() => import("./SchoolAdminPanel").then(m => ({ default: m.SchoolAdminPanel })), "School Admin Panel");
const AdminAccountsDirectory = lazyWithRetry(() => import("./AdminAccountsDirectory").then(m => ({ default: m.AdminAccountsDirectory })), "Accounts Directory");
import { db, rtdb } from "../../firebase";
import { ref, set } from "firebase/database";
import { doc, setDoc } from "firebase/firestore";
import {
  School as SchoolIcon, Plus, Pause, Play,
  Users, IndianRupee, Settings, X, Zap, Tag, Lock, Eye, EyeOff, Shield, Trash2, Unlock, ArrowLeft,
  CreditCard, CheckCircle, AlertCircle, Clock, ChevronRight, FileText, StickyNote, Calendar, Crown,
  Bell, Sliders, Smartphone, Check, Sparkles, Camera, Upload, Code2, Globe, Loader2, LogOut, ClipboardCheck, Bug,
  RefreshCw, Mail, Download, ExternalLink, Video, Image as ImageIcon, Wand2, GraduationCap, Pencil, Copy
} from "lucide-react";
import { toast } from "sonner";
import {
  TELEGRAM_MAX_FILE_SIZE_BYTES,
  resolveTelegramUrl,
  uploadVideoToTelegram,
} from "../../services/telegramStorageService";
import {
  cacheLoadingVideo,
  clearCachedLoadingVideo,
  probeVideoPlayability,
  syncNativeBootBrandingPayload,
} from "../../utils/loadingVideoCache";
const LoadingVideoPreview = lazyWithRetry(() => import("./LoadingVideoPreview").then(m => ({ default: m.LoadingVideoPreview })), "Video Preview");
import { persistActiveSchoolBrand } from "../../utils/activeSchoolBrand";
const ErrorNoticeBoard = lazyWithRetry(() => import("../admin/ErrorNoticeBoard").then(m => ({ default: m.ErrorNoticeBoard })), "Error Notice Board");
import { setErrorLoggerModule } from "../../utils/errorLogger";
import { compressImageFileToDataUrl } from "../../utils/imageCompression";
import {
  DEFAULT_GLOBAL_DEVELOPER,
  saveGlobalDeveloperConfig,
  subscribeToGlobalDeveloperConfig,
  type GlobalWebsiteDeveloperConfig,
} from "../../utils/globalDeveloperConfig";
import { useBackHandler } from "../../utils/backNavigation";
import { ScreenInfoGuideButton } from "./ScreenInfoGuideButton";
import { LanguageToggleButton } from "./LanguageToggleButton";
const QualityTestingChecklistModal = lazyWithRetry(() => import("./QualityTestingChecklistModal").then(m => ({ default: m.QualityTestingChecklistModal })), "QA Checklist");

function getQaChecklistCompletedCount(schoolId?: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(`nst_phase3_qa_checklist_v1_${schoolId || "global"}`);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return 0;
    return Object.values(parsed).filter((item: any) => Boolean(item?.checked)).length;
  } catch {
    return 0;
  }
}

import { authFetch } from "../../utils/authFetch";
import { buildAndroidPackageId, normalizeSchoolDomain } from "../../utils/schoolDomainUtils";
const SuperAdminParticleStudio = lazyWithRetry(() => import("./ParticleRevealStage").then(m => ({ default: m.SuperAdminParticleStudio })), "3D Particle Studio");
import {
  prepareSchoolLogoPayloadForApk,
  processSchoolApkLogoUpload,
} from "../../utils/schoolApkUtils";
import { cleanLogoUrl, getSavedSchoolLogo, isAppLogo } from "../../utils/schoolLogoUtils";
import { setSchoolLogoSync } from "../../utils/schoolIndexedDb";

interface Props {
  adminUid: string;
  onBack?: () => void;
  onLogout?: () => void;
}

// ── YEARLY-ONLY PRICING CONFIG (LITE · ELITE · ULTRA) ─────────────────────────
type SuperEdition = "lite" | "elite" | "ultra";

const isCombo = (s: SchoolSubscription) =>
  Boolean(s.isElite || s.customCurriculumEnabled || s.tier === "whitelabel_5000");

const calcAmount = (s: SchoolSubscription): number => {
  if (typeof s.yearlyAmount === "number" && s.yearlyAmount > 0) return s.yearlyAmount;
  if (typeof s.monthlyAmount === "number" && s.monthlyAmount > 0) return s.monthlyAmount;
  if (s.tier === "whitelabel_5000") {
    const base = s.isRenewal ? ULTRA_YEARLY_PRICING.renewal : ULTRA_YEARLY_PRICING.firstYear;
    return base + (s.agentAddOn ? (s.agentAnnualFee || (s.isRenewal ? 250000 : 200000)) : 0);
  }
  if (s.isElite || s.customCurriculumEnabled || s.tier === "enterprise_2000" || s.tier === "full") {
    const slab = getElitePricingForSlab(s.maxStudents || 500);
    return s.isRenewal ? slab.renewal : slab.firstYear;
  }
  return getLitePriceForSlab(s.maxStudents || 100);
};

const defaultSub: SchoolSubscription = {
  reading: true,
  writing: true,
  pdf: true,
  mcq: true,
  tier: "enterprise_2000",
  maxStudents: 500,
  maxTeachers: 9999,
  maxBranches: 3,
  isElite: true,
  customCurriculumEnabled: true,
  monthlyAmount: ELITE_YEARLY_PRICING.firstYear,
  yearlyAmount: ELITE_YEARLY_PRICING.firstYear,
  mrpAmount: ELITE_YEARLY_PRICING.mrp,
  renewalAmount: ELITE_YEARLY_PRICING.renewal,
  isRenewal: false,
  planDuration: "1_year",
  status: "active",
};

// ── REUSABLE YEARLY 3-TIER SUBSCRIPTION EDITOR ───────────────────────────────
const resolveSuperEdition = (sub?: SchoolSubscription | null): SuperEdition => {
  if (!sub) return "elite";
  if (sub.tier === "whitelabel_5000") return "ultra";
  if (sub.isElite || sub.customCurriculumEnabled || sub.tier === "enterprise_2000" || sub.tier === "full") return "elite";
  return "lite";
};

const SubEditor = ({
  value,
  onChange,
  label = "School Management Yearly Subscription",
}: {
  value: SchoolSubscription;
  onChange: (s: SchoolSubscription) => void;
  label?: string;
}) => {
  const edition = resolveSuperEdition(value);
  const currentSlab = value.maxStudents || (edition === "lite" ? 100 : edition === "ultra" ? 5000 : 500);
  const isRenewal = Boolean(value.isRenewal);
  const agentAddOn = Boolean(value.agentAddOn);
  const agentYear = Math.min(5, Math.max(1, Number(value.agentYear || (isRenewal ? 2 : 1))));
  const displayedAmount = calcAmount(value);

  const applyConfig = (
    nextEdition: SuperEdition,
    slab: number,
    nextRenewal: boolean,
    nextAgent = agentAddOn,
    nextAgentYr = agentYear
  ) => {
    if (nextEdition === "lite") {
      const clampedSlab = slab > 2000 ? 2000 : slab;
      const amt = getLitePriceForSlab(clampedSlab);
      onChange({
        ...value,
        tier: clampedSlab <= 300 ? "starter_200" : clampedSlab <= 500 ? "growth_500" : "lite",
        maxStudents: clampedSlab,
        maxTeachers: 9999,
        maxBranches: 1,
        isElite: false,
        customCurriculumEnabled: false,
        isRenewal: false,
        agentAddOn: false,
        monthlyAmount: amt,
        yearlyAmount: amt,
        planDuration: "1_year",
        reading: true,
        writing: true,
        pdf: true,
        mcq: true,
        status: "active",
      });
    } else if (nextEdition === "ultra") {
      const schedRow = ULTRA_AGENT_SCHEDULE.find((r) => r.year === nextAgentYr) || ULTRA_AGENT_SCHEDULE[0];
      const baseAmt = nextRenewal ? ULTRA_YEARLY_PRICING.renewal : ULTRA_YEARLY_PRICING.firstYear;
      const agentAmt = nextAgent ? schedRow.agent : 0;
      const totalAmt = baseAmt + agentAmt;
      onChange({
        ...value,
        tier: "whitelabel_5000",
        maxStudents: 5000,
        maxTeachers: 9999,
        maxBranches: 9999,
        isElite: true,
        customCurriculumEnabled: true,
        isRenewal: nextRenewal,
        agentAddOn: nextAgent,
        agentYear: nextAgentYr,
        agentAnnualFee: agentAmt,
        renewalAmount: ULTRA_YEARLY_PRICING.renewal,
        monthlyAmount: totalAmt,
        yearlyAmount: totalAmt,
        planDuration: "1_year",
        reading: true,
        writing: true,
        pdf: true,
        mcq: true,
        status: "active",
      });
    } else {
      const eSlab = getElitePricingForSlab(slab);
      const amt = nextRenewal ? eSlab.renewal : eSlab.firstYear;
      onChange({
        ...value,
        tier: "enterprise_2000",
        maxStudents: slab,
        maxTeachers: 9999,
        maxBranches: ELITE_YEARLY_PRICING.maxBranches,
        isElite: true,
        customCurriculumEnabled: true,
        isRenewal: nextRenewal,
        agentAddOn: false,
        mrpAmount: eSlab.mrp,
        renewalAmount: eSlab.renewal,
        monthlyAmount: amt,
        yearlyAmount: amt,
        planDuration: "1_year",
        reading: true,
        writing: true,
        pdf: true,
        mcq: true,
        status: "active",
      });
    }
  };

  const eliteSlab = getElitePricingForSlab(currentSlab);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-3.5 border border-slate-200 dark:border-slate-700">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">{label}</h3>
        <span className="text-[11px] font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
          ₹{displayedAmount.toLocaleString("en-IN")}/year
        </span>
      </div>

      {/* 3 Yearly Plan Editions */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-700/60 rounded-xl">
        <button
          type="button"
          onClick={() => applyConfig("lite", currentSlab > 2000 ? 100 : currentSlab, false, false)}
          className={`py-2 px-1.5 rounded-lg text-xs font-black transition cursor-pointer text-center ${
            edition === "lite"
              ? "bg-blue-600 text-white shadow-sm"
              : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
          }`}
        >
          <p className="leading-tight">⚡ Lite Yearly</p>
          <span className="text-[10px] opacity-90">1 Branch · ₹20k–₹1L</span>
        </button>

        <button
          type="button"
          onClick={() => applyConfig("elite", currentSlab || 500, isRenewal, false)}
          className={`py-2 px-1.5 rounded-lg text-xs font-black transition cursor-pointer text-center ${
            edition === "elite"
              ? "bg-amber-500 text-slate-950 shadow-sm"
              : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
          }`}
        >
          <p className="leading-tight">👑 Elite Yearly</p>
          <span className="text-[10px] opacity-90">3 Branches · ₹75k–₹2L</span>
        </button>

        <button
          type="button"
          onClick={() => applyConfig("ultra", 5000, isRenewal, agentAddOn, agentYear)}
          className={`py-2 px-1.5 rounded-lg text-xs font-black transition cursor-pointer text-center ${
            edition === "ultra"
              ? "bg-rose-600 text-white shadow-sm"
              : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
          }`}
        >
          <p className="leading-tight">💎 ULTRA 2000+</p>
          <span className="text-[10px] opacity-90">Unlim · ₹3L / Renew ₹2L</span>
        </button>
      </div>

      {/* Student Capacity Slabs */}
      {edition !== "ultra" && (
        <div>
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
            Student Capacity Slab (Yearly · Combined Across Branches):
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {YEARLY_STUDENT_SLABS.filter((slab) => (edition === "lite" ? slab <= 2000 : true)).map((slab) => (
              <button
                key={slab}
                type="button"
                onClick={() => applyConfig(edition, slab, isRenewal)}
                className={`py-1.5 px-2 rounded-lg border text-[11px] font-black transition cursor-pointer tabular-nums ${
                  currentSlab === slab
                    ? edition === "elite"
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600"
                }`}
              >
                {formatStudentSlabLabel(slab)}
                <span className="block text-[9px] font-bold opacity-85">
                  {edition === "lite"
                    ? `₹${(LITE_YEARLY_PRICES[slab] || 30000).toLocaleString("en-IN")}`
                    : `₹${(isRenewal ? getElitePricingForSlab(slab).renewal : getElitePricingForSlab(slab).firstYear).toLocaleString("en-IN")}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Elite 1st Year Offer vs Renewal Fee Toggle */}
      {edition === "elite" && (
        <div className="grid grid-cols-2 gap-2 tabular-nums">
          <button
            type="button"
            onClick={() => applyConfig("elite", currentSlab, false)}
            className={`p-2.5 rounded-xl border-2 text-left transition cursor-pointer ${
              !isRenewal
                ? "border-amber-500 bg-amber-50 dark:bg-amber-950/30"
                : "border-slate-200 dark:border-slate-600"
            }`}
          >
            <p className="text-[11px] font-black text-amber-800 dark:text-amber-300">✨ New 1st Year Offer</p>
            <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
              <span className="line-through text-slate-400 mr-1.5 font-normal">
                ₹{eliteSlab.mrp.toLocaleString("en-IN")}
              </span>
              ₹{eliteSlab.firstYear.toLocaleString("en-IN")}
            </p>
          </button>
          <button
            type="button"
            onClick={() => applyConfig("elite", currentSlab, true)}
            className={`p-2.5 rounded-xl border-2 text-left transition cursor-pointer ${
              isRenewal
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                : "border-slate-200 dark:border-slate-600"
            }`}
          >
            <p className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">🔄 Yearly Renewal Fee</p>
            <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
              ₹{eliteSlab.renewal.toLocaleString("en-IN")} / Year
            </p>
          </button>
        </div>
      )}

      {/* ULTRA ERP + Optional Dedicated Agent */}
      {edition === "ultra" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 tabular-nums">
            <button
              type="button"
              onClick={() => applyConfig("ultra", 5000, false, agentAddOn, 1)}
              className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                !isRenewal ? "border-rose-500 bg-rose-50 dark:bg-rose-950/30" : "border-slate-200 dark:border-slate-600"
              }`}
            >
              <p className="text-[11px] font-black text-rose-700 dark:text-rose-300">💎 1st Year ULTRA</p>
              <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">₹3,00,000 / Year</p>
            </button>
            <button
              type="button"
              onClick={() => applyConfig("ultra", 5000, true, agentAddOn, Math.max(2, agentYear))}
              className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                isRenewal ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" : "border-slate-200 dark:border-slate-600"
              }`}
            >
              <p className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">🔄 ULTRA Renewal</p>
              <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">₹2,00,000 / Year</p>
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 text-xs">
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={agentAddOn}
                onChange={(e) => applyConfig("ultra", 5000, isRenewal, e.target.checked, agentYear)}
                className="accent-rose-600"
              />
              <span>Dedicated Agent Add-On (Yr {agentYear}{agentYear >= 5 ? "+ Max Cap" : ""})</span>
            </label>
            {agentAddOn && (
              <select
                value={agentYear}
                onChange={(e) => applyConfig("ultra", 5000, Number(e.target.value) > 1, true, Number(e.target.value))}
                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold"
              >
                {ULTRA_AGENT_SCHEDULE.map((r) => (
                  <option key={r.year} value={r.year}>
                    {r.label}: +₹{r.agent.toLocaleString("en-IN")}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {/* Summary + Custom Yearly Override */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center bg-slate-50 dark:bg-slate-700/40 p-3 rounded-xl border border-slate-200 dark:border-slate-600">
        <div className="text-xs space-y-0.5">
          <p className="font-black text-slate-800 dark:text-white">
            {edition === "ultra"
              ? "💎 ULTRA (Unlimited Students · Unlimited Branches)"
              : edition === "elite"
              ? `👑 Elite (${formatStudentSlabLabel(currentSlab)} Std Combined · 3 Branches)`
              : `⚡ Lite (${formatStudentSlabLabel(currentSlab)} Std · 1 Branch Max)`}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-300">
            {edition === "lite"
              ? "Personal .APK + Domain + Own Gmail OTP + QR Attendance (Locked: AI Face, Tagada, CMS, Notes, Bus GPS)"
              : edition === "elite"
              ? "Personal .APK + Domain + Gmail OTP + Fee Tagada + AI Face ID + Custom CMS + 60 Layouts + Bus GPS"
              : "Personal .APK + Play Store AAB + Own .com/.in Domain + Gmail OTP + On-Site Training + Agent Option"}
          </p>
        </div>
        <div>
          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-300 block mb-1">
            Final Assigned Yearly Fee (₹ Editable)
          </label>
          <input
            type="number"
            min={0}
            value={displayedAmount}
            onChange={(e) => {
              const num = Math.max(0, Number(e.target.value) || 0);
              onChange({
                ...value,
                monthlyAmount: num,
                yearlyAmount: num,
              });
            }}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm font-black text-slate-900 dark:text-white tabular-nums"
          />
        </div>
      </div>
    </div>
  );
};

// ── YEARLY PLAN ASSIGNER COMPONENT ───────────────────────────────────────────
type PlanDur = "1_year" | "2_years" | "lifetime";

const DURATION_DAYS: Record<PlanDur, number> = {
  "1_year": 365,
  "2_years": 730,
  lifetime: 7300,
};
const DURATION_LABEL: Record<PlanDur, string> = {
  "1_year": "1 Year Session (365 Days)",
  "2_years": "2 Years (2 साल)",
  lifetime: "Lifetime (लाइफटाइम)",
};

const PlanAssigner: React.FC<{
  school: School;
  onAssigned: (updatedSub: SchoolSubscription) => void;
}> = ({ school, onAssigned }) => {
  const [edition, setEdition] = useState<SuperEdition>(() => resolveSuperEdition(school?.subscription));
  const [studentSlab, setStudentSlab] = useState<number>(() => {
    const ms = school?.subscription?.maxStudents;
    if (ms && YEARLY_STUDENT_SLABS.includes(ms as any)) return ms;
    return edition === "lite" ? 100 : edition === "ultra" ? 5000 : 500;
  });
  const [isRenewal, setIsRenewal] = useState<boolean>(() => Boolean(school?.subscription?.isRenewal));
  const [agentAddOn, setAgentAddOn] = useState<boolean>(() => Boolean(school?.subscription?.agentAddOn));
  const [agentYear, setAgentYear] = useState<number>(() => school?.subscription?.agentYear || 1);
  const [duration, setDur] = useState<PlanDur>("1_year");
  const [customFinalFee, setCustomFinalFee] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  const eliteSlabPricing = getElitePricingForSlab(studentSlab);
  const ultraAgentRow = ULTRA_AGENT_SCHEDULE.find((r) => r.year === agentYear) || ULTRA_AGENT_SCHEDULE[0];

  const computedBaseYearly =
    edition === "ultra"
      ? (isRenewal ? ULTRA_YEARLY_PRICING.renewal : ULTRA_YEARLY_PRICING.firstYear) +
        (agentAddOn ? ultraAgentRow.agent : 0)
      : edition === "elite"
      ? isRenewal
        ? eliteSlabPricing.renewal
        : eliteSlabPricing.firstYear
      : getLitePriceForSlab(studentSlab > 2000 ? 2000 : studentSlab);

  const durationMultiplier = duration === "2_years" ? 2 : duration === "lifetime" ? 4 : 1;
  const recommendedTotal = computedBaseYearly * durationMultiplier;
  const price = customFinalFee !== "" ? Math.max(0, Number(customFinalFee) || 0) : recommendedTotal;

  const computeExpiry = (dur: PlanDur): string => {
    const d = new Date();
    if (dur === "lifetime") {
      d.setFullYear(d.getFullYear() + 25);
    } else {
      d.setDate(d.getDate() + (DURATION_DAYS[dur] || 365));
    }
    return d.toISOString().split("T")[0];
  };

  const handleAssign = async () => {
    setSaving(true);
    setSuccess(false);
    const expiresAt = computeExpiry(duration);
    const effectiveSlab = edition === "lite" ? Math.min(2000, studentSlab) : edition === "ultra" ? 5000 : studentSlab;
    const maxBranches = edition === "ultra" ? 9999 : edition === "elite" ? 3 : 1;
    const tier =
      edition === "ultra"
        ? "whitelabel_5000"
        : edition === "elite"
        ? "enterprise_2000"
        : effectiveSlab <= 300
        ? "starter_200"
        : effectiveSlab <= 500
        ? "growth_500"
        : "lite";
    const effectiveElite = edition !== "lite";

    const newSub: SchoolSubscription = {
      ...school.subscription,
      tier,
      maxStudents: effectiveSlab,
      maxTeachers: 9999,
      maxBranches,
      status: "active",
      isElite: effectiveElite,
      customCurriculumEnabled: effectiveElite,
      isRenewal: edition === "lite" ? false : isRenewal,
      agentAddOn: edition === "ultra" ? agentAddOn : false,
      agentYear: edition === "ultra" && agentAddOn ? agentYear : undefined,
      agentAnnualFee: edition === "ultra" && agentAddOn ? ultraAgentRow.agent : undefined,
      mrpAmount: edition === "elite" ? eliteSlabPricing.mrp : undefined,
      renewalAmount:
        edition === "elite"
          ? eliteSlabPricing.renewal
          : edition === "ultra"
          ? ULTRA_YEARLY_PRICING.renewal
          : undefined,
      expiresAt,
      paidUntil: expiresAt,
      reading: true,
      writing: true,
      pdf: true,
      mcq: true,
      monthlyAmount: price,
      yearlyAmount: price,
      planDuration: duration,
      assignedAt: new Date().toISOString(),
      lastPaidDate: new Date().toISOString(),
      lastPaidAmount: price,
      paymentNotes:
        edition === "ultra"
          ? `💎 ULTRA White-Label (2,000+ Std, Unlimited Branches, Own .com/.in Domain + Personal .APK + Play Store AAB + Own Gmail OTP${agentAddOn ? ` + Dedicated Agent Yr ${agentYear}` : ""})`
          : edition === "elite"
          ? `👑 Elite Yearly ${isRenewal ? `Renewal (₹${eliteSlabPricing.renewal.toLocaleString("en-IN")})` : `1st Year (₹${eliteSlabPricing.firstYear.toLocaleString("en-IN")})`} (${effectiveSlab} Std, 3 Branches, Personal .APK + Domain + Gmail OTP + Full Suite)`
          : `⚡ Lite Yearly Active (${effectiveSlab} Std, 1 Branch Max, Personal .APK + Domain + Gmail OTP + QR Scan — No AI Face/Tagada/CMS/Notes/GPS)`,
    };
    await updateSchool(school.id, {
      subscription: newSub,
      isElite: effectiveElite,
      customCurriculumEnabled: effectiveElite,
      active: true,
    });
    onAssigned(newSub);
    setSaving(false);
    setSuccess(true);
    toast.success(`Yearly subscription ₹${price.toLocaleString("en-IN")} assign ho gaya!`);
    setTimeout(() => setSuccess(false), 3000);
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-4">
      <div className="flex items-center gap-2">
        <CreditCard className="w-4 h-4 text-indigo-500" />
        <h3 className="font-semibold text-slate-700 dark:text-slate-200">Yearly Plan Assign Karo</h3>
        {school.subscription.expiresAt && (
          <span className="ml-auto text-[10px] text-slate-400">
            Expires: {new Date(school.subscription.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
          </span>
        )}
      </div>

      {/* 3 Plan Selector */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-700 rounded-xl">
        <button
          type="button"
          onClick={() => {
            setEdition("lite");
            if (studentSlab > 2000) setStudentSlab(2000);
            setCustomFinalFee("");
          }}
          className={`py-2 px-1.5 rounded-lg text-xs font-black transition-all cursor-pointer text-center ${
            edition === "lite" ? "bg-blue-600 text-white shadow" : "text-slate-500 dark:text-slate-300"
          }`}
        >
          ⚡ Lite Yearly
          <span className="block text-[9px] opacity-85">1 Branch · ≤2k Std</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setEdition("elite");
            if (!YEARLY_STUDENT_SLABS.includes(studentSlab as any)) setStudentSlab(500);
            setCustomFinalFee("");
          }}
          className={`py-2 px-1.5 rounded-lg text-xs font-black transition-all cursor-pointer text-center ${
            edition === "elite"
              ? "bg-amber-500 text-slate-950 shadow"
              : "text-amber-600 dark:text-amber-400"
          }`}
        >
          👑 Elite (Hero)
          <span className="block text-[9px] opacity-85">3 Branches · ₹75k–₹2L</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setEdition("ultra");
            setStudentSlab(5000);
            setCustomFinalFee("");
          }}
          className={`py-2 px-1.5 rounded-lg text-xs font-black transition-all cursor-pointer text-center ${
            edition === "ultra" ? "bg-rose-600 text-white shadow" : "text-slate-500 dark:text-slate-300"
          }`}
        >
          💎 ULTRA 2000+
          <span className="block text-[9px] opacity-85">Unlim · ₹3L / Renew ₹2L</span>
        </button>
      </div>

      {/* Student Slabs */}
      {edition !== "ultra" && (
        <div>
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
            Student Capacity Chunein ({edition === "lite" ? "Lite: ₹30k–₹1L up to 2,000 Std" : "Elite: Combined 3-Branch Cap · 200 to Unlimited"}):
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 tabular-nums">
            {YEARLY_STUDENT_SLABS.filter((s) => (edition === "lite" ? s <= 2000 : true)).map((slab) => (
              <button
                key={slab}
                type="button"
                onClick={() => {
                  setStudentSlab(slab);
                  setCustomFinalFee("");
                }}
                className={`py-1.5 px-2 rounded-lg border text-xs font-black transition cursor-pointer ${
                  studentSlab === slab
                    ? edition === "elite"
                      ? "bg-amber-500 text-slate-950 border-amber-500"
                      : "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600"
                }`}
              >
                {formatStudentSlabLabel(slab)}
                <span className="block text-[9px] opacity-85">
                  {edition === "lite"
                    ? `₹${LITE_YEARLY_PRICES[slab].toLocaleString("en-IN")}`
                    : `₹${(isRenewal ? getElitePricingForSlab(slab).renewal : getElitePricingForSlab(slab).firstYear).toLocaleString("en-IN")}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Elite Offer vs Renewal Toggle */}
      {edition === "elite" && (
        <div className="grid grid-cols-2 gap-2 tabular-nums">
          <button
            type="button"
            onClick={() => {
              setIsRenewal(false);
              setCustomFinalFee("");
            }}
            className={`p-2.5 rounded-xl border-2 text-left transition cursor-pointer ${
              !isRenewal
                ? "border-amber-500 bg-amber-50 dark:bg-amber-950/30"
                : "border-slate-200 dark:border-slate-600"
            }`}
          >
            <p className="text-[11px] font-black text-amber-800 dark:text-amber-300">✨ 1st Year Offer</p>
            <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
              <span className="line-through text-slate-400 mr-1.5 font-normal">
                ₹{eliteSlabPricing.mrp.toLocaleString("en-IN")}
              </span>
              ₹{eliteSlabPricing.firstYear.toLocaleString("en-IN")}
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsRenewal(true);
              setCustomFinalFee("");
            }}
            className={`p-2.5 rounded-xl border-2 text-left transition cursor-pointer ${
              isRenewal
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                : "border-slate-200 dark:border-slate-600"
            }`}
          >
            <p className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">🔄 Annual Renewal Fee</p>
            <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
              ₹{eliteSlabPricing.renewal.toLocaleString("en-IN")} / Year
            </p>
          </button>
        </div>
      )}

      {/* ULTRA 1st Yr vs Renewal + Optional Agent */}
      {edition === "ultra" && (
        <div className="space-y-2 tabular-nums">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setIsRenewal(false);
                setAgentYear(1);
                setCustomFinalFee("");
              }}
              className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                !isRenewal ? "border-rose-500 bg-rose-50 dark:bg-rose-950/30" : "border-slate-200 dark:border-slate-600"
              }`}
            >
              <p className="text-[11px] font-black text-rose-700 dark:text-rose-300">💎 1st Year ULTRA</p>
              <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">₹3,00,000</p>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRenewal(true);
                if (agentYear < 2) setAgentYear(2);
                setCustomFinalFee("");
              }}
              className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                isRenewal ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" : "border-slate-200 dark:border-slate-600"
              }`}
            >
              <p className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">🔄 Yearly Renewal</p>
              <p className="text-xs font-black text-slate-900 dark:text-white mt-0.5">₹2,00,000</p>
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40 text-xs">
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={agentAddOn}
                onChange={(e) => {
                  setAgentAddOn(e.target.checked);
                  setCustomFinalFee("");
                }}
                className="accent-rose-600"
              />
              <span>Dedicated Agent Add-On</span>
            </label>
            {agentAddOn && (
              <select
                value={agentYear}
                onChange={(e) => {
                  const yr = Number(e.target.value);
                  setAgentYear(yr);
                  setIsRenewal(yr > 1);
                  setCustomFinalFee("");
                }}
                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold"
              >
                {ULTRA_AGENT_SCHEDULE.map((r) => (
                  <option key={r.year} value={r.year}>
                    {r.label}: +₹{r.agent.toLocaleString("en-IN")}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {/* Yearly Duration Selector (No Monthly!) */}
      <div className="grid grid-cols-3 gap-2">
        {(["1_year", "2_years", "lifetime"] as PlanDur[]).map((d) => {
          const dMult = d === "2_years" ? 2 : d === "lifetime" ? 4 : 1;
          const p = computedBaseYearly * dMult;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                setDur(d);
                setCustomFinalFee("");
              }}
              className={`flex flex-col items-center gap-0.5 p-2 rounded-xl border-2 transition cursor-pointer text-center ${
                duration === d
                  ? edition === "elite"
                    ? "border-amber-500 bg-amber-50/70 dark:bg-amber-950/30"
                    : edition === "ultra"
                    ? "border-rose-500 bg-rose-50/70 dark:bg-rose-950/30"
                    : "border-blue-500 bg-blue-50 dark:bg-blue-900/30"
                  : "border-slate-200 dark:border-slate-600"
              }`}
            >
              <span className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-200">
                {DURATION_LABEL[d].split(" (")[0]}
              </span>
              <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                ₹{p.toLocaleString("en-IN")}
              </span>
            </button>
          );
        })}
      </div>

      {/* Editable Final Fee + Summary */}
      <div className="bg-slate-50 dark:bg-slate-700/60 rounded-xl px-4 py-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-400">Yearly Plan Summary</p>
            <p className="text-sm font-black text-slate-800 dark:text-white">
              {edition === "ultra"
                ? `💎 ULTRA White-Label · Unlimited Branches${agentAddOn ? ` · +Agent Yr ${agentYear}` : ""}`
                : edition === "elite"
                ? `👑 Elite ${isRenewal ? "Renewal" : "1st Year"} · ${formatStudentSlabLabel(studentSlab)} Std Combined · 3 Branches`
                : `⚡ Lite Yearly · ${studentSlab} Std · 1 Branch Max`}
            </p>
            <p className="text-[10px] text-slate-400">Valid till: {computeExpiry(duration)}</p>
          </div>
          <div className="text-right tabular-nums">
            <p className={`text-xl font-black ${edition === "elite" ? "text-amber-600 dark:text-amber-400" : edition === "ultra" ? "text-rose-600 dark:text-rose-400" : "text-blue-600 dark:text-blue-400"}`}>
              ₹{price.toLocaleString("en-IN")}
            </p>
            {edition === "elite" && !isRenewal && (
              <p className="text-[10px] text-slate-400 line-through">MRP ₹{eliteSlabPricing.mrp.toLocaleString("en-IN")}</p>
            )}
          </div>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-300 block mb-1">
            Custom Final Yearly Amount Override (Optional ₹)
          </label>
          <input
            type="number"
            min={0}
            placeholder={String(recommendedTotal)}
            value={customFinalFee}
            onChange={(e) => setCustomFinalFee(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-black text-slate-900 dark:text-white tabular-nums"
          />
        </div>
      </div>

      {success && (
        <div className="flex items-center gap-2 bg-green-50 dark:bg-green-900/20 rounded-xl px-3 py-2.5 text-green-700 dark:text-green-300 text-sm font-bold">
          <CheckCircle className="w-4 h-4" /> Yearly Plan assign ho gaya! ✅
        </div>
      )}

      <button
        onClick={handleAssign}
        disabled={saving}
        className={`w-full py-3.5 disabled:opacity-60 text-white rounded-xl text-sm font-black flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer shadow-md ${
          edition === "elite"
            ? "bg-amber-600 hover:bg-amber-700"
            : edition === "ultra"
            ? "bg-rose-600 hover:bg-rose-700"
            : "bg-blue-600 hover:bg-blue-700"
        }`}
      >
        {saving ? (
          <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
        ) : (
          <Crown className="w-4 h-4" />
        )}
        {saving
          ? "Assigning Yearly Plan..."
          : `Assign ${edition === "ultra" ? "💎 ULTRA" : edition === "elite" ? "👑 Elite" : "⚡ Lite"} Yearly (₹${price.toLocaleString("en-IN")})`}
      </button>
    </div>
  );
};

// ── SUBSCRIPTION HELPERS ──────────────────────────────────────────────────────

// Get payment status for a school
function getPaymentStatus(school: School): "overdue" | "due_soon" | "paid" | "no_date" {
  const paidUntil = school.subscription.paidUntil;
  if (!paidUntil) return "no_date";
  const daysLeft = Math.ceil((new Date(paidUntil).getTime() - Date.now()) / 86400000);
  if (daysLeft < 0) return "overdue";
  if (daysLeft <= 7) return "due_soon";
  return "paid";
}

function daysLeftLabel(paidUntil?: string): string {
  if (!paidUntil) return "Date not set";
  const days = Math.ceil((new Date(paidUntil).getTime() - Date.now()) / 86400000);
  if (days < 0) return `${Math.abs(days)} days overdue`;
  if (days === 0) return "Due today";
  if (days <= 7) return `Due in ${days} days`;
  return `Valid till ${new Date(paidUntil).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`;
}

// Extend paidUntil by N months from today or from paidUntil (whichever is later)
function extendPaidUntil(current?: string, months = 1): string {
  const base = current && new Date(current) > new Date() ? new Date(current) : new Date();
  base.setMonth(base.getMonth() + months);
  return base.toISOString().split("T")[0];
}

// ── SUBSCRIPTION MANAGEMENT PANEL ────────────────────────────────────────────
const SubscriptionHub: React.FC<{ schools: School[]; onRefresh: () => void }> = ({ schools }) => {
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [editPaidUntil, setEditPaidUntil] = useState("");
  const [customAmount, setCustomAmount] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<"all" | "overdue" | "due_soon" | "paid">("all");

  const now = new Date();
  const currentMonth = now.toLocaleString("default", { month: "long", year: "numeric" });

  const overdueSchools  = schools.filter(s => s.active && getPaymentStatus(s) === "overdue");
  const dueSoonSchools  = schools.filter(s => s.active && getPaymentStatus(s) === "due_soon");
  const paidSchools     = schools.filter(s => s.active && getPaymentStatus(s) === "paid");
  const noDateSchools   = schools.filter(s => s.active && getPaymentStatus(s) === "no_date");
  const totalExpected   = schools.filter(s => s.active).reduce((sum, s) => sum + s.subscription.monthlyAmount, 0);
  const totalOverdue    = overdueSchools.reduce((sum, s) => sum + s.subscription.monthlyAmount, 0);

  const sortedSchools = [...schools].filter(s => s.active).sort((a, b) => {
    const order = { overdue: 0, due_soon: 1, no_date: 2, paid: 3 };
    return order[getPaymentStatus(a)] - order[getPaymentStatus(b)];
  });

  const filtered = filter === "all" ? sortedSchools
    : sortedSchools.filter(s => getPaymentStatus(s) === filter);

  const openEdit = (school: School) => {
    setSelectedSchool(school);
    setEditPaidUntil(school.subscription.paidUntil || "");
    setNotes(school.subscription.paymentNotes || "");
    setCustomAmount(String(school.subscription.monthlyAmount));
    setMarkingPaid(null);
  };

  const handleMarkPaid = async (school: School, months = 1) => {
    setMarkingPaid(school.id);
    const newPaidUntil = extendPaidUntil(school.subscription.paidUntil, months);
    const amount = Number(customAmount) || school.subscription.monthlyAmount;
    await updateSchool(school.id, {
      subscription: {
        ...school.subscription,
        paidUntil: newPaidUntil,
        lastPaidDate: new Date().toISOString(),
        lastPaidAmount: amount,
        paymentNotes: notes || school.subscription.paymentNotes,
        status: "active",
        monthlyAmount: amount,
      },
      active: true,
    });
    setMarkingPaid(null);
    setSelectedSchool(null);
  };

  const handleSaveEdit = async () => {
    if (!selectedSchool) return;
    setSaving(true);
    await updateSchool(selectedSchool.id, {
      subscription: {
        ...selectedSchool.subscription,
        paidUntil: editPaidUntil || undefined,
        paymentNotes: notes,
        monthlyAmount: Number(customAmount) || selectedSchool.subscription.monthlyAmount,
      },
    });
    setSaving(false);
    setSelectedSchool(null);
  };

  return (
    <div className="space-y-4">
      {/* Revenue Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-800 rounded-xl p-3 shadow-sm col-span-3 flex gap-4 items-center">
          <div className="flex-1">
            <p className="text-[11px] text-slate-400 font-medium">Monthly Expected</p>
            <p className="text-2xl font-black text-green-600">₹{totalExpected.toLocaleString()}</p>
          </div>
          <div className="flex-1 border-l pl-4 dark:border-slate-600">
            <p className="text-[11px] text-slate-400 font-medium">Overdue</p>
            <p className="text-2xl font-black text-red-500">₹{totalOverdue.toLocaleString()}</p>
            <p className="text-[10px] text-red-400">{overdueSchools.length} schools</p>
          </div>
          <div className="flex-1 border-l pl-4 dark:border-slate-600">
            <p className="text-[11px] text-slate-400 font-medium">Clear</p>
            <p className="text-2xl font-black text-blue-500">{paidSchools.length}</p>
            <p className="text-[10px] text-slate-400">schools paid</p>
          </div>
        </div>
      </div>

      {/* Alert strips */}
      {overdueSchools.length > 0 && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
          <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700 dark:text-red-300 font-semibold">
            {overdueSchools.length} school{overdueSchools.length > 1 ? "s" : ""} overdue — ₹{totalOverdue.toLocaleString()} pending
          </p>
        </div>
      )}
      {dueSoonSchools.length > 0 && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
          <Clock className="w-4 h-4 text-amber-500 flex-shrink-0" />
          <p className="text-sm text-amber-700 dark:text-amber-300 font-semibold">
            {dueSoonSchools.length} school{dueSoonSchools.length > 1 ? "s" : ""} due within 7 days
          </p>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {([
          ["all", "All", schools.filter(s => s.active).length],
          ["overdue", "⚠️ Overdue", overdueSchools.length],
          ["due_soon", "⏰ Due Soon", dueSoonSchools.length],
          ["paid", "✅ Clear", paidSchools.length],
        ] as const).map(([key, label, count]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
              filter === key
                ? "bg-indigo-600 text-white shadow"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border dark:border-slate-700"
            }`}
          >
            {label} <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] ${filter === key ? "bg-white/20 text-white" : "bg-slate-100 dark:bg-slate-700 text-slate-500"}`}>{count}</span>
          </button>
        ))}
      </div>

      {/* Schools List */}
      {filtered.map(school => {
        const status = getPaymentStatus(school);
        const statusColors = {
          overdue:  { bg: "bg-red-50 dark:bg-red-900/10 border-red-200 dark:border-red-900", badge: "bg-red-100 text-red-700", icon: <AlertCircle className="w-4 h-4 text-red-500" /> },
          due_soon: { bg: "bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-900", badge: "bg-amber-100 text-amber-700", icon: <Clock className="w-4 h-4 text-amber-500" /> },
          paid:     { bg: "bg-white dark:bg-slate-800 border-transparent", badge: "bg-green-100 text-green-700", icon: <CheckCircle className="w-4 h-4 text-green-500" /> },
          no_date:  { bg: "bg-white dark:bg-slate-800 border-transparent", badge: "bg-slate-100 text-slate-500", icon: <Calendar className="w-4 h-4 text-slate-400" /> },
        }[status];

        const isExpanded = selectedSchool?.id === school.id;

        return (
          <div key={school.id} className={`rounded-xl border shadow-sm overflow-hidden ${statusColors.bg}`}>
            {/* School row */}
            <button
              onClick={() => isExpanded ? setSelectedSchool(null) : openEdit(school)}
              className="w-full px-4 py-3.5 flex items-center gap-3 text-left"
            >
              <div className="flex-shrink-0">{statusColors.icon}</div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-800 dark:text-white text-sm truncate">{school.name}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{daysLeftLabel(school.subscription.paidUntil)}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="font-black text-slate-700 dark:text-slate-200 text-sm">₹{school.subscription.monthlyAmount.toLocaleString()}</p>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${statusColors.badge}`}>
                  {status === "overdue" ? "OVERDUE" : status === "due_soon" ? "DUE SOON" : status === "paid" ? "CLEAR" : "NO DATE"}
                </span>
              </div>
              <ChevronRight className={`w-4 h-4 text-slate-300 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
            </button>

            {/* Expanded payment panel */}
            {isExpanded && (
              <div className="px-4 pb-4 pt-2 border-t dark:border-slate-700 space-y-3 bg-white/70 dark:bg-slate-800/70 backdrop-blur-sm">

                {/* Last payment info */}
                {school.subscription.lastPaidDate && (
                  <div className="text-xs text-slate-400 bg-slate-50 dark:bg-slate-700 rounded-lg px-3 py-2">
                    Last paid: <span className="font-semibold text-slate-600 dark:text-slate-300">
                      ₹{school.subscription.lastPaidAmount?.toLocaleString() || school.subscription.monthlyAmount.toLocaleString()}
                    </span> on {new Date(school.subscription.lastPaidDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </div>
                )}

                {/* Amount */}
                <div>
                  <label className="text-xs text-slate-500 mb-1 block font-semibold">Monthly Amount (₹)</label>
                  <input
                    type="number"
                    value={customAmount}
                    onChange={e => setCustomAmount(e.target.value)}
                    className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm font-bold"
                  />
                </div>

                {/* Paid until */}
                <div>
                  <label className="text-xs text-slate-500 mb-1 block font-semibold">Paid Until Date</label>
                  <input
                    type="date"
                    value={editPaidUntil}
                    onChange={e => setEditPaidUntil(e.target.value)}
                    className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                  />
                </div>

                {/* Payment notes */}
                <div>
                  <label className="text-xs text-slate-500 mb-1 block font-semibold">Payment Notes</label>
                  <input
                    type="text"
                    placeholder="UPI ID, receipt no., remarks..."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                  />
                </div>

                {/* Action buttons */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleMarkPaid(school, 1)}
                    disabled={markingPaid === school.id}
                    className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-sm font-black disabled:opacity-60 flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <CheckCircle className="w-4 h-4" />
                    {markingPaid === school.id ? "Saving..." : "Mark Paid (+1 Month)"}
                  </button>
                  <button
                    onClick={() => handleMarkPaid(school, 3)}
                    disabled={markingPaid === school.id}
                    className="px-3 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold disabled:opacity-60 active:scale-95 transition-transform"
                  >
                    +3M
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    disabled={saving}
                    className="px-3 py-2.5 bg-slate-600 hover:bg-slate-700 text-white rounded-xl text-sm font-bold disabled:opacity-60 active:scale-95 transition-transform"
                  >
                    {saving ? "..." : "Save"}
                  </button>
                </div>

                {/* Subscription plan badge */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {school.subscription.reading && <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-bold">📖 Reading</span>}
                  {school.subscription.writing && <span className="text-[10px] bg-purple-50 text-purple-600 px-2 py-0.5 rounded-full font-bold">✏️ Writing</span>}
                  {school.subscription.pdf     && <span className="text-[10px] bg-orange-50 text-orange-600 px-2 py-0.5 rounded-full font-bold">📄 PDF</span>}
                  {school.subscription.mcq     && <span className="text-[10px] bg-green-50 text-green-600 px-2 py-0.5 rounded-full font-bold">❓ MCQ</span>}
                  {school.subscription.tier === "lite" && <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-bold">📦 Lite</span>}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {filtered.length === 0 && (
        <div className="text-center py-10 text-slate-400">
          <CreditCard className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No schools in this category</p>
        </div>
      )}
    </div>
  );
};

// ── MAIN COMPONENT ────────────────────────────────────────────────────────────
export const SuperAdminPanel: React.FC<Props> = ({ adminUid, onBack, onLogout }) => {
  const handlePerformLogout = () => {
    if (onLogout) {
      onLogout();
      return;
    }
    try {
      localStorage.removeItem("nst_current_user");
      localStorage.removeItem("nst_app_view_mode");
      window.location.reload();
    } catch {}
  };
  const [schools, setSchools]           = useState<School[]>([]);
  const [view, setView]                 = useState<"dashboard" | "new" | "manage">("dashboard");
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null);
  const [directManageSchool, setDirectManageSchool] = useState<School | null>(null);
  const [saving, setSaving]             = useState(false);
  const [dashTab, setDashTab]           = useState<"schools" | "subscriptions" | "accounts" | "policies" | "developer" | "studio3d" | "crashes">("schools");
  const [instituteFilter, setInstituteFilter] = useState<"all" | "school" | "coaching">("all");

  useEffect(() => {
    setErrorLoggerModule(`Super Admin → ${dashTab}`);
  }, [dashTab]);
  const [showQaChecklist, setShowQaChecklist] = useState(false);
  const [qaCompletedCount, setQaCompletedCount] = useState<number>(() => getQaChecklistCompletedCount("global"));

  useEffect(() => {
    const syncQa = () => setQaCompletedCount(getQaChecklistCompletedCount("global"));
    window.addEventListener("nst-qa-checklist-updated", syncQa);
    return () => window.removeEventListener("nst-qa-checklist-updated", syncQa);
  }, []);

  // Global Website Developer Config (Managed strictly by Life Maker Super Admin across ALL schools)
  const [devForm, setDevForm] = useState<GlobalWebsiteDeveloperConfig>(() => ({ ...DEFAULT_GLOBAL_DEVELOPER }));
  const [savingDev, setSavingDev] = useState(false);
  const [uploadingDevPhoto, setUploadingDevPhoto] = useState(false);

  useEffect(() => {
    const unsub = subscribeToGlobalDeveloperConfig((cfg) => {
      setDevForm(cfg);
    });
    return unsub;
  }, []);

  const handleUploadGlobalDevPhoto = async (file?: File) => {
    if (!file) return;
    setUploadingDevPhoto(true);
    try {
      const res = await compressImageFileToDataUrl(file, {
        maxWidth: 600,
        maxHeight: 600,
        maxSizeBytes: 140 * 1024,
      });
      setDevForm((prev) => ({ ...prev, photoUrl: res.dataUrl }));
      toast.success(`Developer photo compressed (${res.sizeKB} KB)`);
    } catch {
      toast.error("फोटो प्रोसेस नहीं हो पाई। कृपया दूसरी इमेज चुनें।");
    } finally {
      setUploadingDevPhoto(false);
    }
  };

  const handleSaveGlobalDeveloper = async () => {
    if (!devForm.name.trim()) {
      toast.error("कृपया Developer का नाम लिखें।");
      return;
    }
    setSavingDev(true);
    try {
      const saved = await saveGlobalDeveloperConfig(
        {
          name: devForm.name.trim(),
          roleTitle: devForm.roleTitle.trim() || DEFAULT_GLOBAL_DEVELOPER.roleTitle,
          organization: devForm.organization.trim() || DEFAULT_GLOBAL_DEVELOPER.organization,
          photoUrl: (devForm.photoUrl || "").trim(),
        },
        adminUid || "Life Maker Super Admin"
      );
      setDevForm(saved);
      toast.success("Global Developer अपडेट हो गया! अब सभी स्कूलों की वेबसाइट पर यही दिखेगा।");
    } catch {
      toast.error("Global Developer सेव करने में समस्या आई।");
    } finally {
      setSavingDev(false);
    }
  };

  // Notification Gate Bypass Policy (Default: true — "defuot me bypass rahega", managed by Super Admin)
  const [notificationGateBypass, setNotificationGateBypass] = useState<boolean>(() => {
    try {
      const sysRaw = localStorage.getItem('nst_system_settings');
      if (sysRaw) {
        const parsed = JSON.parse(sysRaw);
        if (typeof parsed?.notificationGateBypass === 'boolean') {
          return parsed.notificationGateBypass;
        }
      }
      const direct = localStorage.getItem('nst_notification_gate_bypass');
      if (direct !== null) return direct === 'true';
    } catch (err) {
      console.warn('[SuperAdminPanel] Policy load warning:', err);
    }
    return true; // Default is bypass enabled
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyFeedback, setPolicyFeedback] = useState<string | null>(null);

  const handleToggleNotificationPolicy = async (newVal: boolean) => {
    setSavingPolicy(true);
    setNotificationGateBypass(newVal);
    try {
      // 1. Direct local storage key
      localStorage.setItem('nst_notification_gate_bypass', String(newVal));
      
      // 2. Sync inside system settings cache
      try {
        const raw = localStorage.getItem('nst_system_settings');
        const parsed = raw ? JSON.parse(raw) : {};
        parsed.notificationGateBypass = newVal;
        localStorage.setItem('nst_system_settings', JSON.stringify(parsed));
      } catch (err) {
        console.warn('[SuperAdminPanel] Settings cache update warning:', err);
      }

      // 3. Sync to RTDB and Firestore
      try {
        if (rtdb) {
          await set(ref(rtdb, 'system_settings/notificationGateBypass'), newVal).catch(() => {});
        }
        if (db) {
          await setDoc(doc(db, 'config', 'system_settings'), { notificationGateBypass: newVal }, { merge: true }).catch(() => {});
        }
      } catch (e) {
        console.warn('Firebase policy sync error:', e);
      }

      // 4. Dispatch event so active app components update immediately
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nst_system_settings_updated', {
          detail: { notificationGateBypass: newVal }
        }));
      }

      setPolicyFeedback(newVal
        ? '✅ बाईपास चालू: छात्र व अभिभावक अब नोटिफिकेशन अनुमति स्किप कर सकते हैं और बाद में ऑन कर सकते हैं।'
        : '🔒 अनिवार्य मोड: बिना नोटिफिकेशन अनुमति दिए कोई यूजर आगे नहीं बढ़ सकेगा।');
      setTimeout(() => setPolicyFeedback(null), 5000);
    } finally {
      setSavingPolicy(false);
    }
  };

  // Lock code state
  const [lockCodeInput, setLockCodeInput]       = useState('');
  const [lockCodeActive, setLockCodeActive]     = useState(false);
  const [showLockCode, setShowLockCode]         = useState(false);
  const [savingLockCode, setSavingLockCode]     = useState(false);

  // Assign school admin state
  const [assignEmail, setAssignEmail]           = useState('');
  const [assigningAdmin, setAssigningAdmin]     = useState(false);
  const [assignResult, setAssignResult]         = useState<{ ok: boolean; msg: string } | null>(null);

  // Edit school email state
  const [editingSchoolEmail, setEditingSchoolEmail]     = useState(false);
  const [editSchoolEmailInput, setEditSchoolEmailInput] = useState("");
  const [editContactEmailAlso, setEditContactEmailAlso] = useState(true);
  const [editAdminEmailAlso, setEditAdminEmailAlso]     = useState(true);
  const [updatingSchoolEmail, setUpdatingSchoolEmail]   = useState(false);
  const [schoolEmailFeedback, setSchoolEmailFeedback]   = useState<{ ok: boolean; msg: string } | null>(null);

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm]       = useState(false);
  const [deleting, setDeleting]                 = useState(false);

  const [form, setForm] = useState({
    name: "",
    code: "",
    instituteType: "school" as InstituteType,
    email: "",
    adminEmail: "",
    phone: "",
    address: "",
    customDomain: "",
    androidPackageId: "",
    apkDeveloperName: "",
    autoBuildApk: true,
  });
  const [sub, setSub] = useState<SchoolSubscription>({ ...defaultSub });

  // White-label Domain, Per-School Gmail OTP & Auto APK Builder state (Manage School screen)
  const [manageDomain, setManageDomain] = useState("");
  const [managePackageId, setManagePackageId] = useState("");
  const [savingDomain, setSavingDomain] = useState(false);
  const [manageApkDeveloperName, setManageApkDeveloperName] = useState("");
  const [savingApkDevName, setSavingApkDevName] = useState(false);

  const [smtpEmail, setSmtpEmail] = useState("");
  const [smtpAppPassword, setSmtpAppPassword] = useState("");
  const [smtpFromName, setSmtpFromName] = useState("");
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState("465");
  const [smtpFromEmail, setSmtpFromEmail] = useState("");
  const [showAdvancedSmtp, setShowAdvancedSmtp] = useState(false);
  const [smtpEnabled, setSmtpEnabled] = useState(true);
  const [smtpHasPassword, setSmtpHasPassword] = useState(false);
  const [smtpLoading, setSmtpLoading] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [smtpFeedback, setSmtpFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showSmtpPass, setShowSmtpPass] = useState(false);

  const [apkBuilding, setApkBuilding] = useState(false);
  const [apkSyncing, setApkSyncing] = useState(false);
  const [apkBuildFeedback, setApkBuildFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [apkBuilderConfigured, setApkBuilderConfigured] = useState<boolean | null>(null);
  const [apkBuilderMissing, setApkBuilderMissing] = useState<{ hasToken: boolean; hasRepo: boolean } | null>(null);
  const [ghRepoInput, setGhRepoInput] = useState("");
  const [ghTokenInput, setGhTokenInput] = useState("");
  const [ghBranchInput, setGhBranchInput] = useState("main");
  const [ghMaskedToken, setGhMaskedToken] = useState("");
  const [showGhToken, setShowGhToken] = useState(false);
  const [savingGhConfig, setSavingGhConfig] = useState(false);
  const [showGhConfigForm, setShowGhConfigForm] = useState(false);
  const [generatingZipLink, setGeneratingZipLink] = useState(false);
  const [sourceZipLinks, setSourceZipLinks] = useState<{
    mergedUrl?: string;
    fullUrl: string;
    liteUrl: string;
    botZipUrl?: string;
    workflowFileUrl?: string;
    expiresInMinutes?: number;
  } | null>(null);
  const [syncingWorkflowGh, setSyncingWorkflowGh] = useState(false);
  const [copyingWorkflowYaml, setCopyingWorkflowYaml] = useState(false);
  const [workflowSyncFeedback, setWorkflowSyncFeedback] = useState<{
    ok: boolean;
    msg: string;
    actionsUrl?: string;
    fileUrl?: string;
  } | null>(null);
  const [manageVideoUploading, setManageVideoUploading] = useState<"first" | "repeat" | null>(null);
  const [manageVideoProgress, setManageVideoProgress] = useState(0);
  const [newSchoolLogoUrl, setNewSchoolLogoUrl] = useState("");
  const [newSchoolLogoDataUrl, setNewSchoolLogoDataUrl] = useState("");
  const [uploadingNewLogo, setUploadingNewLogo] = useState(false);
  const [manageLogoUrl, setManageLogoUrl] = useState("");
  const [manageLogoDataUrl, setManageLogoDataUrl] = useState("");
  const [uploadingManageLogo, setUploadingManageLogo] = useState(false);

  useEffect(() => {
    const unsub = subscribeToAllSchools(setSchools);
    return unsub;
  }, []);

  const activeSchools   = schools.filter(s => s.active && s.subscription?.status === "active");
  const inactiveSchools = schools.filter(s => !s.active || s.subscription?.status !== "active");
  const monthlyRevenue  = activeSchools.reduce((sum, s) => sum + (s.subscription ? calcAmount(s.subscription) : 0), 0);
  const comboSchools    = activeSchools.filter(s => s.subscription && isCombo(s.subscription));
  const comboRevenue    = comboSchools.reduce((sum, s) => sum + (s.subscription ? calcAmount(s.subscription) : 0), 0);

  const [createError, setCreateError] = useState<string | null>(null);

  useBackHandler(deleteConfirm, () => setDeleteConfirm(false), 22);
  useBackHandler(showLockCode, () => setShowLockCode(false), 20);
  useBackHandler(Boolean(directManageSchool), () => setDirectManageSchool(null), -5);
  useBackHandler(view !== "dashboard", () => {
    setView("dashboard");
    setSelectedSchool(null);
  }, 0);
  useBackHandler(dashTab !== "schools" && view === "dashboard" && !directManageSchool, () => {
    setDashTab("schools");
  }, 0);

  const createSchool = async () => {
    const cleanName = (form.name || "").trim();
    if (!cleanName) {
      setCreateError(
        form.instituteType === "coaching"
          ? "Kripya Coaching Center ka Naam enter karein."
          : "Kripya School ka Naam (School Name) enter karein."
      );
      return;
    }
    setSaving(true);
    setCreateError(null);
    try {
      const id = generateId();
      const schoolCode = form.code.trim() ? form.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "_") : "";
      const emailSlug = (schoolCode || cleanName.slice(0, 6)).toLowerCase().replace(/[^a-z0-9]/g, "") || "school";
      const cleanEmail = form.email.trim() || `${emailSlug}@school.internal`;
      const cleanAdminEmail = (form.adminEmail.trim() || cleanEmail).toLowerCase();

      // Enforce 1 Email = 1 School Rule for Super Admin allotment
      if (form.adminEmail.trim()) {
        const check = await checkEmailSchoolAllotment(cleanAdminEmail);
        if (check.isAllotted) {
          setCreateError(`❌ Yeh Email (${cleanAdminEmail}) pehle se "${check.schoolName}" school ko allot hai! Ek email/ID par sirf 1 hi school allot ho sakta hai.`);
          setSaving(false);
          return;
        }
      }

      const cleanDomain = normalizeSchoolDomain(form.customDomain);
      const androidPackageId = buildAndroidPackageId({
        customPackageId: form.androidPackageId,
        schoolCode,
        schoolName: cleanName,
        schoolId: id,
      });
      const shouldAutoBuild = Boolean(form.autoBuildApk);

      const cleanDevName = form.apkDeveloperName.trim();
      const cleanNewLogo = isAppLogo(newSchoolLogoUrl.trim()) ? "" : newSchoolLogoUrl.trim();
      const capturedNewLogoDataUrl = newSchoolLogoDataUrl;
      const instituteType: InstituteType = form.instituteType === "coaching" ? "coaching" : "school";
      const school: School = {
        id,
        name: cleanName,
        code: schoolCode,
        instituteType,
        ...(instituteType === "coaching" ? { coachingConfig: getDefaultCoachingConfig() } : {}),
        email: cleanEmail,
        adminEmail: cleanAdminEmail,
        phone: form.phone.trim(),
        address: form.address.trim(),
        ...(cleanNewLogo ? { logoUrl: cleanNewLogo } : {}),
        ...(cleanDomain ? { customDomain: cleanDomain } : {}),
        ...(cleanDevName ? { apkDeveloperName: cleanDevName } : {}),
        androidPackageId,
        apkBuildStatus: shouldAutoBuild ? "queued" : "idle",
        subscription: { ...sub, monthlyAmount: calcAmount(sub) },
        active: true,
        createdAt: new Date().toISOString(),
        createdBy: adminUid,
        totalStudents: 0,
        totalTeachers: 0,
      };
      if (cleanNewLogo) {
        setSchoolLogoSync(id, cleanNewLogo);
      }

      // 1. Instantly update UI (0ms) so user is never blocked
      setSchools(prev => [school, ...prev.filter(s => s.id !== school.id)]);
      setForm({
        name: "",
        code: "",
        instituteType: "school",
        email: "",
        adminEmail: "",
        phone: "",
        address: "",
        customDomain: "",
        androidPackageId: "",
        apkDeveloperName: "",
        autoBuildApk: true,
      });
      setNewSchoolLogoUrl("");
      setNewSchoolLogoDataUrl("");
      setSub({ ...defaultSub });
      setView("dashboard");

      // 2. Save school in DB
      await saveSchool(school);

      // 3. Automatically grant Admin power to cleanAdminEmail!
      if (cleanAdminEmail) {
        assignSchoolAdminByEmail(school.id, cleanAdminEmail).catch(e => {
          console.warn("[SuperAdminPanel] auto assign school admin notice:", e);
        });
      }

      // 4. Automatically trigger Native Android APK build if enabled
      if (shouldAutoBuild) {
        prepareSchoolLogoPayloadForApk(school, cleanNewLogo)
          .then(({ logoUrl: resolvedLogo, logoDataUrl: preparedLogoDataUrl }) => {
            const finalLogoDataUrl = capturedNewLogoDataUrl || preparedLogoDataUrl;
            return authFetch("/api/school-apk/trigger-build", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                schoolId: school.id,
                schoolName: school.name,
                schoolCode: school.code,
                customDomain: cleanDomain,
                applicationId: androidPackageId,
                logoUrl: resolvedLogo,
                schoolLogoUrl: resolvedLogo,
                ...(finalLogoDataUrl ? { logoDataUrl: finalLogoDataUrl } : {}),
                loadingScreenVideoEnabled: school.websiteConfig?.loadingScreenVideoEnabled !== false,
                loadingScreenVideoUrl: String(school.websiteConfig?.loadingScreenVideoUrl || "").trim(),
                loadingScreenRepeatVideoUrl: String(school.websiteConfig?.loadingScreenRepeatVideoUrl || "").trim(),
                developerName: cleanDevName,
              }),
            });
          })
          .then(async (res) => {
            const payload = await res.json().catch(() => ({}));
            if (res.ok && payload?.ok) {
              toast.success(payload.message || "Native Android APK build automatically started!");
            } else {
              await updateSchool(school.id, { apkBuildStatus: "idle" }).catch(() => {});
              toast.info(payload?.error || payload?.message || "School created! Connect GitHub Token & Repo in Manage School to auto-build APKs.");
            }
          })
          .catch(() => {
            updateSchool(school.id, { apkBuildStatus: "idle" }).catch(() => {});
          });
      }
    } catch (e: any) {
      setCreateError(e?.message || "School create karne mein error aaya. Dobara try karo.");
    } finally {
      setSaving(false);
    }
  };

  const toggleSchoolStatus = async (school: School) => {
    await updateSchool(school.id, {
      active: !school.active,
      subscription: { ...school.subscription, status: school.active ? "suspended" : "active" },
    });
  };

  const openManage = (school: School) => {
    setSelectedSchool(school);
    setEditingSchoolEmail(false);
    setEditSchoolEmailInput(school.adminEmail || school.email || "");
    setEditContactEmailAlso(true);
    setEditAdminEmailAlso(true);
    setSchoolEmailFeedback(null);
    setLockCodeInput(school.lockCode || '');
    setLockCodeActive(school.lockCodeActive ?? false);
    setShowLockCode(false);
    setManageDomain(school.customDomain || "");
    setManagePackageId(
      school.androidPackageId ||
        buildAndroidPackageId({ schoolCode: school.code, schoolName: school.name, schoolId: school.id })
    );
    setManageApkDeveloperName(school.apkDeveloperName || "");
    setManageLogoUrl(getSavedSchoolLogo(school.logoUrl, school.id) || "");
    setManageLogoDataUrl("");
    setSmtpEmail(school.smtpMaskedEmail || "");
    setSmtpAppPassword("");
    setSmtpFromName(school.name || "");
    setSmtpHost("smtp.gmail.com");
    setSmtpPort("465");
    setSmtpFromEmail("");
    setShowAdvancedSmtp(false);
    setSmtpEnabled(true);
    setSmtpHasPassword(Boolean(school.smtpConfigured));
    setSmtpFeedback(null);
    setShowSmtpPass(false);
    setApkBuildFeedback(null);
    setSmtpLoading(true);

    authFetch(`/api/school-smtp-config?schoolId=${encodeURIComponent(school.id)}`)
      .then((r) => r.json().catch(() => null))
      .then((data) => {
        const cfg = data?.config || data;
        if (data?.ok && cfg) {
          setSmtpEmail(cfg.email || "");
          setSmtpFromName(cfg.fromName || school.name || "");
          const loadedHost = cfg.host || "smtp.gmail.com";
          setSmtpHost(loadedHost);
          setSmtpPort(String(cfg.port || (loadedHost === "smtp.gmail.com" ? 465 : 587)));
          setSmtpFromEmail(cfg.fromEmail || "");
          setShowAdvancedSmtp(loadedHost !== "smtp.gmail.com" || Boolean(cfg.fromEmail));
          setSmtpEnabled(cfg.enabled !== false);
          setSmtpHasPassword(Boolean(cfg.hasAppPassword));
        }
      })
      .catch(() => {})
      .finally(() => setSmtpLoading(false));

    authFetch("/api/school-apk/builder-status")
      .then((r) => r.json().catch(() => null))
      .then((data) => {
        if (typeof data?.configured === "boolean") {
          setApkBuilderConfigured(data.configured);
          setApkBuilderMissing({
            hasToken: Boolean(data.hasToken),
            hasRepo: Boolean(data.hasRepo ?? data.repo),
          });
          if (data.repo) setGhRepoInput(data.repo);
          if (data.branch) setGhBranchInput(data.branch);
          if (data.maskedToken) setGhMaskedToken(data.maskedToken);
          setShowGhConfigForm(!data.configured);
        }
      })
      .catch(() => {});

    setView("manage");
  };

  const handleSaveSchoolDomain = async () => {
    if (!selectedSchool) return;
    setSavingDomain(true);
    try {
      const cleanDomain = normalizeSchoolDomain(manageDomain);
      const cleanPkg = buildAndroidPackageId({
        customPackageId: managePackageId,
        schoolCode: selectedSchool.code,
        schoolName: selectedSchool.name,
        schoolId: selectedSchool.id,
      });
      await updateSchool(selectedSchool.id, {
        customDomain: cleanDomain,
        androidPackageId: cleanPkg,
      });
      setManageDomain(cleanDomain);
      setManagePackageId(cleanPkg);
      setSelectedSchool(prev => prev ? { ...prev, customDomain: cleanDomain, androidPackageId: cleanPkg } : null);
      setSchools(prev => prev.map(sc => sc.id === selectedSchool.id ? { ...sc, customDomain: cleanDomain, androidPackageId: cleanPkg } : sc));
      toast.success(cleanDomain ? `Domain "${cleanDomain}" saved!` : "Domain cleared and package ID saved.");
    } catch (e: any) {
      toast.error(e?.message || "Domain save failed.");
    } finally {
      setSavingDomain(false);
    }
  };

  const handleSaveSchoolSmtp = async () => {
    if (!selectedSchool) return;
    setSmtpSaving(true);
    setSmtpFeedback(null);
    try {
      const cleanHost = smtpHost.trim() || "smtp.gmail.com";
      const res = await authFetch("/api/school-smtp-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: selectedSchool.id,
          email: smtpEmail.trim(),
          appPassword: smtpAppPassword.trim(),
          fromName: smtpFromName.trim() || selectedSchool.name,
          host: cleanHost,
          port: Number(smtpPort) || (cleanHost === "smtp.gmail.com" ? 465 : 587),
          fromEmail: cleanHost === "smtp.gmail.com" ? "" : smtpFromEmail.trim(),
          enabled: smtpEnabled,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const savedCfg = data?.config || data;
      if (!res.ok || !data?.ok) {
        setSmtpFeedback({ ok: false, msg: data?.error || data?.message || "Failed to save SMTP configuration." });
      } else {
        setSmtpHasPassword(Boolean(savedCfg?.hasAppPassword ?? smtpAppPassword.trim()));
        setSmtpAppPassword("");
        setSmtpFeedback({ ok: true, msg: data?.message || "School OTP SMTP saved securely!" });
        setSelectedSchool(prev => prev ? { ...prev, smtpConfigured: true, smtpMaskedEmail: savedCfg?.maskedEmail || smtpEmail.trim() } : null);
      }
    } catch (e: any) {
      setSmtpFeedback({ ok: false, msg: e?.message || "Network error saving SMTP config." });
    } finally {
      setSmtpSaving(false);
    }
  };

  const handleTestSchoolSmtp = async () => {
    if (!selectedSchool) return;
    setSmtpTesting(true);
    setSmtpFeedback(null);
    try {
      const cleanHost = smtpHost.trim() || "smtp.gmail.com";
      const res = await authFetch("/api/school-smtp-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: selectedSchool.id,
          email: smtpEmail.trim() || undefined,
          appPassword: smtpAppPassword.trim() || undefined,
          host: cleanHost,
          port: Number(smtpPort) || (cleanHost === "smtp.gmail.com" ? 465 : 587),
        }),
      });
      const data = await res.json().catch(() => ({}));
      setSmtpFeedback({
        ok: Boolean(res.ok && data?.ok),
        msg: data?.message || data?.error || (res.ok ? "SMTP verified!" : "Verification failed."),
      });
    } catch (e: any) {
      setSmtpFeedback({ ok: false, msg: e?.message || "Test connection failed." });
    } finally {
      setSmtpTesting(false);
    }
  };

  const handleSaveGithubBuilderConfig = async () => {
    setSavingGhConfig(true);
    setApkBuildFeedback(null);
    try {
      const res = await authFetch("/api/school-apk/builder-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: ghRepoInput.trim(),
          token: ghTokenInput.trim() || undefined,
          branch: ghBranchInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        const errMsg = data?.error || data?.message || "GitHub APK Builder save/verify nahi ho paya.";
        setApkBuildFeedback({ ok: false, msg: errMsg });
        toast.error(errMsg);
      } else {
        setApkBuilderConfigured(true);
        setApkBuilderMissing({ hasToken: true, hasRepo: true });
        if (data.repo) setGhRepoInput(data.repo);
        if (data.branch) setGhBranchInput(data.branch);
        if (data.maskedToken) setGhMaskedToken(data.maskedToken);
        setGhTokenInput("");
        setShowGhConfigForm(false);
        setApkBuildFeedback({ ok: true, msg: data.message || "GitHub APK Builder verified & connected!" });
        toast.success(data.message || "GitHub APK Builder connected!");
      }
    } catch (e: any) {
      const msg = e?.message || "Network error saving GitHub config.";
      setApkBuildFeedback({ ok: false, msg });
      toast.error(msg);
    } finally {
      setSavingGhConfig(false);
    }
  };

  const handlePushWorkflowToGithub = async (triggerBuild = false) => {
    setSyncingWorkflowGh(true);
    setWorkflowSyncFeedback(null);
    try {
      const res = await authFetch("/api/school-apk/sync-workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(ghRepoInput.trim() ? { repo: ghRepoInput.trim() } : {}),
          ...(ghTokenInput.trim() ? { token: ghTokenInput.trim() } : {}),
          ...(ghBranchInput.trim() ? { branch: ghBranchInput.trim() } : {}),
          triggerBuild,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        const msg = data?.error || data?.message || "Workflow GitHub par push nahi ho payi.";
        setWorkflowSyncFeedback({ ok: false, msg });
        setApkBuildFeedback({ ok: false, msg });
        toast.error(msg);
      } else {
        setApkBuilderConfigured(true);
        if (data.repo) setGhRepoInput(data.repo);
        if (data.branch) setGhBranchInput(data.branch);
        const okMsg = data.message || ".github/workflows/build-android-apk.yml GitHub par push ho gayi!";
        setWorkflowSyncFeedback({
          ok: true,
          msg: okMsg,
          actionsUrl: data.actionsUrl,
          fileUrl: data.fileUrl,
        });
        setApkBuildFeedback({ ok: true, msg: okMsg });
        toast.success(okMsg);
      }
    } catch (e: any) {
      const msg = e?.message || "Network error pushing workflow to GitHub.";
      setWorkflowSyncFeedback({ ok: false, msg });
      toast.error(msg);
    } finally {
      setSyncingWorkflowGh(false);
    }
  };

  const handleCopyWorkflowYaml = async () => {
    setCopyingWorkflowYaml(true);
    try {
      const res = await authFetch("/api/school-apk/workflow-file?format=json");
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.yaml) {
        toast.error(data?.error || "Workflow YAML load nahi ho paya.");
        return;
      }
      await navigator.clipboard?.writeText(String(data.yaml));
      toast.success("build-android-apk.yml YAML copied! GitHub me .github/workflows/build-android-apk.yml par paste karein.");
    } catch (e: any) {
      toast.error(e?.message || "YAML copy nahi ho paya.");
    } finally {
      setCopyingWorkflowYaml(false);
    }
  };

  const handleDownloadWorkflowYaml = async () => {
    try {
      const res = await authFetch("/api/school-apk/workflow-file?format=json");
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.yaml) {
        toast.error(data?.error || "Workflow YAML download nahi ho paya.");
        return;
      }
      const blob = new Blob([String(data.yaml)], { type: "application/x-yaml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "build-android-apk.yml";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("build-android-apk.yml downloaded! GitHub par .github/workflows/ folder me upload karein.");
    } catch (e: any) {
      toast.error(e?.message || "Workflow file download failed.");
    }
  };

  const handleGenerateSourceZipLink = async () => {
    setGeneratingZipLink(true);
    try {
      const res = await authFetch("/api/export-source-zip-link", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.fullUrl) {
        toast.error(data?.error || data?.message || "ZIP link sirf dev server par ban sakta hai.");
      } else {
        setSourceZipLinks({
          mergedUrl: data.mergedUrl,
          fullUrl: data.fullUrl,
          liteUrl: data.liteUrl,
          botZipUrl: data.botZipUrl || "/api/download-whatsapp-bot-zip",
          workflowFileUrl: data.workflowFileUrl,
          expiresInMinutes: data.expiresInMinutes || 15,
        });
        toast.success("Source Code ZIP link taiyaar hai! (15 min valid)");
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate ZIP link.");
    } finally {
      setGeneratingZipLink(false);
    }
  };

  const handleSaveSchoolApkDeveloperName = async () => {
    if (!selectedSchool) return;
    setSavingApkDevName(true);
    try {
      const res = await authFetch("/api/school-apk/developer-name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: selectedSchool.id,
          developerName: manageApkDeveloperName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        toast.error(data?.error || data?.message || "Developer name save nahi ho paya.");
      } else {
        const cleanDev = data.apkDeveloperName ?? data.developerName ?? "";
        setManageApkDeveloperName(cleanDev);
        setSelectedSchool(prev => prev ? { ...prev, apkDeveloperName: cleanDev } : null);
        setSchools(prev => prev.map(sc => sc.id === selectedSchool.id ? { ...sc, apkDeveloperName: cleanDev } : sc));
        toast.success(
          cleanDev
            ? `Developer Credit "${cleanDev}" saved! Rebuild APK to bake into native splash.`
            : "Developer Credit reset to default (NADIM ANWAR)."
        );
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to update developer name.");
    } finally {
      setSavingApkDevName(false);
    }
  };

  const handleUploadNewSchoolLogo = async (file: File | undefined) => {
    if (!file) return;
    setUploadingNewLogo(true);
    try {
      const { logoUrl, logoDataUrl } = await processSchoolApkLogoUpload(
        file,
        form.name || "School"
      );
      setNewSchoolLogoUrl(logoUrl);
      setNewSchoolLogoDataUrl(logoDataUrl);
      toast.success("School App Logo set ho gaya! Create School par APK mein yahi icon lagega.");
    } catch (e: any) {
      toast.error(e?.message || "Logo upload nahi ho paya.");
    } finally {
      setUploadingNewLogo(false);
    }
  };

  const handleUploadManageSchoolLogo = async (schoolObj: School, file: File | undefined) => {
    if (!file) return;
    setUploadingManageLogo(true);
    try {
      const { logoUrl: nextUrl, logoDataUrl } = await processSchoolApkLogoUpload(
        file,
        schoolObj.name,
        schoolObj.id
      );
      setManageLogoUrl(nextUrl);
      setManageLogoDataUrl(logoDataUrl);
      setSchoolLogoSync(schoolObj.id, nextUrl);
      await updateSchool(schoolObj.id, { logoUrl: nextUrl });
      setSelectedSchool(prev => prev ? { ...prev, logoUrl: nextUrl } : null);
      setSchools(prev => prev.map(sc => sc.id === schoolObj.id ? { ...sc, logoUrl: nextUrl } : sc));
      syncNativeBootBrandingPayload({
        schoolId: schoolObj.id,
        schoolName: schoolObj.name,
        schoolLogoUrl: nextUrl,
        developerName: schoolObj.apkDeveloperName,
        loadingVideoEnabled: schoolObj.websiteConfig?.loadingScreenVideoEnabled !== false,
        firstVideoUrl: schoolObj.websiteConfig?.loadingScreenVideoUrl || "",
        repeatVideoUrl: schoolObj.websiteConfig?.loadingScreenRepeatVideoUrl || "",
      });
      toast.success("School App Logo save ho gaya! Ab Build / Rebuild Native APK dabayein.");
    } catch (e: any) {
      toast.error(e?.message || "School logo upload nahi ho paya.");
    } finally {
      setUploadingManageLogo(false);
    }
  };

  const handleSaveManageSchoolLogoUrl = async (schoolObj: School, nextRaw?: string) => {
    const cleanNext = isAppLogo(String(nextRaw ?? manageLogoUrl).trim())
      ? ""
      : String(nextRaw ?? manageLogoUrl).trim();
    setUploadingManageLogo(true);
    try {
      setManageLogoUrl(cleanNext);
      if (!cleanNext) setManageLogoDataUrl("");
      setSchoolLogoSync(schoolObj.id, cleanNext);
      await updateSchool(schoolObj.id, { logoUrl: cleanNext });
      setSelectedSchool(prev => prev ? { ...prev, logoUrl: cleanNext } : null);
      setSchools(prev => prev.map(sc => sc.id === schoolObj.id ? { ...sc, logoUrl: cleanNext } : sc));
      syncNativeBootBrandingPayload({
        schoolId: schoolObj.id,
        schoolName: schoolObj.name,
        schoolLogoUrl: cleanNext,
        developerName: schoolObj.apkDeveloperName,
        loadingVideoEnabled: schoolObj.websiteConfig?.loadingScreenVideoEnabled !== false,
        firstVideoUrl: schoolObj.websiteConfig?.loadingScreenVideoUrl || "",
        repeatVideoUrl: schoolObj.websiteConfig?.loadingScreenRepeatVideoUrl || "",
      });
      toast.success(cleanNext ? "School App Logo URL save ho gaya!" : "School App Logo hata diya gaya.");
    } catch (e: any) {
      toast.error(e?.message || "Logo update nahi ho paya.");
    } finally {
      setUploadingManageLogo(false);
    }
  };

  const handleTriggerSchoolApkBuild = async (schoolObj: School) => {
    setApkBuilding(true);
    setApkBuildFeedback(null);
    try {
      const cleanDomain = normalizeSchoolDomain(manageDomain || schoolObj.customDomain);
      const cleanPkg = buildAndroidPackageId({
        customPackageId: managePackageId || schoolObj.androidPackageId,
        schoolCode: schoolObj.code,
        schoolName: schoolObj.name,
        schoolId: schoolObj.id,
      });
      const effectiveLogoOverride = isAppLogo(manageLogoUrl.trim()) ? "" : manageLogoUrl.trim();
      if (effectiveLogoOverride !== String(schoolObj.logoUrl || "").trim()) {
        setSchoolLogoSync(schoolObj.id, effectiveLogoOverride);
        await updateSchool(schoolObj.id, { logoUrl: effectiveLogoOverride }).catch(() => {});
        setSelectedSchool(prev => prev ? { ...prev, logoUrl: effectiveLogoOverride } : null);
        setSchools(prev => prev.map(sc => sc.id === schoolObj.id ? { ...sc, logoUrl: effectiveLogoOverride } : sc));
      }
      const { logoUrl: resolvedLogo, logoDataUrl: preparedLogoDataUrl } =
        await prepareSchoolLogoPayloadForApk(schoolObj, effectiveLogoOverride);
      const finalLogoDataUrl = manageLogoDataUrl || preparedLogoDataUrl;
      const firstVideo = String(schoolObj.websiteConfig?.loadingScreenVideoUrl || "").trim();
      const repeatVideo = String(schoolObj.websiteConfig?.loadingScreenRepeatVideoUrl || "").trim();
      const res = await authFetch("/api/school-apk/trigger-build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId: schoolObj.id,
          schoolName: schoolObj.name,
          schoolCode: schoolObj.code,
          customDomain: cleanDomain,
          applicationId: cleanPkg,
          logoUrl: resolvedLogo,
          schoolLogoUrl: resolvedLogo,
          ...(finalLogoDataUrl ? { logoDataUrl: finalLogoDataUrl } : {}),
          loadingScreenVideoEnabled:
            Boolean(firstVideo || repeatVideo) &&
            schoolObj.websiteConfig?.loadingScreenVideoEnabled !== false,
          loadingScreenVideoUrl: firstVideo,
          loadingScreenRepeatVideoUrl: repeatVideo,
          developerName: (manageApkDeveloperName || schoolObj.apkDeveloperName || "").trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        if (data?.configured === false) {
          setApkBuilderConfigured(false);
          setApkBuilderMissing({
            hasToken: Boolean(data.hasToken),
            hasRepo: Boolean(data.hasRepo),
          });
        }
        setApkBuildFeedback({ ok: false, msg: data?.error || data?.message || "Could not dispatch APK build." });
      } else {
        setApkBuildFeedback({
          ok: !data.bootVideoWarning,
          msg: data.bootVideoWarning
            ? `${data.message} (Video warning: ${data.bootVideoWarning})`
            : data.message || "Native APK build queued on GitHub Actions!",
        });
        setSelectedSchool(prev => prev ? {
          ...prev,
          apkBuildStatus: "building",
          apkBuildRunId: data.runId || prev.apkBuildRunId,
          apkBuildRunUrl: data.runUrl || prev.apkBuildRunUrl,
          apkBuildTag: data.releaseTag || prev.apkBuildTag,
          apkBuildError: "",
        } : null);
      }
    } catch (e: any) {
      setApkBuildFeedback({ ok: false, msg: e?.message || "Network error starting build." });
    } finally {
      setApkBuilding(false);
    }
  };

  const handleSyncSchoolApkStatus = async (schoolObj: School) => {
    setApkSyncing(true);
    setApkBuildFeedback(null);
    try {
      const res = await authFetch("/api/school-apk/sync-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId: schoolObj.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setApkBuildFeedback({ ok: false, msg: data?.error || data?.message || "Failed to sync build status." });
      } else {
        const nextStatus = data.status || data.buildStatus;
        const patch = {
          apkBuildStatus: nextStatus || schoolObj.apkBuildStatus,
          apkBuildRunId: data.runId || schoolObj.apkBuildRunId,
          apkBuildRunUrl: data.runUrl || schoolObj.apkBuildRunUrl,
          apkBuildError: data.error || "",
          ...(data.apkUrl ? {
            erpAppUrl: data.apkUrl,
            websiteConfig: { ...(schoolObj.websiteConfig || {}), customApkUrl: data.apkUrl },
          } : {}),
        };
        setSelectedSchool(prev => prev && prev.id === schoolObj.id ? { ...prev, ...patch } : prev);
        setSchools(prev => prev.map(sc => sc.id === schoolObj.id ? { ...sc, ...patch } : sc));
        setApkBuildFeedback({
          ok: nextStatus !== "failed",
          msg: data.apkUrl
            ? `APK Ready! Download link automatically saved: ${data.apkUrl}`
            : data.error || `Current build status: ${nextStatus || "idle"}`,
        });
      }
    } catch (e: any) {
      setApkBuildFeedback({ ok: false, msg: e?.message || "Failed to check build status." });
    } finally {
      setApkSyncing(false);
    }
  };

  useEffect(() => {
    const schoolId = selectedSchool?.id;
    const status = selectedSchool?.apkBuildStatus;
    if (!schoolId || (status !== "building" && status !== "queued")) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await authFetch("/api/school-apk/sync-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ schoolId }),
        });
        const data = await res.json().catch(() => null);
        if (!active || !res.ok || !data?.ok) return;
        const nextStatus = data.status || data.buildStatus;
        if (nextStatus === "ready" || nextStatus === "failed" || data.apkUrl || data.runUrl) {
          setSelectedSchool(prev => {
            if (!prev || prev.id !== schoolId) return prev;
            return {
              ...prev,
              apkBuildStatus: nextStatus || prev.apkBuildStatus,
              apkBuildRunId: data.runId || prev.apkBuildRunId,
              apkBuildRunUrl: data.runUrl || prev.apkBuildRunUrl,
              apkBuildError: data.error || "",
              ...(data.apkUrl ? {
                erpAppUrl: data.apkUrl,
                websiteConfig: { ...(prev.websiteConfig || {}), customApkUrl: data.apkUrl },
              } : {}),
            };
          });
          setSchools(prev => prev.map(sc => sc.id !== schoolId ? sc : {
            ...sc,
            apkBuildStatus: nextStatus || sc.apkBuildStatus,
            apkBuildRunId: data.runId || sc.apkBuildRunId,
            apkBuildRunUrl: data.runUrl || sc.apkBuildRunUrl,
            apkBuildError: data.error || "",
            ...(data.apkUrl ? {
              erpAppUrl: data.apkUrl,
              websiteConfig: { ...(sc.websiteConfig || {}), customApkUrl: data.apkUrl },
            } : {}),
          }));
          if (data.apkUrl) {
            setApkBuildFeedback({
              ok: true,
              msg: `APK Ready! Download link automatically saved: ${data.apkUrl}`,
            });
          } else if (nextStatus === "failed") {
            setApkBuildFeedback({
              ok: false,
              msg: data.error || "GitHub APK build failed.",
            });
          }
        }
      } catch {}
    };
    const timer = setInterval(() => {
      void poll();
    }, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedSchool?.id, selectedSchool?.apkBuildStatus]);

  const handleUploadSchoolLoadingVideo = async (
    schoolObj: School,
    file: File | undefined,
    slot: "first" | "repeat" = "first"
  ) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      toast.error("Kripya valid video (.MP4 / .WebM / .MOV) chunein.");
      return;
    }
    if (file.size > TELEGRAM_MAX_FILE_SIZE_BYTES) {
      toast.error("Video size 19.5 MB se kam hona chahiye.");
      return;
    }
    const playCheck = await probeVideoPlayability(file);
    if (!playCheck.ok) {
      toast.error(
        playCheck.error ||
          "Yeh video format sabhi phones par nahi chalega. Kripya MP4 (H.264) upload karein."
      );
      return;
    }
    setManageVideoUploading(slot);
    setManageVideoProgress(8);
    try {
      const uploadedUrl = await uploadVideoToTelegram(
        file,
        file.name,
        `SCHOOL+ ${slot === "repeat" ? "Repeat (2nd+)" : "1st Install"} Video — ${schoolObj.name}`,
        (pct) => setManageVideoProgress(pct),
        schoolObj.id
      );
      if (!uploadedUrl) throw new Error("Upload URL missing");
      await cacheLoadingVideo(uploadedUrl, schoolObj.id, file, slot);
      const nextFirstUrl =
        slot === "first" ? uploadedUrl : String(schoolObj.websiteConfig?.loadingScreenVideoUrl || "").trim();
      const nextRepeatUrl =
        slot === "repeat"
          ? uploadedUrl
          : String(schoolObj.websiteConfig?.loadingScreenRepeatVideoUrl || "").trim();
      const nextCfg = {
        ...(schoolObj.websiteConfig || {}),
        loadingScreenVideoUrl: nextFirstUrl,
        loadingScreenRepeatVideoUrl: nextRepeatUrl,
        loadingScreenVideoEnabled: true,
        updatedAt: new Date().toISOString(),
      };
      await updateSchool(schoolObj.id, { websiteConfig: nextCfg });
      setSelectedSchool(prev => prev ? { ...prev, websiteConfig: nextCfg } : null);
      setSchools(prev => prev.map(sc => sc.id === schoolObj.id ? { ...sc, websiteConfig: nextCfg } : sc));
      persistActiveSchoolBrand({
        id: schoolObj.id,
        loadingVideoUrl: nextFirstUrl,
        loadingRepeatVideoUrl: nextRepeatUrl,
      });
      syncNativeBootBrandingPayload({
        schoolId: schoolObj.id,
        schoolName: schoolObj.name,
        schoolLogoUrl: schoolObj.logoUrl,
        developerName: schoolObj.apkDeveloperName,
        loadingVideoEnabled: true,
        firstVideoUrl: nextFirstUrl,
        repeatVideoUrl: nextRepeatUrl,
      });
      toast.success(
        slot === "repeat"
          ? "2nd / Repeat Video upload aur offline cache mein save ho gaya!"
          : "1st Install Video upload aur offline cache mein save ho gaya!"
      );
    } catch (e: any) {
      toast.error(e?.message || "Video upload nahi ho paya.");
    } finally {
      setManageVideoUploading(null);
    }
  };

  const handleRemoveSchoolLoadingVideo = async (
    schoolObj: School,
    slot: "first" | "repeat" = "first"
  ) => {
    const removedUrl =
      slot === "repeat"
        ? schoolObj.websiteConfig?.loadingScreenRepeatVideoUrl
        : schoolObj.websiteConfig?.loadingScreenVideoUrl;
    await clearCachedLoadingVideo(schoolObj.id, removedUrl || undefined);
    const nextFirstUrl =
      slot === "first" ? "" : String(schoolObj.websiteConfig?.loadingScreenVideoUrl || "").trim();
    const nextRepeatUrl =
      slot === "repeat" ? "" : String(schoolObj.websiteConfig?.loadingScreenRepeatVideoUrl || "").trim();
    const stillHasAny = Boolean(nextFirstUrl || nextRepeatUrl);
    const nextEnabled = stillHasAny
      ? schoolObj.websiteConfig?.loadingScreenVideoEnabled !== false
      : false;
    const nextCfg = {
      ...(schoolObj.websiteConfig || {}),
      loadingScreenVideoUrl: nextFirstUrl,
      loadingScreenRepeatVideoUrl: nextRepeatUrl,
      loadingScreenVideoEnabled: nextEnabled,
      updatedAt: new Date().toISOString(),
    };
    await updateSchool(schoolObj.id, { websiteConfig: nextCfg });
    setSelectedSchool(prev => prev ? { ...prev, websiteConfig: nextCfg } : null);
    setSchools(prev => prev.map(sc => sc.id === schoolObj.id ? { ...sc, websiteConfig: nextCfg } : sc));
    persistActiveSchoolBrand({
      id: schoolObj.id,
      loadingVideoUrl: nextEnabled ? nextFirstUrl : "",
      loadingRepeatVideoUrl: nextEnabled ? nextRepeatUrl : "",
    });
    syncNativeBootBrandingPayload({
      schoolId: schoolObj.id,
      schoolName: schoolObj.name,
      schoolLogoUrl: schoolObj.logoUrl,
      developerName: schoolObj.apkDeveloperName,
      loadingVideoEnabled: nextEnabled,
      firstVideoUrl: nextEnabled ? nextFirstUrl : "",
      repeatVideoUrl: nextEnabled ? nextRepeatUrl : "",
    });
    toast.success(
      slot === "repeat" ? "2nd / Repeat Video hata diya gaya." : "1st Install Video hata diya gaya."
    );
  };

  const saveLockCode = async () => {
    if (!selectedSchool) return;
    setSavingLockCode(true);
    await setSchoolLockCode(selectedSchool.id, lockCodeInput.trim(), lockCodeActive);
    setSelectedSchool({ ...selectedSchool, lockCode: lockCodeInput.trim(), lockCodeActive });
    setSavingLockCode(false);
  };

  const handleAssignAdmin = async () => {
    if (!selectedSchool || !assignEmail.trim()) return;
    const cleanEmail = assignEmail.trim().toLowerCase();
    setAssigningAdmin(true);
    setAssignResult(null);

    // Strict 1 Email / ID = 1 School Rule Check
    const check = await checkEmailSchoolAllotment(cleanEmail, selectedSchool.id);
    if (check.isAllotted) {
      setAssignResult({
        ok: false,
        msg: `❌ Yeh Email (${cleanEmail}) pehle se "${check.schoolName}" school ko allot hai! Ek email/ID par sirf 1 hi school allot ho sakta hai.`
      });
      setAssigningAdmin(false);
      return;
    }

    try {
      const profile = await assignSchoolAdminByEmail(selectedSchool.id, cleanEmail);
      setAssignResult({ ok: true, msg: `✅ ${profile.name} (${profile.email}) ab is school ka admin hai!` });
      setSelectedSchool(prev => prev ? ({ ...prev, adminEmail: cleanEmail }) : null);
      setSchools(prev => prev.map(s => s.id === selectedSchool.id ? { ...s, adminEmail: cleanEmail } : s));
      setAssignEmail('');
    } catch (e: any) {
      setAssignResult({ ok: false, msg: `❌ ${e.message || 'Error aaya, dobara try karo.'}` });
    }
    setAssigningAdmin(false);
  };

  const handleUpdateSchoolEmail = async () => {
    if (!selectedSchool) return;
    const cleanEmail = editSchoolEmailInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setSchoolEmailFeedback({ ok: false, msg: "Kripya valid email address enter karein." });
      return;
    }
    if (!editContactEmailAlso && !editAdminEmailAlso) {
      setSchoolEmailFeedback({ ok: false, msg: "Kam se kam ek email option (Contact ya Admin Login) select karein." });
      return;
    }
    setUpdatingSchoolEmail(true);
    setSchoolEmailFeedback(null);
    try {
      const updated = await updateSchoolEmail({
        schoolId: selectedSchool.id,
        newEmail: cleanEmail,
        updateContactEmail: editContactEmailAlso,
        updateAdminLoginEmail: editAdminEmailAlso,
      });
      const nextPatch: Partial<School> & Record<string, any> = {
        ...(updated.email !== undefined ? { email: updated.email } : {}),
        ...(updated.adminEmail !== undefined ? { adminEmail: updated.adminEmail } : {}),
        ...(updated.adminUid !== undefined ? { adminUid: updated.adminUid } : {}),
      };
      setSelectedSchool(prev => (prev && prev.id === selectedSchool.id ? { ...prev, ...nextPatch } : prev));
      setSchools(prev => prev.map(sc => (sc.id === selectedSchool.id ? { ...sc, ...nextPatch } : sc)));
      setEditingSchoolEmail(false);
      setSchoolEmailFeedback({
        ok: true,
        msg: `✅ School email update ho gaya: ${cleanEmail}`,
      });
      toast.success(`School email updated to ${cleanEmail}`);
    } catch (e: any) {
      setSchoolEmailFeedback({
        ok: false,
        msg: `❌ ${e?.message || "Email update karne me error aaya."}`,
      });
    } finally {
      setUpdatingSchoolEmail(false);
    }
  };

  const updateSubscription = async (school: School, newSub: SchoolSubscription) => {
    const isElite = Boolean(newSub.isElite || newSub.customCurriculumEnabled);
    const updated = {
      ...newSub,
      isElite,
      customCurriculumEnabled: isElite,
      monthlyAmount: calcAmount(newSub)
    };
    await updateSchool(school.id, {
      subscription: updated,
      isElite,
      customCurriculumEnabled: isElite,
    });
    setSelectedSchool({
      ...school,
      subscription: updated,
      isElite,
      customCurriculumEnabled: isElite,
    });
  };

  const handleToggleLock = async () => {
    if (!selectedSchool) return;
    const newLocked = !selectedSchool.locked;
    await lockSchool(selectedSchool.id, newLocked);
    setSelectedSchool({ ...selectedSchool, locked: newLocked });
  };

  const handleDelete = async () => {
    if (!selectedSchool) return;
    const targetId = selectedSchool.id;
    setDeleting(true);
    await deleteSchool(targetId);
    setSchools(prev => prev.filter(s => s.id !== targetId));
    setDeleting(false);
    setDeleteConfirm(false);
    setView("dashboard");
    setSelectedSchool(null);
  };

  // ── DIRECT SCHOOL ADMIN ACCESS ──
  if (directManageSchool) {
    return (
      <LazyPanelBoundary title="School Admin Panel">
        <SchoolAdminPanel
          schoolId={directManageSchool.id}
          adminUid={adminUid}
          isSuperAdmin={true}
          onBack={() => setDirectManageSchool(null)}
          onLeaveSchool={() => setDirectManageSchool(null)}
        />
      </LazyPanelBoundary>
    );
  }

  // ── NEW SCHOOL FORM ──────────────────────────────────────────────────────
  if (view === "new") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
        <div className="bg-white dark:bg-slate-800 border-b dark:border-slate-700 px-4 py-3 flex items-center gap-3">
          <button onClick={() => setView("dashboard")} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"><X className="w-5 h-5" /></button>
          <h2 className="flex-1 font-bold text-slate-800 dark:text-white">
            {form.instituteType === "coaching" ? "Add New Coaching Center" : "Add New School"}
          </h2>
          <button
            onClick={createSchool}
            disabled={saving || !form.name.trim()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50 cursor-pointer flex items-center gap-1.5 transition-all shadow-sm whitespace-nowrap shrink-0"
          >
            {saving ? "Creating..." : "Create"}
          </button>
        </div>
        <div className="p-4 space-y-4 max-w-lg mx-auto">
          {createError && (
            <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded-xl px-4 py-3 text-sm text-red-700 dark:text-red-300 font-medium">
              ❌ {createError}
            </div>
          )}
          {/* Institute Type Selector */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-700 dark:text-slate-200 text-sm">Institute Mode</h3>
              <span className="text-[11px] font-semibold text-slate-400">ERP layout &amp; terminology selector</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setForm(prev => ({ ...prev, instituteType: "school" }))}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  form.instituteType === "school"
                    ? "bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-700 dark:text-blue-200 shadow-sm"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/40"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs">
                  <SchoolIcon className="w-4 h-4 shrink-0" />
                  <span>School ERP (K-12)</span>
                </div>
                <p className="text-[11px] opacity-80 mt-1">Classes, Sections, TC, Bus GPS, Timetable &amp; Marks</p>
              </button>
              <button
                type="button"
                onClick={() => setForm(prev => ({ ...prev, instituteType: "coaching" }))}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  form.instituteType === "coaching"
                    ? "bg-violet-50 dark:bg-violet-950/40 border-violet-500 text-violet-700 dark:text-violet-200 shadow-sm"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/40"
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs">
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <span>Coaching Center</span>
                </div>
                <p className="text-[11px] opacity-80 mt-1">Batches, Test Series (+4/-1), Rank Engine &amp; Demo CRM</p>
              </button>
            </div>
          </div>
          {/* School / Institute Details */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200">
              {form.instituteType === "coaching" ? "Coaching Center Details" : "School Details"}
            </h3>
            {([
              ["name",       form.instituteType === "coaching" ? "Coaching / Institute Name *" : "School Name *", "text"],
              ["code",       "Registration / Center Code (Optional)", "text"],
              ["email",      form.instituteType === "coaching" ? "Institute Email (optional)" : "School Email (optional)", "email"],
              ["adminEmail", "Admin / Director Email (optional)", "email"],
              ["phone",      "Phone Number",                     "tel"],
              ["address",    "Address",                          "text"],
            ] as const).map(([k, lbl, t]) => (
              <div key={k}>
                <label className="text-xs text-slate-500 mb-1 block">{lbl}</label>
                <input
                  type={t}
                  value={(form as any)[k]}
                  onChange={e => setForm(prev => ({ ...prev, [k]: e.target.value }))}
                  className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-transparent text-slate-800 dark:text-white text-sm"
                />
              </div>
            ))}

            {/* White-label Domain + Android Package ID + Auto APK */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-700 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                <Globe className="w-3.5 h-3.5" />
                <span>White-Label Domain & Auto Native Android APK</span>
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1 block">
                  Custom Domain (e.g. lifemakerplus.vercel.app or school.yourdomain.com)
                </label>
                <input
                  type="text"
                  placeholder="lifemakerplus.vercel.app"
                  value={form.customDomain}
                  onChange={e => setForm(prev => ({ ...prev, customDomain: e.target.value }))}
                  className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-transparent text-slate-800 dark:text-white text-sm font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Is domain par open karne par sirf yahi school khulega — doosre schools ki list completely hidden rahegi.
                </p>
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1 block">
                  Android Package ID (Optional — auto-generated if empty)
                </label>
                <input
                  type="text"
                  placeholder={buildAndroidPackageId({ schoolCode: form.code, schoolName: form.name || "school" })}
                  value={form.androidPackageId}
                  onChange={e => setForm(prev => ({ ...prev, androidPackageId: e.target.value }))}
                  className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-transparent text-slate-800 dark:text-white text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1 block">
                  Custom APK Developer Credit (DEVELOPED BY ... · Optional, Super Admin Override)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="Default: NADIM ANWAR"
                  value={form.apkDeveloperName}
                  onChange={e => setForm(prev => ({ ...prev, apkDeveloperName: e.target.value }))}
                  className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-transparent text-slate-800 dark:text-white text-sm"
                />
              </div>
              {/* School App Logo Picker right at APK creation */}
              {(() => {
                const rawPreview = cleanLogoUrl(newSchoolLogoUrl);
                const resolvedPreview =
                  rawPreview && !isAppLogo(rawPreview) ? resolveTelegramUrl(rawPreview) : "";
                return (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 flex items-center justify-center overflow-hidden shrink-0">
                      {resolvedPreview ? (
                        <img
                          src={resolvedPreview}
                          alt="New School APK Logo"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <ImageIcon className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          School App Logo (.APK Icon)
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label
                            className={`px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                              uploadingNewLogo ? "opacity-70 pointer-events-none" : ""
                            }`}
                          >
                            {uploadingNewLogo ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Camera className="w-3 h-3" />
                            )}
                            <span>
                              {uploadingNewLogo
                                ? "Uploading..."
                                : resolvedPreview
                                ? "Change Logo"
                                : "Add Logo"}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={uploadingNewLogo}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                void handleUploadNewSchoolLogo(f);
                              }}
                            />
                          </label>
                          {resolvedPreview && (
                            <button
                              type="button"
                              onClick={() => {
                                setNewSchoolLogoUrl("");
                                setNewSchoolLogoDataUrl("");
                              }}
                              className="px-2 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="url"
                        placeholder="Optional: Ya direct Logo Image URL paste karein (https://...)"
                        value={newSchoolLogoUrl}
                        onChange={(e) => {
                          setNewSchoolLogoUrl(e.target.value);
                          setNewSchoolLogoDataUrl("");
                        }}
                        className="w-full px-2.5 py-1.5 border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-white text-[11px]"
                      />
                    </div>
                  </div>
                );
              })()}

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoBuildApk}
                  onChange={e => setForm(prev => ({ ...prev, autoBuildApk: e.target.checked }))}
                  className="w-4 h-4 mt-0.5 accent-emerald-600"
                />
                <div className="text-xs">
                  <span className="font-bold text-emerald-800 dark:text-emerald-200 block">
                    Auto-Build Native Android APK (.APK) immediately
                  </span>
                  <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                    School bante hi uske domain aur branding ke sath APK build automatically trigger ho jayega.
                  </span>
                </div>
              </label>
            </div>
          </div>

          <SubEditor
            value={sub}
            onChange={s => setSub({ ...s, monthlyAmount: calcAmount(s) })}
          />

          <button
            onClick={createSchool}
            disabled={saving || !form.name.trim()}
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white rounded-xl text-base font-bold shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 transition-all"
          >
            {saving
              ? "Institute Create Ho Raha Hai..."
              : form.instituteType === "coaching"
              ? "🎓 Create & Save Coaching Center"
              : "🏫 Create & Save School Now"}
          </button>
        </div>
      </div>
    );
  }

  // ── MANAGE SCHOOL ────────────────────────────────────────────────────────
  if (view === "manage" && selectedSchool) {
    const s = selectedSchool;
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
        <div className="bg-white dark:bg-slate-800 border-b dark:border-slate-700 px-4 py-3 flex items-center gap-2">
          <button onClick={() => { setView("dashboard"); setDeleteConfirm(false); }} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"><X className="w-5 h-5" /></button>
          <h2 className="flex-1 font-bold text-slate-800 dark:text-white truncate">{s.name}</h2>
          {s.locked && (
            <span className="text-xs bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 px-2 py-0.5 rounded-full font-bold flex items-center gap-0.5">
              <Lock className="w-3 h-3" /> Locked
            </span>
          )}
          <button
            onClick={() => toggleSchoolStatus(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 ${s.active ? "bg-red-100 text-red-700 dark:bg-red-900/40" : "bg-green-100 text-green-700 dark:bg-green-900/40"}`}
          >
            {s.active ? <><Pause className="w-3.5 h-3.5" /> Suspend</> : <><Play className="w-3.5 h-3.5" /> Activate</>}
          </button>
        </div>
        <div className="p-4 space-y-4 max-w-lg mx-auto">
          {/* School Info */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="font-semibold text-slate-700 dark:text-slate-200">School Info</h3>
              <button
                type="button"
                onClick={() => {
                  setEditingSchoolEmail(v => !v);
                  setEditSchoolEmailInput(s.adminEmail || s.email || "");
                  setSchoolEmailFeedback(null);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60 inline-flex items-center gap-1 cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                {editingSchoolEmail ? "Close" : "Edit Email"}
              </button>
            </div>
            <div className="space-y-2 text-sm">
              {[["Email", s.email], ["Admin Email", s.adminEmail], ["Code", s.code]].map(([lbl, val]) => (
                <div key={lbl} className="flex justify-between gap-2">
                  <span className="text-slate-400 shrink-0">{lbl}</span>
                  <span className="text-slate-700 dark:text-slate-200 font-mono text-xs truncate">{val}</span>
                </div>
              ))}
              {editingSchoolEmail && (
                <div className="mt-3 p-3 rounded-xl bg-indigo-50/70 dark:bg-slate-900/70 border border-indigo-200/80 dark:border-indigo-800/60 space-y-2.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block mb-1">
                      Naya School Email Address
                    </label>
                    <input
                      type="email"
                      value={editSchoolEmailInput}
                      onChange={e => {
                        setEditSchoolEmailInput(e.target.value);
                        setSchoolEmailFeedback(null);
                      }}
                      placeholder="lmpsaffour.official@gmail.com"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editContactEmailAlso}
                        onChange={e => setEditContactEmailAlso(e.target.checked)}
                        className="w-3.5 h-3.5 accent-indigo-600"
                      />
                      <span>School Contact Email update karein</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editAdminEmailAlso}
                        onChange={e => setEditAdminEmailAlso(e.target.checked)}
                        className="w-3.5 h-3.5 accent-indigo-600"
                      />
                      <span>Admin Login Email update karein (1 Email = 1 School)</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Purana email ({s.adminEmail || s.email || "old"}) hat jayega aur naya email school profile + admin login dono par lag jayega.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUpdateSchoolEmail}
                      disabled={updatingSchoolEmail || !editSchoolEmailInput.trim()}
                      className="flex-1 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {updatingSchoolEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      {updatingSchoolEmail ? "Updating..." : "Save Email"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSchoolEmail(false);
                        setEditSchoolEmailInput(s.adminEmail || s.email || "");
                        setSchoolEmailFeedback(null);
                      }}
                      disabled={updatingSchoolEmail}
                      className="py-2 px-3 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
              {schoolEmailFeedback && (
                <div
                  className={`text-xs px-3 py-2 rounded-lg font-medium ${
                    schoolEmailFeedback.ok
                      ? "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                      : "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                  }`}
                >
                  {schoolEmailFeedback.msg}
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Status</span>
                <span className={`font-medium ${s.active ? "text-green-500" : "text-red-400"}`}>{s.subscription.status}</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-700/60">
                <span className="text-slate-400">Institute Type</span>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-md text-xs font-bold inline-flex items-center gap-1 ${
                    isCoachingInstitute(s)
                      ? "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                      : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                  }`}>
                    {isCoachingInstitute(s) ? <><GraduationCap className="w-3 h-3" /> Coaching Center</> : <><SchoolIcon className="w-3 h-3" /> School ERP</>}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextType: InstituteType = isCoachingInstitute(s) ? "school" : "coaching";
                      const patch: Partial<School> = {
                        instituteType: nextType,
                        ...(nextType === "coaching" && !s.coachingConfig ? { coachingConfig: getDefaultCoachingConfig() } : {}),
                      };
                      await updateSchool(s.id, patch);
                      setSelectedSchool({ ...s, ...patch });
                      setSchools(prev => prev.map(item => item.id === s.id ? { ...item, ...patch } : item));
                      toast.success(`Switched to ${nextType === "coaching" ? "Coaching Center" : "School ERP"} mode`);
                    }}
                    className="px-2 py-1 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Switch to {isCoachingInstitute(s) ? "School" : "Coaching"}
                  </button>
                </div>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-700/60">
                <span className="text-slate-400">Edition</span>
                {isSchoolEliteCurriculum(s) ? (
                  <span className="font-black text-amber-600 dark:text-amber-400 flex items-center gap-1 text-xs bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                    <Crown size={12} className="text-amber-500" /> 👑 Elite Plan (Class 1-12 Notes Active)
                  </span>
                ) : (
                  <span className="text-slate-600 dark:text-slate-300 font-semibold text-xs">
                    Standard Plan (Core ERP)
                  </span>
                )}
              </div>
            </div>
          </div>

          <PlanAssigner
            school={s}
            onAssigned={newSub => setSelectedSchool({ ...s, subscription: newSub })}
          />

          {/* ── WHITE-LABEL DOMAIN, PER-SCHOOL GMAIL OTP & AUTO NATIVE APK ── */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-4 border border-indigo-100 dark:border-indigo-900/50">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-500" />
              <h3 className="font-semibold text-slate-700 dark:text-slate-200">White-Label Domain, Gmail OTP &amp; Native APK</h3>
            </div>

            {/* 1. Custom Domain + Android Package ID */}
            <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                <span>1. Dedicated School Domain (Hides All Other Schools)</span>
                {s.customDomain && (
                  <a
                    href={`https://${s.customDomain}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 hover:underline"
                  >
                    <span>Visit</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <div>
                <label className="text-[11px] text-slate-500 mb-1 block">Custom Domain Hostname</label>
                <input
                  type="text"
                  placeholder="lifemakerplus.vercel.app"
                  value={manageDomain}
                  onChange={e => setManageDomain(e.target.value)}
                  className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-950 text-slate-800 dark:text-white text-xs font-mono"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] text-slate-500 block">Android Application ID (Package Name)</label>
                  {managePackageId.trim() && managePackageId.trim() !== "app.lifemaker.school" && (
                    <button
                      type="button"
                      onClick={() => setManagePackageId("app.lifemaker.school")}
                      className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Use FCM-Verified ID (app.lifemaker.school)
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="app.lifemaker.school"
                  value={managePackageId}
                  onChange={e => setManagePackageId(e.target.value)}
                  className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-950 text-slate-800 dark:text-white text-xs font-mono"
                />
                {managePackageId.trim() && managePackageId.trim() !== "app.lifemaker.school" && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                    Note: Native Firebase FCM push ke liye yeh package name Firebase google-services.json mein hona chahiye (default: app.lifemaker.school).
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleSaveSchoolDomain}
                disabled={savingDomain}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold disabled:opacity-60 flex items-center justify-center gap-1.5"
              >
                {savingDomain ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>{savingDomain ? "Saving Domain..." : "Save Domain & Package ID"}</span>
              </button>
            </div>

            {/* 2. Per-School Gmail OTP */}
            <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Mail className="w-3.5 h-3.5 text-rose-500" />
                  <span>2. School&apos;s Own Gmail OTP (No .env Edit Needed)</span>
                </div>
                {smtpLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                ) : (
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${smtpHasPassword ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"}`}>
                    {smtpHasPassword ? "Configured" : "Not Set"}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Is school ke domain se bheje jane wale OTP/Verification emails isi Gmail App Password se jayenge.
              </p>
              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 mb-1 block">School Gmail ID</label>
                  <input
                    type="email"
                    placeholder="schoolotp@gmail.com"
                    value={smtpEmail}
                    onChange={e => setSmtpEmail(e.target.value)}
                    className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-950 text-slate-800 dark:text-white text-xs"
                  />
                </div>
                <div className="relative">
                  <label className="text-[11px] text-slate-500 mb-1 block">
                    16-Digit Google App Password {smtpHasPassword ? "(leave blank to keep saved)" : ""}
                  </label>
                  <input
                    type={showSmtpPass ? "text" : "password"}
                    placeholder={smtpHasPassword ? "••••••••••••••••" : "xxxx xxxx xxxx xxxx"}
                    value={smtpAppPassword}
                    onChange={e => setSmtpAppPassword(e.target.value)}
                    className="w-full px-3 py-2 pr-9 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-950 text-slate-800 dark:text-white text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSmtpPass(v => !v)}
                    className="absolute right-2.5 top-7 text-slate-400 hover:text-slate-600"
                  >
                    {showSmtpPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 mb-1 block">Sender Display Name</label>
                  <input
                    type="text"
                    placeholder={s.name}
                    value={smtpFromName}
                    onChange={e => setSmtpFromName(e.target.value)}
                    className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-950 text-slate-800 dark:text-white text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedSmtp(v => !v)}
                  className="text-left text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {showAdvancedSmtp ? "▾ Hide Custom Domain / Brevo SMTP Settings" : "▸ Optional: Custom Domain / Brevo SMTP (Best for 100% Inbox Delivery)"}
                </button>
                {showAdvancedSmtp && (
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <label className="text-[10px] text-slate-500 mb-0.5 block">SMTP Host</label>
                        <input
                          type="text"
                          placeholder="smtp-relay.brevo.com"
                          value={smtpHost}
                          onChange={e => setSmtpHost(e.target.value)}
                          className="w-full px-2.5 py-1.5 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 mb-0.5 block">Port</label>
                        <select
                          value={smtpPort}
                          onChange={e => setSmtpPort(e.target.value)}
                          className="w-full px-2 py-1.5 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-white text-xs font-mono"
                        >
                          <option value="465">465 (SSL)</option>
                          <option value="587">587 (TLS)</option>
                          <option value="2525">2525</option>
                        </select>
                      </div>
                    </div>
                    {smtpHost.trim() !== "" && smtpHost.trim().toLowerCase() !== "smtp.gmail.com" && (
                      <div>
                        <label className="text-[10px] text-slate-500 mb-0.5 block">Verified Sender From Email (e.g. otp@yourschool.in)</label>
                        <input
                          type="email"
                          placeholder="otp@yourschool.in"
                          value={smtpFromEmail}
                          onChange={e => setSmtpFromEmail(e.target.value)}
                          className="w-full px-2.5 py-1.5 border dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-white text-xs"
                        />
                      </div>
                    )}
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Gmail SMTP ke liye host <code>smtp.gmail.com</code> (Port 465) rehne dein. Custom domain (SPF/DKIM verified) ke liye Brevo/Zoho/Resend SMTP use karein.
                    </p>
                  </div>
                )}
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={smtpEnabled}
                    onChange={e => setSmtpEnabled(e.target.checked)}
                    className="w-3.5 h-3.5 accent-rose-600"
                  />
                  <span>Enable this school&apos;s OTP email sender</span>
                </label>
              </div>
              {smtpFeedback && (
                <div className={`text-[11px] px-2.5 py-2 rounded-lg font-medium ${smtpFeedback.ok ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"}`}>
                  {smtpFeedback.msg}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleTestSchoolSmtp}
                  disabled={smtpTesting || smtpSaving}
                  className="flex-1 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded-lg text-xs font-bold disabled:opacity-60 flex items-center justify-center gap-1"
                >
                  {smtpTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                  <span>Test Gmail</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveSchoolSmtp}
                  disabled={smtpSaving || smtpTesting || !smtpEmail.trim()}
                  className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold disabled:opacity-60 flex items-center justify-center gap-1"
                >
                  {smtpSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                  <span>Save Gmail OTP</span>
                </button>
              </div>
            </div>

            {/* 3. Automated Native Android APK Builder */}
            <div className="space-y-2.5 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                  <span>3. Automated Native Android APK</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowGhConfigForm(v => !v)}
                    className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-white/80 dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer"
                  >
                    {showGhConfigForm ? "Hide GitHub Setup" : apkBuilderConfigured ? `GitHub: ${ghRepoInput || "Connected"}` : "Setup GitHub"}
                  </button>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                    s.apkBuildStatus === "ready"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                      : s.apkBuildStatus === "building" || s.apkBuildStatus === "queued"
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300"
                      : s.apkBuildStatus === "failed"
                      ? "bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300"
                      : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  }`}>
                    {s.apkBuildStatus || (s.websiteConfig?.customApkUrl || s.erpAppUrl ? "ready" : "idle")}
                  </span>
                </div>
              </div>

              {(apkBuilderConfigured === false || showGhConfigForm) && (
                <div className="p-2.5 rounded-lg bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 space-y-2">
                  <div className="text-[11px] font-bold flex items-center justify-between gap-2">
                    <span>
                      GitHub Cloud APK Builder {apkBuilderConfigured ? "(Connected)" : "(No .env Edit Needed)"}
                    </span>
                    {apkBuilderMissing && !apkBuilderConfigured && (
                      <span className="text-[10px] font-normal text-amber-700 dark:text-amber-300">
                        {!apkBuilderMissing.hasToken && "Token missing"}
                        {!apkBuilderMissing.hasToken && !apkBuilderMissing.hasRepo && " • "}
                        {!apkBuilderMissing.hasRepo && "Repo missing"}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-0.5">
                        GitHub Repo (username/repo ya URL)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. nadim/school-plus"
                        value={ghRepoInput}
                        onChange={e => setGhRepoInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-white text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-0.5">
                        Branch (blank = auto-detect)
                      </label>
                      <input
                        type="text"
                        placeholder="main"
                        value={ghBranchInput}
                        onChange={e => setGhBranchInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-white text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block mb-0.5">
                      GitHub Token (Classic PAT with <code className="font-mono">workflow</code> tick)
                    </label>
                    <div className="relative flex gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showGhToken ? "text" : "password"}
                          placeholder={ghMaskedToken ? `Saved (${ghMaskedToken}) — naya daalna ho toh likhein` : "ghp_xxxxxxxxxxxxxxxxxxxx"}
                          value={ghTokenInput}
                          onChange={e => setGhTokenInput(e.target.value)}
                          className="w-full px-2.5 py-1.5 pr-8 border dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-800 dark:text-white text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowGhToken(v => !v)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showGhToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveGithubBuilderConfig}
                        disabled={savingGhConfig || syncingWorkflowGh}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold disabled:opacity-60 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {savingGhConfig ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                        <span>{savingGhConfig ? "Verifying..." : "Save & Verify"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePushWorkflowToGithub(false)}
                        disabled={syncingWorkflowGh || savingGhConfig}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold disabled:opacity-60 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        title=".github/workflows/build-android-apk.yml ko seedha GitHub repo par push karein"
                      >
                        {syncingWorkflowGh ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                        <span>{syncingWorkflowGh ? "Pushing..." : "Push Workflow"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {(s.websiteConfig?.customApkUrl || s.erpAppUrl) && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-950 border border-emerald-200 dark:border-emerald-800">
                  <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                    {s.websiteConfig?.customApkUrl || s.erpAppUrl}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const apkLink = s.websiteConfig?.customApkUrl || s.erpAppUrl || "";
                        if (!apkLink) return;
                        void navigator.clipboard?.writeText(apkLink);
                        toast.success("GitHub APK Link copied!");
                      }}
                      className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Copy APK Link"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                    <a
                      href={s.websiteConfig?.customApkUrl || s.erpAppUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>APK</span>
                    </a>
                  </div>
                </div>
              )}

              {(s.apkBuildRunUrl || ghRepoInput) && (
                <div className="flex flex-wrap items-center gap-3">
                  {s.apkBuildRunUrl && (
                    <a
                      href={s.apkBuildRunUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 hover:underline"
                    >
                      <span>View GitHub Actions Build Run</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {ghRepoInput && (
                    <a
                      href={`https://github.com/${ghRepoInput.replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "")}/releases`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 font-semibold hover:underline"
                    >
                      <span>Open GitHub Releases (Direct .apk Links)</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-emerald-200/80 dark:border-emerald-800/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    APK Developer Credit (DEVELOPED BY ...)
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                    {s.subscription?.tier === "whitelabel_5000" ? "ULTRA Unlocked" : "Super Admin Override"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Default: NADIM ANWAR"
                    value={manageApkDeveloperName}
                    onChange={e => setManageApkDeveloperName(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 border dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSaveSchoolApkDeveloperName}
                    disabled={savingApkDevName}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold disabled:opacity-60 shrink-0"
                  >
                    {savingApkDevName ? "Saving..." : "Save Dev Name"}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Lite/Elite users ke liye locked rehta hai — Super Admin kisi bhi school ke APK mein developer ka naam change kar sakta hai.
                </p>
              </div>

              {/* School App Logo Picker for APK Launcher Icon */}
              {(() => {
                const rawManagePreview = cleanLogoUrl(manageLogoUrl);
                const resolvedManagePreview =
                  rawManagePreview && !isAppLogo(rawManagePreview)
                    ? resolveTelegramUrl(rawManagePreview)
                    : "";
                const urlChanged =
                  manageLogoUrl.trim() !== String(s.logoUrl || "").trim();
                return (
                  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-emerald-200/80 dark:border-emerald-800/70 space-y-2">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                        {resolvedManagePreview ? (
                          <img
                            src={resolvedManagePreview}
                            alt={`${s.name} App Icon`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                          School App Logo (.APK Launcher Icon)
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          Jo logo yahan lagayenge, rebuild karne par wahi phone app ka icon banega.
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label
                          className={`px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                            uploadingManageLogo ? "opacity-70 pointer-events-none" : ""
                          }`}
                        >
                          {uploadingManageLogo ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Camera className="w-3 h-3" />
                          )}
                          <span>
                            {uploadingManageLogo
                              ? "Saving..."
                              : resolvedManagePreview
                              ? "Change Logo"
                              : "Add Logo"}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={uploadingManageLogo}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              void handleUploadManageSchoolLogo(s, f);
                            }}
                          />
                        </label>
                        {resolvedManagePreview && (
                          <button
                            type="button"
                            disabled={uploadingManageLogo}
                            onClick={() => void handleSaveManageSchoolLogoUrl(s, "")}
                            className="px-2 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                            title="Remove Logo"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={manageLogoUrl}
                        onChange={(e) => {
                          setManageLogoUrl(e.target.value);
                          setManageLogoDataUrl("");
                        }}
                        placeholder="Ya School Logo Image URL paste karein (https://...)"
                        className="flex-1 px-2.5 py-1.5 border dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white text-[11px]"
                      />
                      {urlChanged && (
                        <button
                          type="button"
                          disabled={uploadingManageLogo}
                          onClick={() => void handleSaveManageSchoolLogoUrl(s)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold disabled:opacity-60 shrink-0 cursor-pointer"
                        >
                          Save URL
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {apkBuildFeedback && (
                <div className={`text-[11px] px-2.5 py-2 rounded-lg font-medium ${apkBuildFeedback.ok ? "bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"}`}>
                  {apkBuildFeedback.msg}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleTriggerSchoolApkBuild(s)}
                  disabled={apkBuilding || apkSyncing}
                  className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold disabled:opacity-60 flex items-center justify-center gap-1.5"
                >
                  {apkBuilding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Smartphone className="w-3.5 h-3.5" />}
                  <span>{apkBuilding ? "Starting Build..." : "Build / Rebuild Native APK"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSyncSchoolApkStatus(s)}
                  disabled={apkSyncing || apkBuilding}
                  className="px-3 py-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-bold disabled:opacity-60 flex items-center justify-center gap-1"
                  title="Sync APK Build Status"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${apkSyncing ? "animate-spin" : ""}`} />
                  <span>Sync</span>
                </button>
              </div>
            </div>

            {/* 4. Loading Screen Videos — 1st Time Install + 2nd Repeat Open */}
            <div className="space-y-3 p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                <Video className="w-3.5 h-3.5 text-indigo-600" />
                <span>4. Loading Screen Videos (1st Install + 2nd Repeat)</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                <strong>1st Video:</strong> App install / data clear ke baad pehli baar chalega.{" "}
                <strong>2nd Video:</strong> 2nd open se hamesha &amp; app se back jaakar wapis aane par chalega (jab tak data clear na ho).
              </p>

              {/* Slot 1: 1st Install Video */}
              <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-indigo-200/80 dark:border-indigo-800/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                      1st Time Video (Install / Data Clear)
                    </div>
                  </div>
                  <label className={`px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${manageVideoUploading ? "opacity-65 pointer-events-none" : ""}`}>
                    {manageVideoUploading === "first" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>
                      {manageVideoUploading === "first"
                        ? `${manageVideoProgress}%`
                        : s.websiteConfig?.loadingScreenVideoUrl
                        ? "Change 1st Video"
                        : "Upload 1st Video"}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      className="hidden"
                      disabled={Boolean(manageVideoUploading)}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        void handleUploadSchoolLoadingVideo(s, f, "first");
                      }}
                    />
                  </label>
                </div>
                {s.websiteConfig?.loadingScreenVideoUrl && (
                  <div className="space-y-2">
                    <Suspense fallback={null}>
                      <LoadingVideoPreview
                        videoUrl={s.websiteConfig.loadingScreenVideoUrl}
                        schoolId={s.id}
                        className="w-full max-h-40 rounded-lg bg-black object-contain"
                      />
                    </Suspense>
                    <button
                      type="button"
                      onClick={() => void handleRemoveSchoolLoadingVideo(s, "first")}
                      className="px-2.5 py-1 rounded-md bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove 1st Video</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Slot 2: 2nd Repeat Video */}
              <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-800/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                      2nd Time / Repeat Video (2nd+ Open &amp; Back Return)
                    </div>
                  </div>
                  <label className={`px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${manageVideoUploading ? "opacity-65 pointer-events-none" : ""}`}>
                    {manageVideoUploading === "repeat" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>
                      {manageVideoUploading === "repeat"
                        ? `${manageVideoProgress}%`
                        : s.websiteConfig?.loadingScreenRepeatVideoUrl
                        ? "Change 2nd Video"
                        : "Upload 2nd Video"}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      className="hidden"
                      disabled={Boolean(manageVideoUploading)}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        void handleUploadSchoolLoadingVideo(s, f, "repeat");
                      }}
                    />
                  </label>
                </div>
                {s.websiteConfig?.loadingScreenRepeatVideoUrl && (
                  <div className="space-y-2">
                    <Suspense fallback={null}>
                      <LoadingVideoPreview
                        videoUrl={s.websiteConfig.loadingScreenRepeatVideoUrl}
                        schoolId={s.id}
                        className="w-full max-h-40 rounded-lg bg-black object-contain"
                      />
                    </Suspense>
                    <button
                      type="button"
                      onClick={() => void handleRemoveSchoolLoadingVideo(s, "repeat")}
                      className="px-2.5 py-1 rounded-md bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove 2nd Video</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <SubEditor
            value={s.subscription}
            onChange={newSub => updateSubscription(s, newSub)}
            label="Advanced: Manual Override"
          />

          {/* ── ASSIGN SCHOOL ADMIN ──────────────────────────────────── */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" />
              <h3 className="font-semibold text-slate-700 dark:text-slate-200">School Admin Assign Karo</h3>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800/60 px-3 py-1.5 rounded-lg">
              <Shield className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>Strict Rule: 1 Email / ID = Sirf 1 School Allot Hoga</span>
            </div>
            <p className="text-xs text-slate-400">
              Jis IIC user ko is school ka admin banana hai, uska email enter karo. Ek email par sirf 1 hi school allot ho sakta hai.
            </p>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Admin ka Email</label>
              <input
                type="email"
                placeholder="schooladmin@example.com"
                value={assignEmail}
                onChange={e => { setAssignEmail(e.target.value); setAssignResult(null); }}
                className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-transparent text-slate-800 dark:text-white text-sm"
              />
            </div>
            {assignResult && (
              <div className={`text-xs px-3 py-2 rounded-lg font-medium ${assignResult.ok ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-300' : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'}`}>
                {assignResult.msg}
              </div>
            )}
            <button
              onClick={handleAssignAdmin}
              disabled={assigningAdmin || !assignEmail.trim()}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {assigningAdmin ? 'Searching...' : '👤 School Admin Banao'}
            </button>
          </div>

          {/* Lock Code Management */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-500" />
              <h3 className="font-semibold text-slate-700 dark:text-slate-200">Lock Code</h3>
              <span className={`ml-auto text-xs px-2 py-0.5 rounded-full font-bold ${lockCodeActive ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-500'}`}>
                {lockCodeActive ? 'Active' : 'Inactive'}
              </span>
            </div>
            <p className="text-xs text-slate-400">Jab active hoga, students ko join karne ke liye yeh code enter karna padega.</p>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={lockCodeActive}
                onChange={e => setLockCodeActive(e.target.checked)}
                className="w-4 h-4 accent-amber-500"
              />
              <span className="text-sm text-slate-700 dark:text-slate-200 font-medium">Lock Code Enable Karo</span>
            </label>

            <div className="relative">
              <label className="text-xs text-slate-500 mb-1 block">Lock Code</label>
              <input
                type={showLockCode ? "text" : "password"}
                placeholder="School ka secret code"
                value={lockCodeInput}
                onChange={e => setLockCodeInput(e.target.value)}
                className="w-full px-3 py-2 border dark:border-slate-600 rounded-lg bg-transparent text-slate-800 dark:text-white text-sm pr-10"
              />
              <button
                type="button"
                onClick={() => setShowLockCode(!showLockCode)}
                className="absolute right-3 top-7 text-slate-400 hover:text-slate-600"
              >
                {showLockCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <button
              onClick={saveLockCode}
              disabled={savingLockCode}
              className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-bold disabled:opacity-60"
            >
              {savingLockCode ? 'Saving...' : 'Lock Code Save Karo'}
            </button>
          </div>

          {/* ── DANGER ZONE ────────────────────────────────────────── */}
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm space-y-3 border border-red-200 dark:border-red-900/50">
            <div className="flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-red-500" />
              <h3 className="font-semibold text-red-700 dark:text-red-400">Danger Zone</h3>
            </div>

            {/* Lock / Unlock school */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {s.locked ? '🔒 School Locked' : '🔓 School Unlocked'}
                </p>
                <p className="text-xs text-slate-400">
                  {s.locked
                    ? 'Students is school mein login nahi kar sakte.'
                    : 'Students is school mein freely login kar sakte hain.'}
                </p>
              </div>
              <button
                onClick={handleToggleLock}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${s.locked
                  ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-300'
                  : 'bg-orange-100 text-orange-700 hover:bg-orange-200 dark:bg-orange-900/30 dark:text-orange-300'}`}
              >
                {s.locked ? <><Unlock className="w-3.5 h-3.5" /> Unlock</> : <><Lock className="w-3.5 h-3.5" /> Lock</>}
              </button>
            </div>

            {/* Delete school */}
            <div className="pt-2 border-t dark:border-slate-700">
              {!deleteConfirm ? (
                <button
                  onClick={() => setDeleteConfirm(true)}
                  className="w-full py-2 bg-red-50 hover:bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400 rounded-lg text-sm font-bold flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" /> School Delete Karo
                </button>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-red-600 dark:text-red-400 font-medium text-center">
                    ⚠️ Yeh action permanent hai! School ka saara data delete ho jayega.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setDeleteConfirm(false)}
                      className="flex-1 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleDelete}
                      disabled={deleting}
                      className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-bold disabled:opacity-60"
                    >
                      {deleting ? 'Deleting...' : 'Haan, Delete Karo'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── DASHBOARD ────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-sky-50 dark:from-slate-900 dark:to-blue-900 px-4 py-5 border-b-2 border-indigo-700 dark:border-indigo-500/40">
        {onBack && (
          <button
            onClick={onBack}
            className="flex items-center gap-2 bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 px-3.5 py-2 rounded-xl text-xs font-black mb-3 shadow-lg shadow-amber-400/20 hover:brightness-110 active:scale-95 transition-all cursor-pointer ring-1 ring-amber-600/40 dark:ring-amber-300"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>← NSTA Master Admin Console Par Wapas Jayein</span>
          </button>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-indigo-700 dark:text-blue-300 text-xs font-black uppercase tracking-wider mb-1">Super Admin</p>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">IIC×NSTA Control Panel</h1>
            <p className="text-slate-700 dark:text-slate-400 text-sm font-medium mt-1">Manage all schools &amp; coaching centers in the ecosystem</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowQaChecklist(true)}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm active:scale-95 transition-all cursor-pointer tabular-nums whitespace-nowrap"
              title="Phase 3 Quality Testing Checklist (15-Point Verification)"
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>QA Checklist ({qaCompletedCount}/15)</span>
            </button>
            <LanguageToggleButton tone="auto" compact />
            <ScreenInfoGuideButton portal="super_admin" screenKey={dashTab || "super_admin"} tone="auto" />
            <button
              type="button"
              onClick={handlePerformLogout}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md shadow-rose-600/25 active:scale-95 transition-all cursor-pointer"
              title="Account Log Out karein"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-3 max-w-2xl mx-auto">
        {/* Revenue cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm col-span-2 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 mb-0.5">
                <IndianRupee className="w-4 h-4 text-green-500" />
                <span className="text-xs text-slate-500">Yearly Revenue</span>
              </div>
              <p className="text-3xl font-bold text-green-600">₹{monthlyRevenue.toLocaleString("en-IN")}</p>
              <p className="text-xs text-slate-400 mt-0.5">{activeSchools.length} active schools</p>
            </div>
            <div className="text-right">
              <div className="flex items-center gap-1 justify-end mb-1">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-xs text-amber-600 font-medium">Elite / ULTRA schools</span>
              </div>
              <p className="text-2xl font-bold text-amber-500">{comboSchools.length}</p>
              <p className="text-xs text-slate-400">₹{comboRevenue.toLocaleString("en-IN")}/yr</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Schools &amp; Coaching</p>
            <p className="text-2xl font-bold text-slate-800 dark:text-white">{schools.length}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {schools.filter(s => !isCoachingInstitute(s)).length} School · {schools.filter(s => isCoachingInstitute(s)).length} Coaching
            </p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Active</p>
            <p className="text-2xl font-bold text-green-500">{activeSchools.length}</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Inactive/Suspended</p>
            <p className="text-2xl font-bold text-red-400">{inactiveSchools.length}</p>
          </div>
          <div className="bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm">
            <p className="text-xs text-slate-500 mb-1">Total Students</p>
            <p className="text-2xl font-bold text-blue-500">{schools.reduce((s, sc) => s + (sc.totalStudents || 0), 0)}</p>
          </div>
        </div>

        {/* Elite Yearly offer info strip */}
        <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl">
          <Tag className="w-5 h-5 text-amber-500 flex-shrink-0" />
          <div className="flex-1 text-sm tabular-nums">
            <span className="font-bold text-amber-700 dark:text-amber-300">Elite Yearly (500 Std Flagship): </span>
            <span className="text-amber-600 dark:text-amber-400 font-semibold">
              ₹{ELITE_YEARLY_PRICING.firstYear.toLocaleString("en-IN")}/yr
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
              (MRP ₹{ELITE_YEARLY_PRICING.mrp.toLocaleString("en-IN")} · Renewal ₹{ELITE_YEARLY_PRICING.renewal.toLocaleString("en-IN")}/yr · ULTRA 2000+ ₹3,00,000/yr)
            </span>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="grid grid-cols-2 sm:flex gap-1 p-1 bg-white dark:bg-slate-800 rounded-xl shadow-sm">
          <button
            onClick={() => setDashTab("schools")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashTab === "schools" ? "bg-blue-600 text-white shadow" : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
            }`}
          >
            <SchoolIcon className="w-4 h-4" /> Institutes
          </button>
          <button
            onClick={() => setDashTab("subscriptions")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all relative cursor-pointer ${
              dashTab === "subscriptions" ? "bg-indigo-600 text-white shadow" : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
            }`}
          >
            <CreditCard className="w-4 h-4" /> Subscriptions
            {schools.filter(s => s.active && (getPaymentStatus(s) === "overdue" || getPaymentStatus(s) === "due_soon")).length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] font-black rounded-full flex items-center justify-center">
                {schools.filter(s => s.active && (getPaymentStatus(s) === "overdue" || getPaymentStatus(s) === "due_soon")).length}
              </span>
            )}
          </button>
          <button
            onClick={() => setDashTab("accounts")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashTab === "accounts" ? "bg-emerald-600 text-white shadow" : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
            }`}
          >
            <Users className="w-4 h-4" /> Accounts
          </button>
          <button
            onClick={() => setDashTab("policies")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all relative cursor-pointer ${
              dashTab === "policies" ? "bg-amber-600 text-white shadow" : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
            }`}
          >
            <Bell className="w-4 h-4" /> नोटिफिकेशन नीति
            <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-black ${notificationGateBypass ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"}`}>
              {notificationGateBypass ? "Bypass ON" : "Lock"}
            </span>
          </button>
          <button
            onClick={() => setDashTab("developer")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashTab === "developer" ? "bg-slate-900 dark:bg-emerald-600 text-white shadow" : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
            }`}
          >
            <Code2 className="w-4 h-4" /> Developer
          </button>
          <button
            onClick={() => setDashTab("studio3d")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashTab === "studio3d" ? "bg-purple-600 text-white shadow" : "text-slate-500 dark:text-slate-400 hover:text-purple-600"
            }`}
          >
            <Wand2 className="w-4 h-4" /> 3D Studio
          </button>
          <button
            onClick={() => setDashTab("crashes")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              dashTab === "crashes" ? "bg-rose-600 text-white shadow" : "text-slate-500 dark:text-slate-400 hover:text-rose-600"
            }`}
          >
            <Bug className="w-4 h-4" /> Crash Logs
          </button>
        </div>

        {/* 3D Particle Reveal Studio Tab (Exclusive to Life Maker Super Admin) */}
        {dashTab === "studio3d" && (
          <LazyPanelBoundary title="3D Particle Studio">
            <SuperAdminParticleStudio
              defaultName="NADIM"
              defaultPhotoUrl={devForm.photoUrl || ""}
              schoolTeachers={schools.map((sc) => ({
                schoolName: sc.name,
                teachers: getLocalTeachers(sc.id).map((t) => ({
                  id: t.id,
                  name: t.name,
                  subtitle: t.designation || t.qualification || "Faculty",
                  experience: t.experience,
                  photoUrl: t.photoUrl,
                })),
              })).filter((entry) => entry.teachers.length > 0)}
            />
          </LazyPanelBoundary>
        )}

        {/* Crash Logs Tab */}
        {dashTab === "crashes" && (
          <LazyPanelBoundary title="Crash Logs">
            <ErrorNoticeBoard onBack={() => setDashTab("schools")} />
          </LazyPanelBoundary>
        )}

        {/* All Accounts Directory Tab */}
        {dashTab === "accounts" && (
          <LazyPanelBoundary title="Accounts Directory">
            <AdminAccountsDirectory
              isSuperAdminMode={true}
              schools={schools}
              theme="current"
            />
          </LazyPanelBoundary>
        )}

        {/* Policies & Notification Bypass Tab */}
        {dashTab === "policies" && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Feedback notification toast if saved */}
            {policyFeedback && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0 text-emerald-500" />
                <span>{policyFeedback}</span>
              </div>
            )}

            {/* Notification Gate Bypass Policy Management Card */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
              <div className="flex items-start gap-3.5 mb-4 pb-4 border-b border-slate-100 dark:border-slate-700/60">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/30">
                  <Bell className="w-6 h-6 animate-[wiggle_1s_ease-in-out_infinite]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-black text-slate-800 dark:text-white">
                      नोटिफिकेशन परमिशन गेट बाईपास नियंत्रण (Bypass Control)
                    </h3>
                    <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${
                      notificationGateBypass
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700"
                        : "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700"
                    }`}>
                      {notificationGateBypass ? "🟢 बाईपास चालू (Bypass Active - Default)" : "🔒 अनिवार्य लॉक (Mandatory Mode)"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    यह तय करें कि छात्र या अभिभावक जब ऐप खोलें तो क्या वे नोटिफिकेशन अनुमति को <strong>स्किप (Skip)</strong> करके बाद में चालू कर सकते हैं, या इसे चालू करना 100% अनिवार्य रहेगा।
                  </p>
                </div>
              </div>

              {/* Mode Selection Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
                {/* Option 1: Bypass Mode (Default) */}
                <div
                  onClick={() => !savingPolicy && handleToggleNotificationPolicy(true)}
                  className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${
                    notificationGateBypass
                      ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/20 shadow-md"
                      : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-black text-sm text-slate-800 dark:text-white flex items-center gap-1.5">
                      <span>🟢 बाईपास चालू (अनुशंसित / डिफ़ॉल्ट)</span>
                    </span>
                    <input
                      type="radio"
                      name="notifBypassRadio"
                      checked={notificationGateBypass}
                      onChange={() => handleToggleNotificationPolicy(true)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong>डिफ़ॉल्ट मोड:</strong> यूज़र को नोटिफिकेशन का प्रॉम्प्ट दिखेगा, लेकिन वे &quot;बाद में चालू करेंगे / अभी छोड़ें&quot; दबाकर सीधे ऐप उपयोग कर सकेंगे। वे बाद में सेटिंग्स या ऊपर घंटी आइकॉन से कभी भी नोटिफिकेशन चालू कर सकेंगे।
                  </p>
                  <div className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" /> यूज़र फ्रेंडली • कोई रुकावट नहीं
                  </div>
                </div>

                {/* Option 2: Mandatory Lock Mode */}
                <div
                  onClick={() => !savingPolicy && handleToggleNotificationPolicy(false)}
                  className={`p-4 rounded-2xl border-2 transition-all cursor-pointer relative ${
                    !notificationGateBypass
                      ? "border-rose-500 bg-rose-50/70 dark:bg-rose-950/20 shadow-md"
                      : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-black text-sm text-slate-800 dark:text-white flex items-center gap-1.5">
                      <span>🔒 अनिवार्य लॉक (Strict Mandatory)</span>
                    </span>
                    <input
                      type="radio"
                      name="notifBypassRadio"
                      checked={!notificationGateBypass}
                      onChange={() => handleToggleNotificationPolicy(false)}
                      className="w-4 h-4 accent-rose-600"
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong>कठोर मोड:</strong> स्किप करने का विकल्प छिपा दिया जाएगा। जब तक छात्र/अभिभावक फोन में नोटिफिकेशन अनुमति &quot;Allow&quot; नहीं करेंगे, तब तक वे ऐप के किसी भी पेज को नहीं खोल सकेंगे।
                  </p>
                  <div className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                    <Lock className="w-3.5 h-3.5" /> 100% सूचना डिलीवरी अनिवार्य
                  </div>
                </div>
              </div>

              {/* Action Buttons for Super Admin */}
              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={() => handleToggleNotificationPolicy(!notificationGateBypass)}
                  disabled={savingPolicy}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 shadow-sm ${
                    notificationGateBypass
                      ? "bg-slate-800 text-white hover:bg-slate-700 dark:bg-slate-700"
                      : "bg-emerald-600 text-white hover:bg-emerald-500"
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{notificationGateBypass ? "अनिवार्य मोड में बदलें (Set Mandatory)" : "डिफ़ॉल्ट बाईपास चालू करें (Enable Bypass)"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('open-popup-settings-guide'));
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>👁️ परमिशन गेट का लाइव टेस्ट/प्रीव्यू देखें</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    localStorage.removeItem('nst_notif_gate_skipped');
                    sessionStorage.removeItem('nst_notif_gate_skipped');
                    toast.success("स्किप स्थिति रीसेट कर दी गई है! नए यूज़र की तरह परमिशन गेट देखने के लिए पेज रीफ्रेश करें।");
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-medium transition cursor-pointer flex items-center gap-1"
                >
                  <span>🔄 टेस्ट हेतु स्किप रीसेट करें</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Global Website Developer Tab (Exclusive to Life Maker Super Admin) */}
        {dashTab === "developer" && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm space-y-5">
              <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-700/60">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/30">
                  <Code2 className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-black text-slate-800 dark:text-white">
                      Global Website Developer (Life Maker Only)
                    </h3>
                    <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                      Applies to All Schools ({schools.length})
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    डिफ़ॉल्ट रूप से हर स्कूल की वेबसाइट पर यही <strong>Developer Name व Photo</strong> दिखेगा। कोई भी स्कूल एडमिन इसे नहीं बदल सकता — केवल <strong>Life Maker (Super Admin)</strong> यहाँ से बदल सकते हैं और यह सभी स्कूलों में एक साथ अपडेट हो जाएगा।
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start text-xs">
                {/* Photo Upload Column */}
                <div className="md:col-span-4 flex flex-col items-center p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="w-24 h-24 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center">
                    {devForm.photoUrl ? (
                      <img src={devForm.photoUrl} alt={devForm.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-2xl font-black text-indigo-600 dark:text-amber-400">
                        {(devForm.name || "DV").slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <label className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                    {uploadingDevPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                    <span>{uploadingDevPhoto ? "Processing..." : "Upload Developer Pic"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleUploadGlobalDevPhoto(e.target.files?.[0])}
                    />
                  </label>
                  {devForm.photoUrl && (
                    <button
                      type="button"
                      onClick={() => setDevForm((prev) => ({ ...prev, photoUrl: "" }))}
                      className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>

                {/* Form Fields Column */}
                <div className="md:col-span-8 space-y-3">
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      Developer Name *
                    </label>
                    <input
                      type="text"
                      value={devForm.name}
                      onChange={(e) => setDevForm((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="e.g. Nadim Anwar"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                        Role / Designation
                      </label>
                      <input
                        type="text"
                        value={devForm.roleTitle}
                        onChange={(e) => setDevForm((prev) => ({ ...prev, roleTitle: e.target.value }))}
                        placeholder="Platform Developer & Architect"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                        Organization / Brand
                      </label>
                      <input
                        type="text"
                        value={devForm.organization}
                        onChange={(e) => setDevForm((prev) => ({ ...prev, organization: e.target.value }))}
                        placeholder="Life Maker"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      Developer Photo URL (Optional)
                    </label>
                    <input
                      type="text"
                      value={devForm.photoUrl}
                      onChange={(e) => setDevForm((prev) => ({ ...prev, photoUrl: e.target.value }))}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-emerald-500" />
                      Live across every school website automatically
                    </span>
                    <button
                      type="button"
                      onClick={handleSaveGlobalDeveloper}
                      disabled={savingDev}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black inline-flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      {savingDev ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      <span>{savingDev ? "Updating All Schools..." : "Save Global Developer"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Project Source Code (.ZIP) Download & Direct Link */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                    <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Project Source Code (.ZIP) Download Link</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Updated code ko GitHub/Vercel par upload karne ke liye direct `.zip` link generate karein (15 min valid, `.env`/secrets excluded).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href="/api/download-whatsapp-bot-zip"
                    download="lmps-whatsapp-bot.zip"
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Bot ZIP</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleGenerateSourceZipLink}
                    disabled={generatingZipLink}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60 cursor-pointer"
                  >
                    {generatingZipLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{generatingZipLink ? "Generating Link..." : "Generate ZIP Link"}</span>
                  </button>
                </div>
              </div>

              {sourceZipLinks && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                  {[
                    ...(sourceZipLinks.mergedUrl
                      ? [{ label: "Complete Auto-Merge ZIP (Recommended — App + Face Models + Android + Workflow)", url: sourceZipLinks.mergedUrl }]
                      : []),
                    { label: "Full Project ZIP (~44 MB — All Code + Face Attendance Models/WASM + Android)", url: sourceZipLinks.fullUrl },
                    { label: "Lite Source ZIP (~23 MB — Fast upload, skips large ML models)", url: sourceZipLinks.liteUrl },
                    ...(sourceZipLinks.botZipUrl
                      ? [{ label: "WhatsApp Bot Code ZIP (lmps-whatsapp-bot.zip — Render par deploy karne ke liye)", url: sourceZipLinks.botZipUrl }]
                      : []),
                    ...(sourceZipLinks.workflowFileUrl
                      ? [{ label: "GitHub Workflow File Only (build-android-apk.yml — .github/workflows/ ke liye)", url: sourceZipLinks.workflowFileUrl }]
                      : []),
                  ].map((item) => (
                    <div key={item.label} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold text-slate-700 dark:text-slate-200">{item.label}</div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={item.url}
                          onFocus={(e) => e.currentTarget.select()}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(item.url);
                              toast.success("Link copied!");
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold cursor-pointer"
                          >
                            Copy Link
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Direct GitHub Workflow Fix (.github/workflows/build-android-apk.yml) */}
              <div className="mt-3 p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>GitHub APK Workflow Fix (.github/workflows/build-android-apk.yml)</span>
                    </div>
                    <p className="text-[11px] text-amber-800/90 dark:text-amber-200/80 mt-0.5 leading-relaxed">
                      AI Studio ya phone/PC file manager hidden <code className="font-mono">.github</code> folder ko skip kar deta hai. Neeche se <strong>1-click me seedha GitHub repo par push</strong> karein, ya ZIP ke andar <code className="font-mono">github-workflow/build-android-apk.yml</code> / yahan se direct file download karein.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePushWorkflowToGithub(false)}
                    disabled={syncingWorkflowGh}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {syncingWorkflowGh ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{syncingWorkflowGh ? "Pushing to GitHub..." : "Push Workflow to GitHub"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePushWorkflowToGithub(true)}
                    disabled={syncingWorkflowGh}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    {syncingWorkflowGh ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>Push Workflow &amp; Start APK Build</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadWorkflowYaml()}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download build-android-apk.yml</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyWorkflowYaml()}
                    disabled={copyingWorkflowYaml}
                    className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{copyingWorkflowYaml ? "Copying..." : "Copy YAML"}</span>
                  </button>
                </div>
                {workflowSyncFeedback && (
                  <div className={`p-2.5 rounded-lg text-[11px] font-medium space-y-1 ${workflowSyncFeedback.ok ? "bg-emerald-100/80 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200" : "bg-red-100/80 text-red-800 dark:bg-red-950/50 dark:text-red-200"}`}>
                    <div>{workflowSyncFeedback.msg}</div>
                    {workflowSyncFeedback.ok && (workflowSyncFeedback.actionsUrl || workflowSyncFeedback.fileUrl) && (
                      <div className="flex flex-wrap gap-3 pt-0.5">
                        {workflowSyncFeedback.fileUrl && (
                          <a href={workflowSyncFeedback.fileUrl} target="_blank" rel="noreferrer" className="underline font-bold inline-flex items-center gap-1">
                            <span>View Workflow on GitHub</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {workflowSyncFeedback.actionsUrl && (
                          <a href={workflowSyncFeedback.actionsUrl} target="_blank" rel="noreferrer" className="underline font-bold inline-flex items-center gap-1">
                            <span>Open GitHub Actions</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Subscriptions Tab */}
        {dashTab === "subscriptions" && (
          <SubscriptionHub schools={schools} onRefresh={() => {}} />
        )}

        {/* Schools & Coaching Institutes Tab */}
        {dashTab === "schools" && (() => {
          const filteredInstitutes = schools.filter(s =>
            instituteFilter === "all"
              ? true
              : instituteFilter === "coaching"
              ? isCoachingInstitute(s)
              : !isCoachingInstitute(s)
          );
          return <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-slate-800 dark:text-white">All Institutes</h3>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {([
                { id: "all", label: `All (${schools.length})` },
                { id: "school", label: `Schools (${schools.filter(s => !isCoachingInstitute(s)).length})` },
                { id: "coaching", label: `Coaching (${schools.filter(s => isCoachingInstitute(s)).length})` },
              ] as const).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setInstituteFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    instituteFilter === f.id
                      ? f.id === "coaching"
                        ? "bg-violet-600 text-white"
                        : "bg-blue-600 text-white"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setForm(prev => ({ ...prev, instituteType: "school" }));
                setView("new");
              }}
              className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" /> Add School
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setForm(prev => ({ ...prev, instituteType: "coaching" }));
                setView("new");
              }}
              className="flex items-center gap-1.5 px-3 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <GraduationCap className="w-4 h-4" /> Add Coaching
            </button>
          </div>
        </div>

        {filteredInstitutes.length === 0 && (
          <div className="text-center py-10 px-4 bg-white dark:bg-slate-800/70 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
            {instituteFilter === "coaching" ? (
              <>
                <GraduationCap className="w-12 h-12 mx-auto text-violet-500 opacity-75" />
                <div>
                  <p className="font-bold text-slate-800 dark:text-white text-sm">
                    Abhi koi Coaching Center add nahi hai
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Naya Coaching Institute (Batches, Test Series, Rank Engine &amp; Demo CRM ke saath) yahan se banayein.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreateError(null);
                    setForm(prev => ({ ...prev, instituteType: "coaching" }));
                    setView("new");
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>+ Add New Coaching Center</span>
                </button>
              </>
            ) : (
              <>
                <SchoolIcon className="w-12 h-12 mx-auto text-slate-400 opacity-40" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {instituteFilter === "school"
                    ? "Abhi koi School add nahi hai."
                    : "No schools or coaching centers yet. Add your first institute."}
                </p>
              </>
            )}
          </div>
        )}

        {filteredInstitutes.map(school => {
          const combo = isCombo(school.subscription);
          const coachingMode = isCoachingInstitute(school);
          return (
            <div key={school.id} className={`rounded-xl p-4 shadow-sm border ${combo ? "bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800" : "bg-white dark:bg-slate-800 border-transparent"}`}>
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  combo ? "bg-amber-100 dark:bg-amber-900/40" : coachingMode ? "bg-violet-100 dark:bg-violet-900/40" : "bg-blue-100 dark:bg-blue-900/40"
                }`}>
                  {combo ? <Zap className="w-5 h-5 text-amber-500" /> : coachingMode ? <GraduationCap className="w-5 h-5 text-violet-600 dark:text-violet-400" /> : <SchoolIcon className="w-5 h-5 text-blue-600" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-slate-800 dark:text-white truncate">{school.name}</p>
                    {coachingMode && (
                      <span className="text-[11px] bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300 px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1">
                        <GraduationCap className="w-2.5 h-2.5" /> Coaching
                      </span>
                    )}
                    {combo && (
                      <span className="text-xs bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300 px-2 py-0.5 rounded-full font-bold flex items-center gap-0.5">
                        <Zap className="w-2.5 h-2.5" /> COMBO
                      </span>
                    )}
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${school.active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600"}`}>
                      {school.active ? "Active" : "Suspended"}
                    </span>
                    {school.locked && (
                      <span className="text-xs bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 px-2 py-0.5 rounded-full font-bold flex items-center gap-0.5">
                        <Lock className="w-2.5 h-2.5" /> Locked
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{school.email}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {school.customDomain && (
                      <span className="text-[11px] bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 px-1.5 py-0.5 rounded font-mono inline-flex items-center gap-1">
                        <Globe className="w-2.5 h-2.5" /> {school.customDomain}
                      </span>
                    )}
                    {(school.apkBuildStatus === "ready" || school.websiteConfig?.customApkUrl || school.erpAppUrl) ? (
                      <span className="text-[11px] bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 px-1.5 py-0.5 rounded font-bold inline-flex items-center gap-1">
                        <Smartphone className="w-2.5 h-2.5" /> APK Ready
                      </span>
                    ) : (school.apkBuildStatus === "building" || school.apkBuildStatus === "queued") ? (
                      <span className="text-[11px] bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 px-1.5 py-0.5 rounded font-bold inline-flex items-center gap-1">
                        <Loader2 className="w-2.5 h-2.5 animate-spin" /> Building APK
                      </span>
                    ) : null}
                    {school.subscription.reading && <span className="text-xs bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded">Reading</span>}
                    {school.subscription.writing && <span className="text-xs bg-purple-50 text-purple-600 px-1.5 py-0.5 rounded">Writing</span>}
                    {school.subscription.pdf     && <span className="text-xs bg-orange-50 text-orange-600 px-1.5 py-0.5 rounded">PDF</span>}
                    {school.subscription.mcq     && <span className="text-xs bg-green-50 text-green-600 px-1.5 py-0.5 rounded">MCQ</span>}
                    <span className={`text-xs px-1.5 py-0.5 rounded font-bold ${combo ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
                      ₹{(school.subscription.yearlyAmount || school.subscription.monthlyAmount || 0).toLocaleString("en-IN")}/yr
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => setDirectManageSchool(school)}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-black flex items-center gap-1 shadow-sm active:scale-95 transition-all"
                    title="School Admin Panel Kholein"
                  >
                    <Zap className="w-3 h-3 text-amber-300" />
                    <span>Manage</span>
                  </button>
                  <button onClick={() => openManage(school)}
                    className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                    <Settings className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        </>;
        })()}
      </div>

      {showQaChecklist && (
        <Suspense fallback={null}>
          <QualityTestingChecklistModal
            isOpen={showQaChecklist}
            onClose={() => {
              setShowQaChecklist(false);
              setQaCompletedCount(getQaChecklistCompletedCount("global"));
            }}
            schoolId="global"
            schoolName="SCHOOL+ Platform QA"
          />
        </Suspense>
      )}
    </div>
  );
};

export default SuperAdminPanel;
