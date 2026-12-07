import React from "react";
import { detectQuestionType } from "../../utils/questionTypeDetector";
import type { MatchColumnData, MCQQuestionType } from "../../types";

export interface CompetencyQuestionBodyProps {
  question: string;
  questionType?: MCQQuestionType;
  statements?: string[];
  assertion?: string;
  reason?: string;
  matchColumns?: MatchColumnData;
  passage?: string;
  options?: string[];
  subtopic?: string;
  lang?: "hi" | "en";
  compact?: boolean;
  dark?: boolean;
}

const NEGATIVE_TOKEN_RE =
  /(\bNOT\b|\bINCORRECT\b|\bFALSE\b|\bEXCEPT\b|\bWRONG\b|नहीं|असत्य|गलत|अनुचित|असंगत)/gi;

function renderHighlightedStem(text: string, isNegative: boolean, dark?: boolean) {
  const lines = String(text || "")
    .replace(/<\/?PASSAGE>/gi, "")
    .trim()
    .split("\n");

  return lines.map((line, li) => {
    if (!isNegative) {
      return (
        <span key={li} className={li > 0 ? "block mt-1.5" : "block"}>
          {line}
        </span>
      );
    }
    const parts = line.split(NEGATIVE_TOKEN_RE);
    return (
      <span key={li} className={li > 0 ? "block mt-1.5" : "block"}>
        {parts.map((part, pi) => {
          if (!part) return null;
          NEGATIVE_TOKEN_RE.lastIndex = 0;
          const isMatch = NEGATIVE_TOKEN_RE.test(part);
          NEGATIVE_TOKEN_RE.lastIndex = 0;
          if (isMatch) {
            return (
              <mark
                key={pi}
                className={
                  dark
                    ? "rounded px-1 py-0.5 bg-rose-950/80 text-rose-200 underline decoration-rose-400 underline-offset-2 font-bold"
                    : "rounded px-1 py-0.5 bg-rose-100 text-rose-900 underline decoration-rose-600 underline-offset-2 font-bold"
                }
              >
                {part}
              </mark>
            );
          }
          return <React.Fragment key={pi}>{part}</React.Fragment>;
        })}
      </span>
    );
  });
}

/**
 * Renders any MCQ cleanly across all 8 modern NEP / Competitive formats:
 * DIRECT_MCQ, MULTI_STATEMENT, ASSERTION_REASON, MATCH_COLUMN,
 * CHRONOLOGICAL, DATA_SUFFICIENCY, CASE_STUDY, NEGATIVE_NOT.
 * Uses pure React elements (no raw HTML injection) and zero-pill metadata.
 */
export const CompetencyQuestionBody: React.FC<CompetencyQuestionBodyProps> = ({
  question,
  questionType,
  statements,
  assertion,
  reason,
  matchColumns,
  passage,
  options,
  subtopic,
  lang = "hi",
  compact = false,
  dark = false,
}) => {
  const detected = detectQuestionType({
    question,
    questionType,
    statements,
    matchColumns,
    passage,
    options,
  });

  const resolvedPassage = passage || detected.caseStudy?.passage;
  const resolvedAR =
    assertion && reason
      ? { assertion, reason, cleanedQuestion: question }
      : detected.assertionReason;
  const resolvedMC = matchColumns?.rows?.length
    ? matchColumns
    : detected.matchColumns;

  let displayStem = String(question || "");
  if (resolvedPassage && detected.caseStudy?.cleanedQuestion) {
    displayStem = detected.caseStudy.cleanedQuestion;
  } else if (resolvedAR?.cleanedQuestion && !(assertion && reason)) {
    displayStem = resolvedAR.cleanedQuestion;
  }

  // Strip raw match-table lines from the prompt text if rendered cleanly as a structured table below
  if (resolvedMC?.rows && resolvedMC.rows.length >= 2) {
    displayStem = displayStem
      .split("\n")
      .filter((ln) => {
        const t = ln.trim();
        if (/^(?:सूची[- ]?[I1]|List[- ]?[I1])\s*[:|\-]/.test(t)) return false;
        if (/^[a-dA-D1-4][\.\)]\s+.+\|\s*[1-4a-dA-D][\.\)]/.test(t)) return false;
        return true;
      })
      .join("\n")
      .trim();
  }

  // Filter statements so A/R lines aren't duplicated if we render them in the A/R grid
  const cleanStatements = (statements || []).filter((s) => {
    if (resolvedAR && /^(?:अभिकथन|Assertion|कारण|Reason)\s*\([AR]\)/i.test(s.trim())) {
      return false;
    }
    return Boolean(s && s.trim());
  });

  const formatLabel =
    lang === "en" ? detected.config.titleEn : detected.config.badgeLabel;

  const showFormatHeader =
    detected.type !== "DIRECT_MCQ" || Boolean(subtopic);

  return (
    <div className={compact ? "space-y-2.5" : "space-y-3"}>
      {showFormatHeader && (
        <div
          className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold tracking-wide ${
            dark ? "text-slate-400" : "text-slate-500"
          }`}
        >
          {detected.type !== "DIRECT_MCQ" && (
            <span
              className={
                detected.type === "NEGATIVE_NOT"
                  ? dark
                    ? "text-rose-300 font-bold"
                    : "text-rose-700 font-bold"
                  : dark
                    ? "text-indigo-300 font-bold"
                    : "text-indigo-700 font-bold"
              }
            >
              {formatLabel}
            </span>
          )}
          {detected.type !== "DIRECT_MCQ" && subtopic && (
            <span aria-hidden="true">·</span>
          )}
          {subtopic && (
            <span className={dark ? "text-slate-300" : "text-slate-600"}>
              {subtopic}
            </span>
          )}
        </div>
      )}

      {/* 1. Reading Comprehension / Case Study Passage */}
      {resolvedPassage && (
        <div
          className={`rounded-xl border p-3.5 text-sm leading-relaxed ${
            dark
              ? "border-slate-700 bg-slate-800/70 text-slate-200"
              : "border-slate-200 bg-slate-50 text-slate-800"
          }`}
        >
          <p
            className={`mb-1.5 text-[11px] font-bold uppercase tracking-wider ${
              dark ? "text-indigo-300" : "text-indigo-700"
            }`}
          >
            {lang === "en" ? "Reading Passage" : "गद्यांश / केस स्टडी"}
          </p>
          <p className="whitespace-pre-line">{resolvedPassage}</p>
        </div>
      )}

      {/* 2. Question Stem (with Negative Trap highlight if applicable) */}
      {displayStem && (
        <div
          className={`font-bold leading-snug ${
            compact ? "text-sm sm:text-[15px]" : "text-base sm:text-lg"
          } ${dark ? "text-white" : "text-slate-900"}`}
        >
          {renderHighlightedStem(displayStem, detected.isNegative, dark)}
        </div>
      )}

      {/* 3. Assertion & Reason Block */}
      {resolvedAR && (
        <div
          className={`rounded-xl border divide-y text-sm ${
            dark
              ? "border-slate-700 bg-slate-800/60 divide-slate-700 text-slate-100"
              : "border-slate-200 bg-slate-50/80 divide-slate-200 text-slate-800"
          }`}
        >
          <div className="p-3">
            <span
              className={`font-bold mr-1.5 ${
                dark ? "text-indigo-300" : "text-indigo-700"
              }`}
            >
              {lang === "en" ? "Assertion (A):" : "अभिकथन (A):"}
            </span>
            <span>{resolvedAR.assertion}</span>
          </div>
          <div className="p-3">
            <span
              className={`font-bold mr-1.5 ${
                dark ? "text-amber-300" : "text-amber-700"
              }`}
            >
              {lang === "en" ? "Reason (R):" : "कारण (R):"}
            </span>
            <span>{resolvedAR.reason}</span>
          </div>
        </div>
      )}

      {/* 4. Multi-Statement / Data Sufficiency / Numbered Statements */}
      {cleanStatements.length > 0 && (
        <div
          className={`rounded-xl border p-3 space-y-2 text-sm ${
            dark
              ? "border-slate-700 bg-slate-800/60 text-slate-200"
              : "border-slate-200 bg-slate-50/90 text-slate-800"
          }`}
        >
          {cleanStatements.map((stmt, idx) => (
            <p key={idx} className="leading-relaxed">
              {stmt}
            </p>
          ))}
        </div>
      )}

      {/* 5. Match the Column Table (List-I vs List-II) */}
      {resolvedMC && resolvedMC.rows && resolvedMC.rows.length > 0 && (
        <div
          className={`overflow-hidden rounded-xl border text-xs sm:text-sm ${
            dark
              ? "border-slate-700 bg-slate-800/50 text-slate-200"
              : "border-slate-200 bg-white text-slate-800"
          }`}
        >
          <table className="w-full border-collapse text-left">
            <thead>
              <tr
                className={
                  dark
                    ? "bg-slate-800 text-slate-300 border-b border-slate-700"
                    : "bg-slate-100 text-slate-700 border-b border-slate-200"
                }
              >
                <th className="px-3 py-2 font-bold w-1/2">
                  {resolvedMC.list1Title || (lang === "en" ? "List-I" : "सूची-I")}
                </th>
                <th className="px-3 py-2 font-bold w-1/2 border-l border-inherit">
                  {resolvedMC.list2Title || (lang === "en" ? "List-II" : "सूची-II")}
                </th>
              </tr>
            </thead>
            <tbody className={dark ? "divide-y divide-slate-700" : "divide-y divide-slate-200"}>
              {resolvedMC.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  <td className="px-3 py-2 align-top">
                    {row.leftKey ? (
                      <span className="font-bold mr-1">{row.leftKey}.</span>
                    ) : null}
                    {row.leftText}
                  </td>
                  <td className="px-3 py-2 align-top border-l border-inherit">
                    {row.rightKey ? (
                      <span className="font-bold mr-1">{row.rightKey}.</span>
                    ) : null}
                    {row.rightText}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
