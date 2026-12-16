// @ts-nocheck
import React, { useState, useEffect, useMemo } from "react";
import {
  BookOpen, Plus, Calendar, CheckCircle2, Clock, FileText, Send,
  Share2, Trash2, Edit3, Image as ImageIcon, ChevronLeft, Filter,
  Users, AlertCircle, Sparkles, Check, Paperclip, MessageSquare
} from "lucide-react";
import type {
  School, SchoolClass, SchoolSubject, SchoolTeacher, SchoolStudent,
  DailyHomework, HomeworkSubmission
} from "../../school-types";
import { toast } from "sonner";
import { DirectUploadButton } from "../DirectUploadButton";
import { sendSchoolPushNotification } from "../../utils/schoolPushClient";
import { getDemoSchoolDataset } from "./demoDataStore";
import { loadSchoolSubcollection, syncSchoolSubcollection } from "../../utils/schoolCloudSync";
import { shouldUseDemoForSchool, hasCustomizedClassSubjects } from "../../school-firebase";
import { isCoachingInstitute } from "../../utils/instituteMode";
import { PeriodTeachingLogModal, type PeriodTeachingLogPrefill } from "./PeriodTeachingLogModal";
import { StudentDatewiseNotesView } from "./StudentDatewiseNotesView";
import { DEFAULT_SUBJECTS_BY_CLASS } from "./ClassCurriculumNotesManager";
import { PenTool } from "lucide-react";
import { resolveTelegramUrl, handleTelegramImageError } from "../../services/telegramStorageService";
import {
  type DailyRoutineSlotItem,
  type SubjectLessonPlan,
  type DailyTeachingLog,
  SYLLABUS_LOG_EVENT,
  getTodayIsoDate,
  getDayNameFromIso,
  loadDailyRoutineForDay,
  loadCurriculumLessons,
  loadDailyTeachingLogs,
  buildMergedLessonsForClassSubject,
  computeLessonPacingStats,
  classesMatch,
  subjectsMatch,
} from "../../utils/schoolSyllabusLogEngine";

const toSortableTime = (val: unknown): number => {
  if (!val) return 0;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof val === "object" && val !== null) {
    const obj = val as { seconds?: number; toMillis?: () => number };
    if (typeof obj.toMillis === "function") return obj.toMillis();
    if (typeof obj.seconds === "number") return obj.seconds * 1000;
  }
  return 0;
};

interface Props {
  school: School;
  classes: SchoolClass[];
  subjects?: SchoolSubject[];
  teachers?: SchoolTeacher[];
  currentRole: "ADMIN" | "TEACHER" | "STUDENT";
  currentStudent?: SchoolStudent;
  currentTeacherId?: string;
  currentTeacherName?: string;
  onBack?: () => void;
}

export const HomeworkManager: React.FC<Props> = ({
  school,
  classes = [],
  subjects = [],
  teachers = [],
  currentRole = "ADMIN",
  currentStudent,
  currentTeacherId,
  currentTeacherName = "Teacher",
  onBack
}) => {
  const safeClasses = useMemo(() => (Array.isArray(classes) ? classes : []), [classes]);
  const safeSubjects = useMemo(() => (Array.isArray(subjects) ? subjects : []), [subjects]);

  // Persistence key
  const storageKey = useMemo(() => `nst_school_homework_${school?.id || "default"}`, [school?.id]);
  const subStorageKey = useMemo(() => `nst_school_hw_submissions_${school?.id || "default"}`, [school?.id]);

  // Homework items list
  const [homeworkList, setHomeworkList] = useState<DailyHomework[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.warn("[HomeworkManager] Failed reading homework cache:", err);
    }
    if (shouldUseDemoForSchool(school?.id)) {
      return [
        {
          id: "hw-demo-1",
          schoolId: school?.id || "",
          classId: safeClasses[0]?.id || "cls-1",
          className: safeClasses[0]?.name || "Class 10",
          section: "A",
          subjectName: "Mathematics",
          teacherId: currentTeacherId || "tch-1",
          teacherName: currentTeacherName || "Class Teacher",
          title: "Exercise 4.2 - Quadratic Equations (Q1 to Q7)",
          description: "Solve all sub-parts of Question 1 to 7 in fair notebook. Remember to write step-by-step factorization.",
          assignedDate: new Date().toISOString().split("T")[0],
          dueDate: new Date(Date.now() + 86400000).toISOString().split("T")[0],
          status: "active",
          createdAt: new Date().toISOString()
        },
        {
          id: "hw-demo-2",
          schoolId: school?.id || "",
          classId: safeClasses[0]?.id || "cls-1",
          className: safeClasses[0]?.name || "Class 10",
          section: "A",
          subjectName: "Science (Physics)",
          teacherId: currentTeacherId || "tch-2",
          teacherName: "Faculty Science",
          title: "Ray Diagrams of Concave Mirrors",
          description: "Draw the 6 ray diagrams showing image formation for different object positions. Label Pole, Focus and Center of Curvature.",
          assignedDate: new Date().toISOString().split("T")[0],
          dueDate: new Date(Date.now() + 86400000).toISOString().split("T")[0],
          status: "active",
          createdAt: new Date().toISOString()
        }
      ];
    }
    return [];
  });

  // Student Submissions list
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>(() => {
    try {
      const saved = localStorage.getItem(subStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.warn("[HomeworkManager] Failed reading submissions cache:", err);
    }
    return [];
  });

  // Save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(homeworkList));
    } catch (err) {
      console.warn("[HomeworkManager] Failed saving homework cache:", err);
    }
  }, [homeworkList, storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(subStorageKey, JSON.stringify(submissions));
    } catch (err) {
      console.warn("[HomeworkManager] Failed saving submissions cache:", err);
    }
  }, [submissions, subStorageKey]);

  const [confirmDeleteHwId, setConfirmDeleteHwId] = useState<string | null>(null);
  const [hwTab, setHwTab] = useState<"notes_topics" | "classic_hw">("notes_topics");
  const [showTeachingModal, setShowTeachingModal] = useState(false);
  const [teachingModalPrefill, setTeachingModalPrefill] = useState<PeriodTeachingLogPrefill | null>(null);

  // Today's Routine + Unified Curriculum Ecosystem State (for Routine-First Homework Flow)
  const todayIso = useMemo(() => getTodayIsoDate(), []);
  const todayDayName = useMemo(() => getDayNameFromIso(todayIso), [todayIso]);
  const [todayRoutineSlots, setTodayRoutineSlots] = useState<DailyRoutineSlotItem[]>([]);
  const [savedLessons, setSavedLessons] = useState<SubjectLessonPlan[]>([]);
  const [teachingLogs, setTeachingLogs] = useState<DailyTeachingLog[]>([]);
  const [loadingRoutine, setLoadingRoutine] = useState(false);

  const loadRoutineEcosystem = React.useCallback(async () => {
    if (!school?.id) return;
    setLoadingRoutine(true);
    try {
      const [slots, ls, lg] = await Promise.all([
        currentRole === "STUDENT"
          ? Promise.resolve([])
          : loadDailyRoutineForDay(
              school.id,
              safeClasses,
              todayDayName,
              currentRole === "TEACHER"
                ? { teacherId: currentTeacherId, teacherName: currentTeacherName }
                : null
            ),
        loadCurriculumLessons(school.id),
        loadDailyTeachingLogs(school.id),
      ]);
      setTodayRoutineSlots(Array.isArray(slots) ? slots : []);
      setSavedLessons(Array.isArray(ls) ? ls : []);
      setTeachingLogs(Array.isArray(lg) ? lg : []);
    } catch (err) {
      console.warn("[HomeworkManager] Routine ecosystem load error:", err);
    } finally {
      setLoadingRoutine(false);
    }
  }, [school?.id, safeClasses, todayDayName, currentRole, currentTeacherId, currentTeacherName]);

  useEffect(() => {
    void loadRoutineEcosystem();
    const handler = () => {
      void loadRoutineEcosystem();
    };
    window.addEventListener(SYLLABUS_LOG_EVENT, handler);
    return () => window.removeEventListener(SYLLABUS_LOG_EVENT, handler);
  }, [loadRoutineEcosystem]);

  useEffect(() => {
    if (!school?.id) return;
    let active = true;
    loadSchoolSubcollection<DailyHomework>(school.id, "daily_homework", storageKey)
      .then((cloud) => {
        if (active && Array.isArray(cloud) && cloud.length > 0) setHomeworkList(cloud);
      })
      .catch((err) => console.warn("[HomeworkManager] Cloud homework load failed:", err));
    loadSchoolSubcollection<HomeworkSubmission>(school.id, "homework_submissions", subStorageKey)
      .then((cloudSubs) => {
        if (active && Array.isArray(cloudSubs) && cloudSubs.length > 0) setSubmissions(cloudSubs);
      })
      .catch((err) => console.warn("[HomeworkManager] Cloud submissions load failed:", err));
    return () => { active = false; };
  }, [school?.id, storageKey, subStorageKey]);

  // Filters
  const initialClass = currentStudent?.classId || (safeClasses[0]?.id || "ALL");
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>(initialClass);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>("ALL");
  const [showAddForm, setShowAddForm] = useState(false);

  // New Homework Form State
  const [formClassId, setFormClassId] = useState(safeClasses[0]?.id || "");
  const [formSubjectName, setFormSubjectName] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formDueDate, setFormDueDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 86400000);
    return tomorrow.toISOString().split("T")[0];
  });
  const [formAttachmentUrl, setFormAttachmentUrl] = useState("");

  useEffect(() => {
    if (!formClassId && safeClasses[0]?.id) {
      setFormClassId(safeClasses[0].id);
    }
  }, [formClassId, safeClasses]);

  // Unified subjects & merged lessons for the Quick Homework form
  const formSelectedClass = useMemo(
    () => safeClasses.find((c) => c.id === formClassId) || safeClasses[0] || null,
    [safeClasses, formClassId]
  );

  const formAvailableSubjects = useMemo(() => {
    const set = new Set<string>();
    const classSubjects = safeSubjects.filter((s) => !formClassId || s.classId === formClassId);
    classSubjects.forEach((s) => {
      if (s?.name) set.add(s.name);
    });
    const isCustomized = hasCustomizedClassSubjects(school?.id, formSelectedClass?.id || formClassId, formSelectedClass?.name);
    if (!isCoachingInstitute(school) && classSubjects.length === 0 && !isCustomized) {
      const rawClass = String(formSelectedClass?.name || "").trim();
      const clsKey = /nursery/i.test(rawClass)
        ? "Nursery"
        : /l\.?k\.?g|kg[\s-]?1/i.test(rawClass)
        ? "LKG"
        : /u\.?k\.?g|kg[\s-]?2/i.test(rawClass)
        ? "UKG"
        : (rawClass.match(/\d+/)?.[0] || "");
      if (clsKey && DEFAULT_SUBJECTS_BY_CLASS[clsKey]) {
        DEFAULT_SUBJECTS_BY_CLASS[clsKey].forEach((s) => {
          if (s?.name) set.add(s.name);
        });
      }
    }
    return Array.from(set);
  }, [safeSubjects, formClassId, formSelectedClass, school]);

  const formMergedLessons = useMemo(() => {
    if (!school?.id || !formSelectedClass || !formSubjectName.trim()) return [];
    return buildMergedLessonsForClassSubject({
      schoolId: school.id,
      classId: formSelectedClass.id,
      className: formSelectedClass.name,
      subjectName: formSubjectName.trim(),
      savedLessons,
    });
  }, [school?.id, formSelectedClass, formSubjectName, savedLessons]);

  const openTeachingModal = (
    mode: "lesson_teaching" | "exercise",
    slot?: DailyRoutineSlotItem | null
  ) => {
    if (slot) {
      setTeachingModalPrefill({
        classId: slot.classId,
        className: slot.className,
        section: slot.section,
        subjectName: slot.subjectName,
        periodNumber: slot.periodNumber,
        periodLabel: slot.periodLabel,
        periodTime:
          slot.startTime && slot.endTime ? `${slot.startTime}–${slot.endTime}` : "",
        teacherId: slot.teacherId || currentTeacherId,
        teacherName:
          currentRole === "TEACHER"
            ? currentTeacherName || slot.teacherName
            : slot.teacherName,
        date: todayIso,
        initialMode: mode,
      });
    } else {
      setTeachingModalPrefill({
        classId: safeClasses[0]?.id,
        className: safeClasses[0]?.name,
        teacherId: currentTeacherId,
        teacherName: currentTeacherName,
        date: todayIso,
        initialMode: mode,
      });
    }
    setShowTeachingModal(true);
  };

  // Student submission state
  const [submittingHwId, setSubmittingHwId] = useState<string | null>(null);
  const [submissionText, setSubmissionText] = useState("");
  const [submissionFileUrl, setSubmissionFileUrl] = useState("");

  // Filtered Homework list
  const filteredHomework = useMemo(() => {
    const safeList = Array.isArray(homeworkList) ? homeworkList : [];
    return safeList
      .filter((item) => {
        if (!item) return false;
        if (currentRole === "STUDENT" && currentStudent) {
          if (currentStudent.classId && item.classId !== currentStudent.classId) return false;
        } else if (selectedClassFilter !== "ALL" && item.classId !== selectedClassFilter) {
          return false;
        }
        if (selectedSubjectFilter !== "ALL" && item.subjectName !== selectedSubjectFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => toSortableTime(b.createdAt) - toSortableTime(a.createdAt));
  }, [homeworkList, currentRole, currentStudent, selectedClassFilter, selectedSubjectFilter]);

  // Add Homework Handler
  const handleCreateHomework = () => {
    if (!formTitle.trim()) {
      toast.error("Kripya Homework Title enter karein.");
      return;
    }

    const cls = safeClasses.find((c) => c.id === formClassId) || safeClasses[0] || {
      id: formClassId || "general",
      name: "General Class",
      section: "A",
    };
    const newHw: DailyHomework = {
      id: `hw-${Date.now()}`,
      schoolId: school?.id || "",
      classId: cls.id,
      className: cls.name,
      section: cls.section || "A",
      subjectName: formSubjectName.trim() || "General Studies",
      teacherId: currentTeacherId || "admin",
      teacherName: currentTeacherName,
      title: formTitle.trim(),
      description: formDescription.trim(),
      assignedDate: new Date().toISOString().split("T")[0],
      dueDate: formDueDate,
      attachmentUrl: formAttachmentUrl || undefined,
      status: "active",
      createdAt: new Date().toISOString()
    };

    const nextList = [newHw, ...(Array.isArray(homeworkList) ? homeworkList : [])];
    setHomeworkList(nextList);
    void syncSchoolSubcollection(school?.id, "daily_homework", nextList);
    setShowAddForm(false);
    setFormTitle("");
    setFormDescription("");
    setFormAttachmentUrl("");
    toast.success("Homework class ko publish ho gaya!");

    // Broadcast instant homework notification to all students in the class
    void sendSchoolPushNotification({
      schoolId: school.id,
      classId: cls.id,
      className: cls.name,
      classBroadcast: true,
      senderId: currentTeacherId || "STAFF_ADMIN",
      senderIds: [currentTeacherId, "STAFF_ADMIN", "school_admin"].filter((id): id is string => Boolean(id)),
      senderName: currentTeacherName || school.name || "Class Teacher",
      title: `📚 ${school.name || "School"} • ${cls.name} Homework`,
      body: `नया गृहकार्य (Homework): ${newHw.subjectName} — "${newHw.title}". जमा करने की अंतिम तिथि: ${newHw.dueDate || "कल"}।`,
      type: "HOMEWORK",
      url: `/?schoolPortal=1&classId=${cls.id}&schoolTab=homework`,
      urgent: true,
    });
  };

  // Delete Homework
  const handleDeleteHomework = (id: string) => {
    const nextList = homeworkList.filter(h => h.id !== id);
    setHomeworkList(nextList);
    setConfirmDeleteHwId(null);
    void syncSchoolSubcollection(school?.id, "daily_homework", nextList);
    toast.success("Homework delete kar diya gaya.");
  };

  // Submit Homework by Student
  const handleSubmitWork = (hwId: string) => {
    if (!submissionText.trim() && !submissionFileUrl) {
      toast.error("Kripya thoda vivran ya notebook photo upload karein.");
      return;
    }

    const newSub: HomeworkSubmission = {
      id: `sub-${Date.now()}`,
      homeworkId: hwId,
      schoolId: school.id,
      studentId: currentStudent?.id || "std-me",
      studentName: currentStudent?.name || "Student",
      rollNo: currentStudent?.rollNo || "",
      submittedAt: new Date().toISOString(),
      text: submissionText.trim(),
      fileUrl: submissionFileUrl || undefined,
      status: "submitted"
    };

    const nextSubs = [newSub, ...submissions.filter(s => !(s.homeworkId === hwId && s.studentId === newSub.studentId))];
    setSubmissions(nextSubs);
    void syncSchoolSubcollection(school?.id, "homework_submissions", nextSubs);
    setSubmittingHwId(null);
    setSubmissionText("");
    setSubmissionFileUrl("");
    toast.success("🎉 Homework successfully submit ho gaya!");
  };

  // Share Homework on WhatsApp (Clipboard copy for iframe safety)
  const handleShareWhatsApp = async (hw: DailyHomework) => {
    const text = `📚 *${school?.name || "School"} — Daily Homework*\n\n` +
      `📅 *Date:* ${hw.assignedDate} | *Due:* ${hw.dueDate}\n` +
      `🏫 *Class:* ${hw.className} ${hw.section ? `(${hw.section})` : ""}\n` +
      `📖 *Subject:* ${hw.subjectName}\n` +
      `✍️ *Teacher:* ${hw.teacherName}\n\n` +
      `📌 *Topic:* ${hw.title}\n` +
      `📝 *Details:* ${hw.description}\n` +
      (hw.attachmentUrl ? `📎 *Attachment:* ${hw.attachmentUrl}\n` : "") +
      `\nKripya sabhi chhatra apna homework samay par poora karein.`;

    try {
      await navigator.clipboard.writeText(text);
      toast.success("Homework message copy ho gaya! WhatsApp class group me paste karein.");
    } catch {
      toast.info("WhatsApp group me bhejne ke liye homework copy karein.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 pb-20">
      {/* Top Header */}
      <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white px-4 py-4 sm:py-6 shadow-md border-b border-purple-800/40">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-purple-500/20 text-purple-300 text-[11px] font-black uppercase tracking-wider border border-purple-400/30">
                  Daily Classwork & Homework
                </span>
                <span className="text-slate-300 text-xs font-semibold">
                  {currentRole === "STUDENT" ? "My Notebook Diary" : "Teacher Assignment Portal"}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white mt-0.5 flex items-center gap-2">
                <BookOpen className="w-6 h-6 text-purple-400" />
                <span>Daily Homework & Class Diary (गृहकार्य एवं डायरी)</span>
              </h1>
            </div>
          </div>

          {(currentRole === "ADMIN" || currentRole === "TEACHER") && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => openTeachingModal("lesson_teaching", null)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md transition active:scale-95 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>+ Extra / Manual Class</span>
              </button>
              <button
                type="button"
                onClick={() => openTeachingModal("exercise", null)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md transition active:scale-95 cursor-pointer"
              >
                <PenTool className="w-4 h-4" />
                <span>+ Exercise Pics</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHwTab("classic_hw");
                  setShowAddForm((p) => !p);
                }}
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black flex items-center gap-1.5 transition active:scale-95 cursor-pointer border border-white/20"
              >
                <Plus className="w-4 h-4" />
                <span>+ Quick Homework</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
        {/* ROUTINE-FIRST TEACHER STRIP: Auto-loads Today's Scheduled Periods with Lesson 1 -> Lesson N Progression */}
        {(currentRole === "ADMIN" || currentRole === "TEACHER") && (
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">
                    {currentRole === "TEACHER"
                      ? `Aaj Ka Mera Routine (${todayDayName})`
                      : `Aaj Ka School Routine (${todayDayName})`}
                  </h2>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Routine ke period par tap karein — us class &amp; subject ka Lesson 1 (ya running lesson) apne aap khul jayega.
                </p>
              </div>
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                {todayRoutineSlots.length} {todayRoutineSlots.length === 1 ? "Period" : "Periods"} Today
              </span>
            </div>

            <div className="p-3.5">
              {loadingRoutine ? (
                <p className="text-xs text-slate-400 text-center py-4">Aaj ka routine load ho raha hai...</p>
              ) : todayRoutineSlots.length === 0 ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <p className="font-bold text-slate-800 dark:text-white">
                      {todayDayName} ke liye koi routine period set nahi mila.
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Timetable me period add karein ya "+ Extra / Manual Class" se seedha class &amp; subject choose karke topics mark karein.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openTeachingModal("lesson_teaching", null)}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shrink-0 cursor-pointer"
                  >
                    + Manual Class Log
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {todayRoutineSlots.map((slot) => {
                    const mergedForSlot = buildMergedLessonsForClassSubject({
                      schoolId: school?.id || "",
                      classId: slot.classId,
                      className: slot.className,
                      subjectName: slot.subjectName,
                      savedLessons,
                    });
                    const { lessonStats } = computeLessonPacingStats(mergedForSlot, teachingLogs);
                    const activeStat =
                      lessonStats.find((s) => s.status === "RUNNING") ||
                      lessonStats.find((s) => s.status === "NOT_STARTED") ||
                      lessonStats[lessonStats.length - 1];
                    const loggedToday = teachingLogs.some(
                      (l) =>
                        l.date === todayIso &&
                        classesMatch(l.classId, l.className, slot.classId, slot.className) &&
                        subjectsMatch(l.subjectName, slot.subjectName)
                    );
                    const lessonLine = activeStat
                      ? activeStat.status === "COMPLETED"
                        ? `Completed: L-${activeStat.lesson.lessonNumber} (${activeStat.percentComplete}%)`
                        : activeStat.status === "RUNNING"
                        ? `Running: L-${activeStat.lesson.lessonNumber} ${activeStat.lesson.title}`
                        : `Start: L-${activeStat.lesson.lessonNumber} ${activeStat.lesson.title}`
                      : "Start: Lesson 1";
                    const pct = activeStat?.percentComplete || 0;

                    return (
                      <div
                        key={slot.id}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                          slot.isLiveNow
                            ? "border-emerald-400 dark:border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20"
                            : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/50 hover:border-indigo-400"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                              Period {slot.periodNumber}
                              {slot.startTime ? ` · ${slot.startTime}${slot.endTime ? `–${slot.endTime}` : ""}` : ""}
                            </span>
                            {loggedToday ? (
                              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Done Today
                              </span>
                            ) : slot.isLiveNow ? (
                              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                ● Live
                              </span>
                            ) : null}
                          </div>

                          <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                            {slot.className}
                            {slot.section ? ` (${slot.section})` : ""} · {slot.subjectName}
                          </p>

                          <div className="flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700">
                            <span className="text-slate-700 dark:text-slate-200 font-semibold truncate">
                              {lessonLine}
                            </span>
                            <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 shrink-0 tabular-nums">
                              {pct}%
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => openTeachingModal("lesson_teaching", slot)}
                            className="py-1.5 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer transition"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>Teach &amp; Mark</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openTeachingModal("exercise", slot)}
                            className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer transition"
                          >
                            <PenTool className="w-3 h-3" />
                            <span>Exercise</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mode Switcher Tabs: Date-Wise Lesson Notes & Exercise Pics vs Classic Homework */}
        <div className="flex items-center gap-2 bg-white dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setHwTab("notes_topics")}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
              hwTab === "notes_topics"
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            }`}
          >
            📖 Daily Notes, Topics &amp; Pics (Date-wise)
          </button>
          <button
            type="button"
            onClick={() => setHwTab("classic_hw")}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
              hwTab === "classic_hw"
                ? "bg-purple-600 text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            }`}
          >
            📝 All Homework Diary ({homeworkList.length})
          </button>
        </div>

        {/* Date-Wise Daily Class Notes, Topics & Multi-Pic Exercise Feed */}
        {hwTab === "notes_topics" && school?.id && (
          <StudentDatewiseNotesView
            schoolId={school.id}
            classId={currentRole === "STUDENT" ? currentStudent?.classId : undefined}
            className={currentRole === "STUDENT" ? currentStudent?.className : undefined}
            title="Daily Class Notes, Taught Topics & Exercise Pics (Date-wise)"
          />
        )}

        {/* 2-Step Period Teaching & Multi-Pic Modal */}
        <PeriodTeachingLogModal
          isOpen={showTeachingModal}
          onClose={() => setShowTeachingModal(false)}
          schoolId={school?.id || ""}
          classes={safeClasses}
          subjects={safeSubjects}
          prefill={teachingModalPrefill}
          defaultTeacherId={currentTeacherId}
          defaultTeacherName={currentTeacherName}
          onSaved={() => {
            void loadRoutineEcosystem();
            if (school?.id) {
              loadSchoolSubcollection<DailyHomework>(school.id, "daily_homework", storageKey)
                .then((cloud) => {
                  if (Array.isArray(cloud) && cloud.length > 0) setHomeworkList(cloud);
                })
                .catch(() => {});
            }
          }}
        />

        {/* ADD HOMEWORK FORM (ADMIN / TEACHER) */}
        {showAddForm && (currentRole === "ADMIN" || currentRole === "TEACHER") && (
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 sm:p-6 border-2 border-purple-500/30 shadow-xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-black text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-purple-600" />
                <span>Assign New Homework (नया गृहकार्य डालें)</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-slate-400 hover:text-slate-600 text-sm p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Target Class *
                </label>
                <select
                  value={formClassId}
                  onChange={(e) => setFormClassId(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl dark:border-slate-600 dark:bg-slate-700 text-sm font-bold text-slate-800 dark:text-white"
                >
                  {safeClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.section ? `(${c.section})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Subject (विषय) *
                </label>
                <input
                  type="text"
                  list="hw-unified-subject-list"
                  value={formSubjectName}
                  onChange={(e) => setFormSubjectName(e.target.value)}
                  placeholder="e.g. Mathematics, Hindi, Science"
                  className="w-full px-3 py-2 border rounded-xl dark:border-slate-600 dark:bg-slate-700 text-sm font-bold text-slate-800 dark:text-white"
                />
                <datalist id="hw-unified-subject-list">
                  {formAvailableSubjects.map((sName) => (
                    <option key={sName} value={sName} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Due Date (जमा करने की तिथि) *
                </label>
                <input
                  type="date"
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl dark:border-slate-600 dark:bg-slate-700 text-sm font-bold text-slate-800 dark:text-white"
                />
              </div>
            </div>

            {formMergedLessons.length > 0 && (
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Pick from Unified Syllabus (Optional — NCERT / School Custom)
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const picked = formMergedLessons.find((l) => l.id === e.target.value);
                    if (picked) {
                      setFormTitle(`L-${picked.lessonNumber}: ${picked.title}`);
                    }
                  }}
                  className="w-full px-3 py-2 border rounded-xl dark:border-slate-600 dark:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white"
                >
                  <option value="">-- Lesson / Chapter chunein --</option>
                  {formMergedLessons.map((les) => (
                    <option key={les.id} value={les.id}>
                      L-{les.lessonNumber}: {les.title} ({les.source === "school_custom" ? "School Custom" : "NCERT/SCERT"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Homework Title / Chapter (शीर्षक) *
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Chapter 5: Periodic Classification - Questions 1 to 5"
                className="w-full px-3 py-2.5 border rounded-xl dark:border-slate-600 dark:bg-slate-700 text-sm font-bold text-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Detailed Instructions & Notes (विवरण व निर्देश)
              </label>
              <textarea
                rows={3}
                value={formDescription}
                onChange={e => setFormDescription(e.target.value)}
                placeholder="e.g. Read textbook pages 45-48. Write chemical reactions cleanly in fair notebook. Draw chart for Mendeléev's table."
                className="w-full px-3 py-2 border rounded-xl dark:border-slate-600 dark:bg-slate-700 text-xs text-slate-800 dark:text-white"
              />
            </div>

            {/* Direct Image / Worksheet Upload */}
            <div className="p-3 bg-slate-50 dark:bg-slate-700/40 rounded-2xl border border-slate-200 dark:border-slate-600 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-white">
                    Worksheet / Question Image (Optional)
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Upload questions photo or board work
                  </p>
                </div>
              </div>

              <DirectUploadButton
                kind="image"
                compact
                currentUrl={formAttachmentUrl}
                onUploaded={(url) => setFormAttachmentUrl(url)}
                onClear={() => setFormAttachmentUrl("")}
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleCreateHomework}
                className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-md transition active:scale-95 cursor-pointer"
              >
                Publish Homework to Class
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-5 py-3 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        {currentRole !== "STUDENT" && (
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-500">Filter Class:</span>
              <button
                type="button"
                onClick={() => setSelectedClassFilter("ALL")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  selectedClassFilter === "ALL"
                    ? "bg-purple-600 text-white"
                    : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                }`}
              >
                All Classes
              </button>
              {classes.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClassFilter(c.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    selectedClassFilter === c.id
                      ? "bg-purple-600 text-white"
                      : "bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <span className="text-xs text-slate-400 font-bold">
              {filteredHomework.length} Assignments
            </span>
          </div>
        )}

        {/* HOMEWORK LIST */}
        {filteredHomework.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 p-6">
            <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <h3 className="font-bold text-base text-slate-800 dark:text-white">
              Koi Homework nahi hai
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {currentRole === "STUDENT"
                ? "Aapki class ke liye abhi koi pending homework nahi hai. Mauj karein!"
                : "Upar diye '+ Post New Homework' button se class ke liye homework assign karein."}
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredHomework.map((hw) => {
              const mySub = (Array.isArray(submissions) ? submissions : []).find(
                (s) => s.homeworkId === hw.id && (currentStudent ? s.studentId === currentStudent.id : true)
              );
              const dueTime = hw?.dueDate ? Date.parse(String(hw.dueDate)) : NaN;
              const todayMidnight = Date.parse(new Date().toISOString().split("T")[0]);
              const isOverdue = !Number.isNaN(dueTime) && dueTime < todayMidnight;

              return (
                <div
                  key={hw.id}
                  className="bg-white dark:bg-slate-800 rounded-3xl p-5 border border-slate-200 dark:border-slate-700 shadow-xs hover:shadow-md transition space-y-3"
                >
                  {/* Top Badge Strip */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 text-xs font-black border border-purple-200 dark:border-purple-800">
                        {hw.className} {hw.section ? `(${hw.section})` : ""}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-black">
                        {hw.subjectName}
                      </span>
                      {mySub ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-black">
                          <CheckCircle2 className="w-3 h-3" /> Submitted
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-black">
                          Past Due
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-black">
                          Pending
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-purple-500" />
                      <span>Due: <strong className="text-slate-700 dark:text-slate-200">{hw.dueDate}</strong></span>
                    </div>
                  </div>

                  {/* Title & Description */}
                  <div>
                    <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                      {hw.title}
                    </h4>
                    {hw.description && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 whitespace-pre-line leading-relaxed">
                        {hw.description}
                      </p>
                    )}
                  </div>

                  {/* Attachment Preview */}
                  {hw.attachmentUrl && (
                    <div className="p-2.5 bg-slate-50 dark:bg-slate-700/40 rounded-2xl border border-slate-200 dark:border-slate-600 flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-600 overflow-hidden shrink-0">
                        <img
                          src={resolveTelegramUrl(hw.attachmentUrl)}
                          alt="Homework Attachment"
                          onError={(e) => handleTelegramImageError(e.currentTarget, hw.attachmentUrl)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-800 dark:text-white truncate">Worksheet / Reference Image</p>
                        <a
                          href={resolveTelegramUrl(hw.attachmentUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-blue-600 dark:text-blue-400 font-bold hover:underline"
                        >
                          View Full Screen →
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Footer Action Strip */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-400 font-medium">
                      Assigned by: <strong className="text-slate-600 dark:text-slate-300">{hw.teacherName}</strong>
                    </p>

                    <div className="flex items-center gap-2">
                      {/* WhatsApp share */}
                      <button
                        type="button"
                        onClick={() => handleShareWhatsApp(hw)}
                        className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                        title="Share on WhatsApp Class Group"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">WhatsApp Group</span>
                      </button>

                      {/* Student Submit Work button */}
                      {currentRole === "STUDENT" && !mySub && (
                        <button
                          type="button"
                          onClick={() => setSubmittingHwId(submittingHwId === hw.id ? null : hw.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-xs transition active:scale-95 cursor-pointer"
                        >
                          Submit Notebook Work
                        </button>
                      )}

                      {/* Admin / Teacher delete */}
                      {(currentRole === "ADMIN" || currentRole === "TEACHER") && (
                        confirmDeleteHwId === hw.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteHomework(hw.id)}
                              className="px-2.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteHwId(null)}
                              className="px-2 py-1 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteHwId(hw.id)}
                            className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            title="Delete Homework"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Student Submission Box */}
                  {submittingHwId === hw.id && (
                    <div className="p-4 bg-purple-50/50 dark:bg-purple-950/20 rounded-2xl border border-purple-200 dark:border-purple-800 space-y-3 animate-in fade-in">
                      <h5 className="font-black text-xs text-purple-900 dark:text-purple-300 uppercase">
                        Upload Your Fair Notebook Work
                      </h5>
                      <textarea
                        rows={2}
                        value={submissionText}
                        onChange={e => setSubmissionText(e.target.value)}
                        placeholder="Write remarks or answers here (e.g. Done in copy, all 7 questions completed)..."
                        className="w-full px-3 py-2 border rounded-xl dark:border-slate-600 dark:bg-slate-700 text-xs"
                      />
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <DirectUploadButton
                          kind="image"
                          compact
                          currentUrl={submissionFileUrl}
                          onUploaded={(url) => setSubmissionFileUrl(url)}
                          onClear={() => setSubmissionFileUrl("")}
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSubmitWork(hw.id)}
                            className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-black shadow transition active:scale-95 cursor-pointer"
                          >
                            Confirm Submit
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubmittingHwId(null)}
                            className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
