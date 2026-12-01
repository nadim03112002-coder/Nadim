// @ts-nocheck
import React, { useMemo, useState } from "react";
import {
  ArrowLeft, CheckCircle2, MessageCircle, Crown, Lock,
  Building2, Star, Check, X, Layers, ShieldCheck, ChevronDown, ChevronUp,
  UserCheck, Globe, Smartphone, Cpu
} from "lucide-react";
import {
  LITE_YEARLY_PRICES,
  ULTRA_YEARLY_PRICING,
  ULTRA_AGENT_SCHEDULE,
  formatStudentSlabLabel,
  getElitePricingForSlab,
  getLitePriceForSlab,
  getSchoolMaxBranches,
  getSchoolMaxStudents,
  type School,
} from "../../school-types";
import { ADMIN_WHATSAPP_NUMBER } from "../../constants";
import { safeOpenExternalUrl } from "../../utils/safeBrowserActions";
import { StudentCapacityDrawerModal } from "./StudentCapacityDrawerModal";

export { ADMIN_WHATSAPP_NUMBER };

interface Props {
  school: School;
  onBack: () => void;
}

const fmtINR = (amt: number) => `₹${Math.round(amt || 0).toLocaleString("en-IN")}`;

type ComparisonFilter = "all" | "lite_locked" | "elite_unlocks" | "ultra_only";

interface FeatureRow {
  id: string;
  category: string;
  label: string;
  lite: string | false;
  elite: string | false;
  ultra: string;
  isLiteLocked?: boolean;
  isEliteDifference?: boolean;
  isUltraExclusive?: boolean;
}

const COMPARISON_ROWS: FeatureRow[] = [
  {
    id: "capacity",
    category: "Capacity & Branches",
    label: "Student Capacity Pool",
    lite: "200 – 2,000 Students Max",
    elite: "200 – 2,000 or Unlimited (All Branches Combined)",
    ultra: "2,000 – Unlimited (All Branches Combined)",
    isEliteDifference: true,
  },
  {
    id: "branches",
    category: "Capacity & Branches",
    label: "Multi-Branch Management",
    lite: "1 Branch Only",
    elite: "Up to 3 Branches (Combined Student Pool)",
    ultra: "Unlimited Branches + Central Dashboard",
    isEliteDifference: true,
  },
  {
    id: "holders",
    category: "Capacity & Branches",
    label: "Concurrent Student ID Logins",
    lite: "1 Account Holder per ID Card",
    elite: "2 Account Holders per ID Card",
    ultra: "4 Account Holders per ID Card",
    isEliteDifference: true,
  },
  {
    id: "attendance",
    category: "Attendance & Kiosk",
    label: "Attendance Technology",
    lite: "QR Code Scan Attendance Only",
    elite: "0.2s AI Face Kiosk + Live Face ID + QR Scan",
    ultra: "AI Face Kiosk + QR + On-Site Hardware Setup",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "apk",
    category: "White-Label & Personal App",
    label: "Personal School Native Android .APK (Name, Logo & Icon)",
    lite: "Included (Auto-Built Direct Website .APK Download)",
    elite: "Included (Auto-Built Direct .APK + Branded Experience)",
    ultra: "Direct .APK + Official Google Play Store Publishing (.AAB)",
    isEliteDifference: false,
  },
  {
    id: "gmail_otp",
    category: "White-Label & Personal App",
    label: "Dedicated School Domain & Own Gmail OTP Sender",
    lite: "Dedicated Domain + Own School Gmail OTP (Isolated Campus)",
    elite: "Dedicated Domain + Own School Gmail OTP + Custom CMS",
    ultra: "Own .com / .in Domain + Own Gmail OTP + Priority Setup",
  },
  {
    id: "voice_alerts",
    category: "White-Label & Personal App",
    label: "Lock-Screen Hindi Voice Alerts & Uninstall Guard",
    lite: "Hindi Voice Alerts Included (Basic Guard)",
    elite: "Full Lock-Screen Hindi Voice + Admin PIN Uninstall Guard",
    ultra: "Full Lock-Screen Voice + Uninstall Guard + Priority Support",
  },
  {
    id: "website",
    category: "Website & Brand",
    label: "School Public Website & Custom CMS",
    lite: "Default Fixed Layout Only (Custom CMS, Gallery & Offers Locked)",
    elite: "Full Custom Website CMS (Banner, Staff, Gallery & Offers)",
    ultra: "Own Custom Domain (.com / .in / .org) + Full Custom CMS",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "layouts",
    category: "Documents & Print",
    label: "ID Cards, Admit Cards, Marksheets & Receipts",
    lite: "1 Default Print Layout Only (60+ Designs Locked)",
    elite: "60+ Premium Designs (CR-80, A4 2-Side Marksheets, TC)",
    ultra: "60+ Designs + Custom School Brand Layouts",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "tagada",
    category: "Fees & Collection",
    label: "Fee Tagada Caller & Offline SIM Parent Caller ID",
    lite: false,
    elite: "Included (9 Call Outcomes & Sibling Auto-Detect)",
    ultra: "Full Tagada Suite + Priority Support",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "fee_security",
    category: "Fees & Collection",
    label: "Fee Security, Approvals & Audit Trail",
    lite: "Standard Fee Register & Admission Kit Slips",
    elite: "Principal Discount Approval + Immutable Audit Logs",
    ultra: "Multi-Branch Financial Control & Audit Suite",
    isEliteDifference: true,
  },
  {
    id: "entrance",
    category: "Academics & Exams",
    label: "Entrance Exam Hub & 100-Set PDF Builder",
    lite: false,
    elite: "17,500+ Question Bank + Live Online Entrance Exam",
    ultra: "Full Entrance Exam & Question Engine Included",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "curriculum",
    category: "Academics & Exams",
    label: "Class 1–12 Notes, Video Library & Study Room",
    lite: false,
    elite: "Full Notes Manager, Daily Class Videos & Study Room",
    ultra: "Full Academic & Video Archive Included",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "messenger",
    category: "Communication & GPS",
    label: "NSTA Messenger, Audio/Video Calls & Walkie-Talkie",
    lite: "Basic Notice Board Alerts Only (Calls & Walkie Locked)",
    elite: "1-on-1 & Class Calls + School-Hour Walkie-Talkie",
    ultra: "Full Campus Audio/Video & Intercom Suite",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "crm_gps",
    category: "Communication & GPS",
    label: "Admission Enquiry CRM & Live Bus Driver GPS",
    lite: "Basic Admission Form Only (Enquiry CRM & Bus GPS Locked)",
    elite: "Full Enquiry CRM + Follow-up Calling + Live Bus GPS",
    ultra: "Multi-Campus Admission CRM & Fleet Tracking",
    isLiteLocked: true,
    isEliteDifference: true,
  },
  {
    id: "staff_roles",
    category: "Administration",
    label: "Staff Roles, Payroll & Performance",
    lite: "Basic Teacher & Accountant Login",
    elite: "Granular Sub-Admin Permissions + Teacher Payroll Ledger",
    ultra: "Unlimited Branch Admins & Multi-Campus HR",
    isEliteDifference: true,
  },
  {
    id: "apk_dev_name",
    category: "White-Label & Personal App",
    label: "Custom APK Developer Credit Name (\"DEVELOPED BY ...\")",
    lite: false,
    elite: false,
    ultra: "Unlocked 👑 (Apna Custom Developer Name Splash & Website Mein)",
    isLiteLocked: true,
    isUltraExclusive: true,
  },
  {
    id: "playstore",
    category: "White-Label & Personal App",
    label: "Official Google Play Store Publishing (.AAB)",
    lite: false,
    elite: "Direct Website .APK Download Only (Play Store AAB Locked)",
    ultra: "100% Own Play Store Listing + Brand App Publishing",
    isLiteLocked: true,
    isUltraExclusive: true,
  },
  {
    id: "migration_agent",
    category: "White-Label Exclusives",
    label: "Data Migration, On-Site Training & Dedicated Agent",
    lite: "Self-Serve Portal",
    elite: "Remote Support & Setup Guidance",
    ultra: "100% Old Data Migration + On-Site Training + Agent Option",
    isUltraExclusive: true,
  },
];

export const SchoolStore: React.FC<Props> = ({ school, onBack }) => {
  const [selectedSlab, setSelectedSlab] = useState<number>(500);
  const [eliteBillingMode, setEliteBillingMode] = useState<"new" | "renewal">("new");
  const [ultraBillingMode, setUltraBillingMode] = useState<"new" | "renewal">("new");
  const [includeAgentAddon, setIncludeAgentAddon] = useState<boolean>(false);
  const [showAgentSchedule, setShowAgentSchedule] = useState<boolean>(false);
  const [compareFilter, setCompareFilter] = useState<ComparisonFilter>("all");

  const currentTier = school.subscription?.tier;
  const isEliteActive = Boolean(school.isElite || school.subscription?.isElite || currentTier === "whitelabel_5000");
  const isUltraActive = currentTier === "whitelabel_5000";
  const isActive = school.subscription?.status === "active";
  const expiresAt = school.subscription?.expiresAt;
  const currentMaxStudents = getSchoolMaxStudents(school);
  const currentMaxBranches = getSchoolMaxBranches(school);

  const selectedSlabLabel = formatStudentSlabLabel(selectedSlab);
  const showLiteCard = selectedSlab <= 2000;
  const showEliteCard = true;
  const showUltraCard = selectedSlab >= ULTRA_YEARLY_PRICING.minStudents;
  const visibleTierCount = (showLiteCard ? 1 : 0) + (showEliteCard ? 1 : 0) + (showUltraCard ? 1 : 0);

  const litePrice = getLitePriceForSlab(Math.min(2000, selectedSlab));
  const elitePricing = useMemo(() => getElitePricingForSlab(selectedSlab), [selectedSlab]);
  const elitePrice = eliteBillingMode === "renewal" ? elitePricing.renewal : elitePricing.firstYear;
  const eliteDiscount = Math.max(0, elitePricing.mrp - elitePricing.firstYear);

  const ultraErpPrice =
    ultraBillingMode === "renewal" ? ULTRA_YEARLY_PRICING.renewal : ULTRA_YEARLY_PRICING.firstYear;
  const ultraAgentYr1OrYr2 = ultraBillingMode === "renewal" ? 250000 : 200000;
  const ultraTotalPrice = ultraErpPrice + (includeAgentAddon ? ultraAgentYr1OrYr2 : 0);

  const perStudentMonth = (annualAmt: number, stdCount: number) => {
    const effectiveStd = stdCount >= 5000 ? 3000 : stdCount;
    const denom = Math.max(200, effectiveStd) * 12;
    return Math.max(1, Math.round(annualAmt / denom));
  };

  const filteredComparisonRows = useMemo(() => {
    if (compareFilter === "lite_locked") {
      return COMPARISON_ROWS.filter((r) => r.isLiteLocked);
    }
    if (compareFilter === "elite_unlocks") {
      return COMPARISON_ROWS.filter((r) => r.isEliteDifference);
    }
    if (compareFilter === "ultra_only") {
      return COMPARISON_ROWS.filter((r) => r.isUltraExclusive);
    }
    return COMPARISON_ROWS;
  }, [compareFilter]);

  const sendWhatsApp = (edition: "lite" | "elite" | "ultra") => {
    const slabLabel = selectedSlab >= 5000 ? "Unlimited" : `${selectedSlab.toLocaleString("en-IN")} Combined`;
    const planText =
      edition === "ultra"
        ? `💎 ULTRA White-Label (${slabLabel} Students · Unlimited Branches · Custom Domain & Own APK) — ${
            ultraBillingMode === "renewal" ? "Annual Renewal ₹2,00,000" : "1st Year ₹3,00,000"
          }${includeAgentAddon ? ` + Dedicated ERP Agent (${fmtINR(ultraAgentYr1OrYr2)}/yr) = Total ${fmtINR(ultraTotalPrice)}/yr` : ""}`
        : edition === "elite"
        ? `👑 ELITE Yearly (${slabLabel} Students Combined · Up to 3 Branches) — ${
            eliteBillingMode === "renewal"
              ? `Annual Renewal ${fmtINR(elitePricing.renewal)}/yr`
              : `1st Year Offer ${fmtINR(elitePricing.firstYear)} (MRP ${fmtINR(elitePricing.mrp)})`
          }`
        : `⚡ LITE Yearly (${slabLabel} Students · 1 Branch Max) — ${fmtINR(litePrice)}/Year`;

    const msg = encodeURIComponent(
      `Namaste! 🙏\n\nMain *${school.name}* ka School Admin hoon.\n\nMujhe *${planText}* yearly subscription chahiye.\n\n📋 School Details:\n• School: ${school.name}\n• School Code: ${school.code}\n• Admin Email: ${school.adminEmail}\n\nKripya yearly plan activate karein. Dhanyawad!`
    );
    safeOpenExternalUrl(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${msg}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-16 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="bg-slate-900 dark:bg-black px-4 py-6 border-b border-slate-800 text-white">
        <div className="max-w-6xl mx-auto">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white text-xs font-bold mb-3 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </button>
          <p className="text-amber-400 text-[11px] font-black uppercase tracking-widest mb-1">
            Official Yearly ERP Store · Lite · Elite · Ultra White-Label
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            School Yearly Subscription Plans
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm mt-1">
            Apne school ki student strength chunein — us capacity par available plans &amp; features turant neeche dikhenge.
          </p>
        </div>
      </header>

      <div className="p-4 max-w-6xl mx-auto space-y-5">
        {/* Active Subscription Status */}
        {isActive ? (
          <div className="bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-black text-emerald-950 dark:text-emerald-100 truncate">
                  {isUltraActive
                    ? "💎 ULTRA White-Label Active"
                    : isEliteActive
                    ? "👑 ELITE Yearly Plan Active"
                    : "⚡ LITE Yearly Plan Active"}
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300 ml-2 text-xs tabular-nums">
                    {formatStudentSlabLabel(currentMaxStudents)} Students ·{" "}
                    {currentMaxBranches >= 9999
                      ? "Unlimited Branches"
                      : `${currentMaxBranches} Branch${currentMaxBranches > 1 ? "es (Combined Cap)" : ""}`}
                  </span>
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {expiresAt
                    ? `Valid till ${new Date(expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}`
                    : "Yearly Subscription Active"}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 rounded-xl px-4 py-3 flex items-center gap-3">
            <Lock className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            <div>
              <p className="text-sm font-bold text-rose-800 dark:text-rose-200">Subscription Inactive</p>
              <p className="text-xs text-rose-600 dark:text-rose-300">
                Neeche se apni student strength tap karein aur sahi Yearly plan select karein.
              </p>
            </div>
          </div>
        )}

        {/* Step 1: Compact Capacity Pack Trigger (Opens Capacity Drawer) */}
        <StudentCapacityDrawerModal
          selectedSlab={selectedSlab}
          onSelectSlab={setSelectedSlab}
          title="Step 1 · Student Capacity Pack"
        />

        {/* Step 2: Eligible Tier Cards for Selected Capacity */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <h2 className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
              {selectedSlab >= 5000
                ? "Unlimited Students (2,000+ Total) — Available Plans (Elite & ULTRA)"
                : selectedSlab === 2000
                ? "2,000 Students (Combined Cap) — Teeno Plans Available (Lite, Elite & ULTRA)"
                : `${selectedSlabLabel} Students (Combined Cap) — Available Plans (Lite & Elite)`}
            </h2>
            {selectedSlab < 2000 && (
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                💎 ULTRA White-Label (Domain + Own APK) 2,000 &amp; Unlimited par unlock hota hai
              </span>
            )}
            {selectedSlab >= 5000 && (
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                ⚡ Lite max 2,000 combined students tak hai — 2,000+ par Elite Unlimited / ULTRA chunein
              </span>
            )}
          </div>

          <div
            className={`grid grid-cols-1 gap-4 items-stretch ${
              visibleTierCount === 3 ? "lg:grid-cols-3" : "md:grid-cols-2"
            }`}
          >
            {/* 1. LITE YEARLY (Visible on 200, 500, 1000, 2000) */}
            {showLiteCard && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-black uppercase tracking-wider">
                    <span className="text-blue-600 dark:text-blue-400">⚡ LITE YEARLY</span>
                    <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 whitespace-nowrap">
                      <Building2 className="w-3.5 h-3.5" /> 1 Branch Only
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                      Lite ERP + Personal .APK ({selectedSlabLabel} Students)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Single-branch starter setup: aapke school ka apna Personal Native .APK, Custom Domain, Gmail OTP aur Core ERP.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                        {fmtINR(litePrice)}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">/ Year</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                      ≈ ₹{perStudentMonth(litePrice, selectedSlab)} / student / month · Same yearly renewal
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> <span><strong>Personal Native Android .APK</strong> (School Name &amp; Logo · Direct Download)</span></li>
                      <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> <span><strong>Dedicated School Domain</strong> (Doosre schools hidden) + Own Gmail OTP</span></li>
                      <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> <span>Up to {selectedSlabLabel} Students · 1 Branch · 1 ID Card Holder Login</span></li>
                      <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> <span>QR Attendance, Hindi Voice Alerts, Core Fees &amp; Default Website</span></li>
                    </ul>

                    <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 p-2.5 space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Lite Mein Kya Nahi Milega (Locked):
                      </p>
                      <ul className="space-y-1 text-[11px] text-rose-800/90 dark:text-rose-200/90">
                        <li className="flex items-start gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" /> <span>No 0.2s AI Face Attendance Kiosk / Live Face ID</span></li>
                        <li className="flex items-start gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" /> <span>No Fee Tagada Auto-Caller &amp; Offline SIM Parent Caller ID</span></li>
                        <li className="flex items-start gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" /> <span>No Custom Website CMS, Gallery, Offer &amp; 60+ Print Designs</span></li>
                        <li className="flex items-start gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" /> <span>No Entrance Exam Hub, Class 1–12 Notes &amp; Video Library</span></li>
                        <li className="flex items-start gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" /> <span>No Walkie-Talkie, Calls, Live Bus GPS, Multi-Branch &amp; Play Store AAB</span></li>
                        <li className="flex items-start gap-1.5"><X className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" /> <span>Custom APK Developer Name Locked (ULTRA Only)</span></li>
                      </ul>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => sendWhatsApp("lite")}
                  className="mt-6 w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Select Lite ({fmtINR(litePrice)}/yr)
                </button>
              </div>
            )}

            {/* 2. ELITE YEARLY (Visible on all 5 tabs) */}
            {showEliteCard && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-amber-500 p-5 flex flex-col justify-between shadow-lg relative">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-black uppercase tracking-wider">
                    <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" /> BEST SELLER · ELITE
                    </span>
                    <span className="text-amber-700 dark:text-amber-300 flex items-center gap-1 whitespace-nowrap">
                      <Building2 className="w-3.5 h-3.5" /> 3 Branches (Combined)
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-1.5 tabular-nums">
                      <Crown className="w-5 h-5 text-amber-500 shrink-0" />
                      Elite Yearly ({selectedSlabLabel} {selectedSlab >= 5000 ? "Students" : "Std"})
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Complete automation suite — up to 3 Branches (sab mila kar {selectedSlabLabel} students), AI Face ID, Tagada Caller &amp; 60 Print Layouts.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-amber-200/70 dark:border-amber-900/50 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-500 dark:text-slate-400">Standard MRP:</span>
                      <span className="line-through text-rose-600 dark:text-rose-400 font-black tabular-nums">
                        {fmtINR(elitePricing.mrp)}/yr
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEliteBillingMode("new")}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          eliteBillingMode === "new"
                            ? "bg-amber-500 text-slate-950 border-amber-600"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <p className="text-[10px] font-black uppercase">1st Year Offer</p>
                        <p className="text-lg font-black leading-tight tabular-nums">{fmtINR(elitePricing.firstYear)}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEliteBillingMode("renewal")}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          eliteBillingMode === "renewal"
                            ? "bg-emerald-600 text-white border-emerald-700"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <p className="text-[10px] font-black uppercase">Yearly Renewal</p>
                        <p className="text-lg font-black leading-tight tabular-nums">{fmtINR(elitePricing.renewal)}</p>
                      </button>
                    </div>

                    <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                      {eliteBillingMode === "new"
                        ? `Save ${fmtINR(eliteDiscount)} in 1st Year · ≈ ₹${perStudentMonth(elitePricing.firstYear, selectedSlab)}/student/mo`
                        : `Annual Renewal ${fmtINR(elitePricing.renewal)}/yr · ≈ ₹${perStudentMonth(elitePricing.renewal, selectedSlab)}/student/mo`}
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-800 dark:text-slate-200 font-medium pt-1">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-600 shrink-0" />
                      <span><strong>Personal Native .APK + Dedicated Domain + Own Gmail OTP</strong></span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-amber-600 shrink-0" />
                      <span><strong>Up to 3 Branches</strong> ({selectedSlabLabel} combined students pool)</span>
                    </li>
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-600 shrink-0" /> 📞 Fee Tagada Caller, Offline Caller ID &amp; Walkie-Talkie</li>
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-600 shrink-0" /> 🤖 0.2s AI Face Attendance Kiosk + Live Face ID + Voice Alerts</li>
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-600 shrink-0" /> 🎨 60+ ID, Admit, Marksheet (A4 2-Side) &amp; Receipt Layouts</li>
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-600 shrink-0" /> 🌐 Custom Website CMS + Class 1–12 Notes + 17,500+ Exam Qs</li>
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-600 shrink-0" /> 🛡️ Principal Discount Approval + Audit Logs + Live Bus GPS</li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => sendWhatsApp("elite")}
                  className="mt-6 w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
                >
                  <Crown className="w-4 h-4" />
                  Activate Elite ({fmtINR(elitePrice)}/yr)
                </button>
              </div>
            )}

            {/* 3. ULTRA WHITE-LABEL (Visible on 2,000 & Unlimited tabs) */}
            {showUltraCard && (
              <div className="bg-slate-900 dark:bg-black text-white rounded-2xl border border-slate-700 dark:border-slate-800 p-5 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-black uppercase tracking-wider">
                    <span className="text-rose-400">💎 ULTRA WHITE-LABEL</span>
                    <span className="text-slate-300 flex items-center gap-1 whitespace-nowrap">
                      <Layers className="w-3.5 h-3.5" /> Unlimited Branches
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-black text-white tabular-nums">
                      Own Brand Domain + APK ({selectedSlabLabel} Std)
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      2,000+ &amp; multi-campus groups ke liye apna domain, apna Play Store App icon, 4 ID logins aur Unlimited Branches.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-800 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setUltraBillingMode("new")}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          ultraBillingMode === "new"
                            ? "bg-rose-600 text-white border-rose-500"
                            : "bg-slate-800/70 border-slate-700 text-slate-300"
                        }`}
                      >
                        <p className="text-[10px] font-black uppercase">1st Year ERP</p>
                        <p className="text-base font-black leading-tight tabular-nums">₹3,00,000</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setUltraBillingMode("renewal")}
                        className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                          ultraBillingMode === "renewal"
                            ? "bg-emerald-600 text-white border-emerald-500"
                            : "bg-slate-800/70 border-slate-700 text-slate-300"
                        }`}
                      >
                        <p className="text-[10px] font-black uppercase">Yearly Renewal</p>
                        <p className="text-base font-black leading-tight tabular-nums">₹2,00,000</p>
                      </button>
                    </div>

                    {/* Optional Dedicated Agent Add-On */}
                    <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-3 space-y-2">
                      <label className="flex items-start justify-between gap-2 cursor-pointer">
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={includeAgentAddon}
                            onChange={(e) => setIncludeAgentAddon(e.target.checked)}
                            className="mt-0.5 rounded accent-amber-500"
                          />
                          <div>
                            <p className="text-xs font-black text-amber-300 flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5" /> Add Dedicated ERP Agent
                            </p>
                            <p className="text-[11px] text-slate-300 tabular-nums">
                              {ultraBillingMode === "renewal" ? "Year 2 Agent: +₹2,50,000/yr" : "Year 1 Agent: +₹2,00,000/yr"}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-black text-white tabular-nums">
                          {fmtINR(ultraTotalPrice)}
                        </span>
                      </label>

                      <button
                        type="button"
                        onClick={() => setShowAgentSchedule((v) => !v)}
                        className="w-full flex items-center justify-between text-[11px] font-bold text-slate-300 hover:text-white pt-1 border-t border-slate-700/80 cursor-pointer"
                      >
                        <span>5-Year Agent Cap Schedule (Max ₹4L/yr)</span>
                        {showAgentSchedule ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>

                      {showAgentSchedule && (
                        <div className="space-y-1 pt-1 text-[11px] tabular-nums">
                          {ULTRA_AGENT_SCHEDULE.map((row) => (
                            <div key={row.year} className="flex items-center justify-between text-slate-300">
                              <span>{row.label}</span>
                              <span>
                                ERP {fmtINR(row.erp)} + Agent {fmtINR(row.agent)} ={" "}
                                <strong className="text-amber-300">{fmtINR(row.total)}</strong>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-200 pt-1">
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-amber-400 shrink-0" /> <strong>Unlimited Students &amp; Unlimited Branches</strong></li>
                    <li className="flex items-center gap-2"><Globe className="w-4 h-4 text-amber-400 shrink-0" /> Own Custom Domain (.com / .in / .org) + Own Gmail OTP</li>
                    <li className="flex items-center gap-2"><Smartphone className="w-4 h-4 text-amber-400 shrink-0" /> Personal .APK + Custom Developer Credit + Play Store AAB + 4 ID Logins</li>
                    <li className="flex items-center gap-2"><Cpu className="w-4 h-4 text-amber-400 shrink-0" /> 100% Old Data Migration + On-Site Training</li>
                    <li className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" /> All Elite Automation (Face ID, Tagada, GPS) + Priority Support</li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => sendWhatsApp("ultra")}
                  className="mt-6 w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Book ULTRA ({fmtINR(ultraTotalPrice)}/yr)
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Step 3: Full Detailed Comparison: Lite vs Elite vs Ultra */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                Full Detailed Comparison: ⚡ Lite vs 👑 Elite vs 💎 ULTRA
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dekhein kaun-kaun se features Lite mein locked hain aur Elite / ULTRA lene par unlock hote hain.
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
              {[
                { key: "all", label: `All Features (${COMPARISON_ROWS.length})` },
                { key: "lite_locked", label: "Lite me Locked 🔒" },
                { key: "elite_unlocks", label: "Elite Unlocks 👑" },
                { key: "ultra_only", label: "Ultra Exclusives 💎" },
              ].map((tab) => {
                const active = compareFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCompareFilter(tab.key as ComparisonFilter)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[720px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200">
                  <th className="p-3.5 text-left font-black w-[28%]">Module &amp; Feature</th>
                  <th className="p-3.5 text-left font-black text-blue-700 dark:text-blue-400 w-[23%]">
                    ⚡ Lite Yearly (200–2,000 Std)
                  </th>
                  <th className="p-3.5 text-left font-black text-amber-700 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/20 w-[26%]">
                    👑 Elite Yearly (200–Unlimited)
                  </th>
                  <th className="p-3.5 text-left font-black text-rose-700 dark:text-rose-400 w-[23%]">
                    💎 ULTRA White-Label (2,000+)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                <tr className="bg-slate-50/50 dark:bg-slate-900/60">
                  <td className="p-3.5 font-black text-slate-900 dark:text-white">
                    Selected ({selectedSlabLabel} Std) Yearly Tariff
                  </td>
                  <td className="p-3.5 font-black text-blue-700 dark:text-blue-400">
                    {showLiteCard ? `${fmtINR(litePrice)} / yr` : "Max 2,000 Students Only"}
                  </td>
                  <td className="p-3.5 font-black text-amber-700 dark:text-amber-300 bg-amber-50/35 dark:bg-amber-950/15">
                    {fmtINR(elitePricing.firstYear)} 1st Yr · {fmtINR(elitePricing.renewal)} Renewal
                  </td>
                  <td className="p-3.5 font-black text-rose-700 dark:text-rose-400">
                    {showUltraCard ? "₹3,00,000 1st Yr · ₹2,00,000 Renewal" : "Unlocks at 2,000 & Unlimited"}
                  </td>
                </tr>

                {filteredComparisonRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="p-3.5 align-top">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        {row.category}
                      </p>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{row.label}</p>
                    </td>
                    <td className="p-3.5 align-top text-slate-600 dark:text-slate-300">
                      {row.lite === false ? (
                        <span className="inline-flex items-center gap-1.5 font-bold text-rose-600 dark:text-rose-400">
                          <X className="w-3.5 h-3.5 shrink-0" /> Locked (Not Included)
                        </span>
                      ) : (
                        <span className="font-medium leading-relaxed">{row.lite}</span>
                      )}
                    </td>
                    <td className="p-3.5 align-top bg-amber-50/35 dark:bg-amber-950/15 text-slate-900 dark:text-slate-100">
                      {row.elite === false ? (
                        <span className="inline-flex items-center gap-1.5 font-bold text-rose-600 dark:text-rose-400">
                          <Lock className="w-3.5 h-3.5 shrink-0" /> Locked (ULTRA Only)
                        </span>
                      ) : (
                        <span className="inline-flex items-start gap-1.5 font-semibold leading-relaxed">
                          <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>{row.elite}</span>
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 align-top text-slate-800 dark:text-slate-200">
                      <span className="inline-flex items-start gap-1.5 font-semibold leading-relaxed">
                        <CheckCircle2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <span>{row.ultra}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
