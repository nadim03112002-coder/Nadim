import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Globe,
  ListPlus,
  Loader2,
  Megaphone,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AnnualActivityCategory,
  AnnualActivityFrequency,
  AnnualActivityItem,
  AnnualActivityPlanConfig,
  AnnualActivityStatus,
  AnnualActivityWing,
  School,
  SchoolEventType,
  SchoolSession,
  SchoolTeacher,
} from "../../school-types";
import { saveNotice, saveSchoolEvent, updateSchool } from "../../school-firebase";
import { getDynamicAcademicSessionLabel } from "../../utils/safeBrowserActions";
import { sendSchoolPushNotification } from "../../utils/schoolPushClient";
import { getSavedSchoolLogo, isAppLogo } from "../../utils/schoolLogoUtils";
import { resolveTelegramUrl } from "../../services/telegramStorageService";
import { printElementInIframe } from "./AdmissionFormPrintModal";
import {
  ACADEMIC_MONTHS,
  ANNUAL_CATEGORY_META,
  ANNUAL_FREQUENCY_META,
  ANNUAL_WING_META,
  EXAM_RESULT_PRESETS,
  EXTRA_CURRICULAR_PRESETS,
  buildPresetAnnualActivityItem,
  buildStandardAnnualActivityTemplate,
  getOrderedAcademicMonths,
  isExamScheduleActivity,
  matchesStudentClassToWing,
  persistAnnualActivityCache,
  resolveAnnualActivityPlan,
  sortAnnualActivities,
  type CuratedActivityPreset,
} from "../../utils/annualActivityMaster";
import { getSessionStartMonthNum, resolveActiveSchoolSession } from "../../utils/reAdmissionUtils";

interface Props {
  school: School;
  activeSession?: SchoolSession | null;
  mode: "admin" | "teacher" | "student";
  teachers?: SchoolTeacher[];
  currentTeacherId?: string;
  currentTeacherName?: string;
  studentClassName?: string;
  actorName?: string;
  onSchoolUpdated?: (updated: School) => void;
  onBack?: () => void;
}

const EMPTY_FORM = (
  defaultMonth = 4,
  section: "activities" | "exams" = "activities"
): Partial<AnnualActivityItem> => ({
  title: "",
  titleHi: "",
  monthIndex: defaultMonth,
  date: "",
  weekSlot: section === "exams" ? "Term Exam" : "",
  category: section === "exams" ? "ACADEMIC" : "CULTURAL",
  frequency: section === "exams" ? "TERM_EXAM" : "MONTHLY",
  wing: "ALL",
  targetClasses: "Nursery - Class 12",
  inchargeTeacherId: "",
  inchargeTeacherName: "",
  venue: section === "exams" ? "Examination Hall / Classrooms" : "School Assembly Ground / Campus",
  description: "",
  notifyParents: true,
  notifyTeachers: true,
  showOnWebsite: true,
  status: "PLANNED",
});

function mapCategoryToEventType(cat: AnnualActivityCategory): SchoolEventType {
  if (cat === "ACADEMIC") return "EXAM";
  if (cat === "PTM_PARENT") return "RESULT_DAY";
  if (cat === "HOLIDAY") return "HOLIDAY";
  if (cat === "SAFETY_HEALTH") return "OFFICIAL_WORK";
  return "CELEBRATION";
}

export const AnnualActivityPlanManager: React.FC<Props> = ({
  school,
  activeSession: activeSessionProp,
  mode,
  teachers = [],
  currentTeacherId = "",
  currentTeacherName = "",
  studentClassName = "",
  actorName = "Principal",
  onSchoolUpdated,
  onBack,
}) => {
  const [sessionTick, setSessionTick] = useState(0);
  useEffect(() => {
    const onSessionsUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.schoolId && detail.schoolId !== school.id) return;
      setSessionTick((t) => t + 1);
    };
    window.addEventListener("sessions-updated", onSessionsUpdated);
    return () => window.removeEventListener("sessions-updated", onSessionsUpdated);
  }, [school.id]);

  const effectiveSession = useMemo(
    () => activeSessionProp || resolveActiveSchoolSession(school.id, school.activeSessionId),
    [activeSessionProp, school.id, school.activeSessionId, sessionTick]
  );
  const sessionStartMonth = getSessionStartMonthNum(effectiveSession);
  const orderedAcademicMonths = useMemo(
    () => getOrderedAcademicMonths(effectiveSession),
    [effectiveSession]
  );
  const cycleSpanLabel = useMemo(() => {
    const first = orderedAcademicMonths[0]?.name || "April";
    const last = orderedAcademicMonths[orderedAcademicMonths.length - 1]?.name || "March";
    return `${first} – ${last}`;
  }, [orderedAcademicMonths]);

  const sessionLabelDefault = effectiveSession?.name || getDynamicAcademicSessionLabel();
  const initialPlan = useMemo(() => resolveAnnualActivityPlan(school), [school]);

  const [plan, setPlan] = useState<AnnualActivityPlanConfig>(() => ({
    ...initialPlan,
    sessionLabel: initialPlan.sessionLabel || sessionLabelDefault,
  }));
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingEvents, setSyncingEvents] = useState(false);
  const [broadcastingId, setBroadcastingId] = useState<string | null>(null);

  // Section Splitter: Co-Curricular Annual Activities vs Exam & Result Schedule
  const [activeSection, setActiveSection] = useState<"activities" | "exams">("activities");
  const [isPresetsOpen, setIsPresetsOpen] = useState(false);

  // Filters
  const [selectedMonth, setSelectedMonth] = useState<number | "ALL">("ALL");
  const [selectedWing, setSelectedWing] = useState<AnnualActivityWing | "FILTER_ALL">("FILTER_ALL");
  const [onlyMyWing, setOnlyMyWing] = useState<boolean>(mode === "student" && Boolean(studentClassName));
  const [onlyMyIncharge, setOnlyMyIncharge] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<AnnualActivityCategory | "ALL">("ALL");
  const [selectedFrequency, setSelectedFrequency] = useState<AnnualActivityFrequency | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal Form
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<Partial<AnnualActivityItem>>(() => EMPTY_FORM(sessionStartMonth, "activities"));

  useEffect(() => {
    if (!hasUnsavedChanges) {
      const fresh = resolveAnnualActivityPlan(school);
      setPlan({
        ...fresh,
        sessionLabel: fresh.sessionLabel || sessionLabelDefault,
      });
    }
  }, [school, sessionLabelDefault, hasUnsavedChanges]);

  // Listen for cross-component updates
  useEffect(() => {
    const onUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (detail?.schoolId === school.id && detail?.plan && !hasUnsavedChanges) {
        setPlan(detail.plan);
      }
    };
    window.addEventListener("nst-annual-plan-updated", onUpdated);
    return () => window.removeEventListener("nst-annual-plan-updated", onUpdated);
  }, [school.id, hasUnsavedChanges]);

  const isAdmin = mode === "admin";
  const isTeacher = mode === "teacher";
  const isStudent = mode === "student";

  const sortedItems = useMemo(
    () => sortAnnualActivities(plan.items || [], sessionStartMonth),
    [plan.items, sessionStartMonth]
  );

  const coCurricularItems = useMemo(
    () => sortedItems.filter((item) => !isExamScheduleActivity(item)),
    [sortedItems]
  );

  const examResultItems = useMemo(
    () => sortedItems.filter((item) => isExamScheduleActivity(item)),
    [sortedItems]
  );

  const activeSectionItems = useMemo(
    () => (activeSection === "exams" ? examResultItems : coCurricularItems),
    [activeSection, examResultItems, coCurricularItems]
  );

  // Summary metrics
  const stats = useMemo(() => {
    const all = activeSectionItems;
    const weekly = all.filter((i) => i.frequency === "WEEKLY_SAT").length;
    const monthly = all.filter((i) => i.frequency === "MONTHLY" || i.frequency === "BIWEEKLY").length;
    const megaOrExam = all.filter((i) => i.frequency === "ANNUAL" || i.frequency === "TERM_EXAM").length;
    const examPapersCount = all.filter((i) => i.category === "ACADEMIC").length;
    const resultPtmCount = all.filter((i) => i.category === "PTM_PARENT").length;
    const completed = all.filter((i) => i.status === "COMPLETED").length;
    const myIncharge = isTeacher
      ? all.filter(
          (i) =>
            (currentTeacherId && i.inchargeTeacherId === currentTeacherId) ||
            (currentTeacherName &&
              i.inchargeTeacherName?.toLowerCase() === currentTeacherName.toLowerCase())
        ).length
      : 0;
    return {
      total: all.length,
      weekly,
      monthly,
      megaOrExam,
      examPapersCount,
      resultPtmCount,
      completed,
      myIncharge,
    };
  }, [activeSectionItems, isTeacher, currentTeacherId, currentTeacherName]);

  // Month counts map
  const monthCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of activeSectionItems) {
      map.set(item.monthIndex, (map.get(item.monthIndex) || 0) + 1);
    }
    return map;
  }, [activeSectionItems]);

  // Upcoming item spotlight
  const nextUpcoming = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const eligible = activeSectionItems.filter((item) => {
      if (item.status === "CANCELLED" || item.status === "COMPLETED") return false;
      if (isStudent && studentClassName && !matchesStudentClassToWing(studentClassName, item.wing)) {
        return false;
      }
      return Boolean(item.date && item.date >= today);
    });
    eligible.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    return eligible[0] || activeSectionItems[0] || null;
  }, [activeSectionItems, isStudent, studentClassName]);

  // Filtered list
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSectionItems.filter((item) => {
      if (selectedMonth !== "ALL" && item.monthIndex !== selectedMonth) return false;
      if (selectedCategory !== "ALL" && item.category !== selectedCategory) return false;
      if (selectedFrequency !== "ALL" && item.frequency !== selectedFrequency) return false;
      if (selectedWing !== "FILTER_ALL" && item.wing !== selectedWing) return false;
      if (isStudent && onlyMyWing && studentClassName && !matchesStudentClassToWing(studentClassName, item.wing)) {
        return false;
      }
      if (isTeacher && onlyMyIncharge) {
        const matchId = currentTeacherId && item.inchargeTeacherId === currentTeacherId;
        const matchName =
          currentTeacherName &&
          item.inchargeTeacherName?.toLowerCase() === currentTeacherName.toLowerCase();
        if (!matchId && !matchName) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.titleHi || ""} ${item.description || ""} ${item.weekSlot || ""} ${item.inchargeTeacherName || ""} ${item.targetClasses || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeSectionItems,
    selectedMonth,
    selectedCategory,
    selectedFrequency,
    selectedWing,
    isStudent,
    onlyMyWing,
    studentClassName,
    isTeacher,
    onlyMyIncharge,
    currentTeacherId,
    currentTeacherName,
    searchQuery,
  ]);

  // Group filtered items by session-ordered months
  const groupedByMonth = useMemo(() => {
    const groups: { month: (typeof ACADEMIC_MONTHS)[number]; items: AnnualActivityItem[] }[] = [];
    for (const m of orderedAcademicMonths) {
      if (selectedMonth !== "ALL" && m.monthIndex !== selectedMonth) continue;
      const monthItems = filteredItems.filter((it) => it.monthIndex === m.monthIndex);
      if (monthItems.length > 0 || selectedMonth === m.monthIndex) {
        groups.push({ month: m, items: monthItems });
      }
    }
    return groups;
  }, [filteredItems, selectedMonth, orderedAcademicMonths]);

  const persistPlanToCloud = async (nextPlan: AnnualActivityPlanConfig, toastMsg?: string) => {
    setSaving(true);
    try {
      const payload: AnnualActivityPlanConfig = {
        ...nextPlan,
        sessionLabel: nextPlan.sessionLabel || sessionLabelDefault,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName,
      };
      await updateSchool(school.id, { annualActivityPlan: payload });
      persistAnnualActivityCache(school.id, payload);
      setPlan(payload);
      setHasUnsavedChanges(false);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("nst-annual-plan-updated", {
            detail: { schoolId: school.id, plan: payload },
          })
        );
      }
      onSchoolUpdated?.({ ...school, annualActivityPlan: payload });
      if (toastMsg) toast.success(toastMsg);
    } catch (err: any) {
      toast.error(err?.message || "Annual Activity Plan save nahi ho saka");
    } finally {
      setSaving(false);
    }
  };

  const handleLoadMasterTemplate = async (replaceAll: boolean) => {
    const templateItems = buildStandardAnnualActivityTemplate(
      plan.sessionLabel || sessionLabelDefault,
      sessionStartMonth
    );
    let mergedItems: AnnualActivityItem[];
    if (replaceAll || (plan.items || []).length === 0) {
      mergedItems = templateItems;
    } else {
      const existingTitles = new Set(
        (plan.items || []).map((x) => `${x.monthIndex}:${x.title.trim().toLowerCase()}`)
      );
      const missing = templateItems.filter(
        (t) => !existingTitles.has(`${t.monthIndex}:${t.title.trim().toLowerCase()}`)
      );
      mergedItems = [...(plan.items || []), ...missing];
    }

    const nextPlan: AnnualActivityPlanConfig = {
      ...plan,
      sessionLabel: plan.sessionLabel || sessionLabelDefault,
      publishedToParents: true,
      publishedToWebsite: true,
      items: mergedItems,
    };
    await persistPlanToCloud(
      nextPlan,
      `${mergedItems.length} ${cycleSpanLabel} Master Activities load aur save ho gayin!`
    );
  };

  const handleOpenAdd = (sectionOverride?: "activities" | "exams") => {
    const targetSection = sectionOverride || activeSection;
    setEditingId(null);
    setFormState(EMPTY_FORM(selectedMonth === "ALL" ? sessionStartMonth : selectedMonth, targetSection));
    setIsEditorOpen(true);
  };

  const existingTitleMonthKeys = useMemo(
    () =>
      new Set(
        (plan.items || []).map(
          (x) => `${x.monthIndex}:${(x.title || "").trim().toLowerCase()}`
        )
      ),
    [plan.items]
  );

  const handleAddSinglePreset = async (preset: CuratedActivityPreset) => {
    const key = `${preset.monthIndex}:${preset.title.trim().toLowerCase()}`;
    if (existingTitleMonthKeys.has(key)) {
      toast.info("Yeh activity aapke calendar me pehle se maujood hai.");
      return;
    }
    const newItem = buildPresetAnnualActivityItem(
      preset,
      plan.sessionLabel || sessionLabelDefault,
      sessionStartMonth
    );
    const nextPlan: AnnualActivityPlanConfig = {
      ...plan,
      items: [...(plan.items || []), newItem],
    };
    await persistPlanToCloud(nextPlan, `"${preset.title}" calendar me add ho gayi!`);
  };

  const handleAddMissingPresets = async (presets: CuratedActivityPreset[], label: string) => {
    const missing = presets.filter(
      (p) => !existingTitleMonthKeys.has(`${p.monthIndex}:${p.title.trim().toLowerCase()}`)
    );
    if (missing.length === 0) {
      toast.info(`Sabhi ${label} pehle se calendar me maujood hain!`);
      return;
    }
    const created = missing.map((p) =>
      buildPresetAnnualActivityItem(
        p,
        plan.sessionLabel || sessionLabelDefault,
        sessionStartMonth
      )
    );
    const nextPlan: AnnualActivityPlanConfig = {
      ...plan,
      items: [...(plan.items || []), ...created],
    };
    setIsPresetsOpen(false);
    await persistPlanToCloud(
      nextPlan,
      `${created.length} nayi ${label} successfully add ho gayin!`
    );
  };

  const handleOpenEdit = (item: AnnualActivityItem) => {
    setEditingId(item.id);
    setFormState({ ...item });
    setIsEditorOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = String(formState.title || "").trim();
    if (!title) {
      toast.error("Activity ka naam zaroor likhein");
      return;
    }
    const wing = (formState.wing || "ALL") as AnnualActivityWing;
    const teacherObj = teachers.find((t) => t.id === formState.inchargeTeacherId);
    const resolvedTeacherName =
      teacherObj?.name || String(formState.inchargeTeacherName || "").trim() || undefined;

    const itemPayload: AnnualActivityItem = {
      id: editingId || `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      titleHi: String(formState.titleHi || "").trim() || undefined,
      monthIndex: Number(formState.monthIndex || 4),
      date: String(formState.date || "").trim() || undefined,
      weekSlot: String(formState.weekSlot || "").trim() || undefined,
      category: (formState.category || "CULTURAL") as AnnualActivityCategory,
      frequency: (formState.frequency || "MONTHLY") as AnnualActivityFrequency,
      wing,
      targetClasses: String(formState.targetClasses || "").trim() || ANNUAL_WING_META[wing].classesHint,
      inchargeTeacherId: formState.inchargeTeacherId || undefined,
      inchargeTeacherName: resolvedTeacherName,
      venue: String(formState.venue || "").trim() || undefined,
      description: String(formState.description || "").trim() || undefined,
      notifyParents: formState.notifyParents !== false,
      notifyTeachers: formState.notifyTeachers !== false,
      showOnWebsite: formState.showOnWebsite !== false,
      status: (formState.status || "PLANNED") as AnnualActivityStatus,
      createdAt: formState.createdAt || new Date().toISOString(),
    };

    const nextItems = editingId
      ? (plan.items || []).map((it) => (it.id === editingId ? itemPayload : it))
      : [...(plan.items || []), itemPayload];

    const nextPlan: AnnualActivityPlanConfig = { ...plan, items: nextItems };
    setIsEditorOpen(false);
    await persistPlanToCloud(
      nextPlan,
      editingId ? "Activity update ho gayi!" : "Nayi activity add ho gayi!"
    );
  };

  const handleDeleteItem = async (id: string) => {
    const nextItems = (plan.items || []).filter((it) => it.id !== id);
    await persistPlanToCloud({ ...plan, items: nextItems }, "Activity hata di gayi.");
  };

  const handleToggleStatus = async (item: AnnualActivityItem) => {
    const nextStatus: AnnualActivityStatus =
      item.status === "COMPLETED" ? "PLANNED" : "COMPLETED";
    const nextItems = (plan.items || []).map((it) =>
      it.id === item.id ? { ...it, status: nextStatus } : it
    );
    await persistPlanToCloud(
      { ...plan, items: nextItems },
      nextStatus === "COMPLETED" ? "Completed mark ho gaya!" : "Planned par wapas set hua."
    );
  };

  const handleSyncToMorningCalendar = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const datedFuture = sortedItems.filter(
      (i) => i.date && i.date >= today && i.status !== "CANCELLED"
    );
    if (datedFuture.length === 0) {
      toast.info("Upcoming dated activities nahi mili. Pehle dates ya Master Plan load karein.");
      return;
    }
    setSyncingEvents(true);
    try {
      const toSync = datedFuture.slice(0, 25);
      for (const act of toSync) {
        await saveSchoolEvent({
          id: `ann_sync_${act.id}`,
          schoolId: school.id,
          title: act.title,
          type: mapCategoryToEventType(act.category),
          date: act.date!,
          venue: act.venue || "School Campus",
          description: `${ANNUAL_WING_META[act.wing].shortLabel}${act.inchargeTeacherName ? ` • In-Charge: ${act.inchargeTeacherName}` : ""}${act.description ? ` — ${act.description}` : ""}`,
          targetAudience: act.notifyParents ? "WHOLE_SCHOOL" : "ALL_TEACHERS",
          createdBy: actorName,
          createdAt: new Date().toISOString(),
          autoMorningAlert: true,
        });
      }
      toast.success(
        `${toSync.length} upcoming activities Calendar & 6:00 AM Auto-Alert me sync ho gayin!`
      );
    } catch {
      toast.error("Calendar sync me error aaya");
    } finally {
      setSyncingEvents(false);
    }
  };

  const handleBroadcastActivity = async (item: AnnualActivityItem) => {
    setBroadcastingId(item.id);
    try {
      const monthName = ACADEMIC_MONTHS.find((m) => m.monthIndex === item.monthIndex)?.name || "";
      const dateStr = item.date || item.weekSlot || monthName;
      const bodyText =
        `📅 ${dateStr} (${ANNUAL_WING_META[item.wing].shortLabel})` +
        (item.inchargeTeacherName ? ` • In-charge: ${item.inchargeTeacherName}` : "") +
        (item.description ? ` — ${item.description}` : "");

      await saveNotice({
        id: `notice_act_${Date.now().toString(36)}`,
        schoolId: school.id,
        title: `🎯 Activity Alert: ${item.title}`,
        content: bodyText,
        type: "event",
        audience: "all",
        date: new Date().toISOString().split("T")[0],
        createdAt: new Date().toISOString(),
        createdBy: actorName,
      });

      await sendSchoolPushNotification({
        schoolId: school.id,
        schoolBroadcast: true,
        title: `🎯 [${school.name}] ${item.title}`,
        body: bodyText,
        type: "SCHOOL_NOTICE",
        urgent: false,
      });

      toast.success(`"${item.title}" ka notice Parents & Teachers ko bhej diya gaya!`);
    } catch {
      toast.error("Broadcast bhejne me error aaya");
    } finally {
      setBroadcastingId(null);
    }
  };

  const printProspectusRef = useRef<HTMLDivElement>(null);

  const handlePrintPdf = () => {
    if (printProspectusRef.current) {
      const title =
        activeSection === "exams"
          ? `${school.name || "School"} - Exam Schedule`
          : `${school.name || "School"} - Annual Activity Plan`;
      printElementInIframe(
        printProspectusRef.current,
        title,
        ".annual-plan-print-sheet { display: block !important; width: 100% !important; }",
        "portrait"
      );
      return;
    }
    try {
      window.print();
    } catch {
      toast.info("Browser Print menu (Ctrl+P) se Save as PDF karein.");
    }
  };

  const savedLogo = getSavedSchoolLogo(school.logoUrl, school.id);
  const hasLogo = Boolean(savedLogo && !isAppLogo(savedLogo));

  return (
    <div className="w-full min-w-0 max-w-6xl mx-auto space-y-3 sm:space-y-4">
      {/* ── SCREEN UI (Hidden during Print) ─────────────────────────────── */}
      <div className="w-full min-w-0 space-y-3 sm:space-y-4 print:hidden">
        {/* Top Action Bar */}
        <div className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition cursor-pointer"
                  aria-label="Back"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 break-words">
                  Session {plan.sessionLabel || sessionLabelDefault} · {cycleSpanLabel}
                </p>
                <h2 className="text-[15px] sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-snug break-words">
                  {activeSection === "exams"
                    ? "Exam & Result Schedule (परीक्षा व परिणाम कैलेंडर)"
                    : "Annual Activity Plan (वार्षिक गतिविधि कैलेंडर)"}
                </h2>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug break-words">
              {activeSection === "exams"
                ? "Unit Tests (PA-1/2/3), Half-Yearly, Pre-Board, Practicals, Admit Card & Result Declaration dates."
                : isAdmin
                  ? "Saturday Clubs, Assemblies, Sports, Festivals & Co-Curricular events — Exam schedule alag tab me hai."
                  : isTeacher
                    ? "Poore saal ki school activities, Saturday clubs aur aapki assigned duties."
                    : `${studentClassName ? `${studentClassName} · ` : ""}Poore academic year ki school activities, festivals aur holidays.`}
            </p>
          </div>

          <div
            className={`w-full lg:w-auto min-w-0 ${
              isAdmin ? "grid grid-cols-2 sm:flex sm:flex-wrap" : "flex flex-wrap"
            } items-center gap-1.5 sm:gap-2`}
          >
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={activeSectionItems.length === 0}
              className="h-8 px-2 sm:px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate sm:hidden">Print PDF</span>
              <span className="hidden sm:inline">
                {activeSection === "exams" ? "Print Exam Schedule" : "Print / PDF Prospectus"}
              </span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={handleSyncToMorningCalendar}
                  disabled={syncingEvents || sortedItems.length === 0}
                  className="h-8 px-2 sm:px-3 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/35 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
                  title="Upcoming dated activities ko 6:00 AM Auto-Alert Calendar me bhejein"
                >
                  {syncingEvents ? (
                    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate sm:hidden">6 AM Alerts</span>
                  <span className="hidden sm:inline">Sync 6 AM Alerts</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPresetsOpen(true)}
                  className="h-8 px-2 sm:px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-xs"
                  title="Ready-made Extra Activities ya Exam Dates 1-Click me jodein"
                >
                  <ListPlus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate sm:hidden">More Presets</span>
                  <span className="hidden sm:inline">
                    {activeSection === "exams" ? "Exam Presets" : "+ Extra Presets"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenAdd(activeSection)}
                  className="h-8 px-2 sm:px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate sm:hidden">
                    {activeSection === "exams" ? "Add Exam" : "Add New"}
                  </span>
                  <span className="hidden sm:inline">
                    {activeSection === "exams" ? "Add Exam / Result" : "Add Activity"}
                  </span>
                </button>

                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={() => persistPlanToCloud(plan, "Annual Activity Plan save ho gaya!")}
                    disabled={saving}
                    className="col-span-2 sm:col-span-1 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" /> : <Save className="w-3.5 h-3.5 shrink-0" />}
                    <span>Save Plan</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Dedicated Section Switcher: Annual Co-Curricular Activities vs Exam & Result Schedule */}
        <div className="w-full min-w-0 grid grid-cols-2 gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveSection("activities");
              setSelectedCategory("ALL");
              setSelectedFrequency("ALL");
            }}
            className={`px-3 py-2 rounded-lg sm:rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === "activities"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Annual Activities</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                activeSection === "activities"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              {coCurricularItems.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection("exams");
              setSelectedCategory("ALL");
              setSelectedFrequency("ALL");
            }}
            className={`px-3 py-2 rounded-lg sm:rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === "exams"
                ? "bg-amber-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Exam &amp; Result</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                activeSection === "exams"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
              }`}
            >
              {examResultItems.length}
            </span>
          </button>
        </div>

        {/* Admin Controls Strip: Visibility + 1-Click Master Load */}
        {isAdmin && (
          <div className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-2.5 sm:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] min-w-0">
              <div className="inline-flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
                <span className="font-semibold text-slate-500 dark:text-slate-400">Session</span>
                <input
                  type="text"
                  value={plan.sessionLabel || ""}
                  onChange={(e) => {
                    setPlan((p) => ({ ...p, sessionLabel: e.target.value }));
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="2026-27"
                  className="w-16 bg-transparent text-slate-900 dark:text-white font-mono text-[11px] font-bold focus:outline-none"
                />
              </div>

              <label
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer select-none transition-colors ${
                  plan.publishedToParents !== false
                    ? "bg-indigo-50/80 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                }`}
              >
                <input
                  type="checkbox"
                  checked={plan.publishedToParents !== false}
                  onChange={(e) => {
                    const next = { ...plan, publishedToParents: e.target.checked };
                    void persistPlanToCloud(
                      next,
                      e.target.checked ? "Student/Parent Portal par live!" : "Parent Portal se hide kiya gaya."
                    );
                  }}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 shrink-0"
                />
                <Users className="w-3 h-3 shrink-0" />
                <span className="font-semibold sm:hidden">Parent Portal</span>
                <span className="font-semibold hidden sm:inline">Parent/Student Portal Visible</span>
              </label>

              <label
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer select-none transition-colors ${
                  plan.publishedToWebsite !== false
                    ? "bg-emerald-50/80 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                    : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                }`}
              >
                <input
                  type="checkbox"
                  checked={plan.publishedToWebsite !== false}
                  onChange={(e) => {
                    const next = { ...plan, publishedToWebsite: e.target.checked };
                    void persistPlanToCloud(
                      next,
                      e.target.checked ? "Public Website par live!" : "Public Website se hide kiya gaya."
                    );
                  }}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 shrink-0"
                />
                <Globe className="w-3 h-3 shrink-0" />
                <span className="font-semibold sm:hidden">Public Site</span>
                <span className="font-semibold hidden sm:inline">Public Website Visible</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={() => handleLoadMasterTemplate(false)}
                disabled={saving}
                className={`h-8 px-2.5 sm:px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  sortedItems.length === 0 ? "col-span-2" : ""
                }`}
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate sm:hidden">
                  {sortedItems.length === 0 ? "Load 90+ Master Plan" : "Merge Master"}
                </span>
                <span className="hidden sm:inline">
                  {sortedItems.length === 0
                    ? "1-Click Load 90+ Master Activities"
                    : "Merge Missing Master Activities"}
                </span>
              </button>

              {sortedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleLoadMasterTemplate(true)}
                  disabled={saving}
                  className="h-8 px-2.5 sm:px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Standard 90+ Template se dates dobara reset karein"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate sm:hidden">Reset Standard</span>
                  <span className="hidden sm:inline">Reset to Standard</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* KPI Summary Strip + Next Spotlight */}
        {activeSectionItems.length > 0 && (
          <div className="w-full min-w-0 grid grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-2.5">
            <div className="min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {activeSection === "exams" ? "Total Exams & Results" : "Total Activities"}
                </p>
                <span className="text-[10px] text-slate-400">Apr–Mar</span>
              </div>
              <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                {stats.total}
              </p>
            </div>
            <div className="min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {activeSection === "exams" ? "Exams & Practicals" : "Saturday Clubs"}
                </p>
                <span className="text-[10px] text-slate-400">
                  {activeSection === "exams" ? "Tests" : "CCA"}
                </span>
              </div>
              <p className="text-lg sm:text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono tabular-nums mt-0.5">
                {activeSection === "exams" ? stats.examPapersCount : stats.weekly}
              </p>
            </div>
            <div className="min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {activeSection === "exams" ? "Result & Admit Card" : "Monthly & 2x"}
                </p>
                <span className="text-[10px] text-slate-400">PTM</span>
              </div>
              <p className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-0.5">
                {activeSection === "exams" ? stats.resultPtmCount : stats.monthly}
              </p>
            </div>
            <div className="min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {activeSection === "exams" ? "Completed" : "Mega & Annual"}
                </p>
                <span className="text-[10px] text-slate-400">{stats.completed} Done</span>
              </div>
              <p className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                {activeSection === "exams" ? stats.completed : stats.megaOrExam}
              </p>
            </div>
            <div className="col-span-2 lg:col-span-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3 flex flex-row lg:flex-col items-center lg:items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                  {isTeacher ? "My Duties" : activeSection === "exams" ? "Next Exam" : "Next Up"}
                </p>
                {isTeacher && stats.myIncharge > 0 ? (
                  <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                    {stats.myIncharge} Assigned
                  </p>
                ) : nextUpcoming ? (
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {nextUpcoming.title}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 mt-0.5">All updated</p>
                )}
              </div>
              {isTeacher && stats.myIncharge > 0 ? (
                <button
                  type="button"
                  onClick={() => setOnlyMyIncharge((v) => !v)}
                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0 hover:underline cursor-pointer"
                >
                  {onlyMyIncharge ? "Show All" : "My Duties →"}
                </button>
              ) : nextUpcoming ? (
                <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                  {nextUpcoming.date || nextUpcoming.weekSlot}
                </span>
              ) : null}
            </div>
          </div>
        )}

        {/* Empty State */}
        {activeSectionItems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 text-center space-y-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <div className="max-w-lg mx-auto space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {activeSection === "exams"
                  ? isAdmin
                    ? "Abhi Exam & Result Schedule set nahi hai"
                    : "Exam & Result Schedule jald update hoga"
                  : isAdmin
                    ? "Abhi Annual Activity Plan set nahi hai"
                    : "School Annual Activity Plan jald update hoga"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {activeSection === "exams"
                  ? isAdmin
                    ? "1-Click me Unit Tests (PA-1/2/3), Half-Yearly, Pre-Board, Admit Card aur Annual Result Day load karein ya khud add karein."
                    : "Jab School Admin Exam aur Result schedule publish karenge, tab saari dates yahan alag dikhai dengi."
                  : isAdmin
                    ? `1 click me ${cycleSpanLabel} tak 90+ Balanced School Activities load karein, ya Extra Activity Presets se nayi activities add karein.`
                    : "Jab School Admin Annual Activity Plan publish karenge, tab poore saal ka calendar yahan dikhai dega."}
              </p>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {sortedItems.length === 0 && (
                  <button
                    type="button"
                    onClick={() => handleLoadMasterTemplate(true)}
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>1-Click Load Standard Year Plan (90+ Items)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPresetsOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>{activeSection === "exams" ? "Load Exam & Result Presets" : "Browse Extra Activity Presets"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAdd(activeSection)}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{activeSection === "exams" ? "Add Custom Exam / Result" : "Add Custom Activity"}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* 12-Month Academic Strip */}
            <div className="w-full min-w-0 max-w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl p-2.5 sm:p-3 space-y-2.5 overflow-hidden">
              <div className="w-full min-w-0 max-w-full flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedMonth("ALL")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedMonth === "ALL"
                      ? "bg-slate-900 text-white dark:bg-indigo-600"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  All Year ({activeSectionItems.length})
                </button>
                {orderedAcademicMonths.map((m) => {
                  const cnt = monthCounts.get(m.monthIndex) || 0;
                  const active = selectedMonth === m.monthIndex;
                  return (
                    <button
                      key={m.monthIndex}
                      type="button"
                      onClick={() => setSelectedMonth(m.monthIndex)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                        active
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {m.shortName} ({cnt})
                    </button>
                  );
                })}
              </div>

              {/* Filter Bar */}
              <div className="w-full min-w-0 grid grid-cols-3 lg:grid-cols-5 gap-1.5 sm:gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="relative min-w-0 col-span-3 lg:col-span-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Activity, teacher ya keyword khojein..."
                    className="w-full min-w-0 pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                  />
                </div>

                <select
                  value={selectedWing}
                  onChange={(e) => setSelectedWing(e.target.value as AnnualActivityWing | "FILTER_ALL")}
                  className="w-full min-w-0 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="FILTER_ALL">Wing: All</option>
                  {(Object.keys(ANNUAL_WING_META) as AnnualActivityWing[]).map((w) => (
                    <option key={w} value={w}>
                      {ANNUAL_WING_META[w].shortLabel} ({ANNUAL_WING_META[w].classesHint})
                    </option>
                  ))}
                </select>

                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value as AnnualActivityCategory | "ALL")}
                  className="w-full min-w-0 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">Category: All</option>
                  {(Object.keys(ANNUAL_CATEGORY_META) as AnnualActivityCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {ANNUAL_CATEGORY_META[c].label}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedFrequency}
                  onChange={(e) => setSelectedFrequency(e.target.value as AnnualActivityFrequency | "ALL")}
                  className="w-full min-w-0 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">Frequency: All</option>
                  {(Object.keys(ANNUAL_FREQUENCY_META) as AnnualActivityFrequency[]).map((f) => (
                    <option key={f} value={f}>
                      {ANNUAL_FREQUENCY_META[f].label}
                    </option>
                  ))}
                </select>
              </div>

              {isStudent && studentClassName && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] min-w-0">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-medium min-w-0">
                    <input
                      type="checkbox"
                      checked={onlyMyWing}
                      onChange={(e) => setOnlyMyWing(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 shrink-0"
                    />
                    <span>Sirf meri class ({studentClassName}) ke hisab se filter karein</span>
                  </label>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Showing {filteredItems.length} of {activeSectionItems.length}
                  </span>
                </div>
              )}
            </div>

            {/* Month-by-Month Activity List */}
            {groupedByMonth.length === 0 ? (
              <div className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                Is filter me koi activity match nahi hui. Filters clear karke dekhein.
              </div>
            ) : (
              <div className="w-full min-w-0 space-y-4 sm:space-y-5">
                {groupedByMonth.map(({ month, items }) => (
                  <section
                    key={month.monthIndex}
                    className="w-full min-w-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
                  >
                    <div className="px-3.5 sm:px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white break-words">
                          {month.name} ({month.nameHi})
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                          · {month.themeHeadline}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          {items.length} {activeSection === "exams" ? "Exam Events" : "Activities"}
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setFormState(EMPTY_FORM(month.monthIndex, activeSection));
                              setIsEditorOpen(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                          >
                            + Add {activeSection === "exams" ? "Exam" : "in"} {month.shortName}
                          </button>
                        )}
                      </div>
                    </div>

                    {items.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Is mahine me abhi koi activity nahi hai.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {items.map((item) => {
                          const cat = ANNUAL_CATEGORY_META[item.category] || ANNUAL_CATEGORY_META.CULTURAL;
                          const freq = ANNUAL_FREQUENCY_META[item.frequency] || ANNUAL_FREQUENCY_META.MONTHLY;
                          const wing = ANNUAL_WING_META[item.wing] || ANNUAL_WING_META.ALL;
                          const isCompleted = item.status === "COMPLETED";

                          return (
                            <div
                              key={item.id}
                              className={`p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors min-w-0 ${
                                isCompleted ? "opacity-75" : ""
                              }`}
                            >
                              <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                                <div className="w-20 sm:w-24 shrink-0 pt-0.5 min-w-0">
                                  <p className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white break-words">
                                    {item.date || item.weekSlot || month.shortName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {item.weekSlot && item.date ? item.weekSlot : freq.cadenceNote}
                                  </p>
                                </div>

                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                                    <h4
                                      className={`text-sm font-bold text-slate-900 dark:text-white break-words ${
                                        isCompleted ? "line-through" : ""
                                      }`}
                                    >
                                      {item.title}
                                    </h4>
                                    {isCompleted && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Done
                                      </span>
                                    )}
                                  </div>

                                  {item.titleHi && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300 font-medium break-words">
                                      {item.titleHi}
                                    </p>
                                  )}

                                  {item.description && (
                                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed break-words">
                                      {item.description}
                                    </p>
                                  )}

                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                                      {cat.label}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.targetClasses || wing.classesHint}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{freq.labelHi}</span>
                                    {item.inchargeTeacherName && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                                          In-Charge: {item.inchargeTeacherName}
                                        </span>
                                      </>
                                    )}
                                    {item.venue && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{item.venue}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {(isAdmin || isTeacher) && (
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-0 pt-1 sm:pt-0">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleStatus(item)}
                                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                        isCompleted
                                          ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                                      }`}
                                      title={isCompleted ? "Mark Planned" : "Mark Completed"}
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>{isCompleted ? "Done" : "Complete"}</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleBroadcastActivity(item)}
                                    disabled={broadcastingId === item.id}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    title="Parents & Teachers ko Notice/Push bhejein"
                                  >
                                    {broadcastingId === item.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Megaphone className="w-3 h-3 text-indigo-500" />
                                    )}
                                    <span className="hidden md:inline">Notify</span>
                                  </button>

                                  {isAdmin && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEdit(item)}
                                        className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                                        title="Edit"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteItem(item.id)}
                                        className="p-1.5 rounded-lg bg-slate-50 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 cursor-pointer"
                                        title="Delete"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── CLEAN PRINTABLE A4 ANNUAL PROSPECTUS (Shown strictly when printing) ── */}
      <div ref={printProspectusRef} className="annual-plan-print-sheet hidden print:block bg-white text-black p-4 text-xs">
        <div className="border-b-2 border-slate-900 pb-3 mb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {hasLogo && (
              <img
                src={resolveTelegramUrl(savedLogo)}
                alt={school.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain"
              />
            )}
            <div>
              <h1 className="text-lg font-black uppercase tracking-tight text-black">
                {school.name}
              </h1>
              <p className="text-[11px] text-slate-700">
                {school.address || "Official Academic Calendar"} {school.phone ? `· Ph: ${school.phone}` : ""}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm font-black text-black">
              {activeSection === "exams"
                ? "EXAMINATION & RESULT SCHEDULE"
                : "ANNUAL ACTIVITY PLAN"}
            </p>
            <p className="text-[11px] font-semibold text-slate-700">
              Session {plan.sessionLabel || sessionLabelDefault} · {activeSectionItems.length}{" "}
              {activeSection === "exams" ? "Exam Events" : "Activities"}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {orderedAcademicMonths.map((m) => {
            const items = activeSectionItems.filter((it) => it.monthIndex === m.monthIndex);
            if (items.length === 0) return null;
            return (
              <div key={m.monthIndex} className="break-inside-avoid">
                <h2 className="text-xs font-bold bg-slate-100 border border-slate-300 px-2.5 py-1 text-black">
                  {m.name} ({m.nameHi}) — {m.themeHeadline}
                </h2>
                <table className="w-full border-collapse border border-slate-300 text-[10px]">
                  <thead>
                    <tr className="bg-slate-50 text-left">
                      <th className="border border-slate-300 px-2 py-1 w-22">Date / Slot</th>
                      <th className="border border-slate-300 px-2 py-1">Activity Title</th>
                      <th className="border border-slate-300 px-2 py-1 w-28">Wing / Classes</th>
                      <th className="border border-slate-300 px-2 py-1 w-28">Category</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it) => (
                      <tr key={it.id}>
                        <td className="border border-slate-300 px-2 py-1 font-mono tabular-nums">
                          {it.date || it.weekSlot || m.shortName}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          <span className="font-bold text-black">{it.title}</span>
                          {it.titleHi ? ` (${it.titleHi})` : ""}
                          {it.inchargeTeacherName ? ` — In-Charge: ${it.inchargeTeacherName}` : ""}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {it.targetClasses || ANNUAL_WING_META[it.wing].classesHint}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {ANNUAL_CATEGORY_META[it.category]?.label}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-300 flex items-end justify-between text-[11px]">
          <p className="text-slate-700">
            Note: Dates may be adjusted per district/weather circulars with prior portal notification.
          </p>
          <div className="text-right">
            <p className="font-bold text-black">{school.principalName || "Principal"}</p>
            <p className="text-slate-600">Principal / Head of School</p>
          </div>
        </div>
      </div>

      {/* ── ADD / EDIT ACTIVITY MODAL ─────────────────────────────────── */}
      {isEditorOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {editingId
                  ? "Edit Activity / Schedule"
                  : activeSection === "exams"
                    ? "Add Exam / Result Milestone"
                    : "Add New Annual Activity"}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Activity Title (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.title || ""}
                    onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                    placeholder="e.g. Science Model Exhibition & Quiz"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Hindi Title (Optional)
                  </label>
                  <input
                    type="text"
                    value={formState.titleHi || ""}
                    onChange={(e) => setFormState((s) => ({ ...s, titleHi: e.target.value }))}
                    placeholder="उदा. विज्ञान मॉडल प्रदर्शनी"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Academic Month
                  </label>
                  <select
                    value={formState.monthIndex || sessionStartMonth}
                    onChange={(e) => setFormState((s) => ({ ...s, monthIndex: Number(e.target.value) }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {orderedAcademicMonths.map((m) => (
                      <option key={m.monthIndex} value={m.monthIndex}>
                        {m.name} ({m.nameHi})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Exact Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={formState.date || ""}
                    onChange={(e) => setFormState((s) => ({ ...s, date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Slot Label (e.g. 1st Saturday)
                  </label>
                  <input
                    type="text"
                    value={formState.weekSlot || ""}
                    onChange={(e) => setFormState((s) => ({ ...s, weekSlot: e.target.value }))}
                    placeholder="1st Saturday / Mid Term"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={formState.category || "CULTURAL"}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, category: e.target.value as AnnualActivityCategory }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {(Object.keys(ANNUAL_CATEGORY_META) as AnnualActivityCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {ANNUAL_CATEGORY_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Frequency
                  </label>
                  <select
                    value={formState.frequency || "MONTHLY"}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, frequency: e.target.value as AnnualActivityFrequency }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {(Object.keys(ANNUAL_FREQUENCY_META) as AnnualActivityFrequency[]).map((f) => (
                      <option key={f} value={f}>
                        {ANNUAL_FREQUENCY_META[f].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Class Wing
                  </label>
                  <select
                    value={formState.wing || "ALL"}
                    onChange={(e) => {
                      const nextWing = e.target.value as AnnualActivityWing;
                      setFormState((s) => ({
                        ...s,
                        wing: nextWing,
                        targetClasses: ANNUAL_WING_META[nextWing].classesHint,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {(Object.keys(ANNUAL_WING_META) as AnnualActivityWing[]).map((w) => (
                      <option key={w} value={w}>
                        {ANNUAL_WING_META[w].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Classes Note
                  </label>
                  <input
                    type="text"
                    value={formState.targetClasses || ""}
                    onChange={(e) => setFormState((s) => ({ ...s, targetClasses: e.target.value }))}
                    placeholder="Nursery - Class 5"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    In-Charge Teacher
                  </label>
                  {teachers.length > 0 ? (
                    <select
                      value={formState.inchargeTeacherId || ""}
                      onChange={(e) => {
                        const t = teachers.find((x) => x.id === e.target.value);
                        setFormState((s) => ({
                          ...s,
                          inchargeTeacherId: e.target.value,
                          inchargeTeacherName: t?.name || "",
                        }));
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    >
                      <option value="">-- Select In-Charge Teacher --</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={formState.inchargeTeacherName || ""}
                      onChange={(e) => setFormState((s) => ({ ...s, inchargeTeacherName: e.target.value }))}
                      placeholder="Teacher Name"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Venue / Preparation Details
                  </label>
                  <textarea
                    rows={2}
                    value={formState.description || ""}
                    onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                    placeholder="Activity rules, materials required, dress code..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.notifyParents !== false}
                    onChange={(e) => setFormState((s) => ({ ...s, notifyParents: e.target.checked }))}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Parent Portal &amp; Alert</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.showOnWebsite !== false}
                    onChange={(e) => setFormState((s) => ({ ...s, showOnWebsite: e.target.checked }))}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span>Show on Public Website</span>
                </label>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{editingId ? "Update" : "Save"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── QUICK ADD CURATED PRESETS MODAL (Extra Activities + Exam/Result) ── */}
      {isPresetsOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {activeSection === "exams"
                    ? "📝 Exam & Result Quick Presets"
                    : "✨ Extra Annual Activities Catalog"}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeSection === "exams"
                    ? "Unit Tests, Practicals, Pre-Boards, Admit Card & Result Days 1-click me jodein."
                    : "Nayi Co-Curricular activities (Robotics, Debate, Book Fair, Excursion, Safety Drills) 1-click me add karein."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPresetsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5">
              {(activeSection === "exams" ? EXAM_RESULT_PRESETS : EXTRA_CURRICULAR_PRESETS).map((preset) => {
                const alreadyAdded = existingTitleMonthKeys.has(
                  `${preset.monthIndex}:${preset.title.trim().toLowerCase()}`
                );
                const monthName =
                  ACADEMIC_MONTHS.find((m) => m.monthIndex === preset.monthIndex)?.name || "";
                const cat = ANNUAL_CATEGORY_META[preset.category] || ANNUAL_CATEGORY_META.CULTURAL;
                return (
                  <div
                    key={preset.key}
                    className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      alreadyAdded
                        ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50"
                        : "bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                          {monthName} · {preset.weekSlot}
                        </span>
                        <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                          {cat.label}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          · {ANNUAL_WING_META[preset.wing].shortLabel}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {preset.title}
                      </p>
                      <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {preset.titleHi}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {preset.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={saving || alreadyAdded}
                      onClick={() => void handleAddSinglePreset(preset)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        alreadyAdded
                          ? "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 cursor-default"
                          : "bg-indigo-600 hover:bg-indigo-500 text-white"
                      }`}
                    >
                      {alreadyAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => {
                  setIsPresetsOpen(false);
                  handleOpenAdd(activeSection);
                }}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                + Custom Entry Likhein
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPresetsOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void handleAddMissingPresets(
                      activeSection === "exams" ? EXAM_RESULT_PRESETS : EXTRA_CURRICULAR_PRESETS,
                      activeSection === "exams" ? "Exam & Result Events" : "Extra Activities"
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Add All Missing</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
