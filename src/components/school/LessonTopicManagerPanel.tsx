import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  Layers,
  FilePlus2,
  X,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { SchoolClass, SchoolSubject } from "../../school-types";
import {
  type SubjectLessonPlan,
  type DailyTeachingLog,
  type CurriculumSubtopic,
  SYLLABUS_LOG_EVENT,
  loadCurriculumLessons,
  saveCurriculumLessons,
  loadDailyTeachingLogs,
  computeLessonPacingStats,
  formatShortDisplayDate,
  normalizeKeyText,
  buildMergedLessonsForClassSubject,
  upsertLessonInSavedList,
} from "../../utils/schoolSyllabusLogEngine";
import { buildDefaultSubjectLessonPlansForSubject } from "../../data/schoolDefaultCurriculum";

interface Props {
  schoolId: string;
  selectedClass: SchoolClass;
  subject: SchoolSubject;
  onDeleteSubject?: () => void;
}

export const LessonTopicManagerPanel: React.FC<Props> = ({
  schoolId,
  selectedClass,
  subject,
  onDeleteSubject,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [allLessons, setAllLessons] = useState<SubjectLessonPlan[]>([]);
  const [allLogs, setAllLogs] = useState<DailyTeachingLog[]>([]);
  const [loading, setLoading] = useState(false);

  // Add Lesson state
  const [showAddLesson, setShowAddLesson] = useState(false);
  const [newLessonTitle, setNewLessonTitle] = useState("");
  const [newLessonBulkTopics, setNewLessonBulkTopics] = useState("");

  // Add Topics into existing Lesson state
  const [addingTopicLessonId, setAddingTopicLessonId] = useState<string | null>(null);
  const [topicInputText, setTopicInputText] = useState("");

  // Add Subtopics into existing Topic state (keyed by `${lessonId}__${topicId}`)
  const [addingSubtopicKey, setAddingSubtopicKey] = useState<string | null>(null);
  const [subtopicInputText, setSubtopicInputText] = useState("");

  // Inline confirm delete lesson
  const [confirmDeleteLessonId, setConfirmDeleteLessonId] = useState<string | null>(null);

  const refreshData = async () => {
    if (!schoolId) return;
    setLoading(true);
    try {
      const [ls, lg] = await Promise.all([
        loadCurriculumLessons(schoolId),
        loadDailyTeachingLogs(schoolId),
      ]);
      setAllLessons(ls);
      setAllLogs(lg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshData();
    const handler = () => {
      void refreshData();
    };
    window.addEventListener(SYLLABUS_LOG_EVENT, handler);
    return () => window.removeEventListener(SYLLABUS_LOG_EVENT, handler);
  }, [schoolId]);

  const subjectLessons = useMemo(() => {
    return buildMergedLessonsForClassSubject({
      schoolId,
      classId: selectedClass.id,
      className: selectedClass.name,
      subjectId: subject.id,
      subjectName: subject.name,
      savedLessons: allLessons,
      board: "cbse",
    });
  }, [allLessons, schoolId, selectedClass.id, selectedClass.name, subject.id, subject.name]);

  const defaultSeedsAvailable = useMemo(
    () => buildDefaultSubjectLessonPlansForSubject(selectedClass.name, subject.name, "cbse"),
    [selectedClass.name, subject.name]
  );

  const pacingMap = useMemo(() => {
    const { lessonStats } = computeLessonPacingStats(subjectLessons, allLogs);
    const map = new Map<string, (typeof lessonStats)[number]>();
    lessonStats.forEach((st) => map.set(st.lesson.id, st));
    return map;
  }, [subjectLessons, allLogs]);

  const subjectOverallPct = useMemo(() => {
    if (subjectLessons.length === 0) return 0;
    const sum = subjectLessons.reduce(
      (acc, l) => acc + (pacingMap.get(l.id)?.percentComplete || 0),
      0
    );
    return Math.round(sum / subjectLessons.length);
  }, [subjectLessons, pacingMap]);

  const totalTopicsCount = useMemo(
    () => subjectLessons.reduce((acc, l) => acc + l.topics.length, 0),
    [subjectLessons]
  );

  const totalSubtopicsCount = useMemo(
    () =>
      subjectLessons.reduce(
        (acc, l) =>
          acc +
          l.topics.reduce(
            (tAcc, t) => tAcc + (Array.isArray(t.subtopics) ? t.subtopics.length : 0),
            0
          ),
        0
      ),
    [subjectLessons]
  );

  const handleImportDefaultNcert = async (board: "cbse" | "bseb" = "cbse") => {
    const seeds = buildDefaultSubjectLessonPlansForSubject(selectedClass.name, subject.name, board);
    if (seeds.length === 0) {
      toast.info("Is subject ke liye default NCERT chapters available nahi hain; "+'"'+ "+ Lesson" +'"'+" se manual jodein.");
      return;
    }

    const existingTitleSet = new Set(
      subjectLessons.map((l) => normalizeKeyText(l.title))
    );
    const now = new Date().toISOString();
    let maxNum = subjectLessons.length > 0 ? Math.max(...subjectLessons.map((l) => l.lessonNumber || 0)) : 0;

    const toAdd: SubjectLessonPlan[] = [];
    seeds.forEach((seed) => {
      if (existingTitleSet.has(normalizeKeyText(seed.title))) return;
      maxNum += 1;
      toAdd.push({
        id: `les_${Date.now()}_${maxNum}_${Math.random().toString(36).slice(2, 6)}`,
        schoolId,
        classId: selectedClass.id,
        className: selectedClass.name,
        subjectId: subject.id,
        subjectName: subject.name,
        lessonNumber: seed.lessonNumber || maxNum,
        title: seed.title,
        topics: seed.topics.map((t) => ({
          id: t.id,
          title: t.title,
          order: t.order,
          subtopics: t.subtopics,
        })),
        createdAt: now,
        updatedAt: now,
      });
    });

    if (toAdd.length === 0) {
      toast.info("Sabhi default chapters pehle se add ho chuke hain.");
      return;
    }

    const nextAll = [...allLessons, ...toAdd];
    setAllLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    setExpanded(true);
    toast.success(`${toAdd.length} NCERT/SCERT Lessons aur unke Subtopics "${subject.name}" me add ho gaye!`);
  };

  const handleAddLesson = async () => {
    const title = newLessonTitle.trim();
    if (!title) {
      toast.error("Lesson ka naam likhein (e.g. Chapter 1: Chemical Reactions)");
      return;
    }

    // Supports optional "Topic Name :: Subtopic 1, Subtopic 2" or plain line-by-line topics
    const parsedTopics = newLessonBulkTopics
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
      .filter(Boolean)
      .map((rawLine, idx) => {
        const [topicPart, subsPart] = rawLine.split("::");
        const cleanTopic = (topicPart || rawLine).trim();
        const subtopics: CurriculumSubtopic[] = subsPart
          ? subsPart
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .map((st, sIdx) => ({
                id: `sub_${Date.now()}_${idx}_${sIdx}_${Math.random().toString(36).slice(2, 5)}`,
                title: st,
                order: sIdx + 1,
              }))
          : [];
        return {
          id: `top_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTopic,
          order: idx + 1,
          subtopics,
        };
      });

    const now = new Date().toISOString();
    const nextNum =
      subjectLessons.length > 0
        ? Math.max(...subjectLessons.map((l) => l.lessonNumber || 0)) + 1
        : 1;

    const newLesson: SubjectLessonPlan = {
      id: `les_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      schoolId,
      classId: selectedClass.id,
      className: selectedClass.name,
      subjectId: subject.id,
      subjectName: subject.name,
      lessonNumber: nextNum,
      title,
      topics: parsedTopics,
      source: "school_custom",
      createdAt: now,
      updatedAt: now,
    };

    const nextAll = [...allLessons, newLesson];
    setAllLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    setNewLessonTitle("");
    setNewLessonBulkTopics("");
    setShowAddLesson(false);
    setExpanded(true);
    toast.success(`Lesson "${title}" (${parsedTopics.length} topics) save ho gaya!`);
  };

  const handleAddTopicsToLesson = async (lessonId: string) => {
    const lines = topicInputText
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
      .filter(Boolean);

    if (lines.length === 0) {
      toast.error("Kam se kam 1 topic likhein (har line me 1 topic)");
      return;
    }

    const targetLesson = subjectLessons.find((l) => l.id === lessonId);
    if (!targetLesson) return;

    const now = new Date().toISOString();
    const nextAll = upsertLessonInSavedList(allLessons, targetLesson, (les) => {
      const startOrder = (les.topics || []).length;
      const additions = lines.map((rawLine, idx) => {
        const [topicPart, subsPart] = rawLine.split("::");
        const cleanTopic = (topicPart || rawLine).trim();
        const subtopics: CurriculumSubtopic[] = subsPart
          ? subsPart
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .map((st, sIdx) => ({
                id: `sub_${Date.now()}_${idx}_${sIdx}_${Math.random().toString(36).slice(2, 5)}`,
                title: st,
                order: sIdx + 1,
              }))
          : [];
        return {
          id: `top_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTopic,
          order: startOrder + idx + 1,
          subtopics,
        };
      });
      return {
        ...les,
        topics: [...(les.topics || []), ...additions],
        updatedAt: now,
      };
    });

    setAllLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    setTopicInputText("");
    setAddingTopicLessonId(null);
    toast.success(`${lines.length} topic(s) lesson me jode gaye — Notes Manager me live dikhenge!`);
  };

  const handleAddSubtopicsToTopic = async (lessonId: string, topicId: string) => {
    const lines = subtopicInputText
      .split(/\r?\n|,/)
      .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
      .filter(Boolean);

    if (lines.length === 0) {
      toast.error("Kam se kam 1 subtopic likhein");
      return;
    }

    const targetLesson = subjectLessons.find((l) => l.id === lessonId);
    if (!targetLesson) return;

    const now = new Date().toISOString();
    const nextAll = upsertLessonInSavedList(allLessons, targetLesson, (les) => ({
      ...les,
      topics: (les.topics || []).map((t) => {
        if (t.id !== topicId) return t;
        const existingSubs = Array.isArray(t.subtopics) ? t.subtopics : [];
        const startOrder = existingSubs.length;
        const additions: CurriculumSubtopic[] = lines.map((title, idx) => ({
          id: `sub_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          title,
          order: startOrder + idx + 1,
        }));
        return {
          ...t,
          subtopics: [...existingSubs, ...additions],
        };
      }),
      updatedAt: now,
    }));

    setAllLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    setSubtopicInputText("");
    setAddingSubtopicKey(null);
    toast.success(`${lines.length} subtopic(s) add ho gaye — Class 1-12 Notes Manager me live sync ho gaya!`);
  };

  const handleDeleteSubtopic = async (lessonId: string, topicId: string, subtopicId: string) => {
    const targetLesson = subjectLessons.find((l) => l.id === lessonId);
    if (!targetLesson) return;

    const now = new Date().toISOString();
    const nextAll = upsertLessonInSavedList(allLessons, targetLesson, (les) => ({
      ...les,
      topics: (les.topics || []).map((t) => {
        if (t.id !== topicId) return t;
        const nextSubs = (t.subtopics || [])
          .filter((s) => s.id !== subtopicId)
          .map((s, idx) => ({ ...s, order: idx + 1 }));
        return { ...t, subtopics: nextSubs };
      }),
      updatedAt: now,
    }));
    setAllLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    toast.success("Subtopic hata diya gaya");
  };

  const handleDeleteTopic = async (lessonId: string, topicId: string) => {
    const targetLesson = subjectLessons.find((l) => l.id === lessonId);
    if (!targetLesson) return;

    const now = new Date().toISOString();
    const nextAll = upsertLessonInSavedList(allLessons, targetLesson, (les) => ({
      ...les,
      topics: (les.topics || [])
        .filter((t) => t.id !== topicId)
        .map((t, idx) => ({ ...t, order: idx + 1 })),
      updatedAt: now,
    }));
    setAllLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    toast.success("Topic hata diya gaya");
  };

  const handleDeleteLesson = async (lessonId: string) => {
    const target = subjectLessons.find((l) => l.id === lessonId);
    if (target?.isVirtualDefault) {
      toast.info("Default NCERT/SCERT chapter hide nahi hota — aap isme apna custom topic/subtopic jod sakte hain.");
      setConfirmDeleteLessonId(null);
      return;
    }
    const nextAll = allLessons.filter((l) => l.id !== lessonId);
    setAllLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    setConfirmDeleteLessonId(null);
    toast.success("Lesson delete ho gaya");
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-700/80 overflow-hidden">
      {/* Subject Header Row */}
      <div className="p-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 font-black text-sm flex items-center justify-center shrink-0">
            {subject.name ? subject.name.charAt(0).toUpperCase() : "S"}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-black text-slate-900 dark:text-white text-sm sm:text-base truncate">
                {subject.name}
              </p>
              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 tabular-nums">
                {subjectLessons.length} Lessons · {totalTopicsCount} Topics · {totalSubtopicsCount} Subtopics
                {subjectLessons.length > 0 ? ` · ${subjectOverallPct}% Done` : ""}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              Lesson → Topic → Subtopic hierarchy (automatically synced with Notes Manager, Homework &amp; Online Test)
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {defaultSeedsAvailable.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                void handleImportDefaultNcert("cbse");
              }}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-black flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
              title="Import NCERT Chapters, Topics & Subtopics"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">NCERT Import</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setShowAddLesson((p) => !p);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Lesson</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((p) => !p)}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-200 transition cursor-pointer"
            title={expanded ? "Collapse Lessons" : "Expand Lessons & Topics"}
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {onDeleteSubject && (
            <button
              type="button"
              onClick={onDeleteSubject}
              className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
              title="Delete Subject"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Expanded Lesson & Topics Section */}
      {expanded && (
        <div className="border-t border-slate-100 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
          {/* Add New Lesson Form */}
          {showAddLesson && (
            <div className="bg-white dark:bg-slate-800 rounded-xl p-3.5 border-2 border-indigo-500/30 space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-black text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                  <FilePlus2 className="w-4 h-4" />
                  <span>Add New Lesson, Topics &amp; Subtopics ({subject.name})</span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddLesson(false)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={newLessonTitle}
                onChange={(e) => setNewLessonTitle(e.target.value)}
                placeholder="Lesson Name (e.g. Chapter 1: Chemical Reactions / पाठ 1: प्रकाश)"
                className="w-full px-3 py-2 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Topics List (हर लाइन में 1 टॉपिक; चाहें तो &quot;Topic :: Subtopic 1, Subtopic 2&quot; भी लिखें):
                </label>
                <textarea
                  rows={4}
                  value={newLessonBulkTopics}
                  onChange={(e) => setNewLessonBulkTopics(e.target.value)}
                  placeholder={"1. Reflection of Light :: Plane Mirror, Laws of Reflection, Lateral Inversion\n2. Spherical Mirrors :: Concave Mirror, Convex Mirror, Mirror Formula"}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white resize-y"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddLesson}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition cursor-pointer"
                >
                  Save Lesson &amp; Topics
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddLesson(false)}
                  className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Existing Lessons List */}
          {loading && subjectLessons.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">Loading lessons...</p>
          ) : subjectLessons.length === 0 ? (
            <div className="text-center py-5 px-4 bg-white dark:bg-slate-800/70 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2.5">
              <Layers className="w-6 h-6 text-indigo-400 mx-auto" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Is subject me abhi koi Lesson add nahi hua hai
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Lesson, Topic aur Subtopics ek baar yahan add karein — Notes Manager, Homework aur Online Test me yahi se auto-load honge.
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowAddLesson(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ First Lesson Add Karein</span>
                </button>
                {defaultSeedsAvailable.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleImportDefaultNcert("cbse")}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Import NCERT ({defaultSeedsAvailable.length} Ch)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleImportDefaultNcert("bseb")}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Import SCERT Hindi</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {subjectLessons.map((les) => {
                const stat = pacingMap.get(les.id);
                const pct = stat?.percentComplete || 0;
                const taughtSet = new Set(stat?.taughtTopicIds || []);

                return (
                  <div
                    key={les.id}
                    className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5"
                  >
                    {/* Lesson Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-black text-indigo-600 dark:text-indigo-300 tabular-nums">
                            L-{les.lessonNumber}
                          </span>
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                            {les.title}
                          </h4>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                            {pct}% ({taughtSet.size}/{les.topics.length} Topics)
                          </span>
                        </div>
                        {stat && (stat.startDate || stat.totalDays > 0) && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                            <span>
                              Start: <strong>{formatShortDisplayDate(stat.startDate)}</strong>
                            </span>
                            <span>·</span>
                            <span>
                              Days Taught: <strong>{stat.totalDays}</strong>
                            </span>
                            {stat.exerciseDays > 0 && (
                              <>
                                <span>·</span>
                                <span>
                                  Exercise Days: <strong>{stat.exerciseDays}</strong>
                                </span>
                              </>
                            )}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setAddingTopicLessonId(
                              addingTopicLessonId === les.id ? null : les.id
                            );
                            setTopicInputText("");
                          }}
                          className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-black flex items-center gap-1 cursor-pointer hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Topics</span>
                        </button>

                        {confirmDeleteLessonId === les.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteLesson(les.id)}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteLessonId(null)}
                              className="px-1.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLessonId(les.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="Delete Lesson"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          pct >= 100
                            ? "bg-emerald-500"
                            : pct > 0
                            ? "bg-indigo-500"
                            : "bg-slate-300 dark:bg-slate-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {/* Inline Add Topics Box */}
                    {addingTopicLessonId === les.id && (
                      <div className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                        <textarea
                          rows={3}
                          value={topicInputText}
                          onChange={(e) => setTopicInputText(e.target.value)}
                          placeholder={"Har line me 1 Topic likhein.\nOptional: Topic Name :: Subtopic 1, Subtopic 2"}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAddTopicsToLesson(les.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
                          >
                            Add Topics
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingTopicLessonId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Topics + Nested Subtopics Hierarchy */}
                    {les.topics.length > 0 ? (
                      <div className="space-y-2">
                        {les.topics.map((top, tIdx) => {
                          const isTaught = taughtSet.has(top.id);
                          const firstDate = stat?.topicFirstTaughtDate?.[top.id];
                          const subtopics = Array.isArray(top.subtopics) ? top.subtopics : [];
                          const subKey = `${les.id}__${top.id}`;
                          const isAddingSub = addingSubtopicKey === subKey;

                          return (
                            <div
                              key={top.id}
                              className={`rounded-xl border p-2.5 space-y-2 ${
                                isTaught
                                  ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
                                  : "bg-slate-50/90 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-700"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                  {isTaught ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                                    {tIdx + 1}. {top.title}
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                                    · {subtopics.length} Subtopics
                                    {firstDate ? ` · ✓ ${formatShortDisplayDate(firstDate)}` : ""}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAddingSubtopicKey(isAddingSub ? null : subKey);
                                      setSubtopicInputText("");
                                    }}
                                    className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-black flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                                  >
                                    <Plus className="w-2.5 h-2.5" />
                                    <span>Subtopic</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteTopic(les.id, top.id)}
                                    className="p-1 text-slate-400 hover:text-rose-500 shrink-0 cursor-pointer"
                                    title="Remove topic"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              {/* Inline Add Subtopics under this Topic */}
                              {isAddingSub && (
                                <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 space-y-1.5">
                                  <textarea
                                    rows={2}
                                    value={subtopicInputText}
                                    onChange={(e) => setSubtopicInputText(e.target.value)}
                                    placeholder="Subtopics likhein (har line me ya comma se alag — Notes Manager me har subtopic ka alag page banega)..."
                                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                                  />
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleAddSubtopicsToTopic(les.id, top.id)}
                                      className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black cursor-pointer"
                                    >
                                      Save Subtopics
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setAddingSubtopicKey(null)}
                                      className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Subtopics List under this Topic */}
                              {subtopics.length > 0 ? (
                                <div className="pl-4 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                  {subtopics.map((sub, sIdx) => (
                                    <div
                                      key={sub.id}
                                      className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200"
                                    >
                                      <span className="truncate font-semibold">
                                        {tIdx + 1}.{sIdx + 1} {sub.title}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteSubtopic(les.id, top.id, sub.id)}
                                        className="text-slate-400 hover:text-rose-500 shrink-0 cursor-pointer"
                                        title="Remove subtopic"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="pl-4 text-[10px] text-slate-400 italic">
                                  Is topic me abhi subtopic nahi hai — &quot;+ Subtopic&quot; dabakar jodein.
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">
                        Koi topic list add nahi hai — &quot;+ Topics&quot; click karke topic &amp; subtopic list add karein.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
