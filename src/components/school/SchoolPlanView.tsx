// @ts-nocheck
import React, { useMemo, useState } from "react";
import {
  ArrowLeft, Crown, Shield, Lock, CheckCircle2, XCircle,
  MessageSquare, ChevronDown, ChevronUp, BookOpen, Users, FileText,
  IndianRupee, Zap, X, Flame, Clock, Camera, QrCode, Globe,
  Smartphone, Building2, Star, Check, UserCheck, Layers
} from "lucide-react";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase";
import {
  ULTRA_YEARLY_PRICING,
  ULTRA_AGENT_SCHEDULE,
  formatStudentSlabLabel,
  getElitePricingForSlab,
  getLitePriceForSlab,
  getSchoolMaxBranches,
  getSchoolMaxStudents,
  isSchoolEliteCurriculum,
  type School,
  type SubscriptionTier,
} from "../../school-types";
import { ADMIN_WHATSAPP_NUMBER, SUPPORT_PHONE } from "../../constants";
import { safeOpenExternalUrl } from "../../utils/safeBrowserActions";
import { getVisibleSchoolRegNo } from "./feeReceiptUtils";
import { StudentCapacityDrawerModal } from "./StudentCapacityDrawerModal";

interface Props {
  school: School | null;
  schoolId: string;
  adminUid: string;
  onBack: () => void;
}

const fmtINR = (amt: number) => `₹${Math.round(amt || 0).toLocaleString("en-IN")}`;

const FEATURES = [
  { id: "personalapk",    icon: <Smartphone size={14} />,  shortLabel: "Personal .APK",        label: "Personal Native Android .APK (Name & Logo)",       liteShort: "Direct .APK",lite: "Direct .APK Download",          eliteShort: "Direct .APK", elite: "Direct .APK Download",                    ultraShort: "APK + Store", ultra: "Direct .APK + Play Store AAB" },
  { id: "domainotp",      icon: <Globe size={14} />,       shortLabel: "Domain & Gmail OTP",   label: "Dedicated Domain & Own School Gmail OTP",         liteShort: "Included",   lite: "Domain + Own Gmail OTP",        eliteShort: "Included",    elite: "Domain + Own Gmail OTP",                  ultraShort: ".com / .in",  ultra: "Custom .com/.in + Own Gmail OTP" },
  { id: "voiceguard",     icon: <Smartphone size={14} />,  shortLabel: "Hindi Voice Alerts",   label: "Lock-Screen Hindi Voice Alerts & Uninstall Guard",liteShort: "Voice Only", lite: "Hindi Voice Alerts",            eliteShort: "Full Guard",  elite: "Hindi Voice + Admin PIN Guard",           ultraShort: "Full Suite",  ultra: "Full Voice & Anti-Uninstall Suite" },
  { id: "students",       icon: <Users size={14} />,       shortLabel: "Student Pool",         label: "Student Capacity Pool",                           liteShort: "100–2k",     lite: "100 – 2,000 Students",          eliteShort: "100–Unlim.",  elite: "100 – Unlimited (All Branches Combined)", ultraShort: "2k–Unlim.",   ultra: "2,000 – Unlimited (Combined)" },
  { id: "branches",       icon: <Building2 size={14} />,   shortLabel: "Branches",             label: "Multi-Branch Management",                         liteShort: "1 Branch",   lite: "1 Branch Only",                 eliteShort: "3 Combined",  elite: "Up to 3 Branches (Combined Cap)",         ultraShort: "Unlimited",   ultra: "Unlimited Branches" },
  { id: "idlogins",       icon: <Users size={14} />,       shortLabel: "ID-Card Logins",       label: "Concurrent ID-Card Student Logins",               liteShort: "1 / ID",     lite: "1 Holder per ID Card",          eliteShort: "2 / ID",      elite: "2 Holders per ID Card",                   ultraShort: "4 / ID",      ultra: "4 Holders per ID Card" },
  { id: "attendance",     icon: <QrCode size={14} />,      shortLabel: "QR Attendance",        label: "QR Code Scan Attendance",                         liteShort: "✓",          lite: "Included",                      eliteShort: "✓",           elite: "Included",                                ultraShort: "✓",           ultra: "Included" },
  { id: "faceattendance", icon: <Camera size={14} />,      shortLabel: "AI Face Kiosk",        label: "AI Face Attendance (0.2s Kiosk + Face ID)",       liteShort: false,        lite: false,                           eliteShort: "✓",           elite: "Included",                                ultraShort: "Kiosk + Setup", ultra: "Kiosk + On-Site Setup" },
  { id: "templates",      icon: <FileText size={14} />,    shortLabel: "60+ Doc Layouts",      label: "60+ ID/Admit/Marksheet/Certificate/Fee Layouts",  liteShort: "1 Default",  lite: "1 Default Format Only",         eliteShort: "60+ Layouts", elite: "60+ Layouts (A4 2-Side & Cards)",         ultraShort: "Custom",      ultra: "Bespoke Custom Design" },
  { id: "entrance",       icon: <BookOpen size={14} />,    shortLabel: "Entrance Exam Hub",    label: "Entrance Exam Hub (17,500+ Qs) & 100-Set PDF",    liteShort: false,        lite: false,                           eliteShort: "✓",           elite: "Included",                                ultraShort: "✓ Full",      ultra: "Full Suite Included" },
  { id: "curriculum",     icon: <BookOpen size={14} />,    shortLabel: "Class 1–12 Notes",     label: "Class 1–12 Notes, Class Videos & Study Room",     liteShort: false,        lite: false,                           eliteShort: "Full Suite",  elite: "Full Academic Suite",                     ultraShort: "Full Suite",  ultra: "Full Academic Suite" },
  { id: "customwebsite",  icon: <Globe size={14} />,       shortLabel: "Custom CMS",           label: "Custom Website CMS, Gallery & Staff Showcase",    liteShort: false,        lite: false,                           eliteShort: "Full CMS",    elite: "Full Custom CMS",                         ultraShort: "Own Domain",  ultra: "Own Domain (.com/.in) + CMS" },
  { id: "fees",           icon: <IndianRupee size={14} />, shortLabel: "Fee & Principal Lock", label: "Fee Collection, Audit Logs & Principal Approval", liteShort: "Basic Slips",lite: "Standard Register + Slips",     eliteShort: "Full + Lock", elite: "Full Ledger + Principal Approval",        ultraShort: "Multi-Audit", ultra: "Multi-Branch Audit Suite" },
  { id: "walkie",         icon: <Smartphone size={14} />,  shortLabel: "Messenger & Calls",    label: "NSTA Messenger, Walkie-Talkie & Audio/Video Calls", liteShort: false,      lite: false,                           eliteShort: "Calls / Walkie", elite: "1-on-1 & Group Calls + Intercom",      ultraShort: "Full Suite",  ultra: "Full Campus Suite" },
  { id: "tagada",         icon: <Smartphone size={14} />,  shortLabel: "Tagada + Caller ID",   label: "Fee Tagada Caller & Offline SIM Parent Caller ID",liteShort: false,        lite: false,                           eliteShort: "9 Outcomes",  elite: "9 Outcomes + Sibling Detection",          ultraShort: "Priority",    ultra: "Full Tagada + Priority Support" },
  { id: "crm_gps",        icon: <Globe size={14} />,       shortLabel: "CRM & Live Bus GPS",   label: "Admission Enquiry CRM & Live Bus Driver GPS",     liteShort: false,        lite: false,                           eliteShort: "CRM + GPS",   elite: "Full Enquiry CRM + Live Bus GPS",         ultraShort: "Multi-Fleet", ultra: "Multi-Campus CRM & Fleet Suite" },
  { id: "apkdev",         icon: <Smartphone size={14} />,  shortLabel: "Custom Dev Name",      label: "Custom APK Developer Credit (DEVELOPED BY ...)",  liteShort: false,        lite: false,                           eliteShort: false,         elite: false,                                     ultraShort: "Unlocked",    ultra: "Unlocked (Own Developer Name)" },
  { id: "playstoreapp",   icon: <Smartphone size={14} />,  shortLabel: "Play Store AAB",       label: "Official Play Store Listing (.AAB) & Publishing", liteShort: false,        lite: false,                           eliteShort: false,         elite: false,                                     ultraShort: "Included",    ultra: "Official Play Store AAB" },
  { id: "agent",          icon: <UserCheck size={14} />,   shortLabel: "Migration & Training", label: "Data Migration, On-Site Training & Agent Option", liteShort: false,        lite: false,                           eliteShort: "Remote",      elite: "Remote Setup & Support",                  ultraShort: "On-Site",     ultra: "100% Migration + Training + Agent Cap ₹4L" },
];

const daysRemaining = (isoDate?: string): number => {
  if (!isoDate) return 0;
  const diff = new Date(isoDate).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 86400000));
};

const fmtDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "—";

type PlanEdition = "lite" | "elite" | "ultra";

export const SchoolPlanView: React.FC<Props> = ({ school, schoolId, adminUid, onBack }) => {
  const [showCompare, setShowCompare] = useState(true);
  const [contactMsg, setContactMsg]   = useState("");
  const [sending, setSending]         = useState(false);
  const [sent, setSent]               = useState(false);

  const [selectedSlab, setSelectedSlab] = useState<number>(500);
  const [ultraWithAgent, setUltraWithAgent] = useState<boolean>(false);

  const [buyingPlan, setBuyingPlan] = useState<{
    edition: PlanEdition;
    tier: SubscriptionTier;
    isElite: boolean;
    isRenewal: boolean;
    maxStudents: number;
    maxBranches: number;
    amount: number;
    agentAddOn?: boolean;
    title: string;
  } | null>(null);

  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutDone, setCheckoutDone] = useState(false);

  const sub = school?.subscription;
  const isActive = sub?.status === "active";
  // Renewal price only unlocks AFTER the school has already taken its 1st year subscription;
  // First-time buyers only see 1st Year price; existing/renewing schools only see Renewal price.
  const hasTakenFirstYear = Boolean(
    isActive || sub?.assignedAt || sub?.lastPaidDate || sub?.paidUntil || sub?.expiresAt || (sub?.yearlyAmount && sub.yearlyAmount > 0)
  );
  const tier = sub?.tier;
  const isSchoolElite = isSchoolEliteCurriculum(school);
  const isUltra = tier === "whitelabel_5000";
  const planLevel: "none" | "lite" | "elite" | "ultra" =
    !isActive ? "none" : isUltra ? "ultra" : isSchoolElite ? "elite" : "lite";

  const activeStudentsCap = getSchoolMaxStudents(school);
  const activeBranchesCap = getSchoolMaxBranches(school);
  const expiresAt = sub?.expiresAt || sub?.paidUntil;
  const days = daysRemaining(expiresAt);
  const expiringSoon = isActive && days > 0 && days <= 30;

  const planCfg = {
    none: {
      label: "No Yearly Plan Active",
      statusText: "INACTIVE",
      color: "from-slate-500 to-slate-600",
      bg: "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800",
      icon: <Lock size={20} className="text-slate-400" />,
      desc: "School yearly subscription active nahi hai. Neeche se student strength chunein aur sahi plan select karein.",
    },
    lite: {
      label: `Lite Yearly Plan (${formatStudentSlabLabel(activeStudentsCap)} Students · 1 Branch)`,
      statusText: "LITE YEARLY",
      color: "from-blue-600 to-indigo-600",
      bg: "bg-blue-50/60 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800",
      icon: <Shield size={20} className="text-blue-500" />,
      desc: `Up to ${formatStudentSlabLabel(activeStudentsCap)} Students · 1 Branch · Personal .APK + Domain + Own Gmail OTP + QR Attendance`,
    },
    elite: {
      label: `Elite Yearly Suite (${formatStudentSlabLabel(activeStudentsCap)} Students · ${activeBranchesCap} Branches Combined)`,
      statusText: "ELITE YEARLY",
      color: "from-amber-500 to-orange-500",
      bg: "bg-amber-50/70 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800",
      icon: <Crown size={20} className="text-amber-500" />,
      desc: "Personal .APK + Domain + Own Gmail OTP · 3 Branches · AI Face Attendance + Fee Tagada Caller + 60 Layouts + Custom CMS + Bus GPS",
    },
    ultra: {
      label: "ULTRA White-Label (Unlimited Students · Unlimited Branches)",
      statusText: "ULTRA WHITE-LABEL",
      color: "from-rose-600 to-amber-500",
      bg: "bg-slate-900 text-white border-rose-500/60",
      icon: <Crown size={20} className="text-rose-400" />,
      desc: "Unlimited Branches · Personal .APK + Play Store AAB + Custom .com/.in Domain + Own Gmail OTP + On-Site Training + Data Migration",
    },
  }[planLevel];

  const selectedSlabLabel = formatStudentSlabLabel(selectedSlab);
  const showLiteCard = selectedSlab <= 2000;
  const showUltraCard = selectedSlab >= ULTRA_YEARLY_PRICING.minStudents;
  const visibleCardCount = (showLiteCard ? 1 : 0) + 1 + (showUltraCard ? 1 : 0);

  const litePrice = getLitePriceForSlab(Math.min(2000, selectedSlab));
  const elitePricing = useMemo(() => getElitePricingForSlab(selectedSlab), [selectedSlab]);
  const elitePrice = hasTakenFirstYear ? elitePricing.renewal : elitePricing.firstYear;

  const ultraBase = hasTakenFirstYear ? ULTRA_YEARLY_PRICING.renewal : ULTRA_YEARLY_PRICING.firstYear;
  const ultraAgent = hasTakenFirstYear ? 250000 : 200000;
  const ultraTotal = ultraBase + (ultraWithAgent ? ultraAgent : 0);

  const handleInitiateBuy = (edition: PlanEdition) => {
    if (edition === "lite") {
      if (!showLiteCard) return;
      const t: SubscriptionTier =
        selectedSlab <= 300 ? "starter_200" : selectedSlab <= 500 ? "growth_500" : "lite";
      setBuyingPlan({
        edition: "lite",
        tier: t,
        isElite: false,
        isRenewal: hasTakenFirstYear,
        maxStudents: selectedSlab,
        maxBranches: 1,
        amount: litePrice,
        title: `⚡ LITE Yearly (${selectedSlabLabel} Students · 1 Branch)`,
      });
    } else if (edition === "elite") {
      setBuyingPlan({
        edition: "elite",
        tier: "enterprise_2000",
        isElite: true,
        isRenewal: hasTakenFirstYear,
        maxStudents: selectedSlab,
        maxBranches: 3,
        amount: elitePrice,
        title: `👑 ELITE Yearly (${selectedSlabLabel} Std Combined · ${hasTakenFirstYear ? "Yearly Renewal" : "1st Year Offer"} · 3 Branches)`,
      });
    } else {
      setBuyingPlan({
        edition: "ultra",
        tier: "whitelabel_5000",
        isElite: true,
        isRenewal: hasTakenFirstYear,
        maxStudents: selectedSlab >= 5000 ? 5000 : 2000,
        maxBranches: 9999,
        amount: ultraTotal,
        agentAddOn: ultraWithAgent,
        title: `💎 ULTRA White-Label (${selectedSlabLabel} Std · ${hasTakenFirstYear ? "Renewal ₹2L" : "1st Year ₹3L"}${ultraWithAgent ? " + Dedicated Agent" : ""})`,
      });
    }
    setCheckoutDone(false);
  };

  const handleConfirmCheckout = async () => {
    if (!buyingPlan) return;
    setCheckoutSubmitting(true);
    try {
      const id = `${schoolId}_${Date.now()}`;
      const visibleReg = getVisibleSchoolRegNo(school);
      await setDoc(doc(db, "schoolPlanRequests", id), {
        schoolId,
        schoolName: school?.name || "",
        schoolCode: visibleReg,
        adminUid,
        targetTier: buyingPlan.tier,
        isElite: buyingPlan.isElite,
        isRenewal: buyingPlan.isRenewal,
        maxStudents: buyingPlan.maxStudents,
        maxBranches: buyingPlan.maxBranches,
        agentAddOn: Boolean(buyingPlan.agentAddOn),
        duration: "1_year",
        amount: buyingPlan.amount,
        planTitle: buyingPlan.title,
        message: `School: ${school?.name}${visibleReg ? ` (${visibleReg})` : ""} ne ${buyingPlan.title} ${fmtINR(buyingPlan.amount)}/Year select kiya hai.`,
        requestedAt: serverTimestamp(),
        status: "pending",
      });
      setCheckoutDone(true);
    } catch (e) {
      console.error("Checkout request error:", e);
    }
    setCheckoutSubmitting(false);
  };

  const openWhatsAppCheckout = () => {
    if (!buyingPlan) return;
    const visibleReg = getVisibleSchoolRegNo(school);
    const text = encodeURIComponent(
      `*School Yearly Plan Request*\n\n` +
      `🏫 *School:* ${school?.name || "School"}\n` +
      (visibleReg ? `🔑 *Reg. No:* ${visibleReg}\n` : "") +
      `📦 *Selected Plan:* ${buyingPlan.title}\n` +
      `🏢 *Branches Allowed:* ${buyingPlan.maxBranches >= 9999 ? "Unlimited" : `${buyingPlan.maxBranches} (Combined Student Pool)`}\n` +
      `🗓️ *Billing:* Yearly Session (12 Months)\n` +
      `💰 *Amount:* ${fmtINR(buyingPlan.amount)}\n\n` +
      `Kripya hamare school ke liye ye yearly plan activate karein.`
    );
    safeOpenExternalUrl(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${text}`);
  };

  const sendRequest = async () => {
    if (!contactMsg.trim()) return;
    setSending(true);
    try {
      const id = `${schoolId}_${Date.now()}`;
      await setDoc(doc(db, "schoolPlanRequests", id), {
        schoolId,
        schoolName: school?.name || "",
        adminUid,
        currentPlan: planLevel,
        message: contactMsg.trim(),
        requestedAt: serverTimestamp(),
        status: "pending",
      });
      setSent(true);
      setContactMsg("");
    } catch (e) {
      console.error("Plan request error:", e);
    }
    setSending(false);
  };

  return (
    <div className="w-full min-w-0 pb-10 text-slate-800 dark:text-slate-100 space-y-3 sm:space-y-4">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 rounded-xl bg-slate-900/95 dark:bg-black/95 backdrop-blur-md border border-slate-800 px-3 sm:px-4 py-2.5">
        <div className="w-full flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
              title="Back"
            >
              <ArrowLeft size={16} />
            </button>
            <div className="min-w-0">
              <h1 className="text-xs font-black text-white tracking-wide truncate flex items-center gap-2">
                <span>Yearly Subscription Plans</span>
                {getVisibleSchoolRegNo(school) && (
                  <span className="text-[10px] text-indigo-300 font-mono font-bold">
                    · {getVisibleSchoolRegNo(school)}
                  </span>
                )}
              </h1>
              <p className="text-[10px] text-slate-400 truncate">{school?.name || "School ERP"}</p>
            </div>
          </div>

          <span className={`text-[11px] font-black whitespace-nowrap shrink-0 ${isActive ? "text-emerald-400" : "text-rose-400"}`}>
            {isActive ? "Active · Yearly" : "Inactive"}
          </span>
        </div>
      </div>

      <div className="w-full min-w-0 space-y-3 sm:space-y-4">
        {/* Current Active Plan Summary */}
        <div className={`rounded-xl border p-3 sm:p-3.5 ${planCfg.bg}`}>
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${planCfg.color} flex items-center justify-center text-white shrink-0`}>
                {planCfg.icon}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black truncate">{planCfg.label}</span>
                  <span className="text-[10px] font-black uppercase tracking-wider opacity-80">
                    · {planCfg.statusText}
                  </span>
                </div>
                <p className="text-[11px] opacity-80 mt-0.5">{planCfg.desc}</p>
              </div>
            </div>

            {isActive && expiresAt && (
              <div className="text-right shrink-0">
                <span className={`text-[10px] font-black tabular-nums inline-flex items-center gap-1 ${
                  expiringSoon ? "text-rose-500 animate-pulse" : "opacity-80"
                }`}>
                  <Clock size={11} /> {days}d left
                </span>
              </div>
            )}
          </div>

          {isActive && expiresAt && (
            <div className="mt-2.5 pt-2 border-t border-slate-200/40 dark:border-slate-700/60 flex items-center justify-between text-[10px]">
              <span className="opacity-80">
                Valid till: <strong className="tabular-nums">{fmtDate(expiresAt)}</strong>
              </span>
              {expiringSoon ? (
                <span className="font-black text-rose-500 flex items-center gap-1">
                  <Flame size={12} /> Jaldi renew karein!
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 size={11} /> System Online
                </span>
              )}
            </div>
          )}
        </div>

        {/* Sleek Single-Row Capacity Pack Selector */}
        <StudentCapacityDrawerModal
          selectedSlab={selectedSlab}
          onSelectSlab={setSelectedSlab}
          title="Student Capacity"
          hasTakenSubscription={hasTakenFirstYear}
        />

        {/* Eligible Tier Cards — Full Edge-to-Edge without double outer border */}
        <div className={`grid grid-cols-1 gap-3.5 sm:gap-4 ${visibleCardCount === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
          {/* LITE */}
          {showLiteCard && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between bg-white dark:bg-slate-900 shadow-2xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                  <span className="text-blue-600 dark:text-blue-400">⚡ LITE YEARLY</span>
                  <span className="text-slate-500">1 Branch Max</span>
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                    Lite ({selectedSlabLabel} Students)
                  </h3>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                      {fmtINR(litePrice)}
                    </p>
                    <span className="text-[11px] font-bold text-slate-500">
                      {hasTakenFirstYear ? "/ Yearly Renewal" : "/ 1st Year"}
                    </span>
                  </div>
                </div>
                <div className="space-y-2 pt-1">
                  <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <li className="flex items-start gap-1.5"><Check size={13} className="text-emerald-500 shrink-0 mt-0.5" /> <span><strong>Personal Native .APK</strong> (School Name &amp; Logo)</span></li>
                    <li className="flex items-start gap-1.5"><Check size={13} className="text-emerald-500 shrink-0 mt-0.5" /> <span><strong>Dedicated Domain</strong> + Own School Gmail OTP</span></li>
                    <li className="flex items-start gap-1.5"><Check size={13} className="text-emerald-500 shrink-0 mt-0.5" /> <span>1 Branch · QR Attendance · Hindi Voice · Core Fees</span></li>
                    <li className="flex items-start gap-1.5"><Check size={13} className="text-emerald-500 shrink-0 mt-0.5" /> <span>Default Website Only (1 Print Layout)</span></li>
                  </ul>
                  <div className="rounded-lg bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 p-2 space-y-0.5 text-[10.5px] text-rose-800 dark:text-rose-200">
                    <p className="font-black text-rose-700 dark:text-rose-300 flex items-center gap-1">
                      <Lock size={11} /> Lite Mein Nahi Milega (Locked):
                    </p>
                    <p>• No AI Face ID &amp; Fee Tagada / SIM Caller ID</p>
                    <p>• No Custom CMS, 60 Designs, Notes &amp; Entrance Exam</p>
                    <p>• No Live Bus GPS, Calls, 3 Branches &amp; Play Store AAB</p>
                    <p>• Custom APK Developer Name Locked (ULTRA Only)</p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleInitiateBuy("lite")}
                className="mt-5 w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-black transition cursor-pointer whitespace-nowrap"
              >
                {hasTakenFirstYear ? `Renew Lite (${fmtINR(litePrice)}/yr)` : `Select Lite (${fmtINR(litePrice)})`}
              </button>
            </div>
          )}

          {/* ELITE (HERO) */}
          <div className="rounded-2xl border-2 border-amber-500 p-4 sm:p-5 flex flex-col justify-between bg-amber-50/40 dark:bg-amber-950/15 shadow-md">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <Star size={11} className="fill-amber-500 text-amber-500" /> BEST SELLER · ELITE
                </span>
                <span className="text-amber-700 dark:text-amber-300">3 Branches Combined</span>
              </div>

              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5 tabular-nums">
                  <Crown size={16} className="text-amber-500 shrink-0" />
                  Elite Suite ({selectedSlabLabel} Std)
                </h3>

                <div className="mt-2.5 pt-2.5 border-t border-amber-300/50 dark:border-amber-800/50 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-600 dark:text-slate-300">
                      {hasTakenFirstYear ? "Yearly Renewal Rate:" : "1st Year Offer:"}
                    </span>
                    <span className="line-through text-rose-600 dark:text-rose-400 font-black tabular-nums text-[10px]">
                      MRP {fmtINR(elitePricing.mrp)}/yr
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                      {fmtINR(elitePrice)}
                    </span>
                    <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      {hasTakenFirstYear ? "/ Yearly Renewal" : "/ 1st Year"}
                    </span>
                  </div>
                </div>
              </div>

              <ul className="space-y-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 pt-1">
                <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-600 shrink-0" /> Personal .APK + Dedicated Domain + Own Gmail OTP</li>
                <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-600 shrink-0" /> 3 Branches ({selectedSlabLabel} Combined Students)</li>
                <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-600 shrink-0" /> Fee Tagada Caller + Smart Parent Caller ID + Bus GPS</li>
                <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-600 shrink-0" /> AI Face ID + Custom Website CMS + Class 1–12 Notes</li>
                <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-600 shrink-0" /> 60 Document Layouts + 17,500+ Entrance Exam Qs</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => handleInitiateBuy("elite")}
              className="mt-5 w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black transition cursor-pointer whitespace-nowrap"
            >
              {hasTakenFirstYear ? `Renew Elite (${fmtINR(elitePrice)}/yr)` : `Kharidein Elite (${fmtINR(elitePrice)})`}
            </button>
          </div>

          {/* ULTRA WHITE-LABEL (Shown on 2,000 & Unlimited) */}
          {showUltraCard && (
            <div className="rounded-2xl border border-slate-700 p-4 sm:p-5 flex flex-col justify-between bg-slate-900 dark:bg-black text-white shadow-md">
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                  <span className="text-rose-400 flex items-center gap-1"><Layers size={11} /> ULTRA WHITE-LABEL</span>
                  <span className="text-slate-300">Unlimited Branches</span>
                </div>
                <div>
                  <h3 className="text-sm font-black text-white tabular-nums">
                    ULTRA Domain + APK ({selectedSlabLabel} Std)
                  </h3>
                  <div className="mt-2 pt-2 border-t border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300 block">
                      {hasTakenFirstYear ? "Yearly Renewal ERP" : "1st Year ERP"}
                    </span>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-white tabular-nums">
                        {fmtINR(ultraBase)}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {hasTakenFirstYear ? "/ Yearly Renewal" : "/ 1st Year"}
                      </span>
                    </div>
                  </div>
                  <label className="mt-2.5 flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] cursor-pointer">
                    <span className="flex items-center gap-1.5 font-bold text-amber-300">
                      <input
                        type="checkbox"
                        checked={ultraWithAgent}
                        onChange={(e) => setUltraWithAgent(e.target.checked)}
                        className="accent-amber-500"
                      />
                      Dedicated Agent (+{fmtINR(ultraAgent)}/yr)
                    </span>
                    <span className="font-black tabular-nums">{fmtINR(ultraTotal)}</span>
                  </label>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-200 pt-1">
                  <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-400 shrink-0" /> Unlimited Students &amp; Unlimited Branches</li>
                  <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-400 shrink-0" /> Own .com/.in Domain + Own Gmail OTP + Personal .APK</li>
                  <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-400 shrink-0" /> Custom APK Developer Credit + Play Store AAB + On-Site Training</li>
                  <li className="flex items-center gap-1.5"><Check size={13} className="text-amber-400 shrink-0" /> All Elite Suite (AI Face, Tagada, GPS) · 4 ID Logins</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => handleInitiateBuy("ultra")}
                className="mt-5 w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition cursor-pointer whitespace-nowrap"
              >
                {hasTakenFirstYear ? `Renew ULTRA (${fmtINR(ultraTotal)}/yr)` : `Book ULTRA (${fmtINR(ultraTotal)})`}
              </button>
            </div>
          )}
        </div>

        {/* Comparison Table — Fits 100% on Mobile Portrait Screen without Horizontal Cut */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
          <button
            type="button"
            onClick={() => setShowCompare((v) => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition text-left"
          >
            <p className="text-[11px] sm:text-xs font-black text-slate-800 dark:text-slate-200 leading-snug">
              Full Yearly Comparison: ⚡ Lite vs 👑 Elite vs 💎 ULTRA (Complete Features)
            </p>
            {showCompare ? <ChevronUp size={15} className="text-slate-400 shrink-0" /> : <ChevronDown size={15} className="text-slate-400 shrink-0" />}
          </button>

          {showCompare && (
            <div className="border-t border-slate-100 dark:border-slate-800 w-full">
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-[37%]" />
                  <col className="w-[20%]" />
                  <col className="w-[22%]" />
                  <col className="w-[21%]" />
                </colgroup>
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800">
                    <th className="px-1.5 py-2 sm:px-3 sm:py-2.5 text-left text-[9px] sm:text-[11px] font-black">
                      <span className="sm:hidden">Feature</span>
                      <span className="hidden sm:inline">Feature / Yearly Plan</span>
                    </th>
                    <th className="px-1 py-2 sm:px-3 sm:py-2.5 text-center text-[9px] sm:text-[11px] font-black text-blue-600">
                      <span className="sm:hidden">⚡ Lite</span>
                      <span className="hidden sm:inline">⚡ Lite Yearly</span>
                    </th>
                    <th className="px-1 py-2 sm:px-3 sm:py-2.5 text-center text-[9px] sm:text-[11px] font-black text-amber-600">
                      <span className="sm:hidden">👑 Elite</span>
                      <span className="hidden sm:inline">👑 Elite (Hero)</span>
                    </th>
                    <th className="px-1 py-2 sm:px-3 sm:py-2.5 text-center text-[9px] sm:text-[11px] font-black text-rose-600">
                      <span className="sm:hidden">💎 ULTRA</span>
                      <span className="hidden sm:inline">💎 ULTRA (2,000+)</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 tabular-nums">
                  <tr className="bg-slate-50/50 dark:bg-slate-800/20">
                    <td className="px-1.5 py-2 sm:px-3 sm:py-2.5 text-[8.5px] sm:text-[11px] font-black text-slate-900 dark:text-white leading-tight">
                      {hasTakenFirstYear ? `Renewal (${selectedSlabLabel})` : `1st Year (${selectedSlabLabel})`}
                    </td>
                    <td className="px-1 py-2 sm:px-3 sm:py-2.5 text-center text-[8.5px] sm:text-[11px] font-black text-blue-600 leading-tight">
                      {showLiteCard ? fmtINR(litePrice) : "Max 2k"}
                    </td>
                    <td className="px-1 py-2 sm:px-3 sm:py-2.5 text-center text-[8.5px] sm:text-[11px] font-black text-amber-600 bg-amber-50/40 dark:bg-amber-950/15 leading-tight">
                      {fmtINR(elitePrice)}
                    </td>
                    <td className="px-1 py-2 sm:px-3 sm:py-2.5 text-center text-[8.5px] sm:text-[11px] font-black text-rose-600 leading-tight">
                      {fmtINR(ultraBase)}
                    </td>
                  </tr>
                  {FEATURES.map((f) => (
                    <tr key={f.id}>
                      <td className="px-1.5 py-1.5 sm:px-3 sm:py-2 text-[8.5px] sm:text-[11px] text-slate-700 dark:text-slate-300 font-semibold leading-tight break-words">
                        <span className="sm:hidden">{f.shortLabel}</span>
                        <span className="hidden sm:inline">{f.label}</span>
                      </td>
                      <td className="px-1 py-1.5 sm:px-3 sm:py-2 text-center text-[8px] sm:text-[11px] leading-tight break-words">
                        {typeof f.lite === "string" ? (
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            <span className="sm:hidden">{f.liteShort}</span>
                            <span className="hidden sm:inline">{f.lite}</span>
                          </span>
                        ) : f.lite ? (
                          <CheckCircle2 size={12} className="text-emerald-500 mx-auto" />
                        ) : (
                          <XCircle size={12} className="text-rose-400 mx-auto" />
                        )}
                      </td>
                      <td className="px-1 py-1.5 sm:px-3 sm:py-2 text-center text-[8px] sm:text-[11px] bg-amber-50/30 dark:bg-amber-950/10 leading-tight break-words">
                        {typeof f.elite === "string" ? (
                          <span className="font-black text-amber-700 dark:text-amber-300">
                            <span className="sm:hidden">{f.eliteShort}</span>
                            <span className="hidden sm:inline">{f.elite}</span>
                          </span>
                        ) : f.elite ? (
                          <CheckCircle2 size={12} className="text-emerald-500 mx-auto" />
                        ) : (
                          <XCircle size={12} className="text-slate-300 mx-auto" />
                        )}
                      </td>
                      <td className="px-1 py-1.5 sm:px-3 sm:py-2 text-center text-[8px] sm:text-[11px] leading-tight break-words">
                        {typeof f.ultra === "string" ? (
                          <span className="font-black text-rose-600 dark:text-rose-400">
                            <span className="sm:hidden">{f.ultraShort}</span>
                            <span className="hidden sm:inline">{f.ultra}</span>
                          </span>
                        ) : f.ultra ? (
                          <CheckCircle2 size={12} className="text-emerald-500 mx-auto" />
                        ) : (
                          <XCircle size={12} className="text-slate-300 mx-auto" />
                        )}
                      </td>
                    </tr>
                  ))}
                  {hasTakenFirstYear ? (
                    <tr className="bg-slate-50 dark:bg-slate-800/40">
                      <td colSpan={4} className="px-2 py-2 sm:px-3 sm:py-2.5 text-[8.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        <strong>ULTRA Agent Renewal Schedule:</strong>{" "}
                        {ULTRA_AGENT_SCHEDULE.filter((r) => r.year > 1).map((r) => `${r.label}: ${fmtINR(r.erp)} + Agent ${fmtINR(r.agent)} (${fmtINR(r.total)})`).join(" · ")}
                      </td>
                    </tr>
                  ) : (
                    <tr className="bg-slate-50 dark:bg-slate-800/40">
                      <td colSpan={4} className="px-2 py-2 sm:px-3 sm:py-2.5 text-[8.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        <strong>ULTRA 1st Year Dedicated Agent:</strong> ERP ₹3,00,000 + Agent ₹2,00,000 (Total ₹5,00,000)
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Custom Message Box */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="flex items-center gap-1.5 mb-1.5">
            <MessageSquare size={14} className="text-indigo-600 dark:text-indigo-400" />
            <p className="text-xs font-black text-slate-800 dark:text-slate-100">
              Koi Sawal ya Custom Quotation Chahiye?
            </p>
          </div>
          {sent ? (
            <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg px-2.5 py-2 border border-emerald-200 dark:border-emerald-800">
              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
              <p className="text-[11px] text-emerald-800 dark:text-emerald-200 font-bold">
                Message bhej diya gaya hai! Super Admin jald reply karenge.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <textarea
                value={contactMsg}
                onChange={(e) => setContactMsg(e.target.value)}
                placeholder="Jaise: Hamare 500 students hain, Elite Yearly plan activate karna hai."
                rows={2}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white placeholder:text-slate-400 resize-none focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
              <button
                type="button"
                onClick={sendRequest}
                disabled={sending || !contactMsg.trim()}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquare size={13} />
                <span>{sending ? "Bhej rahe hain…" : "Super Admin ko Message Bhejo"}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Checkout Modal */}
      {buyingPlan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3.5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
            <div className={`p-3.5 text-white flex items-center justify-between ${
              buyingPlan.edition === "elite"
                ? "bg-amber-600"
                : buyingPlan.edition === "ultra"
                ? "bg-rose-600"
                : "bg-blue-700"
            }`}>
              <div className="flex items-center gap-2">
                {buyingPlan.isElite ? <Crown size={18} /> : <Zap size={18} />}
                <div>
                  <h3 className="text-xs font-black leading-tight">{buyingPlan.title}</h3>
                  <p className="text-[10px] opacity-90">Yearly Session Plan (12 Months)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBuyingPlan(null)}
                className="p-1 rounded-full bg-white/20 hover:bg-white/30 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3.5 space-y-3">
              {checkoutDone ? (
                <div className="text-center py-3 space-y-2.5">
                  <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 size={26} />
                  </div>
                  <h4 className="text-sm font-black text-slate-800 dark:text-white">Yearly Request Sent!</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Request Super Admin ko bhej di gayi hai. Instant activation ke liye WhatsApp par share karein.
                  </p>
                  <button
                    type="button"
                    onClick={openWhatsAppCheckout}
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare size={15} /> WhatsApp for Activation
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuyingPlan(null)}
                    className="w-full py-1 text-slate-500 text-[11px] font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <>
                  <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-slate-500">School:</span>
                      <span className="font-bold truncate max-w-[170px]">{school?.name || "School"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Students Limit:</span>
                      <span className="font-bold">{formatStudentSlabLabel(buyingPlan.maxStudents)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Branches Limit:</span>
                      <span className="font-bold">
                        {buyingPlan.maxBranches >= 9999
                          ? "Unlimited"
                          : buyingPlan.maxBranches > 1
                          ? `${buyingPlan.maxBranches} (Combined Pool)`
                          : "1 Branch"}
                      </span>
                    </div>
                    <div className="border-t border-slate-200 dark:border-slate-700 pt-1.5 flex justify-between items-center">
                      <span className="font-black">Yearly Fee:</span>
                      <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                        {fmtINR(buyingPlan.amount)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={openWhatsAppCheckout}
                      className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare size={15} /> WhatsApp (+91 {SUPPORT_PHONE}) se Buy Karein
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmCheckout}
                      disabled={checkoutSubmitting}
                      className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} />
                      <span>{checkoutSubmitting ? "Submitting…" : "In-App Activation Request Bhejein"}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SchoolPlanView;
