import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Megaphone,
  Moon,
  Percent,
  Play,
  Save,
  UserX,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import type {
  School,
  SchoolNotificationRuleConfig,
  SchoolNotificationRuleKey,
  SchoolNotificationRulesMap,
} from "../../school-types";
import { resolveSchoolNotificationRules } from "../../school-types";
import { getSchoolNotificationRules, saveSchoolNotificationRules } from "../../school-firebase";
import { runSchoolAutomationRuleClient } from "../../utils/schoolAutomationEngine";
import { FeeManager } from "./FeeManager";

interface Props {
  schoolId: string;
  school?: School | null;
  sessionId: string;
  adminId: string;
  userRole: "SCHOOL_ADMIN" | "ACCOUNTANT";
  actorName: string;
  allowDiscountOverride?: boolean;
  maxDiscountLimitPct?: number;
  admissionAlerts?: any[];
  onOpenOnlineAdmissions?: () => void;
  onClearAdmissionAlerts?: () => void;
  onRulesSaved?: (rules: SchoolNotificationRulesMap) => void;
  onBack: () => void;
}

interface RuleCatalogItem {
  key: SchoolNotificationRuleKey;
  group: "exams" | "attendance_hw" | "fees" | "daily_system";
  title: string;
  subtitle: string;
  targetBadge: string;
  hasTime: boolean;
  canRunNow: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const RULE_CATALOG: RuleCatalogItem[] = [
  {
    key: "admitExamReminder",
    group: "exams",
    title: "Exam 1-Day Before Sitting Alert",
    subtitle: "Admit Card timetable ke hisab se sham ko batayega kal kis subject ka exam hai — 1st Sitting, 2nd Sitting ya Both Sittings aur time.",
    targetBadge: "Parents + Students",
    hasTime: true,
    canRunNow: true,
    icon: Calendar,
  },
  {
    key: "resultPublished",
    group: "exams",
    title: "Exam Result Published & Portal Lock Control",
    subtitle: "Marks / Result publish karte hi parents ko NSTA card + Push notification jaayega with direct marksheet check link.",
    targetBadge: "Parents + Students",
    hasTime: false,
    canRunNow: false,
    icon: Award,
  },
  {
    key: "absent3Day",
    group: "attendance_hw",
    title: "3 Din Lagatar Absent Alert",
    subtitle: "Koi student lagatar 3 working days absent rahe toh Parents ko warning aur Principal ko consolidated list auto bheji jaayegi.",
    targetBadge: "Parents & Principal",
    hasTime: true,
    canRunNow: true,
    icon: UserX,
  },
  {
    key: "homeworkEveningSummary",
    group: "attendance_hw",
    title: "Daily Evening Homework Summary",
    subtitle: "Aaj jin classes me homework mila hai unke parents ko sham ko ek single subject-wise summary reminder bheja jaata hai.",
    targetBadge: "Parents",
    hasTime: true,
    canRunNow: true,
    icon: BookOpen,
  },
  {
    key: "discountLastDay",
    group: "fees",
    title: "Fee Discount Last-Day / Due Date Reminder",
    subtitle: "School ke Discount Slabs (jaise 5 ya 10 tarikh chhoot) ke aakhiri din aur uske ek din pehle sirf unpaid parents ko yaad dilata hai.",
    targetBadge: "Unpaid Parents",
    hasTime: true,
    canRunNow: true,
    icon: Percent,
  },
  {
    key: "promisedFeeReminder",
    group: "fees",
    title: "Fee Tagada Promised Date Auto-Reminder",
    subtitle: "Calling ke dauran jis parent ne aaj ki date promise ki thi aur fee abhi tak baki hai, unhe subah automatic reminder jaata hai.",
    targetBadge: "Promised Parents",
    hasTime: true,
    canRunNow: true,
    icon: Wallet,
  },
  {
    key: "monthlyUnpaidFee",
    group: "fees",
    title: "Monthly Unpaid Fee Reminder",
    subtitle: "Current month ki fee baki hone par mahine me ek baar automated demand push bheja jaata hai.",
    targetBadge: "Unpaid Parents",
    hasTime: true,
    canRunNow: false,
    icon: CreditCard,
  },
  {
    key: "feeReceiptInstant",
    group: "fees",
    title: "Instant Fee Receipt & UPI Approval Notice",
    subtitle: "Payment complete hone ya UPI screenshot approve hote hi NSTA Desk slip + Push alert auto bhejta hai.",
    targetBadge: "Parents & Admin",
    hasTime: false,
    canRunNow: false,
    icon: CheckCircle2,
  },
  {
    key: "principalNightSummary",
    group: "daily_system",
    title: "Principal Night Summary Report",
    subtitle: "Raat ko Principal/Admin ko aaj ka Attendance %, Total ₹ Collection aur Pending UPI count ka 1-tap digest bhejta hai.",
    targetBadge: "Principal / Admin",
    hasTime: true,
    canRunNow: true,
    icon: Moon,
  },
  {
    key: "morningEventAlert",
    group: "daily_system",
    title: "Morning School Event & Staff Alert",
    subtitle: "Subah schedule ke hisab se aaj ke school events ka auto-reminder teachers aur staff ko bhejta hai.",
    targetBadge: "Teachers & Staff",
    hasTime: true,
    canRunNow: false,
    icon: Bell,
  },
  {
    key: "birthdayWish",
    group: "daily_system",
    title: "Auto Student Birthday Wish Card",
    subtitle: "Student ke birthday wale din subah official wish card NSTA Messenger par auto bhejta hai.",
    targetBadge: "Birthday Students",
    hasTime: true,
    canRunNow: false,
    icon: Megaphone,
  },
  {
    key: "attendanceInstant",
    group: "attendance_hw",
    title: "Instant Gate / Class Attendance Push & Voice",
    subtitle: "Face Kiosk ya Attendance register save hote hi Present / Absent / Late / Out alerts bhejta hai.",
    targetBadge: "Parents & Admin",
    hasTime: false,
    canRunNow: false,
    icon: AlertTriangle,
  },
];

const GROUP_LABELS: Record<RuleCatalogItem["group"], string> = {
  exams: "Exams & Marksheet",
  attendance_hw: "Attendance & Homework",
  fees: "Fees, Discount & Calling Follow-up",
  daily_system: "Daily Digest & Campus Alerts",
};

export const NotificationControlCenter: React.FC<Props> = ({
  schoolId,
  school,
  sessionId,
  adminId,
  userRole,
  actorName,
  allowDiscountOverride,
  maxDiscountLimitPct,
  admissionAlerts = [],
  onOpenOnlineAdmissions,
  onClearAdmissionAlerts,
  onRulesSaved,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<"automation" | "broadcast">("automation");
  const [rules, setRules] = useState<SchoolNotificationRulesMap>(() =>
    resolveSchoolNotificationRules(school?.notificationRules)
  );
  const [loadingRules, setLoadingRules] = useState(true);
  const [savingRules, setSavingRules] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [runningRule, setRunningRule] = useState<SchoolNotificationRuleKey | null>(null);
  const [lastFeedback, setLastFeedback] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setLoadingRules(true);
    getSchoolNotificationRules(schoolId)
      .then((loaded) => {
        if (active) {
          setRules(loaded);
          setDirty(false);
        }
      })
      .finally(() => {
        if (active) setLoadingRules(false);
      });
    return () => {
      active = false;
    };
  }, [schoolId]);

  const updateRule = (key: SchoolNotificationRuleKey, patch: Partial<SchoolNotificationRuleConfig>) => {
    setRules((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
      },
    }));
    setDirty(true);
  };

  const handleSaveAll = async () => {
    setSavingRules(true);
    try {
      const saved = await saveSchoolNotificationRules(schoolId, rules);
      setRules(saved);
      setDirty(false);
      onRulesSaved?.(saved);
      toast.success("Sabhi notification timing aur rules save ho gaye!");
    } catch {
      toast.error("Rules save karne me samasya aayi.");
    } finally {
      setSavingRules(false);
    }
  };

  const handleRunRuleNow = async (key: SchoolNotificationRuleKey) => {
    setRunningRule(key);
    try {
      if (dirty) {
        const saved = await saveSchoolNotificationRules(schoolId, rules);
        setRules(saved);
        setDirty(false);
        onRulesSaved?.(saved);
      }
      const res = await runSchoolAutomationRuleClient({
        schoolId,
        ruleKey: key,
        force: true,
        rulesOverride: rules,
      });
      setLastFeedback((prev) => ({ ...prev, [key]: res.summary }));
      setRules((prev) => ({
        ...prev,
        [key]: {
          ...prev[key],
          lastRunAt: new Date().toISOString(),
          lastRunSummary: res.summary,
        },
      }));
      if (res.sentCount > 0) {
        toast.success(`Executed: ${res.summary}`);
      } else {
        toast.info(res.summary);
      }
    } catch (err: any) {
      toast.error(err?.message || "Run fail hua.");
    } finally {
      setRunningRule(null);
    }
  };

  const enabledCount = useMemo(
    () => (Object.values(rules) as SchoolNotificationRuleConfig[]).filter((r) => r?.enabled).length,
    [rules]
  );

  const grouped = useMemo(() => {
    const order: RuleCatalogItem["group"][] = ["exams", "attendance_hw", "fees", "daily_system"];
    return order.map((g) => ({
      group: g,
      label: GROUP_LABELS[g],
      items: RULE_CATALOG.filter((item) => item.group === g),
    }));
  }, []);

  return (
    <div className="space-y-4">
      {admissionAlerts.length > 0 && (
        <div className="max-w-5xl mx-auto px-3 sm:px-5 pt-3">
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={onOpenOnlineAdmissions}
              className="font-bold text-emerald-900 dark:text-emerald-200 hover:underline cursor-pointer text-left flex items-center gap-2"
            >
              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black tabular-nums">
                {admissionAlerts.length}
              </span>
              <span>
                New Online Admission Alerts ({admissionAlerts[0]?.studentName || admissionAlerts[0]?.name || "Enquiry"}) — Tap to review
              </span>
            </button>
            <button
              type="button"
              onClick={onClearAdmissionAlerts}
              className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation & Mode Switcher */}
      <div className="max-w-5xl mx-auto px-3 sm:px-5 pt-2">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-500 shrink-0" />
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Notification Control Center
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {enabledCount} / {RULE_CATALOG.length} automated alerts ON • IST (India Time) schedule control
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activeTab === "automation" && (
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={savingRules || !dirty}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                    dirty
                      ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-default"
                  }`}
                >
                  {savingRules ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{savingRules ? "Saving..." : dirty ? "Save Settings" : "Saved"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Dashboard
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => setActiveTab("automation")}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-black transition cursor-pointer ${
                activeTab === "automation"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-amber-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Auto-Alerts &amp; Timing ({enabledCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("broadcast")}
              className={`min-h-[40px] px-3 rounded-lg text-xs font-black transition cursor-pointer ${
                activeTab === "broadcast"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-amber-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Manual Fee Alert &amp; Class Broadcast
            </button>
          </div>
        </div>
      </div>

      {activeTab === "automation" ? (
        <div className="max-w-5xl mx-auto px-3 sm:px-5 pb-10 space-y-6">
          {loadingRules ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
              <span>Notification rules load ho rahe hain...</span>
            </div>
          ) : (
            grouped.map((sec) => (
              <section key={sec.group} className="space-y-2.5">
                <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                  {sec.label}
                </h3>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-xs">
                  {sec.items.map((item) => {
                    const Icon = item.icon;
                    const cfg = rules[item.key];
                    const isRunning = runningRule === item.key;
                    const fb = lastFeedback[item.key] || cfg.lastRunSummary;
                    return (
                      <div
                        key={item.key}
                        className={`p-4 sm:p-5 transition-colors ${
                          cfg.enabled ? "bg-white dark:bg-slate-900" : "bg-slate-50/70 dark:bg-slate-950/60 opacity-85"
                        }`}
                      >
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0 flex-1">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                                cfg.enabled
                                  ? "bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-amber-400"
                                  : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-sm font-black text-slate-900 dark:text-white">{item.title}</h4>
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  · {item.targetBadge}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                {item.subtitle}
                              </p>

                              {/* Contextual per-rule sub-controls */}
                              {item.key === "resultPublished" && (
                                <label className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(cfg.blockResultIfFeeDue)}
                                    onChange={(e) => updateRule("resultPublished", { blockResultIfFeeDue: e.target.checked })}
                                    className="w-4 h-4 rounded border-slate-300 accent-indigo-600"
                                  />
                                  <span>Fee Baki hone par Result Check lock rakhein (Dues pay hone ke baad khule)</span>
                                </label>
                              )}

                              {item.key === "absent3Day" && (
                                <label className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={cfg.notifyPrincipal !== false}
                                    onChange={(e) => updateRule("absent3Day", { notifyPrincipal: e.target.checked })}
                                    className="w-4 h-4 rounded border-slate-300 accent-indigo-600"
                                  />
                                  <span>Principal ko bhi 3-din lagatar absent list bhejein</span>
                                </label>
                              )}

                              {item.key === "discountLastDay" && (
                                <label className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={cfg.includeDayBeforeDiscount !== false}
                                    onChange={(e) =>
                                      updateRule("discountLastDay", { includeDayBeforeDiscount: e.target.checked })
                                    }
                                    className="w-4 h-4 rounded border-slate-300 accent-indigo-600"
                                  />
                                  <span>Chhoot date se 1 din pehle bhi auto-reminder bhejein</span>
                                </label>
                              )}

                              {fb && (
                                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
                                  Last check: {fb}
                                  {cfg.lastRunAt
                                    ? ` (${new Date(cfg.lastRunAt).toLocaleTimeString("en-IN", {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })})`
                                    : ""}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Right Control Cluster: Time Picker + Run Now + ON/OFF */}
                          <div className="flex flex-wrap items-center gap-2.5 shrink-0 md:justify-end">
                            {item.hasTime && (
                              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <input
                                  type="time"
                                  value={cfg.time || "09:00"}
                                  disabled={!cfg.enabled}
                                  onChange={(e) => updateRule(item.key, { time: e.target.value })}
                                  className="bg-transparent text-xs font-mono font-bold tabular-nums focus:outline-none disabled:opacity-50"
                                  aria-label={`${item.title} IST Time`}
                                />
                              </label>
                            )}

                            {item.canRunNow && (
                              <button
                                type="button"
                                disabled={isRunning}
                                onClick={() => handleRunRuleNow(item.key)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                                title="Abhi check aur send karke test karein"
                              >
                                {isRunning ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                )}
                                <span>{isRunning ? "Running..." : "Run Now"}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              role="switch"
                              aria-checked={cfg.enabled}
                              onClick={() => updateRule(item.key, { enabled: !cfg.enabled })}
                              className={`min-h-[38px] min-w-[74px] px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                                cfg.enabled
                                  ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                                  : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700"
                              }`}
                            >
                              {cfg.enabled ? "ON" : "OFF"}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      ) : (
        <FeeManager
          key="fee_alert_tab"
          schoolId={schoolId}
          className="All Classes"
          schoolName={school?.name}
          school={school || undefined}
          sessionId={sessionId}
          adminId={adminId}
          userRole={userRole}
          actorName={actorName}
          allowDiscountOverride={allowDiscountOverride}
          maxDiscountLimitPct={maxDiscountLimitPct}
          initialTool="fee_alert"
          exitOnToolClose={true}
          onBack={onBack}
        />
      )}
    </div>
  );
};
