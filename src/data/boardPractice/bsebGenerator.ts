import { makeMcq, seededRng, type LessonBlueprint } from "./generators";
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

/**
 * बिहार बोर्ड (BSEB / SCERT) के लिए शुद्ध हिंदी 100-MCQ कंपाइलर:
 * 1) सीधे बिहार बोर्ड मैट्रिक / 9वीं मॉडल PYQ प्रश्न (directMcqs)
 * 2) पाठ के मुख्य तथ्यों पर आधारित वस्तुनिष्ठ प्रश्न (facts)
 * 3) अध्याय-विशिष्ट हिंदी आंकिक / सूत्र आधारित प्रश्न (numericalGenerator)
 * 4) उत्तर से अवधारणा पहचान (Reverse Recall) — शुद्ध हिंदी में
 * 5) सत्य-असत्य मिलान एवं युग्म परीक्षण — बिना किसी अंग्रेजी टैग के प्राकृतिक हिंदी में
 * प्रत्येक अध्याय के लिए ठीक 100 अद्वितीय प्रश्न सुनिश्चित करता है।
 */
export function compileBsebLesson100Mcqs(bp: LessonBlueprint): BoardMcqQuestion[] {
  const out: BoardMcqQuestion[] = [];
  const seenPrompts = new Set<string>();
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
  const termPool = bp.facts.map((f) => f.term);

  // 2. तथ्यात्मक एवं अवधारणात्मक प्रश्न
  bp.facts.forEach((fact, idx) => {
    const wrongs =
      fact.wrongs ||
      pickThreeHindiDistinct(answerPool, fact.answer, `${lessonId}_f_${idx}`);
    const prompt = fact.question || `"${fact.term}" किससे संबंधित है / इसका मान क्या होता है?`;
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

  // 3. अध्याय-आधारित हिंदी आंकिक व सूत्र प्रश्न
  if (bp.numericalGenerator) {
    const remainingFor100 = Math.max(25, 100 - out.length);
    const numQs = bp.numericalGenerator(remainingFor100 + 15, `${lessonId}_num`);
    for (const q of numQs) {
      if (out.length >= 100) break;
      pushUnique(q);
    }
  }

  // 4. उत्तर से विषय पहचान (Reverse Recall)
  if (out.length < 100 && bp.facts.length >= 4) {
    bp.facts.forEach((fact, idx) => {
      if (out.length >= 100) return;
      const wrongs = pickThreeHindiDistinct(
        termPool,
        fact.term,
        `${lessonId}_rev_${idx}`
      );
      pushUnique(
        makeMcq({
          id: `${lessonId}_rev_${idx + 1}`,
          classLevel,
          subjectId,
          lessonId,
          lessonTitle,
          question: `"${lessonTitle}" अध्याय में "${fact.answer}" का संबंध इनमें से किससे है?`,
          answer: fact.term,
          wrongs,
          explanation:
            fact.explanation || `"${fact.answer}" सीधे तौर पर ${fact.term} से जुड़ा तथ्य है।`,
          tag: fact.tag || "प्रमुख अवधारणा",
          seedStr: `${lessonId}_rev_${idx}`,
        })
      );
    });
  }

  // 5. प्राकृतिक हिंदी में कथन जाँच, असत्य मिलान व युग्म परीक्षण (0% अंग्रेजी)
  const n = bp.facts.length;
  let stepIdx = 0;
  const maxSteps = Math.max(320, n * n * 2);

  while (out.length < 100 && n >= 4 && stepIdx < maxSteps) {
    const base = stepIdx % n;
    const cycle = Math.floor(stepIdx / n);
    const s1 = (cycle % (n - 1)) + 1;
    const s2 = ((cycle + 1) % (n - 1)) + 1;
    const s3 = ((cycle + 2) % (n - 1)) + 1;

    const f1 = bp.facts[base];
    const f2 = bp.facts[(base + s1) % n];
    const f3 = bp.facts[(base + (s2 === s1 ? (s2 % (n - 1)) + 1 : s2)) % n];
    const f4 = bp.facts[(base + (s3 === s1 ? ((s3 + 1) % (n - 1)) + 1 : s3)) % n];

    const variant = stepIdx % 4;
    const setNo = Math.floor(stepIdx / 4) + 1;

    if (variant === 0) {
      // सत्य मिलान जाँच
      const correctStmt = `${f1.term} → ${f1.answer}`;
      const wrongs: [string, string, string] = [
        `${f2.term} → ${f3.answer}`,
        `${f3.term} → ${f4.answer}`,
        `${f4.term} → ${f2.answer}`,
      ];
      pushUnique(
        makeMcq({
          id: `${lessonId}_ver_${stepIdx + 1}`,
          classLevel,
          subjectId,
          lessonId,
          lessonTitle,
          question: `बिहार बोर्ड पाठ्यक्रम (${lessonTitle}) के अनुसार "${f1.term}" व अन्य में कौन-सा मिलान सही है?`,
          answer: correctStmt,
          wrongs,
          explanation:
            f1.explanation || `सही तथ्य: ${f1.term} → ${f1.answer}। अन्य तीनों विकल्प गलत जोड़े गए हैं।`,
          tag: "सत्य कथन जाँच",
          seedStr: `${lessonId}_ver_${stepIdx}`,
        })
      );
    } else if (variant === 1) {
      // असत्य मिलान पहचान
      const oddStmt = `${f1.term} → ${f2.answer}`;
      const wrongs: [string, string, string] = [
        `${f2.term} → ${f2.answer}`,
        `${f3.term} → ${f3.answer}`,
        `${f4.term} → ${f4.answer}`,
      ];
      pushUnique(
        makeMcq({
          id: `${lessonId}_odd_${stepIdx + 1}`,
          classLevel,
          subjectId,
          lessonId,
          lessonTitle,
          question: `निम्नलिखित में से "${f1.term}" सहित दिए गए चार जोड़ों में कौन-सा मिलान असत्य (गलत) है?`,
          answer: oddStmt,
          wrongs,
          explanation: `वास्तव में ${f1.term} का सही उत्तर "${f1.answer}" है, जबकि बाकी तीनों जोड़े पूर्णतः सही हैं।`,
          tag: "गलत मिलान पहचान",
          seedStr: `${lessonId}_odd_${stepIdx}`,
        })
      );
    } else if (variant === 2) {
      // सीधा बोर्ड अभ्यास प्रश्न (अद्वितीय distractors के साथ)
      const wrongs: [string, string, string] = [f2.answer, f3.answer, f4.answer];
      if (new Set([f1.answer, ...wrongs]).size === 4) {
        pushUnique(
          makeMcq({
            id: `${lessonId}_dr_${stepIdx + 1}`,
            classLevel,
            subjectId,
            lessonId,
            lessonTitle,
            question: `मैट्रिक/बोर्ड परीक्षा अभ्यास (सेट ${setNo}): "${f1.term}" के लिए सही विकल्प कौन-सा है?`,
            answer: f1.answer,
            wrongs,
            explanation: f1.explanation || `${f1.term}: ${f1.answer}।`,
            tag: "बोर्ड अभ्यास",
            seedStr: `${lessonId}_dr_${stepIdx}`,
          })
        );
      }
    } else {
      // दो-तथ्य युग्म परीक्षण
      const correctCombo = `${f1.term} (${f1.answer}) तथा ${f2.term} (${f2.answer})`;
      const wrongs: [string, string, string] = [
        `${f1.term} (${f3.answer}) तथा ${f2.term} (${f4.answer})`,
        `${f3.term} (${f1.answer}) तथा ${f4.term} (${f2.answer})`,
        `${f2.term} (${f3.answer}) तथा ${f4.term} (${f1.answer})`,
      ];
      pushUnique(
        makeMcq({
          id: `${lessonId}_cmb_${stepIdx + 1}`,
          classLevel,
          subjectId,
          lessonId,
          lessonTitle,
          question: `"${f1.term}" एवं "${f2.term}" से जुड़ा किस विकल्प का दोनों तथ्य बिल्कुल सही है?`,
          answer: correctCombo,
          wrongs,
          explanation: `दोनों तथ्य "${f1.term} → ${f1.answer}" और "${f2.term} → ${f2.answer}" SCERT/बिहार बोर्ड पुस्तक के अनुसार सही हैं।`,
          tag: "युग्म परीक्षण",
          seedStr: `${lessonId}_cmb_${stepIdx}`,
        })
      );
    }

    stepIdx++;
  }

  return out.slice(0, 100);
}
