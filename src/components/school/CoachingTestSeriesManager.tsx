import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Globe,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CoachingTestScoreEntry,
  CoachingTestSeries,
  School,
  SchoolClass,
  SchoolStudent,
} from "../../school-types";
import { generateId } from "../../school-firebase";
import { loadSchoolSubcollection, syncSchoolSubcollection } from "../../utils/schoolCloudSync";
import {
  COACHING_TARGET_EXAMS,
  COACHING_TEST_TEMPLATES,
  calculateCoachingNetScore,
} from "../../utils/instituteMode";

const LOCAL_TESTS_KEY = (schoolId: string) => `nst_coaching_tests_${schoolId}`;

function readLocalCoachingTests(schoolId: string): CoachingTestSeries[] {
  try {
    const raw = localStorage.getItem(LOCAL_TESTS_KEY(schoolId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCoachingTests(schoolId: string, tests: CoachingTestSeries[]) {
  try {
    localStorage.setItem(LOCAL_TESTS_KEY(schoolId), JSON.stringify(tests));
  } catch {
    // ignore storage quota
  }
}

function assignBatchRanks(scores: CoachingTestScoreEntry[], maxMarks: number): CoachingTestScoreEntry[] {
  const present = scores.filter((s) => !s.absent);
  const sortedPresent = [...present].sort((a, b) => {
    if (b.netScore !== a.netScore) return b.netScore - a.netScore;
    return (b.correctCount || 0) - (a.correctCount || 0);
  });

  const rankMap = new Map<string, number>();
  let lastScore: number | null = null;
  let lastRank = 0;

  sortedPresent.forEach((entry, idx) => {
    if (lastScore === null || entry.netScore < lastScore) {
      lastRank = idx + 1;
      lastScore = entry.netScore;
    }
    rankMap.set(entry.studentId, lastRank);
  });

  return scores.map((entry) => {
    const pct = maxMarks > 0 ? Number(((entry.netScore / maxMarks) * 100).toFixed(1)) : 0;
    const totalAtt = (entry.correctCount || 0) + (entry.wrongCount || 0);
    const acc = totalAtt > 0 ? Number((((entry.correctCount || 0) / totalAtt) * 100).toFixed(1)) : undefined;
    return {
      ...entry,
      percentage: pct,
      accuracyPct: entry.accuracyPct ?? acc,
      rank: entry.absent ? undefined : rankMap.get(entry.studentId),
    };
  });
}

interface ManagerProps {
  schoolId: string;
  school: School;
  classes: SchoolClass[];
  students: SchoolStudent[];
  actorName?: string;
  onBack?: () => void;
}

export const CoachingTestSeriesManager: React.FC<ManagerProps> = ({
  schoolId,
  school,
  classes,
  students,
  actorName = "Faculty",
  onBack,
}) => {
  const [tests, setTests] = useState<CoachingTestSeries[]>(() => readLocalCoachingTests(schoolId));
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [entryMode, setEntryMode] = useState<"cw" | "direct">("cw");
  const [searchQuery, setSearchQuery] = useState("");
  const [batchFilter, setBatchFilter] = useState<string>("ALL");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: "",
    testType: "weekly" as NonNullable<CoachingTestSeries["testType"]>,
    batchId: classes[0]?.id || "",
    targetExam: classes[0]?.targetExam || "NEET UG",
    testDate: new Date().toISOString().slice(0, 10),
    durationMinutes: 60,
    totalQuestions: 50,
    marksPerQuestion: 4,
    negativeMarksPerWrong: 1,
    subjectBreakdown: "Physics, Chemistry, Biology",
  });

  useEffect(() => {
    if (!schoolId) return;
    let mounted = true;
    loadSchoolSubcollection<CoachingTestSeries>(
      schoolId,
      "coaching_test_series",
      LOCAL_TESTS_KEY(schoolId)
    )
      .then((list) => {
        if (mounted && Array.isArray(list)) {
          const sorted = [...list].sort((a, b) => (b.testDate || "").localeCompare(a.testDate || ""));
          setTests(sorted);
          writeLocalCoachingTests(schoolId, sorted);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [schoolId]);

  const persistTests = async (next: CoachingTestSeries[], deletedIds: string[] = []) => {
    setTests(next);
    writeLocalCoachingTests(schoolId, next);
    setSaving(true);
    try {
      await syncSchoolSubcollection(schoolId, "coaching_test_series", next, deletedIds);
    } catch {
      // local cached already
    } finally {
      setSaving(false);
    }
  };

  const selectedTest = useMemo(
    () => tests.find((t) => t.id === selectedTestId) || null,
    [tests, selectedTestId]
  );

  const activeBatchStudents = useMemo(() => {
    if (!selectedTest) return [];
    const targetBatchId = selectedTest.batchId;
    const filtered = targetBatchId
      ? students.filter(
          (s) =>
            s.classId === targetBatchId ||
            String(s.className || "").toLowerCase() === String(selectedTest.batchName || "").toLowerCase()
        )
      : students;
    return filtered.length > 0 ? filtered : students;
  }, [selectedTest, students]);

  const [draftScores, setDraftScores] = useState<Record<string, CoachingTestScoreEntry>>({});

  useEffect(() => {
    if (!selectedTest) {
      setDraftScores({});
      return;
    }
    const existingMap = new Map<string, CoachingTestScoreEntry>();
    (selectedTest.scores || []).forEach((entry) => existingMap.set(entry.studentId, entry));

    const nextDraft: Record<string, CoachingTestScoreEntry> = {};
    activeBatchStudents.forEach((stu) => {
      const existing = existingMap.get(stu.id);
      if (existing) {
        nextDraft[stu.id] = existing;
      } else {
        nextDraft[stu.id] = {
          studentId: stu.id,
          studentName: stu.name,
          rollNo: stu.rollNo,
          correctCount: 0,
          wrongCount: 0,
          unattemptedCount: selectedTest.totalQuestions,
          netScore: 0,
          maxMarks: selectedTest.maxMarks,
          percentage: 0,
          absent: false,
        };
      }
    });
    setDraftScores(nextDraft);
  }, [selectedTest, activeBatchStudents]);

  const handleApplyTemplate = (tplIdx: number) => {
    const tpl = COACHING_TEST_TEMPLATES[tplIdx];
    if (!tpl) return;
    setForm((p) => ({
      ...p,
      totalQuestions: tpl.totalQuestions,
      marksPerQuestion: tpl.marksPerQuestion,
      negativeMarksPerWrong: tpl.negativeMarksPerWrong,
      durationMinutes: tpl.durationMinutes,
      subjectBreakdown: tpl.subjectPattern,
    }));
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error("Test ka naam daalein (e.g. NEET Minor Test - 04)");
      return;
    }
    const batchObj = classes.find((c) => c.id === form.batchId) || classes[0];
    const maxMarks = Math.max(1, Number(form.totalQuestions) || 50) * Math.max(1, Number(form.marksPerQuestion) || 4);
    const newTest: CoachingTestSeries = {
      id: generateId("test"),
      schoolId,
      title: form.title.trim(),
      testType: form.testType,
      batchId: batchObj?.id || "",
      batchName: batchObj?.name || "All Batches",
      targetExam: form.targetExam || batchObj?.targetExam || "General",
      testDate: form.testDate,
      durationMinutes: Number(form.durationMinutes) || 60,
      totalQuestions: Number(form.totalQuestions) || 50,
      marksPerQuestion: Number(form.marksPerQuestion) || 4,
      negativeMarksPerWrong: Number(form.negativeMarksPerWrong) || 0,
      maxMarks,
      subjectPattern: form.subjectBreakdown.trim(),
      subjectBreakdown: form.subjectBreakdown.trim(),
      publishedToStudents: false,
      scores: [],
      createdBy: actorName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const next = [newTest, ...tests];
    await persistTests(next);
    setSelectedTestId(newTest.id);
    setShowCreateForm(false);
    setForm((p) => ({ ...p, title: "" }));
    toast.success("Test Series ban gaya! Ab marks aur ranks enter karein.");
  };

  const updateStudentScore = (
    studentId: string,
    patch: Partial<CoachingTestScoreEntry>,
    recalculateFromCounts = true
  ) => {
    if (!selectedTest) return;
    setDraftScores((prev) => {
      const current: CoachingTestScoreEntry = prev[studentId] || {
        studentId,
        studentName: "",
        netScore: 0,
        percentage: 0,
        maxMarks: selectedTest.maxMarks,
      };
      const merged: CoachingTestScoreEntry = { ...current, ...patch };
      if (merged.absent) {
        merged.netScore = 0;
        merged.correctCount = 0;
        merged.wrongCount = 0;
        merged.unattemptedCount = selectedTest.totalQuestions;
        merged.rank = undefined;
      } else if (recalculateFromCounts) {
        const c = Math.max(0, Number(merged.correctCount) || 0);
        const w = Math.max(0, Number(merged.wrongCount) || 0);
        merged.unattemptedCount = Math.max(0, selectedTest.totalQuestions - (c + w));
        merged.netScore = calculateCoachingNetScore({
          correctCount: c,
          wrongCount: w,
          marksPerQuestion: selectedTest.marksPerQuestion,
          negativeMarksPerWrong: selectedTest.negativeMarksPerWrong,
        });
      }
      return { ...prev, [studentId]: merged };
    });
  };

  const handleSaveRanks = async (publish?: boolean) => {
    if (!selectedTest) return;
    const rawList = Object.values(draftScores);
    const rankedList = assignBatchRanks(rawList, selectedTest.maxMarks);
    const updatedTest: CoachingTestSeries = {
      ...selectedTest,
      scores: rankedList,
      publishedToStudents: publish !== undefined ? publish : selectedTest.publishedToStudents,
      updatedAt: new Date().toISOString(),
    };
    const next = tests.map((t) => (t.id === selectedTest.id ? updatedTest : t));
    await persistTests(next);
    toast.success(
      publish
        ? "Result & Batch Ranks Student Portal par publish ho gaye!"
        : "Marks aur Auto Batch Ranks save ho gaye!"
    );
  };

  const handleDeleteTest = async (testId: string) => {
    const next = tests.filter((t) => t.id !== testId);
    if (selectedTestId === testId) setSelectedTestId(null);
    await persistTests(next, [testId]);
    toast.success("Test delete kar diya gaya.");
  };

  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      if (batchFilter !== "ALL" && t.batchId !== batchFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          (t.batchName || "").toLowerCase().includes(q) ||
          (t.targetExam || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tests, batchFilter, searchQuery]);

  const rankedPreview = useMemo(() => {
    if (!selectedTest) return [];
    const ranked = assignBatchRanks(Object.values(draftScores), selectedTest.maxMarks);
    return [...ranked].sort((a, b) => (a.rank || 9999) - (b.rank || 9999));
  }, [draftScores, selectedTest]);

  const top3 = rankedPreview.filter((r) => !r.absent && (r.rank || 999) <= 3).slice(0, 3);

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>Test Series &amp; Rank Engine</span>
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              {school.name}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Weekly Mock Tests, +4/-1 Negative Marking, Accuracy % aur Auto Batch Rank — Student Portal par 1-Click Publish karein.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowCreateForm((v) => !v);
              setSelectedTestId(null);
            }}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New Mock Test</span>
          </button>
        </div>
      </div>

      {/* Create Test Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTest}
          className="bg-white dark:bg-slate-800 rounded-2xl p-5 border-2 border-indigo-500/30 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
            <p className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span>Create Test Series / OMR Evaluation Sheet</span>
            </p>
            <button type="button" onClick={() => setShowCreateForm(false)} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <p className="text-xs font-bold text-slate-500 mb-1.5">Quick Pattern Templates:</p>
            <div className="flex flex-wrap gap-1.5">
              {COACHING_TEST_TEMPLATES.map((tpl, idx) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => handleApplyTemplate(idx)}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Test Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. NEET Minor Test #05 (Physics + Bio)"
                className="w-full px-3 py-2 border dark:border-slate-600 rounded-xl bg-transparent text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Batch / Course</label>
              <select
                value={form.batchId}
                onChange={(e) => {
                  const cls = classes.find((c) => c.id === e.target.value);
                  setForm((p) => ({
                    ...p,
                    batchId: e.target.value,
                    targetExam: cls?.targetExam || p.targetExam,
                  }));
                }}
                className="w-full px-3 py-2 border dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              >
                <option value="">All Batches Combined</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.batchTiming ? ` (${c.batchTiming})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Target Exam</label>
              <select
                value={form.targetExam}
                onChange={(e) => setForm((p) => ({ ...p, targetExam: e.target.value }))}
                className="w-full px-3 py-2 border dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
              >
                {COACHING_TARGET_EXAMS.map((ex) => (
                  <option key={ex} value={ex}>{ex}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Test Date</label>
              <input
                type="date"
                value={form.testDate}
                onChange={(e) => setForm((p) => ({ ...p, testDate: e.target.value }))}
                className="w-full px-3 py-2 border dark:border-slate-600 rounded-xl bg-transparent text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Total Questions &amp; Duration (Min)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={form.totalQuestions}
                  onChange={(e) => setForm((p) => ({ ...p, totalQuestions: Number(e.target.value) }))}
                  className="w-1/2 px-3 py-2 border dark:border-slate-600 rounded-xl bg-transparent text-slate-900 dark:text-white text-sm font-bold"
                  placeholder="Qs"
                />
                <input
                  type="number"
                  min={10}
                  value={form.durationMinutes}
                  onChange={(e) => setForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))}
                  className="w-1/2 px-3 py-2 border dark:border-slate-600 rounded-xl bg-transparent text-slate-900 dark:text-white text-sm font-bold"
                  placeholder="Min"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Marking Scheme (+Correct / -Wrong)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={form.marksPerQuestion}
                  onChange={(e) => setForm((p) => ({ ...p, marksPerQuestion: Number(e.target.value) }))}
                  className="w-1/2 px-3 py-2 border dark:border-slate-600 rounded-xl bg-transparent text-emerald-600 dark:text-emerald-400 text-sm font-bold"
                  placeholder="+4"
                />
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={form.negativeMarksPerWrong}
                  onChange={(e) => setForm((p) => ({ ...p, negativeMarksPerWrong: Number(e.target.value) }))}
                  className="w-1/2 px-3 py-2 border dark:border-slate-600 rounded-xl bg-transparent text-rose-600 dark:text-rose-400 text-sm font-bold"
                  placeholder="-1"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              Max Score: {Math.max(1, form.totalQuestions) * Math.max(1, form.marksPerQuestion)} Marks (+{form.marksPerQuestion} / -{form.negativeMarksPerWrong})
            </p>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-black cursor-pointer"
              >
                Create &amp; Enter Scores
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Selected Test Evaluation & Rank Board */}
      {selectedTest ? (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-700">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedTestId(null)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    ← All Tests
                  </button>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">{selectedTest.title}</h3>
                  {selectedTest.publishedToStudents ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Published to Students
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                      Draft
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {selectedTest.batchName || "All Batches"} • {selectedTest.testDate} • {selectedTest.totalQuestions} Qs • Max {selectedTest.maxMarks} Marks (+{selectedTest.marksPerQuestion} / -{selectedTest.negativeMarksPerWrong})
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setEntryMode("cw")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${entryMode === "cw" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
                  >
                    Correct / Wrong
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryMode("direct")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${entryMode === "direct" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
                  >
                    Direct Net Marks
                  </button>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveRanks(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveRanks(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{selectedTest.publishedToStudents ? "Update Published Ranks" : "Publish Ranks to Students"}</span>
                </button>
              </div>
            </div>

            {/* Top 3 Toppers Strip */}
            {top3.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {top3.map((top, i) => (
                  <div
                    key={top.studentId}
                    className="p-3 rounded-xl bg-gradient-to-br from-amber-50 to-indigo-50/70 dark:from-slate-900 dark:to-indigo-950/40 border border-amber-200/80 dark:border-indigo-800/60 flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-500 text-white font-black flex items-center justify-center shrink-0 tabular-nums">
                      #{top.rank || i + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white truncate">{top.studentName}</p>
                      <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {top.netScore}/{selectedTest.maxMarks} ({top.percentage}%)
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Marks Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <th className="py-2.5 px-3 font-bold">Student</th>
                    <th className="py-2.5 px-2 font-bold text-center">Absent</th>
                    {entryMode === "cw" ? (
                      <>
                        <th className="py-2.5 px-2 font-bold text-center text-emerald-700 dark:text-emerald-400">Correct</th>
                        <th className="py-2.5 px-2 font-bold text-center text-rose-700 dark:text-rose-400">Wrong</th>
                      </>
                    ) : (
                      <th className="py-2.5 px-2 font-bold text-center">Direct Score</th>
                    )}
                    <th className="py-2.5 px-3 font-bold text-right">Net Score</th>
                    <th className="py-2.5 px-3 font-bold text-right">Accuracy</th>
                    <th className="py-2.5 px-3 font-bold text-center">Live Rank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                  {activeBatchStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        Is batch me abhi koi student enrolled nahi hai.
                      </td>
                    </tr>
                  ) : (
                    activeBatchStudents.map((stu) => {
                      const entry: CoachingTestScoreEntry = draftScores[stu.id] || {
                        studentId: stu.id,
                        studentName: stu.name,
                        netScore: 0,
                        percentage: 0,
                        maxMarks: selectedTest.maxMarks,
                      };
                      const rankedMatch = rankedPreview.find((r) => r.studentId === stu.id);
                      return (
                        <tr key={stu.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-slate-900 dark:text-white">{stu.name}</p>
                            <p className="text-[10px] text-slate-400">Roll #{stu.rollNo || "-"}</p>
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(entry.absent)}
                              onChange={(e) => updateStudentScore(stu.id, { absent: e.target.checked })}
                              className="w-4 h-4 accent-rose-600 rounded"
                            />
                          </td>
                          {entryMode === "cw" ? (
                            <>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={selectedTest.totalQuestions}
                                  disabled={Boolean(entry.absent)}
                                  value={entry.correctCount ?? 0}
                                  onChange={(e) => updateStudentScore(stu.id, { correctCount: Number(e.target.value) })}
                                  className="w-16 px-2 py-1 text-center rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 font-bold text-emerald-700 dark:text-emerald-300 tabular-nums disabled:opacity-40"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={selectedTest.totalQuestions}
                                  disabled={Boolean(entry.absent)}
                                  value={entry.wrongCount ?? 0}
                                  onChange={(e) => updateStudentScore(stu.id, { wrongCount: Number(e.target.value) })}
                                  className="w-16 px-2 py-1 text-center rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 font-bold text-rose-700 dark:text-rose-300 tabular-nums disabled:opacity-40"
                                />
                              </td>
                            </>
                          ) : (
                            <td className="py-2 px-2 text-center">
                              <input
                                type="number"
                                step="0.5"
                                disabled={Boolean(entry.absent)}
                                value={entry.netScore ?? 0}
                                onChange={(e) =>
                                  updateStudentScore(
                                    stu.id,
                                    { netScore: Number(e.target.value) },
                                    false
                                  )
                                }
                                className="w-20 px-2 py-1 text-center rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 font-bold text-indigo-700 dark:text-indigo-300 tabular-nums disabled:opacity-40"
                              />
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right font-black text-slate-900 dark:text-white tabular-nums">
                            {entry.absent ? "AB" : `${entry.netScore} / ${selectedTest.maxMarks}`}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-500 tabular-nums">
                            {entry.absent ? "-" : rankedMatch?.accuracyPct !== undefined ? `${rankedMatch.accuracyPct}%` : `${rankedMatch?.percentage ?? 0}%`}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {entry.absent ? (
                              <span className="text-[10px] font-bold text-rose-500">Absent</span>
                            ) : (
                              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black text-[11px] tabular-nums">
                                #{rankedMatch?.rank || "-"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Test List */
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search mock tests by title, batch or target exam..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-semibold"
            >
              <option value="ALL">All Batches ({tests.length})</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {filteredTests.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-700 space-y-2">
              <FileSpreadsheet className="w-10 h-10 text-indigo-500 mx-auto opacity-70" />
              <p className="text-sm font-black text-slate-800 dark:text-white">Abhi koi Test Series nahi bana hai</p>
              <p className="text-xs text-slate-500">
                Upar "+ New Mock Test" par click karke +4/-1 negative marking test series shuru karein.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredTests.map((t) => {
                const appeared = (t.scores || []).filter((s) => !s.absent).length;
                const topper = [...(t.scores || [])].sort((a, b) => (a.rank || 999) - (b.rank || 999))[0];
                return (
                  <div
                    key={t.id}
                    className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3 hover:border-indigo-400 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">{t.title}</h3>
                          {t.publishedToStudents && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                              Live
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-2 flex-wrap tabular-nums">
                          <span>{t.batchName || "All Batches"}</span>
                          <span>•</span>
                          <span>{t.testDate}</span>
                          <span>•</span>
                          <span>+{t.marksPerQuestion} / -{t.negativeMarksPerWrong}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteTest(t.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Delete Test"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                      <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 tabular-nums">
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-indigo-500" />
                          {appeared} Evaluated
                        </span>
                        {topper && (
                          <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Trophy className="w-3.5 h-3.5" />
                            Top: {topper.studentName} ({topper.netScore}/{t.maxMarks})
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedTestId(t.id)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Marks &amp; Ranks</span>
                      </button>
                    </div>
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

interface StudentViewProps {
  schoolId: string;
  student: SchoolStudent | null;
}

export const CoachingStudentTestsView: React.FC<StudentViewProps> = ({ schoolId, student }) => {
  const [tests, setTests] = useState<CoachingTestSeries[]>(() => readLocalCoachingTests(schoolId));

  useEffect(() => {
    if (!schoolId) return;
    let mounted = true;
    loadSchoolSubcollection<CoachingTestSeries>(
      schoolId,
      "coaching_test_series",
      LOCAL_TESTS_KEY(schoolId)
    )
      .then((list) => {
        if (mounted && Array.isArray(list)) {
          setTests(list);
          writeLocalCoachingTests(schoolId, list);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [schoolId]);

  const publishedTests = useMemo(() => {
    return tests
      .filter((t) => t.publishedToStudents)
      .sort((a, b) => (b.testDate || "").localeCompare(a.testDate || ""));
  }, [tests]);

  if (!student || publishedTests.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400" />
          <span>Coaching Test Series &amp; Batch Rank Card</span>
        </h3>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 tabular-nums">
          {publishedTests.length} Published Tests
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {publishedTests.map((test) => {
          const myEntry = (test.scores || []).find(
            (s) =>
              s.studentId === student.id ||
              (student.rollNo && s.rollNo && String(s.rollNo) === String(student.rollNo) && s.studentName.toLowerCase() === student.name.toLowerCase())
          );
          const totalAppeared = (test.scores || []).filter((s) => !s.absent).length;
          const topper = [...(test.scores || [])]
            .filter((s) => !s.absent)
            .sort((a, b) => (a.rank || 999) - (b.rank || 999))[0];

          return (
            <div
              key={test.id}
              className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-white">{test.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2 tabular-nums">
                    <Clock className="w-3 h-3" />
                    <span>{test.testDate}</span>
                    <span>•</span>
                    <span>+{test.marksPerQuestion} / -{test.negativeMarksPerWrong}</span>
                  </p>
                </div>
                {myEntry && !myEntry.absent && (
                  <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-300 text-xs font-black tabular-nums">
                    Rank #{myEntry.rank || "-"} / {totalAppeared}
                  </span>
                )}
              </div>

              {myEntry ? (
                myEntry.absent ? (
                  <p className="text-xs font-bold text-rose-400">Marked Absent in this test.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <p className="text-[10px] text-slate-400">Net Score</p>
                      <p className="text-sm font-black text-white tabular-nums">
                        {myEntry.netScore}/{test.maxMarks}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <p className="text-[10px] text-slate-400">Percentage</p>
                      <p className="text-sm font-black text-emerald-400 tabular-nums">
                        {myEntry.percentage ?? 0}%
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                      <p className="text-[10px] text-slate-400">Accuracy</p>
                      <p className="text-sm font-black text-indigo-300 tabular-nums">
                        {myEntry.accuracyPct !== undefined ? `${myEntry.accuracyPct}%` : `${myEntry.correctCount || 0}✓`}
                      </p>
                    </div>
                  </div>
                )
              ) : (
                <p className="text-xs text-slate-400">Your score is not listed in this test yet.</p>
              )}

              {topper && (
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800">
                  <span className="flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-amber-400" />
                    Batch Topper: <strong className="text-slate-200">{topper.studentName}</strong>
                  </span>
                  <span className="font-bold text-emerald-400 tabular-nums flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {topper.netScore}/{test.maxMarks}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
