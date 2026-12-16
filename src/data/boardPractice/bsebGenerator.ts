import {
  getNumericalTemplateKey,
  makeMcq,
  seededRng,
  type LessonBlueprint,
} from "./generators";
import type { BoardMcqQuestion } from "./types";

function pickThreeHindiDistinct(
  pool: string[],
  exclude: string,
  seedStr: string
): [string, string, string] {
  const unique = Array.from(new Set(pool.filter((x) => x && x !== exclude)));
  const rng = seededRng(seedStr);
  const copy = [...unique];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return [
    copy[0] || "इनमें से कोई नहीं",
    copy[1] || "उपर्युक्त दोनों",
    copy[2] || "निर्धारित नहीं किया जा सकता",
  ];
}

function formatHindiFactPrompt(term: string, answer = ""): string {
  const clean = term.trim();
  if (!clean) return "";
  if (/[?:।]$/.test(clean)) return clean;
  if (
    /(है|हैं|था|थी|थे|हुआ|हुई|हुए|करता|करती|करते|जाता|जाती|जाते|कहलाता|कहलाती|कहलाते|में|पर|से|को|का|की|के)$/.test(
      clean
    )
  ) {
    return `${clean}:`;
  }
  if (/(जाता है|जाती है|जाते हैं|होता है|होती है|होते हैं|करता है|करती है|रहता है|रहती है|बढ़ता|घटता|मुड़ता|बनता|करते हैं)$/.test(answer.trim())) {
    return `${clean}:`;
  }
  return `${clean} क्या है?`;
}

/**
 * बिहार बोर्ड (BSEB / SCERT) के लिए शुद्ध हिंदी अद्वितीय MCQ कंपाइलर:
 * 1) सीधे बिहार बोर्ड परीक्षा पैटर्न प्रश्न (directMcqs)
 * 2) पाठ के मुख्य तथ्यों पर आधारित वस्तुनिष्ठ प्रश्न (facts — प्रत्येक अवधारणा एक बार)
 * 3) अध्याय-विशिष्ट हिंदी आंकिक / सूत्र आधारित प्रश्न (प्रत्येक सूत्र-पैटर्न से अधिकतम 1 प्रश्न)
 * कोई भी दोहराया हुआ या नकली पैडिंग प्रश्न नहीं जोड़ा जाता।
 */
export function compileBsebLesson100Mcqs(bp: LessonBlueprint): BoardMcqQuestion[] {
  const out: BoardMcqQuestion[] = [];
  const seenPrompts = new Set<string>();
  const seenNumericalTemplates = new Set<string>();
  const { classLevel, subjectId, lessonId, lessonTitle } = bp;

  const pushUnique = (q: BoardMcqQuestion) => {
    const key = q.question.trim().toLowerCase();
    if (!key || seenPrompts.has(key)) return;
    seenPrompts.add(key);
    out.push(q);
  };

  // 1. सीधे बिहार बोर्ड परीक्षा पैटर्न प्रश्न
  (bp.directMcqs || []).forEach((item, idx) => {
    pushUnique(
      makeMcq({
        id: `${lessonId}_d_${idx + 1}`,
        classLevel,
        subjectId,
        lessonId,
        lessonTitle,
        question: item.question,
        answer: item.answer,
        wrongs: item.wrongs,
        explanation: item.explanation,
        tag: item.tag || lessonTitle,
        seedStr: `${lessonId}_d_${idx}`,
      })
    );
  });

  const answerPool = bp.facts.map((f) => f.answer);

  // 2. तथ्यात्मक एवं अवधारणात्मक प्रश्न (प्रत्येक तथ्य केवल एक बार)
  bp.facts.forEach((fact, idx) => {
    const wrongs =
      fact.wrongs ||
      pickThreeHindiDistinct(answerPool, fact.answer, `${lessonId}_f_${idx}`);
    const prompt = fact.question || formatHindiFactPrompt(fact.term, fact.answer);
    pushUnique(
      makeMcq({
        id: `${lessonId}_f_${idx + 1}`,
        classLevel,
        subjectId,
        lessonId,
        lessonTitle,
        question: prompt,
        answer: fact.answer,
        wrongs,
        explanation:
          fact.explanation || `${fact.term} — सही उत्तर: ${fact.answer} (${lessonTitle})।`,
        tag: fact.tag || lessonTitle,
        seedStr: `${lessonId}_f_${idx}`,
      })
    );
  });

  // 3. अध्याय-आधारित हिंदी आंकिक व सूत्र प्रश्न — प्रत्येक सूत्र-पैटर्न से अधिकतम 1 प्रश्न
  if (bp.numericalGenerator) {
    const numQs = bp.numericalGenerator(48, `${lessonId}_num`);
    for (const q of numQs) {
      const tmplKey = getNumericalTemplateKey(q.question);
      if (!tmplKey || seenNumericalTemplates.has(tmplKey)) continue;
      seenNumericalTemplates.add(tmplKey);
      pushUnique(q);
    }
  }

  return out;
}
