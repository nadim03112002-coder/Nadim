import React, { useState, useMemo } from "react";
import { Trash2, CheckCircle2, ClipboardPaste, X, Sparkles } from "lucide-react";
import { normalizeMcqPaste, parseMCQText } from "../../utils/mcqParser";
import { CompetencyQuestionBody } from "./CompetencyQuestionBody";

export interface SchoolMcqEditorItem {
  id?: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation?: string;
  topic?: string;
  subtopic?: string;
  statements?: string[];
  assertion?: string;
  reason?: string;
  matchColumns?: any;
  passage?: string;
  questionType?: string;
}

interface Props {
  value: SchoolMcqEditorItem[];
  onChange: (items: SchoolMcqEditorItem[]) => void;
  accent?: "emerald" | "green" | "indigo" | "blue" | "amber";
  compact?: boolean;
  defaultTopic?: string;
}

function normalizeItem(item: any, defaultTopic?: string): SchoolMcqEditorItem {
  const opts = Array.isArray(item?.options) ? [...item.options] : ["", "", "", ""];
  while (opts.length < 4) opts.push("");
  const rawTopic = item?.topic ? String(item.topic).trim() : "";
  return {
    id: item?.id,
    question: String(item?.question || ""),
    options: opts.slice(0, 4).map((o) => String(o || "")),
    correctAnswer: Number.isFinite(Number(item?.correctAnswer)) ? Number(item.correctAnswer) : 0,
    explanation: item?.explanation ? String(item.explanation) : "",
    topic: rawTopic || defaultTopic?.trim() || "General",
    subtopic: item?.subtopic ? String(item.subtopic).trim() : defaultTopic?.trim() || undefined,
    statements: Array.isArray(item?.statements) && item.statements.length > 0 ? item.statements : undefined,
    assertion: item?.assertion ? String(item.assertion) : undefined,
    reason: item?.reason ? String(item.reason) : undefined,
    matchColumns: item?.matchColumns || undefined,
    passage: item?.passage ? String(item.passage) : undefined,
    questionType: item?.questionType || undefined,
  };
}

export const SchoolMcqEditor: React.FC<Props> = ({
  value = [],
  onChange,
  compact = false,
  defaultTopic,
}) => {
  const items = Array.isArray(value) ? value.map((it) => normalizeItem(it, defaultTopic)) : [];
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkError, setBulkError] = useState("");

  const bulkParsedPreview = useMemo(() => {
    const raw = bulkText.trim();
    if (!raw) return [];
    try {
      const normalized = normalizeMcqPaste(raw);
      const res = parseMCQText(normalized);
      return Array.isArray(res?.questions) ? res.questions : [];
    } catch {
      return [];
    }
  }, [bulkText]);

  const handleBulkImport = (replaceExisting = false) => {
    setBulkError("");
    if (bulkParsedPreview.length === 0) {
      setBulkError("Koi valid MCQ parse nahi hua. Lucent format check karein (Q1. ... A) B) C) D) ... Answer: B).");
      return;
    }
    const ts = Date.now();
    const mapped: SchoolMcqEditorItem[] = bulkParsedPreview.map((q: any, i: number) => {
      const opts = Array.isArray(q?.options) ? [...q.options] : ["", "", "", ""];
      while (opts.length < 4) opts.push("");
      const parsedTopic = q.topic ? String(q.topic).trim() : "";
      const resolvedTopic =
        defaultTopic?.trim() ||
        (parsedTopic && parsedTopic.toLowerCase() !== "general" ? parsedTopic : "General");
      return {
        id: `school_mcq_${ts}_${i}_${Math.random().toString(36).slice(2, 7)}`,
        question: String(q.question || "")
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/^Q?\s*\d+[.)]\s*/i, "")
          .trim(),
        options: opts.slice(0, 4).map((o: any) => String(o || "")),
        correctAnswer: Number.isFinite(Number(q.correctAnswer)) ? Number(q.correctAnswer) : 0,
        explanation: q.explanation ? String(q.explanation).trim() : "",
        topic: resolvedTopic,
        subtopic: defaultTopic?.trim() || resolvedTopic,
        statements: Array.isArray(q.statements) && q.statements.length > 0 ? q.statements : undefined,
        assertion: q.assertion ? String(q.assertion).trim() : undefined,
        reason: q.reason ? String(q.reason).trim() : undefined,
        matchColumns: q.matchColumns || undefined,
        passage: q.passage ? String(q.passage).trim() : undefined,
        questionType: q.questionType || (q.matchColumns ? "MATCH_COLUMN" : undefined),
      };
    });

    onChange(replaceExisting ? mapped : [...items, ...mapped]);
    setBulkText("");
    setShowBulkPaste(false);
  };

  const removeMcq = (index: number) => {
    onChange(items.filter((_, idx) => idx !== index));
  };

  const clearAllMcqs = () => {
    onChange([]);
  };

  return (
    <div className="space-y-2.5 min-w-0 w-full">
      <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
        <span className="text-[11px] font-black uppercase tracking-wide text-slate-700">
          Subtopic MCQs ({items.length})
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearAllMcqs}
              className="px-2 py-1 rounded-lg text-[10px] font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 cursor-pointer transition"
            >
              Clear All
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowBulkPaste((v) => !v);
              setBulkError("");
            }}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-black flex items-center gap-1.5 cursor-pointer transition border ${
              showBulkPaste
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
            }`}
          >
            <ClipboardPaste size={13} />
            <span>Bulk Paste MCQ (Lucent / Notes Format)</span>
          </button>
        </div>
      </div>

      {/* Lucent Style Bulk MCQ Importer */}
      {showBulkPaste && (
        <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles size={13} className="text-indigo-600" />
              <span className="text-[11px] font-black text-indigo-900">
                Bulk Paste MCQ (10, 50, 100+ MCQs ek saath import karein)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowBulkPaste(false);
                setBulkError("");
              }}
              className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
          <p className="text-[10px] text-indigo-700 leading-relaxed">
            Format: <strong>Q1.</strong> Prashn? &nbsp; <strong>A)</strong> opt1 &nbsp; <strong>B)</strong> opt2 &nbsp; <strong>C)</strong> opt3 &nbsp; <strong>D)</strong> opt4 &nbsp; <strong>Answer: B</strong> &nbsp; <strong>Explanation: ...</strong>
          </p>
          <textarea
            rows={6}
            value={bulkText}
            onChange={(e) => {
              setBulkText(e.target.value);
              setBulkError("");
            }}
            placeholder={"Q1. प्रकाश संश्लेषण में कौन सी गैस निकलती है?\nA) CO2\nB) O2\nC) N2\nD) H2\nAnswer: B\nExplanation: पौधे ऑक्सीजन (O2) बाहर निकालते हैं।"}
            className="w-full p-2.5 text-xs bg-white border border-indigo-200 rounded-lg text-slate-800 outline-none focus:border-indigo-500 font-mono"
          />
          {bulkError && (
            <p className="text-[11px] font-bold text-rose-600">{bulkError}</p>
          )}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-black text-emerald-700">
              {bulkText.trim()
                ? bulkParsedPreview.length > 0
                  ? `${bulkParsedPreview.length} MCQs parsed & ready`
                  : "Valid MCQ format detect nahi hua"
                : "MCQs yahan paste karein..."}
            </span>
            <div className="flex items-center gap-1.5">
              {items.length > 0 && bulkParsedPreview.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleBulkImport(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  Replace ({bulkParsedPreview.length})
                </button>
              )}
              <button
                type="button"
                disabled={bulkParsedPreview.length === 0}
                onClick={() => handleBulkImport(false)}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-[11px] font-black cursor-pointer"
              >
                + Import {bulkParsedPreview.length > 0 ? `${bulkParsedPreview.length} MCQs` : "MCQs"}
              </button>
            </div>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-[11px] text-slate-500 italic">
          Is subtopic/page me abhi koi MCQ nahi hai. Upar &quot;Bulk Paste MCQ&quot; se ek saath MCQs paste karein.
        </p>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <div
              key={item.id || idx}
              className={`rounded-xl border border-slate-200 bg-white ${
                compact ? "p-2.5 space-y-1.5" : "p-3 space-y-2"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase text-slate-500">
                  Q#{idx + 1} · {item.topic || defaultTopic || "General"}
                </span>
                <button
                  type="button"
                  onClick={() => removeMcq(idx)}
                  className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                  title="Delete MCQ"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              <div className="text-xs font-bold text-slate-900">
                <CompetencyQuestionBody
                  question={item.question}
                  questionType={item.questionType as any}
                  statements={item.statements}
                  assertion={item.assertion}
                  reason={item.reason}
                  matchColumns={item.matchColumns}
                  passage={item.passage}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 min-w-0">
                {item.options.map((opt, optIdx) => {
                  const isCorrect = item.correctAnswer === optIdx;
                  return (
                    <div
                      key={optIdx}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs min-w-0 ${
                        isCorrect
                          ? "border-emerald-400 bg-emerald-50 text-emerald-900 font-bold"
                          : "border-slate-200 bg-slate-50/60 text-slate-700"
                      }`}
                    >
                      {isCorrect ? (
                        <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                      ) : (
                        <span className="text-[10px] font-bold text-slate-400 shrink-0">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                      )}
                      <span className="truncate">{opt}</span>
                    </div>
                  );
                })}
              </div>

              {item.explanation && (
                <p className="text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100">
                  <strong>Vyakhya:</strong> {item.explanation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SchoolMcqEditor;
