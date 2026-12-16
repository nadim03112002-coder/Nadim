import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  Loader2,
  Minus,
  Plus,
  Printer,
  Search,
  Shuffle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { School } from "../../school-types";
import { resolveExamPaperMasthead, warmPaperLogoDataUri } from "../../utils/entrancePaperPdf";
import { printElementInIframe } from "./AdmissionFormPrintModal";
import { exportElementToPdf } from "../../utils/universalPdfExport";
import {
  BOARD_SUBJECTS,
  formatBoardMcqPromptText,
  getAllSubjectIdsForClass,
  getClassObjectiveTarget,
  getLessonsForClassSubject,
  isNearDuplicateBoardQuestion,
  loadSubjectQuestions,
  type BoardClassLevel,
  type BoardEdition,
  type BoardMcqQuestion,
  type BoardSubjectId,
} from "../../data/boardPractice";

export interface ImportedMcqPaperPayload {
  board: BoardEdition;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  subjectLabel: string;
  lessonTitles: string[];
  marksPerQuestion: number;
  mode: "replace" | "append";
  questions: BoardMcqQuestion[];
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  school: School | null;
  initialBoard?: BoardEdition;
  initialClassLevel?: BoardClassLevel;
  initialSubjectId?: BoardSubjectId;
  initialLessonId?: string;
  /** If provided, shows Replace / Append buttons to import directly into QuestionPaperBuilder */
  onImportQuestions?: (payload: ImportedMcqPaperPayload) => void;
}

const OPTION_LETTERS = ["a", "b", "c", "d"] as const;
const ALL_CLASSES: BoardClassLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed | 0 || 1337;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(1664525, s) + 1013904223) | 0;
    const j = Math.abs(s) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const BoardMcqPaperPickerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  school,
  initialBoard = "bseb",
  initialClassLevel = 10,
  initialSubjectId = "physics",
  initialLessonId,
  onImportQuestions,
}) => {
  const [board, setBoard] = useState<BoardEdition>(initialBoard);
  const [classLevel, setClassLevel] = useState<BoardClassLevel>(initialClassLevel);
  const [subjectId, setSubjectId] = useState<BoardSubjectId>(initialSubjectId);
  const [pickerTab, setPickerTab] = useState<"auto" | "manual">("auto");
  const [marksPerQ, setMarksPerQ] = useState<number>(1);
  const [shuffleSeed, setShuffleSeed] = useState<number>(() => Date.now() % 100000);
  const [setCode, setSetCode] = useState<"A" | "B" | "C" | "D">("A");

  // Loaded questions grouped by lessonId for current (board, classLevel, subjectId)
  const [loadingBank, setLoadingBank] = useState(false);
  const [questionsByLesson, setQuestionsByLesson] = useState<Record<string, BoardMcqQuestion[]>>({});

  // Auto mode: map of lessonId -> requested count (0 means unchecked)
  const [autoCounts, setAutoCounts] = useState<Record<string, number>>({});

  // Manual mode: active chapter & checked question IDs
  const [manualLessonId, setManualLessonId] = useState<string>("");
  const [manualSearch, setManualSearch] = useState("");
  const [manualSelectedIds, setManualSelectedIds] = useState<string[]>([]);

  // Direct A4 Paper Preview & Print state (works standalone from Quiz OR for instant preview)
  const [previewMode, setPreviewMode] = useState<"none" | "paper" | "key">("none");
  const [examTitle, setExamTitle] = useState("Unit Test / Chapter-Wise Objective Exam 2026-27");
  const [timeAllowed, setTimeAllowed] = useState("1 Hour (1 घंटा)");
  const [exportingPdf, setExportingPdf] = useState(false);
  const paperPrintRef = useRef<HTMLDivElement>(null);

  const [logoWarmTick, setLogoWarmTick] = useState(0);
  const [logoImgBroken, setLogoImgBroken] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLogoImgBroken(false);
    const rawLogo = school?.logoUrl || (school as any)?.websiteConfig?.logoUrl || "";
    if (!rawLogo) return;
    let alive = true;
    warmPaperLogoDataUri(rawLogo, school?.id).then((dataUri) => {
      if (alive && dataUri) setLogoWarmTick((t) => t + 1);
    });
    return () => {
      alive = false;
    };
  }, [isOpen, school?.id, school?.logoUrl]);

  const masthead = useMemo(() => resolveExamPaperMasthead(school), [school, logoWarmTick]);

  const availableSubjects = useMemo(() => getAllSubjectIdsForClass(classLevel), [classLevel]);

  const lessons = useMemo(
    () => getLessonsForClassSubject(classLevel, subjectId, board),
    [classLevel, subjectId, board]
  );

  // Sync initial props whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setBoard(initialBoard);
    setClassLevel(initialClassLevel);
    const validSubs = getAllSubjectIdsForClass(initialClassLevel);
    setSubjectId(validSubs.includes(initialSubjectId) ? initialSubjectId : validSubs[0]);
    setPreviewMode("none");
  }, [isOpen, initialBoard, initialClassLevel, initialSubjectId]);

  // Keep subjectId valid when switching between Primary (1-5) and Secondary (6-12)
  useEffect(() => {
    if (!availableSubjects.includes(subjectId)) {
      setSubjectId(availableSubjects[0]);
    }
  }, [availableSubjects, subjectId]);

  // Load all MCQs for the selected (board, classLevel, subjectId)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadingBank(true);

    loadSubjectQuestions(classLevel, subjectId, undefined, board)
      .then((allQs) => {
        if (cancelled) return;
        const grouped: Record<string, BoardMcqQuestion[]> = {};
        for (const l of lessons) grouped[l.id] = [];
        for (const q of allQs) {
          if (!grouped[q.lessonId]) grouped[q.lessonId] = [];
          grouped[q.lessonId].push(q);
        }
        setQuestionsByLesson(grouped);

        // Pre-select initialLessonId if provided, else first 2 lessons with 10 Qs each
        const nextCounts: Record<string, number> = {};
        if (initialLessonId && lessons.some((l) => l.id === initialLessonId)) {
          nextCounts[initialLessonId] = Math.min(20, grouped[initialLessonId]?.length || 10);
          setManualLessonId(initialLessonId);
        } else if (lessons.length > 0) {
          lessons.slice(0, Math.min(2, lessons.length)).forEach((l) => {
            const avail = grouped[l.id]?.length || 0;
            nextCounts[l.id] = Math.min(10, Math.max(5, avail));
          });
          setManualLessonId(lessons[0].id);
        }
        setAutoCounts(nextCounts);
        setManualSelectedIds([]);
      })
      .catch(() => {
        if (!cancelled) toast.error("प्रश्न बैंक लोड करने में समस्या आई।");
      })
      .finally(() => {
        if (!cancelled) setLoadingBank(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, board, classLevel, subjectId, lessons, initialLessonId]);

  // Compute the currently selected questions based on active tab (strictly deduplicated across lessons)
  const selectedQuestions = useMemo(() => {
    if (pickerTab === "manual") {
      const wanted = new Set(manualSelectedIds);
      const picked: BoardMcqQuestion[] = [];
      for (const l of lessons) {
        const list = questionsByLesson[l.id] || [];
        for (const q of list) {
          if (
            wanted.has(q.id) &&
            !picked.some((existing) => isNearDuplicateBoardQuestion(existing, q))
          ) {
            picked.push(q);
          }
        }
      }
      return picked;
    }

    const picked: BoardMcqQuestion[] = [];
    lessons.forEach((l, idx) => {
      const req = autoCounts[l.id] || 0;
      if (req <= 0) return;
      const pool = questionsByLesson[l.id] || [];
      const shuffled = shuffleWithSeed(pool, shuffleSeed + idx * 97 + setCode.charCodeAt(0) * 31);
      let taken = 0;
      for (const q of shuffled) {
        if (taken >= req) break;
        if (picked.some((existing) => isNearDuplicateBoardQuestion(existing, q))) continue;
        picked.push(q);
        taken++;
      }
    });
    return picked;
  }, [pickerTab, manualSelectedIds, lessons, questionsByLesson, autoCounts, shuffleSeed, setCode]);

  const selectedLessonTitles = useMemo(() => {
    const usedIds = new Set(selectedQuestions.map((q) => q.lessonId));
    return lessons
      .filter((l) => usedIds.has(l.id))
      .map((l) => `Ch.${l.chapterNo}: ${board === "bseb" ? l.hindiTitle : l.title}`);
  }, [selectedQuestions, lessons, board]);

  const totalMarks = selectedQuestions.length * marksPerQ;

  const setUniformCountAll = (perLesson: number) => {
    const next: Record<string, number> = {};
    for (const l of lessons) {
      const avail = (questionsByLesson[l.id] || []).length;
      next[l.id] = perLesson === 0 ? 0 : Math.min(perLesson, avail);
    }
    setAutoCounts(next);
  };

  const toggleAutoLesson = (lessonId: string) => {
    const avail = (questionsByLesson[lessonId] || []).length;
    setAutoCounts((prev) => ({
      ...prev,
      [lessonId]: (prev[lessonId] || 0) > 0 ? 0 : Math.min(10, Math.max(1, avail)),
    }));
  };

  const adjustAutoCount = (lessonId: string, delta: number) => {
    const avail = (questionsByLesson[lessonId] || []).length;
    setAutoCounts((prev) => {
      const next = Math.max(0, Math.min(avail, (prev[lessonId] || 0) + delta));
      return { ...prev, [lessonId]: next };
    });
  };

  const toggleManualId = (qId: string) => {
    setManualSelectedIds((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId]
    );
  };

  const handleImport = (mode: "replace" | "append") => {
    if (selectedQuestions.length === 0) {
      toast.error("कृपया कम से कम 1 प्रश्न चुनें।");
      return;
    }
    if (!onImportQuestions) return;
    const subMeta = BOARD_SUBJECTS[subjectId];
    onImportQuestions({
      board,
      classLevel,
      subjectId,
      subjectLabel: board === "bseb" ? subMeta.hindiName : subMeta.name,
      lessonTitles: selectedLessonTitles,
      marksPerQuestion: marksPerQ,
      mode,
      questions: selectedQuestions,
    });
    onClose();
  };

  const handleDirectPrint = () => {
    if (!paperPrintRef.current) return;
    printElementInIframe(
      paperPrintRef.current,
      `Class_${classLevel}_${subjectId}_${previewMode === "key" ? "AnswerKey" : "QuestionPaper"}`
    );
  };

  const handleDirectPdf = async () => {
    if (!paperPrintRef.current || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportElementToPdf(paperPrintRef.current, {
        filename: `Class_${classLevel}_${subjectId}_Set_${setCode}_${previewMode === "key" ? "Key" : "Paper"}.pdf`,
        format: "a4",
        orientation: "portrait",
        pageMode: "auto_slice",
      });
      toast.success("PDF डाउनलोड तैयार हो गया!");
    } catch {
      toast.error("PDF सेव नहीं हो सका, कृपया प्रिंट विकल्प उपयोग करें।");
    } finally {
      setExportingPdf(false);
    }
  };

  const manualChapterQuestions = useMemo(() => {
    const list = questionsByLesson[manualLessonId] || [];
    const term = manualSearch.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (q) =>
        q.question.toLowerCase().includes(term) ||
        q.options.some((o) => o.toLowerCase().includes(term))
    );
  }, [questionsByLesson, manualLessonId, manualSearch]);

  if (!isOpen) return null;

  // ── DIRECT A4 PRINT / ANSWER KEY PREVIEW VIEW ──────────────────────────────
  if (previewMode !== "none") {
    const isHindi = board === "bseb";
    const subMeta = BOARD_SUBJECTS[subjectId];
    return (
      <div className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-sm flex flex-col overflow-hidden">
        <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewMode("none")}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              ← वापस लेसन चुनें
            </button>
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPreviewMode("paper")}
                className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                  previewMode === "paper" ? "bg-indigo-600 text-white" : "text-slate-400"
                }`}
              >
                प्रश्न-पत्र (Paper)
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("key")}
                className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                  previewMode === "key" ? "bg-emerald-600 text-white" : "text-slate-400"
                }`}
              >
                उत्तर कुंजी (Answer Key)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              className="hidden md:block px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold w-64"
              placeholder="Exam Title"
            />
            <button
              type="button"
              onClick={handleDirectPrint}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>A4 प्रिंट करें</span>
            </button>
            <button
              type="button"
              onClick={handleDirectPdf}
              disabled={exportingPdf}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-800/60">
          <div
            ref={paperPrintRef}
            className="max-w-[210mm] mx-auto bg-white text-slate-950 p-6 sm:p-8 shadow-2xl border border-slate-300"
          >
            {/* School Masthead */}
            <div className="border-b-2 border-slate-900 pb-3 mb-3 flex items-center gap-3.5">
              {masthead.logoUrl && !logoImgBroken ? (
                <img
                  src={masthead.logoUrl}
                  alt="School Logo"
                  onError={() => setLogoImgBroken(true)}
                  className="w-16 h-16 object-contain shrink-0"
                />
              ) : (
                <svg viewBox="0 0 80 80" width={64} height={64} className="shrink-0" aria-hidden="true">
                  <circle cx="40" cy="40" r="37" fill="#ffffff" stroke="#0f172a" strokeWidth="2.4" />
                  <circle cx="40" cy="40" r="31.5" fill="#f8fafc" stroke="#334155" strokeWidth="1" strokeDasharray="2.5 1.8" />
                  <text x="40" y="47" textAnchor="middle" fontFamily="Georgia, serif" fontSize="20" fontWeight="900" fill="#0f172a">
                    {(masthead.schoolName || "SC")
                      .split(/\s+/)
                      .filter((w) => w && !/^(of|and|the|&)$/i.test(w))
                      .slice(0, 4)
                      .map((w) => w[0])
                      .join("")
                      .toUpperCase() || "SC"}
                  </text>
                </svg>
              )}
              <div className="flex-1 text-center">
                <h1 className="text-2xl font-black uppercase tracking-wide text-slate-950 leading-tight">
                  {masthead.schoolName}
                </h1>
                {masthead.tagline && (
                  <p className="text-xs font-semibold text-slate-700">{masthead.tagline}</p>
                )}
                {masthead.address && (
                  <p className="text-[11px] text-slate-600">{masthead.address}</p>
                )}
                {masthead.contactLine && (
                  <p className="text-[10.5px] font-semibold text-slate-700">{masthead.contactLine}</p>
                )}
              </div>
              <div className="w-16 shrink-0" />
            </div>

            {/* Exam Meta Strip */}
            <div className="text-center mb-3">
              <div className="inline-block px-3.5 py-1 border-[1.5px] border-slate-900 text-xs font-black uppercase tracking-wide">
                {examTitle} {previewMode === "key" ? "— ANSWER KEY / उत्तर कुंजी" : `— SET ${setCode}`}
              </div>
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1 text-xs font-bold border-y border-slate-500 py-1.5 text-left px-1">
                <span>Class / कक्षा: {classLevel}</span>
                <span>
                  Subject: {isHindi ? subMeta.hindiName : subMeta.name} ({board.toUpperCase()})
                </span>
                <span>Time: {timeAllowed}</span>
                <span className="sm:text-right">
                  Full Marks (F.M.): {totalMarks}
                </span>
              </div>
              {selectedLessonTitles.length > 0 && (
                <p className="text-[10.5px] text-slate-700 mt-1 text-left">
                  <strong>{isHindi ? "शामिल अध्याय:" : "Chapters Covered:"}</strong>{" "}
                  {selectedLessonTitles.join(" • ")}
                </p>
              )}
              {previewMode === "paper" && (
                <div className="mt-2 grid grid-cols-3 gap-3 text-xs font-bold text-left border border-slate-500 rounded px-2.5 py-2">
                  <span>Name: _______________________</span>
                  <span>Roll No.: _____________</span>
                  <span>Date: ___ / ___ / 202_</span>
                </div>
              )}
            </div>

            {previewMode === "paper" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 text-[11.5px] leading-snug">
                {selectedQuestions.map((q, idx) => (
                  <div key={q.id} className="break-inside-avoid pb-2 border-b border-slate-200">
                    <div className="font-bold text-slate-950 flex justify-between gap-2">
                      <span className="whitespace-pre-line">
                        Q{idx + 1}.{" "}
                        {formatBoardMcqPromptText(q, {
                          includePassage: true,
                          isHindi,
                        })}
                      </span>
                      <span className="text-[10px] font-bold shrink-0 text-slate-600">
                        [{marksPerQ}]
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mt-1 pl-3 text-[11px] text-slate-800">
                      {q.options.map((opt, oi) => (
                        <div key={oi}>
                          ({OPTION_LETTERS[oi]}) {opt}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 text-[11px]">
                  {selectedQuestions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="border border-slate-300 rounded px-2 py-1 flex items-center justify-between font-bold"
                    >
                      <span>Q{idx + 1}</span>
                      <span className="uppercase text-emerald-800">
                        ({OPTION_LETTERS[q.correctIndex]})
                      </span>
                    </div>
                  ))}
                </div>
                <div className="border-t border-slate-300 pt-2 space-y-1 text-[10.5px]">
                  {selectedQuestions.map((q, idx) => (
                    <div key={q.id} className="break-inside-avoid">
                      <strong>Q{idx + 1}:</strong> ({OPTION_LETTERS[q.correctIndex]}){" "}
                      {q.options[q.correctIndex]}
                      {q.explanation ? ` — ${q.explanation}` : ""}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── MAIN LESSON-WISE MCQ PICKER MODAL ──────────────────────────────────────
  return (
    <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[92vh] bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-indigo-950/90 via-slate-900 to-purple-950/90 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-white truncate">
                लेसन-वाइज़ स्कूल क्वेश्चन पेपर मेकर (Class 1–12 MCQ Bank)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                हर अध्याय अलग-अलग चुनें, प्रत्येक लेसन से मनचाहे प्रश्न लें और तुरंत A4 पेपर + उत्तर कुंजी बनाएं
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar: Board, Class 1-12, Subject, Marks & Set */}
        <div className="px-4 sm:px-6 py-3 bg-slate-950/70 border-b border-slate-800 grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs shrink-0">
          {/* Board */}
          <div>
            <label className="block text-[10px] text-slate-400 font-bold mb-1">बोर्ड (Board)</label>
            <div className="grid grid-cols-2 bg-slate-900 border border-slate-700 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setBoard("bseb")}
                className={`py-1.5 rounded-lg font-black text-[11px] cursor-pointer ${
                  board === "bseb" ? "bg-amber-500 text-slate-950" : "text-slate-400"
                }`}
              >
                BSEB हिंदी
              </button>
              <button
                type="button"
                onClick={() => setBoard("cbse")}
                className={`py-1.5 rounded-lg font-black text-[11px] cursor-pointer ${
                  board === "cbse" ? "bg-indigo-500 text-white" : "text-slate-400"
                }`}
              >
                CBSE Eng
              </button>
            </div>
          </div>

          {/* Class */}
          <div>
            <label className="block text-[10px] text-slate-400 font-bold mb-1">कक्षा (Class 1–12)</label>
            <select
              value={classLevel}
              onChange={(e) => setClassLevel(Number(e.target.value) as BoardClassLevel)}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
            >
              {ALL_CLASSES.map((c) => (
                <option key={c} value={c}>
                  Class {c} (कक्षा {c})
                </option>
              ))}
            </select>
          </div>

          {/* Subject */}
          <div className="col-span-2">
            <label className="block text-[10px] text-slate-400 font-bold mb-1">विषय (Subject)</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value as BoardSubjectId)}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
            >
              {availableSubjects.map((sid) => {
                const sm = BOARD_SUBJECTS[sid];
                return (
                  <option key={sid} value={sid}>
                    {sm.hindiName} ({sm.name})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Marks per Q */}
          <div>
            <label className="block text-[10px] text-slate-400 font-bold mb-1">अंक / प्रश्न</label>
            <select
              value={marksPerQ}
              onChange={(e) => setMarksPerQ(Number(e.target.value) || 1)}
              className="w-full px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
            >
              <option value={1}>1 Mark / Q</option>
              <option value={2}>2 Marks / Q</option>
              <option value={4}>4 Marks / Q</option>
            </select>
          </div>

          {/* Set Code & Shuffle */}
          <div>
            <label className="block text-[10px] text-slate-400 font-bold mb-1">पेपर सेट (Set)</label>
            <div className="flex gap-1">
              <select
                value={setCode}
                onChange={(e) => setSetCode(e.target.value as "A" | "B" | "C" | "D")}
                className="flex-1 px-2 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold"
              >
                <option value="A">Set A</option>
                <option value="B">Set B</option>
                <option value="C">Set C</option>
                <option value="D">Set D</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setShuffleSeed(Date.now() % 100000);
                  toast.success("नए क्रम के साथ सेट शफल हो गया!");
                }}
                title="Shuffle Questions"
                className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 p-1 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setPickerTab("auto")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer flex items-center gap-1.5 ${
                pickerTab === "auto"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>ऑटो लेसन-वाइज़ चुनें ({lessons.length} अध्याय)</span>
            </button>
            <button
              type="button"
              onClick={() => setPickerTab("manual")}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer flex items-center gap-1.5 ${
                pickerTab === "manual"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>मैनुअल प्रश्न चुनें ({manualSelectedIds.length})</span>
            </button>
          </div>

          {pickerTab === "auto" && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 font-semibold">सभी अध्याय से:</span>
              {[5, 10, 15, 20].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setUniformCountAll(n)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600/40 text-slate-200 font-bold border border-slate-700 cursor-pointer"
                >
                  {n} / पाठ
                </button>
              ))}
              <button
                type="button"
                onClick={() => setUniformCountAll(0)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/40 text-rose-300 font-bold border border-slate-700 cursor-pointer"
              >
                साफ़ करें
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loadingBank ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
              <p className="text-xs font-bold">
                कक्षा {classLevel} के सभी अलग-अलग अध्यायों का प्रश्न बैंक लोड हो रहा है...
              </p>
            </div>
          ) : pickerTab === "auto" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {lessons.map((lesson) => {
                const pool = questionsByLesson[lesson.id] || [];
                const avail = pool.length;
                const picked = autoCounts[lesson.id] || 0;
                const isSelected = picked > 0;
                const targetMin = getClassObjectiveTarget(classLevel);

                return (
                  <div
                    key={lesson.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      isSelected
                        ? "bg-indigo-950/40 border-indigo-500/60 shadow-md shadow-indigo-950/30"
                        : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleAutoLesson(lesson.id)}
                        className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div
                          className={`w-5 h-5 rounded-md mt-0.5 flex items-center justify-center border shrink-0 ${
                            isSelected
                              ? "bg-indigo-500 border-indigo-400 text-white"
                              : "bg-slate-900 border-slate-600"
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-800 text-indigo-300">
                              Ch. {lesson.chapterNo}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                avail >= targetMin
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-amber-500/15 text-amber-300"
                              }`}
                            >
                              {avail} प्रश्न उपलब्ध
                            </span>
                          </div>
                          <p className="text-xs font-extrabold text-white mt-1 leading-snug">
                            {board === "bseb" ? lesson.hindiTitle : lesson.title}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">
                            {board === "bseb" ? lesson.title : lesson.hindiTitle}
                          </p>
                        </div>
                      </button>

                      {/* Per-lesson count stepper */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-xl p-0.5">
                          <button
                            type="button"
                            onClick={() => adjustAutoCount(lesson.id, -5)}
                            className="w-6 h-6 rounded-lg hover:bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
                            title="-5"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={avail}
                            value={picked}
                            onChange={(e) => {
                              const v = Math.max(0, Math.min(avail, Number(e.target.value) || 0));
                              setAutoCounts((prev) => ({ ...prev, [lesson.id]: v }));
                            }}
                            className="w-10 text-center bg-transparent text-white font-black text-xs focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => adjustAutoCount(lesson.id, 5)}
                            className="w-6 h-6 rounded-lg hover:bg-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
                            title="+5"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Manual Hand-Pick Tab */
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={manualLessonId}
                  onChange={(e) => setManualLessonId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-bold"
                >
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      Ch.{l.chapterNo}: {board === "bseb" ? l.hindiTitle : l.title} (
                      {(questionsByLesson[l.id] || []).length} Qs)
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={manualSearch}
                    onChange={(e) => setManualSearch(e.target.value)}
                    placeholder="प्रश्न खोजें (Search question)..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 max-h-[48vh] overflow-y-auto pr-1">
                {manualChapterQuestions.map((q, idx) => {
                  const checked = manualSelectedIds.includes(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => toggleManualId(q.id)}
                      className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer ${
                        checked
                          ? "bg-indigo-950/50 border-indigo-500/70"
                          : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          className={`w-5 h-5 rounded-md mt-0.5 flex items-center justify-center border shrink-0 ${
                            checked
                              ? "bg-indigo-500 border-indigo-400 text-white"
                              : "bg-slate-900 border-slate-600"
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-white leading-snug">
                            {idx + 1}. {q.question}
                          </p>
                          <div className="grid grid-cols-2 gap-1 mt-1.5 text-[11px] text-slate-300">
                            {q.options.map((o, oi) => (
                              <span
                                key={oi}
                                className={
                                  oi === q.correctIndex ? "text-emerald-400 font-bold" : ""
                                }
                              >
                                ({OPTION_LETTERS[oi]}) {o}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Summary & Actions */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 font-black text-white">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              चुने गए प्रश्न: <span className="text-indigo-400 text-sm">{selectedQuestions.length}</span>
            </span>
            <span className="text-slate-600">•</span>
            <span className="font-bold text-slate-300">
              कुल पूर्णांक (F.M.): <strong className="text-amber-400">{totalMarks} Marks</strong>
            </span>
            <span className="hidden sm:inline text-slate-600">•</span>
            <span className="hidden sm:inline text-slate-400">
              अध्याय: <strong className="text-white">{selectedLessonTitles.length}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (selectedQuestions.length === 0) {
                  toast.error("कृपया कम से कम 1 प्रश्न चुनें।");
                  return;
                }
                setPreviewMode("paper");
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>तुरंत A4 पेपर प्रिंट</span>
            </button>

            {onImportQuestions && (
              <>
                <button
                  type="button"
                  onClick={() => handleImport("append")}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/40 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>पेपर में जोड़ें (Append)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleImport("replace")}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 cursor-pointer"
                >
                  <Award className="w-4 h-4" />
                  <span>पूरा नया पेपर बनाएं ({selectedQuestions.length} Qs)</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
