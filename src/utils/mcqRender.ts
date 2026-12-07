/**
 * mcqRender.ts
 * Shared utilities for rendering MCQ questions with:
 *  - Inline markdown  (**bold**, *italic*, `code`)
 *  - Math/formula rendering (via renderMathInHtml)
 *  - Auto-extraction of numbered statements from question text
 *    when q.statements[] is not populated in the database
 */

import { MCQItem } from '../types';
import { renderMathInHtml } from './mathUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Inline Markdown → HTML
// Protects math expressions from being mangled.
// Handles: ***bold+italic***, **bold**, *italic*, `code`
// ─────────────────────────────────────────────────────────────────────────────
export const inlineMd = (s: string): string => {
  if (!s) return '';
  const saved: string[] = [];
  // Protect math blocks first
  let r = s.replace(
    /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$/g,
    m => { saved.push(m); return `\x00M${saved.length - 1}\x00`; }
  );
  r = r
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<![*])\*(?![*\s])([^*\n]+?)(?<!\s)\*(?![*])/g, '<em>$1</em>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // Restore math
  return r.replace(/\x00M(\d+)\x00/g, (_, i) => saved[+i]);
};

// ─────────────────────────────────────────────────────────────────────────────
// Statement detection helpers (strict guards against math, times & abbreviations)
// ─────────────────────────────────────────────────────────────────────────────

const EXPLICIT_STMT_KW_RE = /^(?:Statement|कथन|Assertion|Reason|अभिकथन|कारण)\s*(?:\(?\s*[0-9IVXivxABab]{1,4}\s*\)?)?\s*[:：.\-)]?\s+\S/i;

/**
 * Strict start-of-line statement detector.
 * Matches:
 *  - Explicit keywords: "Statement 1: ...", "कथन I: ...", "Assertion (A): ...", "Reason (R): ..."
 *  - Bullets: "• ...", "- ...", "* ..."
 *  - Numbered list items: "1. ...", "(1) ...", "1) ..." (NEVER bare colon like "6:00" or fragments like "5):")
 *  - Valid Roman numerals: "I. ...", "II. ...", "(i) ...", "(ii) ..." (NEVER "(Pi)", "(HDI)")
 *  - Lettered items: "(a) ...", "(b) ..."
 */
const STMT_LINE_RE = /^(?:(?:\*|-|•|▪|◦)\s+\S|(?:Statement|कथन|Assertion|Reason|अभिकथन|कारण)\s*(?:\(?\s*[0-9IVXivxABab]{1,4}\s*\)?)?\s*[:：.\-)]?\s+\S|(?:\([1-9]\)|[1-9][.)])\s+\S|(?:\((?:i|ii|iii|iv|v|vi|I|II|III|IV|V|VI)\)|(?:I|II|III|IV|V|VI|i|ii|iii|iv|v|vi)[.)])\s+\S|\([a-dA-D]\)\s+\S)/;

const stripStmtPrefix = (line: string): string =>
  line
    .replace(/^(?:\*|-|•|▪|◦)\s+/, '')
    .replace(/^(?:Statement|कथन|Assertion|Reason|अभिकथन|कारण)\s*(?:\(?\s*[0-9IVXivxABab]{1,4}\s*\)?)?\s*[:：.\-)]?\s*/i, '')
    .replace(/^(?:\([1-9]\)|[1-9][.)]|\((?:i|ii|iii|iv|v|vi|I|II|III|IV|V|VI)\)|(?:I|II|III|IV|V|VI|i|ii|iii|iv|v|vi)[.)]|\([a-dA-D]\))\s+/, '')
    .trim();

/**
 * Safely splits single-line horizontal statements ONLY when clear multi-statement
 * markers appear at whitespace boundaries (never mid-word, mid-number, inside math
 * expressions like "(7 + √6)(7 - √6)", HCF(20, 25), "(Pi)", "(HDI)", or clock times "6:00").
 */
export const normalizeHorizontalStatements = (rawText: string): string => {
  if (!rawText || rawText.includes('\n')) return rawText;

  // 1. Explicit statement / assertion-reason keywords (e.g. "Statement 1: ... Statement 2: ...")
  const hasExplicitKw = /(?:^|\s)(?:Statement|कथन|Assertion|Reason|अभिकथन|कारण)\s*(?:\(?\s*[0-9IVXivxABab]{1,4}\s*\)?)?\s*[:：.\-)]/i.test(rawText);
  if (hasExplicitKw) {
    return rawText
      .replace(/(?<=\s)(?=(?:Statement|कथन|Assertion|Reason|अभिकथन|कारण)\s*(?:\(?\s*[0-9IVXivxABab]{1,4}\s*\)?)?\s*[:：.\-)]?\s+\S)/gi, '\n')
      .replace(/(?<=\s)(?=(?:उपर्युक्त|उपरोक्त|निम्नलिखित\s+में\s+से|कूट\b|which\s+of\s+the\s+above))/gi, '\n');
  }

  // 2. Numbered inline statements: MUST have both 1 and 2 preceded by whitespace & followed by text
  const hasNum1 = /(?:^|\s)(?:\(1\)|1[.)])\s+[A-Za-z\u0900-\u097F]/.test(rawText);
  const hasNum2 = /\s(?:\(2\)|2[.)])\s+[A-Za-z\u0900-\u097F]/.test(rawText);
  if (hasNum1 && hasNum2) {
    return rawText
      .replace(/(?<=\s)(?=(?:\([1-9]\)|[1-9][.)])\s+[A-Za-z\u0900-\u097F])/g, '\n')
      .replace(/(?<=\s)(?=(?:उपर्युक्त|उपरोक्त|निम्नलिखित\s+में\s+से|कूट\b|which\s+of\s+the\s+above))/gi, '\n');
  }

  // 3. Roman inline statements: MUST have both I/i and II/ii preceded by whitespace & followed by text
  const hasRom1 = /(?:^|\s)(?:\((?:i|I)\)|(?:i|I)[.)])\s+[A-Za-z\u0900-\u097F]/.test(rawText);
  const hasRom2 = /\s(?:\((?:ii|II)\)|(?:ii|II)[.)])\s+[A-Za-z\u0900-\u097F]/.test(rawText);
  if (hasRom1 && hasRom2) {
    return rawText
      .replace(/(?<=\s)(?=(?:\((?:i|ii|iii|iv|v|I|II|III|IV|V)\)|(?:I|II|III|IV|V|i|ii|iii|iv|v)[.)])\s+[A-Za-z\u0900-\u097F])/g, '\n')
      .replace(/(?<=\s)(?=(?:उपर्युक्त|उपरोक्त|निम्नलिखित\s+में\s+से|कूट\b|which\s+of\s+the\s+above))/gi, '\n');
  }

  return rawText;
};

/**
 * Validates that extracted statements are genuinely statements and not corrupted
 * math/clock/parenthesis fragments (e.g. "5):", "6)(7 - √", "0:").
 */
const areValidStatements = (stmts: string[]): boolean => {
  if (stmts.length === 0) return false;
  const hasExplicit = stmts.some((s) => EXPLICIT_STMT_KW_RE.test(s));
  const hasBullets = stmts.every((s) => /^(?:\*|-|•|▪|◦)\s+/.test(s));

  // Without explicit keywords ("Statement"/"कथन"/"Assertion"), require at least 2 statements
  if (!hasExplicit && !hasBullets && stmts.length < 2) return false;

  // Reject if any statement is a tiny punctuation/fragment leftover (< 3 alphanumeric/Hindi chars after marker)
  for (const s of stmts) {
    const body = stripStmtPrefix(s);
    const meaningfulChars = body.replace(/[^A-Za-z0-9\u0900-\u097F]/g, '');
    if (meaningfulChars.length < 2) return false;
  }
  return true;
};

// ─────────────────────────────────────────────────────────────────────────────
// Parsed MCQ result
// ─────────────────────────────────────────────────────────────────────────────
export interface ParsedMcq {
  /** Rendered HTML for the question stem (before statements) */
  questionHtml: string;
  /** Rendered HTML strings for each statement */
  statements: string[];
  /** Rendered HTML for closing line after statements ("Which of above…") */
  suffixHtml: string;
}

/**
 * Helper to get explicit statements array from an MCQItem whether stored
 * as statements (array or multiline string) or statement (singular string/array).
 */
export const getRawStatementsArray = (q: any): string[] | null => {
  if (!q) return null;
  const rawStmts = q.statements ?? q.statement ?? q.statementsList;
  let list: string[] | null = null;
  if (Array.isArray(rawStmts) && rawStmts.length > 0) {
    list = rawStmts.map((s: any) => String(s || '').trim()).filter(Boolean);
  } else if (typeof rawStmts === 'string' && rawStmts.trim()) {
    const lines = rawStmts.replace(/<br\s*\/?>/gi, '\n').split('\n').map((l: string) => l.trim()).filter(Boolean);
    if (lines.length > 0) list = lines;
  }
  if (!list || list.length === 0) return null;

  // Guard against legacy pre-corrupted fragments stored in DB (e.g. ["5):"], ["6: 0", "0:"])
  const looksCorrupted = list.some((s) => /^\d+[):]\s*$/.test(s) || /^[0-9]:\s*0?$/.test(s) || /^\d+\)\(/.test(s));
  if (looksCorrupted) return null;

  return list;
};

/**
 * Q&A/Flashcard display rule:
 * options are useful only for "निम्नलिखित/following" questions and
 * statement-based questions. Normal MCQs keep their options hidden in
 * these study/reveal modes.
 */
export const shouldShowMcqOptions = (q: MCQItem): boolean => {
  const parsed = parseMcqQuestion(q);
  const rawQuestion = (q.question || '').replace(/<[^>]+>/g, ' ');
  return parsed.statements.length > 0 || /निम्नलिखित|following/i.test(rawQuestion);
};

const renderLine = (text: string) => renderMathInHtml(inlineMd(text));

/**
 * Parse an MCQItem into display-ready HTML parts.
 *
 * Priority:
 *  1. If `q.statements` (or `q.statement`) is populated → use it (apply markdown + math)
 *  2. Otherwise scan `q.question` line-by-line and auto-extract numbered statement items
 */
// Only references to content that has already been shown signal a closing line.
// "निम्नलिखित..." introduces the statements and must stay BEFORE them.
const SUFFIX_TRIGGER_RE = /(?:which\s+of\s+the\s+(?:above|following)|which\s+of\s+the\s+above|above\s+(?:statements?|are)|(?:उपर्युक्त|उपरोक्त)(?:\s+कथनों?)?|कूट\b|कूट\s+का|सही\s+विकल्प|select\s+the\s+correct|choose\s+the\s+correct)/i;

// "निम्नलिखित..." / "following statements" = intro line → must stay BEFORE statements.
const INTRO_TRIGGER_RE = /निम्नलिखित|following\s+(?:statement|कथन)/i;

/**
 * If a single line contains BOTH an intro trigger ("निम्नलिखित") AND a suffix
 * trigger ("उपरोक्त / which of the above"), split it so the intro part goes
 * before the statement block and the suffix part goes after.
 * Returns null when no split is needed.
 */
const splitIntroAndSuffix = (line: string): { intro: string; suffix: string } | null => {
  if (!INTRO_TRIGGER_RE.test(line)) return null;
  const m = SUFFIX_TRIGGER_RE.exec(line);
  if (!m || m.index === 0) return null;
  return { intro: line.slice(0, m.index).trim(), suffix: line.slice(m.index).trim() };
};

export const parseMcqQuestion = (q: MCQItem): ParsedMcq => {
  const explicitStmts = getRawStatementsArray(q);
  // ── Case 1: statements already in data ──────────────────────────────────
  if (explicitStmts && explicitStmts.length > 0) {
    const rawQ  = (q.question || '').replace(/<br\s*\/?>/gi, '\n');
    const qLines = rawQ.split('\n').map(l => l.trim()).filter(Boolean);

    const introLines: string[] = [];
    const suffLines:  string[] = [];
    let inSuffix = false;

    for (const line of qLines) {
      if (!inSuffix) {
        // Check if this single line contains both "निम्नलिखित" (intro) and "उपरोक्त" (suffix)
        const split = splitIntroAndSuffix(line);
        if (split) {
          // Split: intro part → before statements, suffix part → after statements
          if (split.intro) introLines.push(split.intro);
          if (split.suffix) suffLines.push(split.suffix);
          inSuffix = true;
        } else if (SUFFIX_TRIGGER_RE.test(line)) {
          inSuffix = true;
          suffLines.push(line);
        } else {
          introLines.push(line);
        }
      } else {
        suffLines.push(line);
      }
    }

    return {
      questionHtml: introLines.length ? renderLine(introLines.join('<br/>')) : '',
      statements:   explicitStmts.map(renderLine),
      suffixHtml:   suffLines.length  ? renderLine(suffLines.join('<br/>'))  : '',
    };
  }

  // ── Case 2: auto-extract from question text ──────────────────────────────
  // Normalise: convert <br/> HTML breaks to \n
  const originalRaw = (q.question || '').replace(/<br\s*\/?>/gi, '\n');
  const rawText = normalizeHorizontalStatements(originalRaw);

  const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);

  const preLines:    string[] = [];
  const stmtLines:   string[] = [];
  const suffixLines: string[] = [];

  // Walk lines in 3 phases: pre-statement → statement block → suffix
  let phase: 'pre' | 'stmts' | 'suffix' = 'pre';

  for (const line of lines) {
    if (phase === 'pre') {
      if (STMT_LINE_RE.test(line)) {
        phase = 'stmts';
        stmtLines.push(line);
      } else {
        preLines.push(line);
      }
    } else if (phase === 'stmts') {
      if (STMT_LINE_RE.test(line)) {
        // Next numbered statement item
        stmtLines.push(line);
      } else if (SUFFIX_TRIGGER_RE.test(line) || /^(?:कूट\b|कूट\s+का|सही\s+विकल्प|select|choose|find|\?)/i.test(line)) {
        // Reached suffix trigger line
        phase = 'suffix';
        suffixLines.push(line);
      } else {
        // Line continuation of the previous statement (multi-line statement)
        if (stmtLines.length > 0) {
          stmtLines[stmtLines.length - 1] += ' ' + line;
        } else {
          preLines.push(line);
        }
      }
    } else {
      suffixLines.push(line);
    }
  }

  // If nothing valid was extracted as statements, treat whole original text as question
  if (!areValidStatements(stmtLines)) {
    return {
      questionHtml: renderLine(originalRaw.replace(/\n/g, '<br/>')),
      statements:   [],
      suffixHtml:   '',
    };
  }

  const joinRender = (ls: string[]) => renderLine(ls.join('<br/>'));

  return {
    questionHtml: joinRender(preLines),
    statements:   stmtLines.map(renderLine),
    suffixHtml:   joinRender(suffixLines),
  };
};
