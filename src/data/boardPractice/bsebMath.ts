import { compileBsebLesson100Mcqs } from "./bsebGenerator";
import { makeMcq, makeNumericMcq } from "./generators";
import type { BoardClassLevel, BoardMcqQuestion } from "./types";

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function buildBsebMathematicsBank(): BoardMcqQuestion[] {
  const lessons = [
    // ── BSEB CLASS 10 MATHEMATICS (10 Chapters × 100 = 1,000 MCQs) ─────────
    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_1",
      lessonTitle: "वास्तविक संख्याएँ",
      directMcqs: [
        {
          question: "π (पाई) कैसी संख्या है?",
          answer: "अपरिमेय संख्या (जबकि 22/7 परिमेय है)",
          wrongs: ["परिमेय संख्या", "पूर्णांक संख्या", "प्राकृत संख्या"],
          explanation: "π का दशमलव प्रसार अनवसानी अनावर्ती होता है अतः π अपरिमेय है, परंतु 22/7 p/q रूप में होने से परिमेय है।",
        },
        {
          question: "दो लगातार (क्रमानुगत) सम या प्राकृत संख्याओं का म.स. (HCF) क्रमशः क्या होता है?",
          answer: "दो लगातार प्राकृत संख्याओं का 1; दो लगातार सम का 2",
          wrongs: ["दोनों का 0", "दोनों का 4", "अनिश्चित"],
          explanation: "किन्हीं दो लगातार संख्याओं (जैसे 8 व 9) का HCF = 1 और लगातार सम संख्याओं (जैसे 8 व 10) का HCF = 2 होता है।",
        },
        {
          question: "सबसे छोटी अभाज्य संख्या और सबसे छोटी भाज्य संख्या का म.स. व ल.स. गुणनफल क्या है?",
          answer: "8 (सबसे छोटी अभाज्य 2 तथा सबसे छोटी भाज्य 4 ⇒ 2 × 4 = 8)",
          wrongs: ["4", "6", "12"],
          explanation: "सबसे छोटी अभाज्य = 2 और सबसे छोटी भाज्य = 4; इनका HCF=2, LCM=4 ⇒ गुणनफल = 8।",
        },
        {
          question: "संख्या 0.3̄ (0.3333...) को p/q के सरलतम रूप में लिखने पर मान क्या होगा?",
          answer: "1/3",
          wrongs: ["3/10", "3/99", "1/9"],
          explanation: "x = 0.333... ⇒ 10x − x = 3 ⇒ 9x = 3 ⇒ x = 1/3।",
        },
        {
          question: "किसी धनात्मक पूर्णांक a तथा b के लिए (a, b) का म.स. × (a, b) का ल.स. बराबर होता है:",
          answer: "a × b के",
          wrongs: ["a / b के", "a + b के", "b / a के"],
          explanation: "दो संख्याओं का गुणनफल सदैव उनके HCF और LCM के गुणनफल के बराबर होता है।",
        },
      ],
      facts: [
        { term: "यूक्लिड विभाजन प्रमेयिका (दो धनात्मक पूर्णांक a, b के लिए)", answer: "a = bq + r, जहाँ 0 ≤ r < b" },
        { term: "परिमेय संख्या p/q का दशमलव प्रसार सांत होने की शर्त", answer: "हर q के अभाज्य गुणनखंड केवल 2ⁿ × 5ᵐ रूप के हों" },
        { term: "एक परिमेय और एक अपरिमेय संख्या का योग या गुणनफल", answer: "सदैव अपरिमेय संख्या (शून्येतर गुणनफल)" },
        { term: "दो सह-अभाज्य (Co-prime) संख्याओं का म.स. (HCF)", answer: "1" },
        { term: "एकमात्र सम अभाज्य संख्या", answer: "2" },
        { term: "सबसे छोटी विषम भाज्य संख्या", answer: "9" },
        { term: "अभाज्य संख्या के गुणनखंडों की संख्या", answer: "ठीक 2 (1 और स्वयं वह संख्या)" },
        { term: "किसी पूर्णांक m के लिए प्रत्येक सम पूर्णांक व विषम पूर्णांक का रूप", answer: "सम: 2m; विषम: 2m + 1" },
        { term: "√2, √3, √5, √7 कैसी संख्याएँ हैं?", answer: "अपरिमेय संख्याएँ" },
        { term: "संख्या 6ⁿ (n ∈ N) का अंतिम अंक कभी क्या नहीं हो सकता?", answer: "0 (शून्य — क्योंकि इसके गुणनखंड में 5 नहीं है)" },
        { term: "दो परिमेय संख्याओं के बीच कितनी परिमेय संख्याएँ होती हैं?", answer: "अनंत (असंख्य)" },
        { term: "√12 का सरलतम परिमेयकारी गुणक", answer: "√3 (क्योंकि √12 = 2√3)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 20 && qs.length < count; i++) {
          const base = 3 + (i % 7);
          const a = base * (2 + (i % 4));
          const b = base * (3 + (i % 5));
          const h = gcd(a, b);
          const l = (a * b) / h;
          if (i % 2 === 0) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_hcf_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "bseb_c10_math_1",
                lessonTitle: "वास्तविक संख्याएँ",
                question: `संख्याओं ${a} और ${b} का म.स. (HCF) ज्ञात करें:`,
                correctValue: h,
                offsets: [1, 2, -1, 4],
                explanation: `अभाज्य गुणनखंडन से HCF(${a}, ${b}) = ${h}।`,
                tag: "म.स. (HCF)",
                seedStr: `${seedPrefix}_hcf_${i}`,
              })
            );
          } else {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_lcm_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "bseb_c10_math_1",
                lessonTitle: "वास्तविक संख्याएँ",
                question: `यदि HCF(${a}, ${b}) = ${h} हो, तो LCM(${a}, ${b}) का मान क्या होगा?`,
                correctValue: l,
                offsets: [base, -base, 2 * base, h],
                explanation: `LCM = (${a} × ${b}) / ${h} = ${l}।`,
                tag: "ल.स. (LCM)",
                seedStr: `${seedPrefix}_lcm_${i}`,
              })
            );
          }
        }
        [16, 24, 32, 48, 64, 72, 80, 96, 128, 144, 160, 192].forEach((num, idx) => {
          if (qs.length >= count) return;
          let temp = num;
          let pow2 = 0;
          while (temp % 2 === 0) {
            pow2++;
            temp /= 2;
          }
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_pow2_${idx}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_1",
              lessonTitle: "वास्तविक संख्याएँ",
              question: `${num} के अभाज्य गुणनखंड में 2 का अधिकतम घातांक कितना है?`,
              correctValue: pow2,
              offsets: [1, -1, 2, 3],
              explanation: `${num} = 2^${pow2}${temp > 1 ? ` × ${temp}` : ""}, अतः 2 का घात ${pow2} है।`,
              tag: "घातांक",
              seedStr: `${seedPrefix}_pow2_${idx}`,
            })
          );
        });
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_2",
      lessonTitle: "बहुपद",
      directMcqs: [
        {
          question: "एक घात वाला बहुपद (रैखिक बहुपद) तथा द्विघात बहुपद का आलेख क्रमशः कैसा होता है?",
          answer: "सरल रेखा (रैखिक) तथा परवलय (द्विघात)",
          wrongs: ["वृत्त तथा दीर्घवृत्त", "केवल बिंदु", "त्रिभुज तथा वर्ग"],
          explanation: "रैखिक बहुपद ax+b का आलेख सरल रेखा और द्विघात बहुपद ax²+bx+c का आलेख परवलय (Parabola) होता है।",
        },
        {
          question: "द्विघात बहुपद x² − 3 के शून्यक क्या होंगे?",
          answer: "+√3 और −√3",
          wrongs: ["3 और 3", "−3 और −3", "9 और −9"],
          explanation: "x² − 3 = 0 ⇒ x² = 3 ⇒ x = ±√3।",
        },
        {
          question: "निम्नलिखित में से कौन बहुपद नहीं है?",
          answer: "x + 1/x (या √x + 2)",
          wrongs: ["x² − 3x + 5", "√2 x + 1", "x³ − 8"],
          explanation: "बहुपद में चर की घात सदैव पूर्ण संख्या (0, 1, 2...) होती है; x⁻¹ या x^(1/2) बहुपद नहीं होते।",
        },
        {
          question: "किसी बहुपद p(x) का आलेख x-अक्ष को जितने बिंदुओं पर काटता है, वह क्या दर्शाता है?",
          answer: "p(x) के वास्तविक शून्यकों की संख्या",
          wrongs: ["बहुपद के पदों की संख्या", "अचर पद का मान", "y-अक्ष का मान"],
          explanation: "x-अक्ष पर y = p(x) = 0 होता है, अतः प्रतिच्छेद बिंदुओं की संख्या शून्यकों की संख्या होती है।",
        },
      ],
      facts: [
        { term: "द्विघात बहुपद ax² + bx + c के शून्यकों का योगफल (α + β)", answer: "−b / a" },
        { term: "द्विघात बहुपद ax² + bx + c के शून्यकों का गुणनफल (αβ)", answer: "c / a" },
        { term: "शून्यक α, β दिए होने पर द्विघात बहुपद का सूत्र", answer: "k [x² − (α + β)x + αβ]" },
        { term: "रैखिक, द्विघात व त्रिघात बहुपदों के अधिकतम शून्यक", answer: "क्रमशः 1, 2 और 3" },
        { term: "शून्य बहुपद की घात", answer: "अपरिभाषित (Not defined)" },
        { term: "शून्येतर अचर बहुपद (जैसे 5) की घात", answer: "0" },
        { term: "त्रिघात बहुपद ax³+bx²+cx+d में α+β+γ तथा αβγ", answer: "क्रमशः −b/a तथा −d/a" },
        { term: "1/α + 1/β का मान (शून्यकों के पदों में)", answer: "(α + β) / αβ = −b / c" },
        { term: "α² + β² का सूत्र", answer: "(α + β)² − 2αβ" },
        { term: "रैखिक बहुपद ax + b (a ≠ 0) का एकमात्र शून्यक", answer: "−b / a" },
        { term: "विभाजन एल्गोरिदम", answer: "p(x) = g(x) × q(x) + r(x)" },
        { term: "यदि x − a बहुपद p(x) का एक गुणनखंड हो तो p(a) का मान", answer: "0 (शून्य)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 20 && qs.length < count; i++) {
          const a = 1 + (i % 3);
          const sum = 2 + (i % 7);
          const prod = 3 + (i % 8);
          const b = -a * sum;
          const c = a * prod;
          if (i % 2 === 0) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_sum_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "bseb_c10_math_2",
                lessonTitle: "बहुपद",
                question: `द्विघात बहुपद ${a === 1 ? "" : a}x² ${b >= 0 ? `+ ${b}` : `− ${Math.abs(b)}`}x + ${c} के शून्यकों का योगफल (α + β) क्या होगा?`,
                correctValue: sum,
                offsets: [-sum, prod, 2, -1],
                allowNegative: true,
                explanation: `α + β = −b / a = −(${b}) / ${a} = ${sum}।`,
                tag: "शून्यकों का योग",
                seedStr: `${seedPrefix}_sum_${i}`,
              })
            );
          } else {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_prod_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "bseb_c10_math_2",
                lessonTitle: "बहुपद",
                question: `द्विघात बहुपद ${a === 1 ? "" : a}x² ${b >= 0 ? `+ ${b}` : `− ${Math.abs(b)}`}x + ${c} के शून्यकों का गुणनफल (αβ) क्या होगा?`,
                correctValue: prod,
                offsets: [-prod, sum, 3, -2],
                allowNegative: true,
                explanation: `αβ = c / a = ${c} / ${a} = ${prod}।`,
                tag: "शून्यकों का गुणनफल",
                seedStr: `${seedPrefix}_prod_${i}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_3",
      lessonTitle: "रैखिक एवं द्विघात समीकरण",
      directMcqs: [
        {
          question: "यदि रैखिक समीकरण युग्म a₁x + b₁y + c₁ = 0 व a₂x + b₂y + c₂ = 0 के अनगिनत (अपरिमित) हल हों, तो शर्त होगी:",
          answer: "a₁/a₂ = b₁/b₂ = c₁/c₂ (संपाती रेखाएँ)",
          wrongs: ["a₁/a₂ ≠ b₁/b₂", "a₁/a₂ = b₁/b₂ ≠ c₁/c₂", "a₁a₂ + b₁b₂ = 0"],
          explanation: "दोनों रेखाएँ संपाती (एक के ऊपर एक) होने पर अनंत हल होते हैं।",
        },
        {
          question: "दो चर वाले एक रैखिक समीकरण युग्म का आलेख जब समांतर रेखाएँ हों, तो हलों की संख्या कितनी होगी?",
          answer: "कोई हल नहीं (असंगत युग्म; a₁/a₂ = b₁/b₂ ≠ c₁/c₂)",
          wrongs: ["एक अद्वितीय हल", "अनगिनत हल", "दो हल"],
          explanation: "समांतर रेखाएँ कहीं प्रतिच्छेद नहीं करतीं, अतः युग्म का कोई हल नहीं होता।",
        },
        {
          question: "द्विघात समीकरण ax² + bx + c = 0 (a ≠ 0) के दोनों मूल वास्तविक एवं समान कब होंगे?",
          answer: "जब विविक्तकर D = b² − 4ac = 0 हो",
          wrongs: ["जब D > 0 हो", "जब D < 0 हो", "जब c = 0 हो"],
          explanation: "D > 0 पर वास्तविक व असमान, D = 0 पर वास्तविक व समान (−b/2a) और D < 0 पर कोई वास्तविक मूल नहीं होता।",
        },
        {
          question: "श्रीधराचार्य सूत्र (द्विघाती सूत्र) से ax² + bx + c = 0 के मूल x बराबर है:",
          answer: "(−b ± √(b² − 4ac)) / 2a",
          wrongs: ["(b ± √(b² − 4ac)) / 2a", "(−b ± √(b² + 4ac)) / 2a", "−b / 2a"],
          explanation: "द्विघात समीकरण हल करने का मानक श्रीधराचार्य सूत्र (−b ± √D)/2a है।",
        },
      ],
      facts: [
        { term: "अविरोधी (संगत, एक अद्वितीय हल) समीकरण युग्म की शर्त", answer: "a₁/a₂ ≠ b₁/b₂ (प्रतिच्छेदी रेखाएँ)" },
        { term: "विरोधी (असंगत, कोई हल नहीं) समीकरण युग्म की शर्त", answer: "a₁/a₂ = b₁/b₂ ≠ c₁/c₂ (समांतर रेखाएँ)" },
        { term: "आश्रित (अपरिमित रूप से अनेक हल) युग्म", answer: "a₁/a₂ = b₁/b₂ = c₁/c₂" },
        { term: "द्विघात समीकरण का विवेचक / विविक्तकर (Discriminant)", answer: "D = b² − 4ac" },
        { term: "यदि D < 0 हो, तो द्विघात समीकरण के मूल कैसे होंगे?", answer: "काल्पनिक (कोई वास्तविक मूल नहीं)" },
        { term: "यदि D > 0 हो, तो मूलों की प्रकृति", answer: "दो भिन्न वास्तविक मूल" },
        { term: "मूल वास्तविक और समान होने पर प्रत्येक मूल का मान", answer: "−b / (2a)" },
        { term: "समीकरण x² = 25 के मूल", answer: "+5 तथा −5" },
        { term: "दो चर वाले एक रैखिक समीकरण ax + by + c = 0 के कितने हल होते हैं?", answer: "अनगिनत हल" },
        { term: "वज्र-गुणन, विलोपन और प्रतिस्थापन विधियाँ", answer: "दो चर वाले रैखिक समीकरण युग्म हल करने की बीजगणितीय विधियाँ" },
        { term: "यदि x + y = 14 तथा x − y = 4 हो तो x का मान", answer: "9 (तथा y = 5)" },
        { term: "द्विघात समीकरण का मानक रूप", answer: "ax² + bx + c = 0, जहाँ a ≠ 0" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 20 && qs.length < count; i++) {
          const a = 1 + (i % 4);
          const b = 3 + (i % 7);
          const c = 1 + (i % 5);
          const D = b * b - 4 * a * c;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_disc_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_3",
              lessonTitle: "रैखिक एवं द्विघात समीकरण",
              question: `द्विघात समीकरण ${a}x² + ${b}x + ${c} = 0 का विविक्तकर (विवेचक D) क्या होगा?`,
              correctValue: D,
              offsets: [4, -4, 8, -8],
              allowNegative: true,
              explanation: `D = b² − 4ac = (${b})² − 4(${a})(${c}) = ${b * b} − ${4 * a * c} = ${D}।`,
              tag: "विविक्तकर",
              seedStr: `${seedPrefix}_disc_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_4",
      lessonTitle: "समांतर श्रेढ़ी (A.P.)",
      directMcqs: [
        {
          question: "किसी A.P. (समांतर श्रेढ़ी) का nवाँ पद (tₙ या aₙ) ज्ञात करने का सूत्र क्या है?",
          answer: "aₙ = a + (n − 1)d",
          wrongs: ["aₙ = a + nd", "aₙ = a − (n − 1)d", "aₙ = 2a + (n − 1)d"],
          explanation: "जहाँ a प्रथम पद, d सार्व अंतर और n पदों की संख्या है।",
        },
        {
          question: "समांतर श्रेढ़ी 10, 7, 4, ... का सार्व अंतर (d) क्या है?",
          answer: "−3 (दूसरा पद − पहला पद = 7 − 10 = −3)",
          wrongs: ["+3", "10", "4"],
          explanation: "सार्व अंतर d = a₂ − a₁ = 7 − 10 = −3 होता है; यह धनात्मक, ऋणात्मक या शून्य हो सकता है।",
        },
        {
          question: "यदि किसी समांतर श्रेढ़ी के तीन क्रमागत पद a, b, c हों (समांतर माध्य), तो b बराबर होगा:",
          answer: "(a + c) / 2",
          wrongs: ["a + c", "√(ac)", "(a − c) / 2"],
          explanation: "b − a = c − b ⇒ 2b = a + c ⇒ b = (a + c)/2।",
        },
        {
          question: "प्रथम n प्राकृत संख्याओं (1 + 2 + 3 + ... + n) का योगफल कितना होता है?",
          answer: "n(n + 1) / 2",
          wrongs: ["n²", "n(n − 1) / 2", "2n + 1"],
          explanation: "यह A.P. (a=1, d=1) का योगफल सूत्र n(n+1)/2 है।",
        },
      ],
      facts: [
        { term: "A.P. के प्रथम n पदों के योग (Sₙ) का मानक सूत्र", answer: "Sₙ = (n/2)[2a + (n − 1)d]" },
        { term: "प्रथम पद a और अंतिम पद l (या aₙ) ज्ञात होने पर Sₙ", answer: "Sₙ = (n/2)(a + l)" },
        { term: "यदि A.P. का nवाँ पद 3n + 5 हो तो सार्व अंतर d", answer: "3 (n का गुणांक ही सार्व अंतर होता है)" },
        { term: "सार्व अंतर (Common Difference, d) का सूत्र", answer: "d = a₂ − a₁ = aₙ − aₙ₋₁" },
        { term: "प्रथम n विषम प्राकृत संख्याओं का योग", answer: "n²" },
        { term: "प्रथम n सम प्राकृत संख्याओं का योग", answer: "n(n + 1)" },
        { term: "समांतर श्रेढ़ी के अंतिम से rवाँ पद (अंतिम पद l से)", answer: "l − (r − 1)d" },
        { term: "क्या एक अचर अनुक्रम (5, 5, 5, 5...) A.P. है?", answer: "हाँ, इसका सार्व अंतर d = 0 है" },
        { term: "यदि Sₙ दिया हो, तो nवाँ पद (aₙ)", answer: "Sₙ − Sₙ₋₁" },
        { term: "3 के प्रथम 5 गुणजों (3, 6, 9, 12, 15) का योग", answer: "45" },
        { term: "दो अंकों की कितनी संख्याएँ 3 से विभाज्य हैं?", answer: "30 संख्याएँ (12 से 99 तक)" },
        { term: "एक A.P. के n पदों का योग हमेशा किस पर निर्भर करता है?", answer: "प्रथम पद, सार्व अंतर और पदों की संख्या पर" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 20 && qs.length < count; i++) {
          const a = 2 + (i % 7);
          const d = 2 + (i % 5);
          const n = 8 + (i % 10);
          const an = a + (n - 1) * d;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_an_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_4",
              lessonTitle: "समांतर श्रेढ़ी (A.P.)",
              question: `समांतर श्रेढ़ी ${a}, ${a + d}, ${a + 2 * d}, ... का ${n}वाँ पद कौन-सा होगा?`,
              correctValue: an,
              offsets: [d, -d, 2 * d, a],
              explanation: `aₙ = a + (n − 1)d = ${a} + (${n - 1})×${d} = ${an}।`,
              tag: "nवाँ पद",
              seedStr: `${seedPrefix}_an_${i}`,
            })
          );
        }
        for (let i = 0; i < 12 && qs.length < count; i++) {
          const n = 5 + i;
          const a = 1 + (i % 4);
          const d = 2 + (i % 3);
          const sn = (n / 2) * (2 * a + (n - 1) * d);
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sn_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_4",
              lessonTitle: "समांतर श्रेढ़ी (A.P.)",
              question: `किसी A.P. का प्रथम पद a = ${a} और सार्व अंतर d = ${d} है। प्रथम ${n} पदों का योग S_${n} कितना होगा?`,
              correctValue: sn,
              offsets: [10, -10, 15, 5],
              explanation: `Sₙ = (n/2)[2a+(n−1)d] = (${n}/2)[${2 * a} + ${(n - 1) * d}] = ${sn}।`,
              tag: "A.P. योग",
              seedStr: `${seedPrefix}_sn_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_5",
      lessonTitle: "त्रिभुज एवं समरूपता",
      directMcqs: [
        {
          question: "दो समरूप त्रिभुजों की संगत भुजाओं का अनुपात 4 : 9 है, तो इन त्रिभुजों के क्षेत्रफलों का अनुपात क्या होगा?",
          answer: "16 : 81 (भुजाओं के वर्ग का अनुपात)",
          wrongs: ["2 : 3", "4 : 9", "81 : 16"],
          explanation: "प्रमेय: दो समरूप त्रिभुजों के क्षेत्रफलों का अनुपात उनकी संगत भुजाओं के अनुपात के वर्ग के बराबर होता है।",
        },
        {
          question: "सभी वृत्त तथा सभी वर्ग एवं सभी समबाहु त्रिभुज आपस में कैसे होते हैं?",
          answer: "सदैव समरूप (Similar)",
          wrongs: ["सदैव सर्वांगसम", "असमान", "न समरूप न सर्वांगसम"],
          explanation: "आकार समान होने से सभी वृत्त, सभी वर्ग और सभी समबाहु त्रिभुज हमेशा समरूप होते हैं (माप समान होने पर सर्वांगसम)।",
        },
        {
          question: "थेल्स प्रमेय (आधारभूत आनुपातिकता प्रमेय) के अनुसार, यदि ΔABC में DE ∥ BC हो तो:",
          answer: "AD / DB = AE / EC",
          wrongs: ["AD × DB = AE × EC", "AB / AD = EC / AE", "DE / BC = 1/3"],
          explanation: "किसी त्रिभुज की एक भुजा के समांतर खींची गई रेखा अन्य दो भुजाओं को समान अनुपात में बाँटती है।",
        },
        {
          question: "एक समबाहु त्रिभुज जिसकी भुजा 'a' हो, उसकी ऊँचाई तथा क्षेत्रफल क्रमशः क्या होते हैं?",
          answer: "ऊँचाई = (√3/2)a; क्षेत्रफल = (√3/4)a²",
          wrongs: ["(√3/4)a व a²/2", "a/2 व √3a²", "2a व 3a²"],
          explanation: "पाइथागोरस प्रमेय से समबाहु त्रिभुज का शीर्षलंब (√3/2)a और क्षेत्रफल (√3/4)a² आता है।",
        },
      ],
      facts: [
        { term: "पाइथागोरस प्रमेय (समकोण त्रिभुज के लिए)", answer: "कर्ण² = लंब² + आधार²" },
        { term: "पाइथागोरस के प्रसिद्ध त्रिक (Triplets)", answer: "(3, 4, 5), (5, 12, 13), (6, 8, 10), (8, 15, 17)" },
        { term: "दो समरूप त्रिभुजों के क्षेत्रफलों का अनुपात 64 : 121 है तो भुजाओं का अनुपात", answer: "8 : 11 (वर्गमूल)" },
        { term: "त्रिभुज की समरूपता की मुख्य कसौटियाँ", answer: "AAA (AA), SSS तथा SAS" },
        { term: "दो समरूप त्रिभुजों के परिमापों का अनुपात", answer: "संगत भुजाओं के अनुपात के बराबर" },
        { term: "यदि ΔABC में AB² = BC² + AC² हो, तो कौन-सा कोण 90° होगा?", answer: "∠C = 90° (सबसे बड़ी भुजा AB के सामने)" },
        { term: "किसी समचतुर्भुज के विकर्णों के वर्गों का योग बराबर होता है", answer: "उसकी चारों भुजाओं के वर्गों के योग के (4a²)" },
        { term: "ΔABC ~ ΔDEF में यदि ∠A = 47° तथा ∠E = 83°, तो ∠C का मान", answer: "50° (180 − 47 − 83)" },
        { term: "दो समरूप त्रिभुजों की माध्यिकाओं का अनुपात 3:5 है, तो क्षेत्रफल अनुपात", answer: "9 : 25" },
        { term: "आधारभूत आनुपातिकता प्रमेय (BPT) का दूसरा नाम", answer: "थेल्स प्रमेय" },
        { term: "समरूप आकृतियों का आकार (Shape) और माप (Size)", answer: "आकार समान होता है, माप समान होना आवश्यक नहीं" },
        { term: "एक सीढ़ी 10 m लंबी दीवार के 8 m ऊँचे झरोखे तक पहुँचती है; आधार दूरी", answer: "6 m (√(10² − 8²))" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const trips = [
          [3, 4, 5], [6, 8, 10], [5, 12, 13], [9, 12, 15], [8, 15, 17], [12, 16, 20], [7, 24, 25], [10, 24, 26],
        ];
        trips.forEach(([a, b, c], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_pyth_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_5",
              lessonTitle: "त्रिभुज एवं समरूपता",
              question: `एक समकोण त्रिभुज की दोनों समकोण बनाने वाली भुजाएँ ${a} cm और ${b} cm हैं। इसके कर्ण की लंबाई क्या होगी?`,
              correctValue: c,
              offsets: [1, -1, 2, a + b],
              suffix: " cm",
              explanation: `कर्ण = √(${a}² + ${b}²) = √(${a * a + b * b}) = ${c} cm।`,
              tag: "पाइथागोरस",
              seedStr: `${seedPrefix}_pyth_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_6",
      lessonTitle: "नियामक (निर्देशांक) ज्यामिति",
      directMcqs: [
        {
          question: "बिंदु (4, −3) किस चतुर्थांश (पाद) में स्थित है?",
          answer: "चतुर्थ चतुर्थांश (+, −)",
          wrongs: ["प्रथम (+, +)", "द्वितीय (−, +)", "तृतीय (−, −)"],
          explanation: "चारों पादों के चिह्न: प्रथम (+,+), द्वितीय (−,+), तृतीय (−,−), चतुर्थ (+,−)।",
        },
        {
          question: "मूल बिंदु (0, 0) के निर्देशांक और बिंदु (x, y) की मूल बिंदु से दूरी क्या होती है?",
          answer: "मूल बिंदु (0, 0); दूरी = √(x² + y²)",
          wrongs: ["x + y", "x² + y²", "√(x² − y²)"],
          explanation: "दूरी सूत्र में (0, 0) रखने पर मूल बिंदु से (x, y) की दूरी √(x² + y²) प्राप्त होती है।",
        },
        {
          question: "कार्तीय तल में स्थित किसी बिंदु (6, 4) में 'भुज' (Abscissa) और 'कोटि' (Ordinate) क्या हैं?",
          answer: "भुज = 6 (x-निर्देशांक) तथा कोटि = 4 (y-निर्देशांक)",
          wrongs: ["भुज = 4, कोटि = 6", "दोनों 10", "भुज = 2"],
          explanation: "x-निर्देशांक को भुज और y-निर्देशांक को कोटि कहते हैं।",
        },
        {
          question: "x-अक्ष पर स्थित किसी बिंदु का निर्देशांक किस रूप का होता है?",
          answer: "(x, 0) — यानी y-निर्देशांक शून्य",
          wrongs: ["(0, y)", "(x, x)", "(0, 0) केवल"],
          explanation: "x-अक्ष का समीकरण y = 0 है, अतः प्रत्येक बिंदु (x, 0) रूप का होता है (y-अक्ष पर (0, y))।",
        },
      ],
      facts: [
        { term: "दो बिंदुओं (x₁, y₁) व (x₂, y₂) के बीच की दूरी का सूत्र", answer: "√((x₂ − x₁)² + (y₂ − y₁)²)" },
        { term: "मध्य-बिंदु (Midpoint) का सूत्र", answer: "((x₁ + x₂)/2 , (y₁ + y₂)/2)" },
        { term: "त्रिभुज के केंद्रक (Centroid) का सूत्र", answer: "((x₁ + x₂ + x₃)/3 , (y₁ + y₂ + y₃)/3)" },
        { term: "विभाजन सूत्र (m₁ : m₂ अनुपात में अंतः विभाजन)", answer: "((m₁x₂ + m₂x₁)/(m₁+m₂) , (m₁y₂ + m₂y₁)/(m₁+m₂))" },
        { term: "तीन बिंदुओं के संरेख (Collinear) होने की शर्त", answer: "तीनों से बने त्रिभुज का क्षेत्रफल = 0" },
        { term: "बिंदु (3, 4) की y-अक्ष से लांबिक दूरी", answer: "3 मात्रक (x-निर्देशांक का मापांक)" },
        { term: "बिंदु (5, 7) की x-अक्ष से लांबिक दूरी", answer: "7 मात्रक (y-निर्देशांक का मापांक)" },
        { term: "प्रथम और तृतीय पाद के चिह्न", answer: "क्रमशः (+, +) और (−, −)" },
        { term: "द्वितीय और चतुर्थ पाद के चिह्न", answer: "क्रमशः (−, +) और (+, −)" },
        { term: "यदि बिंदु (2, 3) और (4, 1) का मध्य-बिंदु पूछा जाए", answer: "(3, 2)" },
        { term: "त्रिभुज का क्षेत्रफल सूत्र (निर्देशांक से)", answer: "½ |x₁(y₂−y₃) + x₂(y₃−y₁) + x₃(y₁−y₂)|" },
        { term: "x-अक्ष और y-अक्ष के कटान बिंदु का नाम", answer: "मूल बिंदु (Origin — (0, 0))" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const pts = [
          [3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15], [12, 16, 20],
        ];
        pts.forEach(([x, y, d], i) => {
          if (qs.length >= count) return;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_org_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_6",
              lessonTitle: "नियामक (निर्देशांक) ज्यामिति",
              question: `बिंदु (${x}, −${y}) की मूल बिंदु (0, 0) से दूरी कितनी होगी?`,
              correctValue: d,
              offsets: [1, -1, 2, x + y],
              suffix: " मात्रक",
              explanation: `दूरी = √(${x}² + (−${y})²) = √(${x * x + y * y}) = ${d} मात्रक।`,
              tag: "मूल बिंदु दूरी",
              seedStr: `${seedPrefix}_org_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_7",
      lessonTitle: "त्रिकोणमिति एवं ऊँचाई-दूरी",
      directMcqs: [
        {
          question: "9 sec²θ − 9 tan²θ किसके बराबर है? (बिहार बोर्ड का सर्वाधिक बार पूछा गया प्रश्न)",
          answer: "9 (क्योंकि sec²θ − tan²θ = 1)",
          wrongs: ["1", "8", "0"],
          explanation: "9(sec²θ − tan²θ) = 9 × 1 = 9।",
        },
        {
          question: "यदि tan θ = √3 हो, तो θ का मान क्या होगा?",
          answer: "60°",
          wrongs: ["30°", "45°", "90°"],
          explanation: "tan 60° = √3, tan 45° = 1 तथा tan 30° = 1/√3 होता है।",
        },
        {
          question: "sin(90° − θ) तथा cos(90° − θ) किसके बराबर होते हैं?",
          answer: "क्रमशः cos θ तथा sin θ",
          wrongs: ["tan θ व cot θ", "sec θ व cosec θ", "1 व 0"],
          explanation: "पूरक कोणों के सूत्र: sin(90°−θ)=cosθ, tan(90°−θ)=cotθ, sec(90°−θ)=cosecθ।",
        },
        {
          question: "(sec A + tan A)(1 − sin A) किसके बराबर होता है?",
          answer: "cos A",
          wrongs: ["sec A", "sin A", "cosec A"],
          explanation: "(1/cosA + sinA/cosA)(1 − sinA) = (1 − sin²A)/cosA = cos²A/cosA = cos A।",
        },
        {
          question: "1 + tan²θ बराबर होता है:",
          answer: "sec²θ के",
          wrongs: ["cosec²θ", "sin²θ", "cot²θ"],
          explanation: "तीन मूल सर्वसमिकाएँ: sin²θ+cos²θ=1, 1+tan²θ=sec²θ, 1+cot²θ=cosec²θ।",
        },
        {
          question: "(1 + tan²A) / (1 + cot²A) किसके बराबर होता है?",
          answer: "tan²A",
          wrongs: ["sec²A", "−1", "cot²A"],
          explanation: "sec²A / cosec²A = sin²A / cos²A = tan²A।",
        },
      ],
      facts: [
        { term: "sin²θ + cos²θ का मान", answer: "1" },
        { term: "cosec²θ − cot²θ का मान", answer: "1" },
        { term: "sin 30° तथा cos 60° दोनों का मान", answer: "1/2" },
        { term: "sin 45° तथा cos 45° दोनों का मान", answer: "1/√2" },
        { term: "tan 45° तथा cot 45° दोनों का मान", answer: "1" },
        { term: "sin 90° तथा cos 0° का मान", answer: "1" },
        { term: "sin 0° तथा cos 90° का मान", answer: "0" },
        { term: "यदि sin A = cos A (0° ≤ A ≤ 90°), तो ∠A का मान", answer: "45°" },
        { term: "उन्नयन कोण व अवनमन कोण में संबंध", answer: "क्षैतिज रेखाओं के समांतर होने से दोनों सदैव बराबर होते हैं" },
        { term: "जब किसी मीनार की ऊँचाई और उसकी छाया की लंबाई समान हो, तो सूर्य का उन्नयन कोण", answer: "45° (tan 45° = 1)" },
        { term: "sin θ · cosec θ तथा cos θ · sec θ तथा tan θ · cot θ का मान", answer: "1 (प्रत्येक व्युत्क्रम गुणनफल = 1)" },
        { term: "sin 18° / cos 72° का मान", answer: "1" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let k = 2; k <= 12 && qs.length < count; k++) {
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sec_${k}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_7",
              lessonTitle: "त्रिकोणमिति एवं ऊँचाई-दूरी",
              question: `${k} sec²A − ${k} tan²A का मान क्या होगा?`,
              correctValue: k,
              offsets: [1, 0, -1, k + 1],
              explanation: `${k}(sec²A − tan²A) = ${k} × 1 = ${k}।`,
              tag: "त्रिकोणमिति सर्वसमिका",
              seedStr: `${seedPrefix}_sec_${k}`,
            })
          );
          if (qs.length < count) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_sin_${k}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "bseb_c10_math_7",
                lessonTitle: "त्रिकोणमिति एवं ऊँचाई-दूरी",
                question: `${k} sin²θ + ${k} cos²θ का मान कितना होगा?`,
                correctValue: k,
                offsets: [1, 0, 2, -1],
                explanation: `${k}(sin²θ + cos²θ) = ${k} × 1 = ${k}।`,
                tag: "सर्वसमिका",
                seedStr: `${seedPrefix}_sin_${k}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_8",
      lessonTitle: "वृत्त एवं वृत्त से संबंधित क्षेत्रफल",
      directMcqs: [
        {
          question: "किसी बाह्य बिंदु से एक वृत्त पर कितनी स्पर्श रेखाएँ खींची जा सकती हैं?",
          answer: "दो स्पर्श रेखाएँ (दोनों की लंबाइयाँ बराबर होती हैं)",
          wrongs: ["एक", "तीन", "अनंत"],
          explanation: "बाह्य बिंदु से वृत्त पर केवल 2 बराबर लंबाई की स्पर्श रेखाएँ खींची जा सकती हैं (वृत्त के एक बिंदु पर केवल 1)।",
        },
        {
          question: "वृत्त के स्पर्श बिंदु से जाने वाली त्रिज्या और स्पर्श रेखा के बीच कितने डिग्री का कोण बनता है?",
          answer: "90° (समकोण)",
          wrongs: ["45°", "60°", "180°"],
          explanation: "वृत्त के किसी बिंदु पर स्पर्श रेखा स्पर्श बिंदु से जाने वाली त्रिज्या पर लंब होती है।",
        },
        {
          question: "वृत्त के एक बिंदु पर कितनी स्पर्श रेखाएँ हो सकती हैं और पूरे वृत्त पर कुल कितनी?",
          answer: "एक बिंदु पर 1; पूरे वृत्त पर अपरिमित रूप से अनेक",
          wrongs: ["दोनों 2", "केवल 4", "शून्य"],
          explanation: "वृत्त की परिधि पर अनंत बिंदु होते हैं, अतः अनंत स्पर्श रेखाएँ संभव हैं किंतु किसी एक बिंदु पर केवल एक।",
        },
        {
          question: "यदि दो वृत्तों की त्रिज्याओं का अनुपात 2 : 3 है, तो उनके क्षेत्रफलों का अनुपात होगा:",
          answer: "4 : 9 (परिधियों का अनुपात: 2 : 3)",
          wrongs: ["2 : 3", "8 : 27", "√2 : √3"],
          explanation: "क्षेत्रफल πr² के कारण त्रिज्या के वर्ग के अनुपात में व परिधि 2πr के कारण सीधे त्रिज्या अनुपात में होती है।",
        },
      ],
      facts: [
        { term: "वृत्त की सबसे बड़ी जीवा (Chord)", answer: "वृत्त का व्यास (2r)" },
        { term: "अर्धवृत्त का परिमाप (त्रिज्या r होने पर)", answer: "πr + 2r = (π + 2)r" },
        { term: "अर्धवृत्त का कोण कितना होता है?", answer: "90° (समकोण)" },
        { term: "कोण θ वाले त्रिज्यखंड (Sector) का क्षेत्रफल", answer: "(θ / 360°) × πr²" },
        { term: "कोण θ वाले त्रिज्यखंड के संगत चाप की लंबाई", answer: "(θ / 360°) × 2πr" },
        { term: "घड़ी की मिनट की सुई द्वारा 1 मिनट में रचित कोण", answer: "6° (60 मिनट में 360°)" },
        { term: "वृत्त को दो बिंदुओं पर प्रतिच्छेद करने वाली रेखा", answer: "छेदक रेखा (Secant)" },
        { term: "किसी वृत्त पर दो समांतर स्पर्श रेखाओं के बीच की दूरी", answer: "व्यास (2r) के बराबर" },
        { term: "व्यास d वाले वृत्त की परिधि व क्षेत्रफल", answer: "परिधि = πd; क्षेत्रफल = πd² / 4" },
        { term: "बाह्य स्पर्श करने वाले दो वृत्तों की उभयनिष्ठ स्पर्श रेखाएँ", answer: "3 स्पर्श रेखाएँ (अंतःस्पर्श: 1, अलग-अलग: 4)" },
        { term: "यदि वृत्त का परिमाप और क्षेत्रफल संख्यात्मक रूप से बराबर हों तो त्रिज्या", answer: "2 मात्रक (2πr = πr² ⇒ r = 2)" },
        { term: "वृत्तखंड (Segment) का क्षेत्रफल", answer: "त्रिज्यखंड का क्षेत्रफल − संगत त्रिभुज का क्षेत्रफल" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        [7, 14, 21, 28, 35].forEach((r, i) => {
          if (qs.length >= count) return;
          const circ = 2 * 22 * (r / 7);
          const area = 22 * (r / 7) * r;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cir_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_8",
              lessonTitle: "वृत्त एवं वृत्त से संबंधित क्षेत्रफल",
              question: `${r} cm त्रिज्या वाले वृत्त की परिधि क्या होगी? (π = 22/7 लें)`,
              correctValue: circ,
              offsets: [11, -11, 22, 44],
              suffix: " cm",
              explanation: `परिधि = 2πr = 2 × (22/7) × ${r} = ${circ} cm।`,
              tag: "वृत्त परिधि",
              seedStr: `${seedPrefix}_cir_${i}`,
            })
          );
          if (qs.length < count) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_ar_${i}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "bseb_c10_math_8",
                lessonTitle: "वृत्त एवं वृत्त से संबंधित क्षेत्रफल",
                question: `${r} cm त्रिज्या वाले वृत्त का क्षेत्रफल कितना होगा? (π = 22/7 लें)`,
                correctValue: area,
                offsets: [22, -22, 44, 77],
                suffix: " cm²",
                explanation: `क्षेत्रफल = πr² = (22/7) × ${r} × ${r} = ${area} cm²।`,
                tag: "वृत्त क्षेत्रफल",
                seedStr: `${seedPrefix}_ar_${i}`,
              })
            );
          }
        });
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_9",
      lessonTitle: "पृष्ठीय क्षेत्रफल एवं आयतन",
      directMcqs: [
        {
          question: "बेलन (Cylinder) तथा शंकु (Cone) की त्रिज्या व ऊँचाई समान होने पर उनके आयतनों का अनुपात क्या होगा?",
          answer: "3 : 1 (शंकु का आयतन बेलन का 1/3 होता है)",
          wrongs: ["1 : 3", "2 : 1", "1 : 2"],
          explanation: "बेलन का आयतन πr²h और शंकु का आयतन ⅓πr²h होता है, अतः अनुपात 3:1 होगा।",
        },
        {
          question: "अर्धगोले (Hemisphere) का संपूर्ण पृष्ठीय क्षेत्रफल क्या होता है?",
          answer: "3πr² (वक्र पृष्ठीय क्षेत्रफल: 2πr²)",
          wrongs: ["2πr²", "4πr²", "⅔πr³"],
          explanation: "अर्धगोले में नीचे का वृत्ताकार आधार (πr²) जुड़ने से कुल क्षेत्रफल 2πr² + πr² = 3πr² होता है।",
        },
        {
          question: "शंकु के छिन्नक (Frustum) का आयतन सूत्र क्या है?",
          answer: "⅓ πh (r₁² + r₂² + r₁r₂)",
          wrongs: ["⅓ πr²h", "πh(r₁ + r₂)", "⅔ πh(r₁² + r₂²)"],
          explanation: "बाल्टी जैसी आकृति शंकु के छिन्नक का आयतन ⅓πh(r₁²+r₂²+r₁r₂) होता है।",
        },
        {
          question: "एक घन (Cube) के कुल पृष्ठीय क्षेत्रफल और विकर्ण का सूत्र क्रमशः क्या है?",
          answer: "6a² तथा a√3",
          wrongs: ["4a² तथा a√2", "a³ तथा 6a", "6a² तथा a√2"],
          explanation: "भुजा 'a' वाले घन का आयतन a³, कुल क्षेत्रफल 6a², पार्श्व 4a² और विकर्ण √3·a होता है।",
        },
      ],
      facts: [
        { term: "गोले (Sphere) का आयतन व पृष्ठीय क्षेत्रफल", answer: "आयतन = (4/3)πr³; पृष्ठीय क्षेत्रफल = 4πr²" },
        { term: "अर्धगोले का आयतन", answer: "(2/3)πr³" },
        { term: "लंबवृत्तीय बेलन का वक्र एवं संपूर्ण पृष्ठीय क्षेत्रफल", answer: "वक्र = 2πrh; संपूर्ण = 2πr(r + h)" },
        { term: "लंबवृत्तीय शंकु का वक्र व संपूर्ण पृष्ठीय क्षेत्रफल", answer: "वक्र = πrl; संपूर्ण = πr(l + r)" },
        { term: "शंकु की तिर्यक ऊँचाई (l) का सूत्र", answer: "l = √(r² + h²)" },
        { term: "घनाभ (Cuboid) का आयतन व विकर्ण", answer: "आयतन = lbh; विकर्ण = √(l² + b² + h²)" },
        { term: "खोखले बेलन में प्रयुक्त पदार्थ का आयतन", answer: "π(R² − r²)h" },
        { term: "जब एक ठोस को पिघलाकर दूसरे आकार में ढाला जाता है तो क्या नहीं बदलता?", answer: "उसका कुल आयतन (Volume)" },
        { term: "दो गोलों के आयतनों का अनुपात 8 : 27 है तो त्रिज्याओं का अनुपात", answer: "2 : 3 (घनमूल)" },
        { term: "दो बेलनों की त्रिज्या 2:3 व ऊँचाई 5:3 होने पर आयतनों का अनुपात", answer: "20 : 27" },
        { term: "घनाभ के कमरे की चारों दीवारों का क्षेत्रफल", answer: "2(l + b) × h" },
        { term: "यदि गोले की त्रिज्या दुगुनी कर दी जाए, तो आयतन कितने गुना बढ़ेगा?", answer: "8 गुना (2³ = 8)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let a = 2; a <= 11 && qs.length < count; a++) {
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cubv_${a}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_9",
              lessonTitle: "पृष्ठीय क्षेत्रफल एवं आयतन",
              question: `${a} cm भुजा वाले घन का आयतन क्या होगा?`,
              correctValue: a * a * a,
              offsets: [6 * a * a, 4, -4, 10],
              suffix: " cm³",
              explanation: `घन का आयतन = a³ = ${a}³ = ${a * a * a} cm³।`,
              tag: "घन आयतन",
              seedStr: `${seedPrefix}_cubv_${a}`,
            })
          );
          if (qs.length < count) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_cubtsa_${a}`,
                classLevel: 10,
                subjectId: "mathematics",
                lessonId: "bseb_c10_math_9",
                lessonTitle: "पृष्ठीय क्षेत्रफल एवं आयतन",
                question: `${a} cm किनारे वाले घन का कुल पृष्ठीय क्षेत्रफल कितना होगा?`,
                correctValue: 6 * a * a,
                offsets: [4 * a * a, 6, -6, 12],
                suffix: " cm²",
                explanation: `कुल पृष्ठीय क्षेत्रफल = 6a² = 6 × ${a * a} = ${6 * a * a} cm²।`,
                tag: "घन क्षेत्रफल",
                seedStr: `${seedPrefix}_cubtsa_${a}`,
              })
            );
          }
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 10,
      subjectId: "mathematics",
      lessonId: "bseb_c10_math_10",
      lessonTitle: "सांख्यिकी एवं प्रायिकता",
      directMcqs: [
        {
          question: "माध्य, माध्यिका और बहुलक के बीच का मूल संबंध (बिहार बोर्ड PYQ) क्या है?",
          answer: "बहुलक = 3 माध्यिका − 2 माध्य",
          wrongs: ["माध्य = 3 बहुलक − 2 माध्यिका", "बहुलक = 2 माध्यिका − 3 माध्य", "माध्यिका = 3 बहुलक − 2 माध्य"],
          explanation: "सांख्यिकी का अनुभवजन्य संबंध: बहुलक (Mode) = 3 माध्यिका − 2 माध्य।",
        },
        {
          question: "किसी निश्चित (अवश्य होने वाली) घटना तथा असंभव घटना की प्रायिकता क्रमशः होती है:",
          answer: "निश्चित = 1; असंभव = 0",
          wrongs: ["निश्चित = 0; असंभव = 1", "दोनों 0.5", "निश्चित = 100"],
          explanation: "किसी भी घटना E की प्रायिकता सदैव 0 ≤ P(E) ≤ 1 के बीच होती है।",
        },
        {
          question: "निम्नलिखित में से कौन किसी घटना की प्रायिकता नहीं हो सकती?",
          answer: "−1.5 (या 15/10 यानी 1 से अधिक या ऋणात्मक मान)",
          wrongs: ["2/3", "15% (0.15)", "0.7"],
          explanation: "प्रायिकता कभी ऋणात्मक (Negative) या 1 से अधिक (100% से ज्यादा) नहीं हो सकती।",
        },
        {
          question: "एक पासे को फेंकने पर एक अभाज्य संख्या (2, 3, 5) आने की प्रायिकता क्या होगी?",
          answer: "3/6 = 1/2",
          wrongs: ["1/6", "2/3", "1/3"],
          explanation: "कुल परिणाम = {1,2,3,4,5,6} (6); अभाज्य = {2,3,5} (3); P = 3/6 = 1/2।",
        },
        {
          question: "52 ताश के पत्तों की अच्छी तरह फेंटी गई गड्डी में से एक 'लाल रंग का बादशाह' या 'इक्का' आने की प्रायिकता:",
          answer: "लाल बादशाह = 2/52 = 1/26 (कोई भी इक्का = 4/52 = 1/13)",
          wrongs: ["1/52", "1/4", "1/12"],
          explanation: "52 पत्तों में 4 इक्के (1/13) और 2 लाल बादशाह (पान व ईंट → 2/52 = 1/26) होते हैं।",
        },
      ],
      facts: [
        { term: "वर्ग-अंतराल (a − b) का वर्ग चिह्न (Class Mark)", answer: "(ऊपरी वर्ग सीमा + निचली वर्ग सीमा) / 2" },
        { term: "आँकड़ों का परिसर (Range)", answer: "अधिकतम मान − न्यूनतम मान" },
        { term: "P(E) + P(E नहीं) का मान", answer: "1" },
        { term: "संचयी बारंबारता वक्र को क्या कहते हैं?", answer: "तोरण (Ogive)" },
        { term: "प्रथम पाँच पूर्ण संख्याओं (0, 1, 2, 3, 4) का माध्य", answer: "2" },
        { term: "प्रथम पाँच प्राकृत संख्याओं (1, 2, 3, 4, 5) का माध्य", answer: "3" },
        { term: "दो सिक्के एक साथ उछालने पर कुल संभव परिणाम", answer: "4 (HH, HT, TH, TT)" },
        { term: "दो सिक्कों की उछाल में कम से कम एक चित (Head) आने की प्रायिकता", answer: "3/4" },
        { term: "दो पासे एक साथ फेंकने पर कुल परिणामों की संख्या", answer: "36" },
        { term: "आँकड़ों 7, 3, 5, 8, 6, 10, 9, 12 की माध्यिका", answer: "7.5" },
        { term: "सबसे अधिक बारंबारता वाला प्रेक्षण", answer: "बहुलक (Mode)" },
        { term: "माध्यिका ज्ञात करने के लिए आँकड़ों को किस क्रम में सजाना अनिवार्य है?", answer: "आरोही या अवरोही क्रम में" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 12 && qs.length < count; i++) {
          const low = i * 10;
          const high = low + 10;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cm_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_10",
              lessonTitle: "सांख्यिकी एवं प्रायिकता",
              question: `वर्ग अंतराल ${low}–${high} का वर्ग चिह्न (Class Mark) कितना होगा?`,
              correctValue: (low + high) / 2,
              offsets: [5, -5, 10, 2],
              explanation: `वर्ग चिह्न = (${low} + ${high}) / 2 = ${(low + high) / 2}।`,
              tag: "वर्ग चिह्न",
              seedStr: `${seedPrefix}_cm_${i}`,
            })
          );
        }
        [0.05, 0.12, 0.25, 0.35, 0.42, 0.65, 0.78, 0.91].forEach((p, i) => {
          if (qs.length >= count) return;
          const notP = Number((1 - p).toFixed(2));
          qs.push(
            makeMcq({
              id: `${seedPrefix}_comp_${i}`,
              classLevel: 10,
              subjectId: "mathematics",
              lessonId: "bseb_c10_math_10",
              lessonTitle: "सांख्यिकी एवं प्रायिकता",
              question: `यदि किसी घटना की प्रायिकता P(E) = ${p} हो, तो 'E नहीं' की प्रायिकता P(Ē) क्या होगी?`,
              answer: `${notP}`,
              wrongs: [`${p}`, `${Number((notP + 0.1).toFixed(2))}`, "1.25"],
              explanation: `P(Ē) = 1 − P(E) = 1 − ${p} = ${notP}।`,
              tag: "पूरक प्रायिकता",
              seedStr: `${seedPrefix}_comp_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    // ── BSEB CLASS 9 MATHEMATICS (8 Chapters × 100 = 800 MCQs) ──────────────
    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_1",
      lessonTitle: "संख्या पद्धति",
      directMcqs: [
        {
          question: "प्रत्येक प्राकृत संख्या एक पूर्ण संख्या होती है, लेकिन क्या प्रत्येक पूर्ण संख्या प्राकृत होती है?",
          answer: "नहीं (0 पूर्ण संख्या है, प्राकृत नहीं)",
          wrongs: ["हाँ", "दोनों समान हैं", "केवल ऋणात्मक संख्याएँ"],
          explanation: "प्राकृत संख्याएँ {1,2,3...} और पूर्ण संख्याएँ {0,1,2,3...} हैं।",
        },
        {
          question: "36/100 तथा 1/11 का दशमलव प्रसार क्रमशः कैसा है?",
          answer: "सांत (0.36) तथा अनवसानी आवर्ती (0.0909...)",
          wrongs: ["दोनों सांत", "दोनों अपरिमेय", "असांत अनावर्ती"],
          explanation: "36/100 = 0.36 (सांत) जबकि 1/11 = 0.09̄ (असांत आवर्ती परिमेय) है।",
        },
        {
          question: "निम्नलिखित में कौन-सी संख्या परिमेय है?",
          answer: "√225 (= 15)",
          wrongs: ["√23", "π", "0.1010010001..."],
          explanation: "225 एक पूर्ण वर्ग (15²) है अतः √225 = 15 परिमेय संख्या है।",
        },
        {
          question: "(√5 + √2)(√5 − √2) को सरल करने पर मान क्या होगा?",
          answer: "3",
          wrongs: ["7", "√3", "2√5"],
          explanation: "(a+b)(a−b) = a² − b² ⇒ (√5)² − (√2)² = 5 − 2 = 3।",
        },
      ],
      facts: [
        { term: "a⁰ का मान (शून्येतर वास्तविक संख्या a ≠ 0 के लिए)", answer: "1" },
        { term: "घातांक नियम: aᵐ · aⁿ तथा (aᵐ)ⁿ", answer: "aᵐ⁺ⁿ तथा aᵐⁿ" },
        { term: "aᵐ / aⁿ का मान", answer: "aᵐ⁻ⁿ" },
        { term: "1 / √7 का हर का परिमेयकरण करने पर", answer: "√7 / 7" },
        { term: "1 / (√7 − √6) का हर का परिमेयकरण करने पर", answer: "√7 + √6" },
        { term: "सबसे छोटी पूर्ण संख्या", answer: "0" },
        { term: "परिमेय व अपरिमेय संख्याओं का संग्रह मिलकर क्या कहलाता है?", answer: "वास्तविक संख्याएँ (R)" },
        { term: "संख्या रेखा पर प्रत्येक बिंदु किसे निरूपित करता है?", answer: "एक अद्वितीय वास्तविक संख्या को" },
        { term: "3^(1/5) × 3^(4/5) का मान", answer: "3" },
        { term: "64^(1/2) का मान", answer: "8" },
        { term: "32^(1/5) का मान", answer: "2" },
        { term: "125^(−1/3) का मान", answer: "1/5" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let n = 2; n <= 16 && qs.length < count; n++) {
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sq_${n}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_1",
              lessonTitle: "संख्या पद्धति",
              question: `(√${n} + 1)(√${n} − 1) का मान क्या होगा?`,
              correctValue: n - 1,
              offsets: [1, 2, -1 || 3, n],
              explanation: `(√${n})² − 1² = ${n} − 1 = ${n - 1}।`,
              tag: "करणी सरलीकरण",
              seedStr: `${seedPrefix}_sq_${n}`,
            })
          );
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_2",
      lessonTitle: "बहुपद",
      directMcqs: [
        {
          question: "एकपद (Monomial) व त्रिपद (Trinomial) बहुपद की पहचान किस आधार पर होती है?",
          answer: "पदों की संख्या के आधार पर (क्रमशः 1 व 3 पद)",
          wrongs: ["घात के आधार पर", "गुणांकों के चिह्न पर", "शून्यकों पर"],
          explanation: "1 पद: एकपदी, 2 पद: द्विपदी, 3 पद: त्रिपदी। जबकि घात 1 रैखिक, 2 द्विघात, 3 त्रिघात।",
        },
        {
          question: "सर्वसमिका x³ + y³ + z³ − 3xyz बराबर है (यदि x + y + z = 0 हो):",
          answer: "0 के (अतः x³ + y³ + z³ = 3xyz)",
          wrongs: ["3(x+y+z)", "xyz", "−3xyz"],
          explanation: "जब x+y+z = 0, तो x³+y³+z³ = 3xyz होता है (बिना वास्तविक घन निकाले मान ज्ञात करने हेतु)।",
        },
        {
          question: "बहुपद 5x³ + 4x² + 7x की घात (Degree) कितनी है?",
          answer: "3",
          wrongs: ["5", "7", "2"],
          explanation: "बहुपद में चर के अधिकतम घातांक को उसकी घात कहते हैं (यहाँ x³ से घात 3)।",
        },
        {
          question: "गुणनखंड प्रमेय के अनुसार, यदि बहुपद p(x) में x − 1 एक गुणनखंड हो तो p(1) होगा:",
          answer: "0",
          wrongs: ["1", "−1", "अचर पद"],
          explanation: "x − a, p(x) का गुणनखंड तभी होता है जब शेषफल p(a) = 0 हो।",
        },
      ],
      facts: [
        { term: "बीजीय सर्वसमिका: (x + y)²", answer: "x² + 2xy + y²" },
        { term: "बीजीय सर्वसमिका: (x − y)²", answer: "x² − 2xy + y²" },
        { term: "बीजीय सर्वसमिका: x² − y²", answer: "(x + y)(x − y)" },
        { term: "बीजीय सर्वसमिका: (x + y + z)²", answer: "x² + y² + z² + 2xy + 2yz + 2zx" },
        { term: "बीजीय सर्वसमिका: (x + y)³", answer: "x³ + y³ + 3xy(x + y)" },
        { term: "बीजीय सर्वसमिका: x³ − y³", answer: "(x − y)(x² + xy + y²)" },
        { term: "बीजीय सर्वसमिका: x³ + y³", answer: "(x + y)(x² − xy + y²)" },
        { term: "यदि p(x) = x + 4 हो, तो p(x) + p(−x) का मान", answer: "8" },
        { term: "35 घात के द्विपदी व 100 घात के एकपदी का उदाहरण", answer: "क्रमशः x³⁵ + 5 तथा 2x¹⁰⁰" },
        { term: "बहुपद 2 − x² + x³ में x² का गुणांक", answer: "−1" },
        { term: "बहुपद πx²/2 + x में x² का गुणांक", answer: "π / 2" },
        { term: "x² − 5x + 6 के गुणनखंड", answer: "(x − 2)(x − 3)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let k = 1; k <= 12 && qs.length < count; k++) {
          const val = 5 * k - 4 * k * k + 3;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_px_${k}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_2",
              lessonTitle: "बहुपद",
              question: `बहुपद p(x) = 5x − 4x² + 3 में x = ${k} रखने पर p(${k}) का मान कितना होगा?`,
              correctValue: val,
              offsets: [3, -3, 6, -6],
              allowNegative: true,
              explanation: `p(${k}) = 5(${k}) − 4(${k})² + 3 = ${5 * k} − ${4 * k * k} + 3 = ${val}।`,
              tag: "बहुपद मान",
              seedStr: `${seedPrefix}_px_${k}`,
            })
          );
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_3",
      lessonTitle: "नियामक ज्यामिति एवं रैखिक समीकरण",
      directMcqs: [
        {
          question: "दो चर वाले रैखिक समीकरण 2x + 3y = 12 का कौन-सा बिंदु एक हल होगा?",
          answer: "(3, 2) या (0, 4) या (6, 0)",
          wrongs: ["(1, 2)", "(4, 3)", "(2, 5)"],
          explanation: "x = 3, y = 2 रखने पर 2(3) + 3(2) = 6 + 6 = 12 संतुष्ट होता है।",
        },
        {
          question: "समीकरण y = a तथा x = b का आलेख क्रमशः किस अक्ष के समांतर होगा?",
          answer: "y = a x-अक्ष के समांतर तथा x = b y-अक्ष के समांतर",
          wrongs: ["दोनों y-अक्ष के समांतर", "दोनों मूल बिंदु से", "दोनों x-अक्ष के समांतर"],
          explanation: "y का मान स्थिर होने पर रेखा x-अक्ष के समांतर क्षैतिज होती है।",
        },
        {
          question: "बिंदु (−5, 4) तथा (3, −7) किस-किस चतुर्थांश में स्थित हैं?",
          answer: "द्वितीय तथा चतुर्थ चतुर्थांश में",
          wrongs: ["प्रथम तथा तृतीय", "तृतीय तथा प्रथम", "दोनों प्रथम में"],
          explanation: "(−, +) द्वितीय और (+, −) चतुर्थ पाद में होता है।",
        },
      ],
      facts: [
        { term: "कार्तीय प्रणाली में क्षैतिज तथा ऊर्ध्वाधर रेखाओं का नाम", answer: "क्रमशः x-अक्ष तथा y-अक्ष" },
        { term: "बिंदु (0, −6) कहाँ स्थित होगा?", answer: "ऋणात्मक y-अक्ष पर" },
        { term: "बिंदु (7, 0) कहाँ स्थित होगा?", answer: "धनात्मक x-अक्ष पर" },
        { term: "समीकरण y = 3x + 5 के कितने हल संभव हैं?", answer: "अपरिमित रूप से अनेक हल" },
        { term: "x − 2y = 4 के लिए यदि y = 0 हो, तो x का मान", answer: "4" },
        { term: "यदि (2, 0) समीकरण 2x + 3y = k का हल है, तो k का मान", answer: "4" },
        { term: "x-अक्ष का समीकरण", answer: "y = 0" },
        { term: "y-अक्ष का समीकरण", answer: "x = 0" },
        { term: "समीकरण y = mx रूप की रेखा हमेशा कहाँ से गुजरती है?", answer: "मूल बिंदु (0, 0) से" },
        { term: "कोटि 0 वाले बिंदु हमेशा किस अक्ष पर रहते हैं?", answer: "x-अक्ष पर" },
        { term: "भुज 0 वाले बिंदु हमेशा किस अक्ष पर रहते हैं?", answer: "y-अक्ष पर" },
        { term: "दो अक्ष एक तल को कितने भागों (चतुर्थांशों) में बाँटते हैं?", answer: "4 भागों में" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let x = 1; x <= 12 && qs.length < count; x++) {
          const y = x + 1;
          const k = 2 * x + 3 * y;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_k_${x}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_3",
              lessonTitle: "नियामक ज्यामिति एवं रैखिक समीकरण",
              question: `यदि (${x}, ${y}) समीकरण 2x + 3y = k का एक हल है, तो k का मान क्या होगा?`,
              correctValue: k,
              offsets: [2, -2, 5, -3],
              explanation: `k = 2(${x}) + 3(${y}) = ${2 * x} + ${3 * y} = ${k}।`,
              tag: "k का मान",
              seedStr: `${seedPrefix}_k_${x}`,
            })
          );
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_4",
      lessonTitle: "रेखाएँ, कोण एवं त्रिभुज",
      directMcqs: [
        {
          question: "वह कोण जो अपने पूरक कोण (Complementary) के बराबर तथा वह जो अपने संपूरक (Supplementary) के बराबर हो:",
          answer: "क्रमशः 45° और 90°",
          wrongs: ["90° और 180°", "30° और 60°", "60° और 120°"],
          explanation: "x + x = 90° ⇒ x = 45° (पूरक); x + x = 180° ⇒ x = 90° (संपूरक)।",
        },
        {
          question: "दो समांतर रेखाओं को एक तिर्यक रेखा काटती है तो एक ही ओर के अंतःकोणों का योग कितना होता है?",
          answer: "180° (संपूरक)",
          wrongs: ["90°", "360°", "0°"],
          explanation: "समांतर रेखाओं में संगत व एकांतर अंतःकोण बराबर और एक ही तरफ के अंतःकोणों का योग 180° होता है।",
        },
        {
          question: "किसी त्रिभुज का बहिष्कोण (Exterior Angle) किसके बराबर होता है?",
          answer: "दोनों सुदूर अंतःकोणों के योग के बराबर",
          wrongs: ["एक अंतःकोण के आधे", "90° के", "सभी कोणों के गुणनफल के"],
          explanation: "बहिष्कोण प्रमेय से त्रिभुज की एक भुजा बढ़ाने पर बना बहिष्कोण सामने के दो अंतःकोणों के योग के बराबर होता है।",
        },
        {
          question: "त्रिभुजों की सर्वांगसमता (Congruence) के लिए कौन-सी कसौटी मान्य नहीं है?",
          answer: "AAA तथा SSA (क्योंकि AAA समरूपता देता है, सर्वांगसमता नहीं)",
          wrongs: ["SAS", "ASA", "SSS व RHS"],
          explanation: "SAS, ASA, AAS, SSS और RHS सर्वांगसमता की 5 कसौटियाँ हैं; AAA केवल समरूपता देती है।",
        },
      ],
      facts: [
        { term: "रैखिक युग्म (Linear Pair) के दोनों आसन्न कोणों का योग", answer: "180°" },
        { term: "शीर्षाभिमुख कोण (Vertically Opposite Angles)", answer: "सदैव आपस में बराबर होते हैं" },
        { term: "त्रिभुज के तीनों अंतःकोणों का योग", answer: "180°" },
        { term: "त्रिभुज के बहिष्कोणों का कुल योग", answer: "360°" },
        { term: "समबाहु त्रिभुज का प्रत्येक कोण", answer: "60°" },
        { term: "त्रिभुज में बड़े कोण की सम्मुख भुजा", answer: "लंबी होती है (समान भुजाओं के सम्मुख कोण बराबर)" },
        { term: "त्रिभुज की किन्हीं दो भुजाओं का योग तीसरी भुजा से", answer: "सदैव बड़ा होता है" },
        { term: "अधिक कोण (Obtuse Angle) की माप", answer: "90° से बड़ा तथा 180° से छोटा" },
        { term: "प्रतिवर्ती कोण (Reflex Angle) की माप", answer: "180° से बड़ा तथा 360° से छोटा" },
        { term: "RHS सर्वांगसमता में R, H, S का अर्थ", answer: "समकोण (Right), कर्ण (Hypotenuse), भुजा (Side)" },
        { term: "62° का पूरक कोण", answer: "28° (90° − 62°)" },
        { term: "105° का संपूरक कोण", answer: "75° (180° − 105°)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 15 && qs.length < count; i++) {
          const a = 35 + i * 3;
          const b = 40 + i * 2;
          const c = 180 - (a + b);
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_ang_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_4",
              lessonTitle: "रेखाएँ, कोण एवं त्रिभुज",
              question: `किसी त्रिभुज के दो कोण ${a}° और ${b}° हैं, तो तीसरे कोण की माप क्या होगी?`,
              correctValue: c,
              offsets: [10, -10, 15, 20],
              suffix: "°",
              explanation: `तीसरा कोण = 180° − (${a}° + ${b}°) = ${c}°।`,
              tag: "त्रिभुज कोण",
              seedStr: `${seedPrefix}_ang_${i}`,
            })
          );
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_5",
      lessonTitle: "चतुर्भुज एवं वृत्त",
      directMcqs: [
        {
          question: "चक्रीय चतुर्भुज (Cyclic Quadrilateral) के सम्मुख कोणों का प्रत्येक युग्म योग कितना होता है?",
          answer: "180° (संपूरक)",
          wrongs: ["90°", "360°", "270°"],
          explanation: "वृत्त के अंदर बने चक्रीय चतुर्भुज के आमने-सामने के कोणों का योग 180° होता है।",
        },
        {
          question: "वृत्त के किसी चाप द्वारा केंद्र पर अंतरित कोण परिधि के शेष भाग पर अंतरित कोण का कितना गुना होता है?",
          answer: "दुगुना (2 गुना)",
          wrongs: ["आधा", "बराबर", "तिगुना"],
          explanation: "प्रमेय 10.8: केंद्र पर बना कोण परिधि के कोण का दुगुना होता है।",
        },
        {
          question: "समांतर चतुर्भुज में यदि कोणों का अनुपात 1 : 2 : 1 : 2 हो या क्रमागत कोण हों तो क्रमागत कोणों का योग:",
          answer: "180° (और सम्मुख कोण बराबर)",
          wrongs: ["90°", "240°", "360°"],
          explanation: "समांतर चतुर्भुज की सम्मुख भुजाएँ व कोण बराबर तथा आसन्न कोण संपूरक (180°) होते हैं।",
        },
        {
          question: "तीन असरेख (Non-collinear) बिंदुओं से होकर कितने वृत्त खींचे जा सकते हैं?",
          answer: "एक और केवल एक वृत्त",
          wrongs: ["अनगिनत वृत्त", "दो वृत्त", "कोई नहीं"],
          explanation: "तीन असरेख बिंदुओं से सदैव केवल एक अद्वितीय वृत्त गुजरता है।",
        },
      ],
      facts: [
        { term: "चतुर्भुज के चारों अंतःकोणों का योग", answer: "360°" },
        { term: "एक ही वृत्तखंड (Same Segment) में बने सभी कोण", answer: "आपस में बराबर होते हैं" },
        { term: "समचतुर्भुज (Rhombus) के विकर्ण परस्पर किस कोण पर समद्विभाजित करते हैं?", answer: "90° (समकोण पर)" },
        { term: "आयत के विकर्ण आपस में कैसे होते हैं?", answer: "बराबर लंबाई के व परस्पर समद्विभाजक" },
        { term: "मध्य-बिंदु प्रमेय (Midpoint Theorem)", answer: "त्रिभुज की दो भुजाओं के मध्य-बिंदु मिलाने वाला रेखाखंड तीसरी भुजा का समांतर व आधा होता है" },
        { term: "केंद्र से जीवा पर डाला गया लंब जीवा को क्या करता है?", answer: "समद्विभाजित (दो बराबर भागों में बाँटता है)" },
        { term: "वृत्त की समान जीवाएँ केंद्र पर कैसा कोण बनाती हैं?", answer: "समान कोण (और केंद्र से समान दूरी पर होती हैं)" },
        { term: "वह समांतर चतुर्भुज जिसके विकर्ण बराबर व 90° पर समद्विभाजित करें", answer: "वर्ग (Square)" },
        { term: "एक ही आधार और समांतर रेखाओं के बीच बने दो समांतर चतुर्भुजों का क्षेत्रफल", answer: "आपस में बराबर होता है" },
        { term: "एक ही आधार पर त्रिभुज व समांतर चतुर्भुज के क्षेत्रफल में संबंध", answer: "त्रिभुज का क्षेत्रफल समांतर चतुर्भुज का आधा" },
        { term: "यदि किसी चक्रीय समांतर चतुर्भुज को देखा जाए तो वह निश्चित ही क्या होगा?", answer: "आयत (प्रत्येक कोण 90°)" },
        { term: "वृत्त की परिधि के किस भाग पर कोण 90° होता है?", answer: "अर्धवृत्त में बना कोण" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let p = 20; p <= 80 && qs.length < count; p += 5) {
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_cent_${p}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_5",
              lessonTitle: "चतुर्भुज एवं वृत्त",
              question: `एक वृत्त की परिधि पर चाप द्वारा बना कोण ${p}° है। इसी चाप द्वारा केंद्र पर अंतरित कोण कितना होगा?`,
              correctValue: 2 * p,
              offsets: [p / 2, 10, -10, 20],
              suffix: "°",
              explanation: `केंद्र पर कोण = 2 × परिधि पर कोण = 2 × ${p}° = ${2 * p}°।`,
              tag: "वृत्त कोण प्रमेय",
              seedStr: `${seedPrefix}_cent_${p}`,
            })
          );
        }
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_6",
      lessonTitle: "हीरोन का सूत्र",
      directMcqs: [
        {
          question: "त्रिभुज की भुजाएँ a, b, c होने पर हीरोन के सूत्र में क्षेत्रफल तथा अर्धपरिमाप (s) क्या होता है?",
          answer: "क्षेत्रफल = √[s(s−a)(s−b)(s−c)] जहाँ s = (a+b+c)/2",
          wrongs: ["½ × (a+b+c)", "√(s(a+b+c))", "s(s−a)(s−b)"],
          explanation: "हीरोन के सूत्र से बिना ऊँचाई जाने केवल तीनों भुजाओं से किसी भी त्रिभुज का क्षेत्रफल निकलता है।",
        },
        {
          question: "यदि एक त्रिभुज की तीनों भुजाएँ दुगुनी कर दी जाएँ, तो इसके क्षेत्रफल में कितने प्रतिशत वृद्धि होगी?",
          answer: "क्षेत्रफल 4 गुना अर्थात् 300% बढ़ जाएगा",
          wrongs: ["2 गुना (100%)", "3 गुना (200%)", "8 गुना"],
          explanation: "क्षेत्रफल भुजा के वर्ग के अनुपात में (2² = 4 गुना) हो जाता है, अतः वृद्धि = (4−1)×100 = 300%।",
        },
        {
          question: "एक समबाहु त्रिभुज का परिमाप 60 cm है, तो इसका क्षेत्रफल कितना होगा?",
          answer: "100√3 cm²",
          wrongs: ["20√3 cm²", "60√3 cm²", "400√3 cm²"],
          explanation: "भुजा a = 60/3 = 20 cm ⇒ क्षेत्रफल = (√3/4) × 20² = 100√3 cm²।",
        },
      ],
      facts: [
        { term: "त्रिभुज के अर्धपरिमाप (s) का सूत्र", answer: "s = (a + b + c) / 2" },
        { term: "समकोण त्रिभुज का क्षेत्रफल (आधार b व ऊँचाई h)", answer: "½ × आधार × ऊँचाई" },
        { term: "समबाहु त्रिभुज के क्षेत्रफल का सूत्र", answer: "(√3 / 4) × भुजा²" },
        { term: "समद्विबाहु समकोण त्रिभुज की बराबर भुजाएँ 'a' होने पर क्षेत्रफल", answer: "a² / 2" },
        { term: "चतुर्भुज का क्षेत्रफल हीरोन सूत्र से कैसे निकालते हैं?", answer: "एक विकर्ण खींचकर बने दोनों त्रिभुजों के क्षेत्रफल जोड़कर" },
        { term: "समचतुर्भुज का क्षेत्रफल (विकर्ण d₁, d₂ ज्ञात होने पर)", answer: "½ × d₁ × d₂" },
        { term: "समलंब चतुर्भुज (Trapezium) का क्षेत्रफल", answer: "½ × (समांतर भुजाओं का योग) × ऊँचाई" },
        { term: "भुजाएँ 3 cm, 4 cm, 5 cm वाले त्रिभुज का अर्धपरिमाप व क्षेत्रफल", answer: "s = 6 cm; क्षेत्रफल = 6 cm²" },
        { term: "भुजाएँ 6, 8, 10 cm वाले त्रिभुज का क्षेत्रफल", answer: "24 cm²" },
        { term: "भुजाएँ 5, 12, 13 cm वाले त्रिभुज का क्षेत्रफल", answer: "30 cm²" },
        { term: "हीरोन किस देश के प्राचीन गणितज्ञ थे?", answer: "अलेक्जेंड्रिया (मिस्र/ग्रीक परंपरा)" },
        { term: "परिमाप 30 cm व बराबर भुजाएँ 12 cm, 12 cm वाले समद्विबाहु त्रिभुज की तीसरी भुजा", answer: "6 cm" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        const tris = [
          [3, 4, 5, 6], [6, 8, 10, 24], [5, 12, 13, 30], [8, 15, 17, 60], [9, 12, 15, 54], [12, 16, 20, 96], [10, 24, 26, 120],
        ];
        tris.forEach(([a, b, c, area], i) => {
          if (qs.length >= count) return;
          const s = (a + b + c) / 2;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_her_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_6",
              lessonTitle: "हीरोन का सूत्र",
              question: `भुजाएँ ${a} cm, ${b} cm और ${c} cm वाले त्रिभुज का क्षेत्रफल (हीरोन सूत्र से) कितना होगा?`,
              correctValue: area,
              offsets: [s, 6, -4 || 8, 12],
              suffix: " cm²",
              explanation: `s = ${s}; क्षेत्रफल = √(${s}×${s - a}×${s - b}×${s - c}) = ${area} cm²।`,
              tag: "हीरोन क्षेत्रफल",
              seedStr: `${seedPrefix}_her_${i}`,
            })
          );
          if (qs.length < count) {
            qs.push(
              makeNumericMcq({
                id: `${seedPrefix}_s_${i}`,
                classLevel: 9,
                subjectId: "mathematics",
                lessonId: "bseb_c9_math_6",
                lessonTitle: "हीरोन का सूत्र",
                question: `एक त्रिभुज की भुजाएँ ${a} cm, ${b} cm और ${c} cm हैं। इसका अर्धपरिमाप (s) क्या होगा?`,
                correctValue: s,
                offsets: [a + b + c, 2, -2, 4],
                suffix: " cm",
                explanation: `s = (${a} + ${b} + ${c}) / 2 = ${s} cm।`,
                tag: "अर्धपरिमाप",
                seedStr: `${seedPrefix}_s_${i}`,
              })
            );
          }
        });
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_7",
      lessonTitle: "पृष्ठीय क्षेत्रफल एवं आयतन",
      directMcqs: [
        {
          question: "1 घन मीटर (1 m³) बराबर कितने लीटर होता है?",
          answer: "1000 लीटर (1000 cm³ = 1 लीटर)",
          wrongs: ["100 लीटर", "10 लीटर", "10,000 लीटर"],
          explanation: "1000 cm³ = 1 लीटर और 1 m³ = 1000 लीटर — पानी की टंकी के प्रश्नों में अत्यंत महत्वपूर्ण।",
        },
        {
          question: "एक शंकु का आधार व्यास 14 cm व तिर्यक ऊँचाई 10 cm है, तो वक्र पृष्ठीय क्षेत्रफल होगा:",
          answer: "220 cm²",
          wrongs: ["440 cm²", "154 cm²", "308 cm²"],
          explanation: "r = 7 cm, l = 10 cm ⇒ πrl = (22/7)×7×10 = 220 cm²।",
        },
        {
          question: "एक अर्धगोले की त्रिज्या r होने पर उसका वक्र और संपूर्ण पृष्ठीय क्षेत्रफल अनुपात क्या होता है?",
          answer: "2 : 3",
          wrongs: ["1 : 2", "3 : 4", "4 : 3"],
          explanation: "2πr² : 3πr² = 2 : 3।",
        },
      ],
      facts: [
        { term: "घनाभ का संपूर्ण पृष्ठीय क्षेत्रफल", answer: "2(lb + bh + hl)" },
        { term: "घन का पार्श्व (4 दीवारों का) पृष्ठीय क्षेत्रफल", answer: "4a²" },
        { term: "बेलन का आयतन", answer: "πr²h" },
        { term: "शंकु का आयतन", answer: "(1/3)πr²h" },
        { term: "गोले का पृष्ठीय क्षेत्रफल", answer: "4πr²" },
        { term: "गोले का आयतन", answer: "(4/3)πr³" },
        { term: "लंबवृत्तीय शंकु की ऊँचाई h, त्रिज्या r व तिर्यक ऊँचाई l में संबंध", answer: "l² = r² + h²" },
        { term: "रोड रोलर द्वारा एक चक्कर में समतल किया गया क्षेत्रफल", answer: "बेलन का वक्र पृष्ठीय क्षेत्रफल (2πrh)" },
        { term: "एक ही त्रिज्या के गोले का पृष्ठीय क्षेत्रफल किस बेलन के वक्र पृष्ठ के बराबर है?", answer: "जिसकी ऊँचाई व्यास (2r) के बराबर हो" },
        { term: "यदि घन का आयतन 125 cm³ हो तो उसकी भुजा", answer: "5 cm" },
        { term: "1 हेक्टेयर में कितने वर्ग मीटर होते हैं?", answer: "10,000 m²" },
        { term: "यदि गोले की त्रिज्या 7 cm हो तो उसका पृष्ठीय क्षेत्रफल", answer: "616 cm²" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        [7, 14, 21, 28].forEach((r, i) => {
          if (qs.length >= count) return;
          const sa = 4 * 22 * (r / 7) * r;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_sph_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_7",
              lessonTitle: "पृष्ठीय क्षेत्रफल एवं आयतन",
              question: `${r} cm त्रिज्या वाले गोले का पृष्ठीय क्षेत्रफल कितना होगा? (π = 22/7)`,
              correctValue: sa,
              offsets: [154, -88, 22, 44],
              suffix: " cm²",
              explanation: `SA = 4πr² = 4 × (22/7) × ${r} × ${r} = ${sa} cm²।`,
              tag: "गोला क्षेत्रफल",
              seedStr: `${seedPrefix}_sph_${i}`,
            })
          );
        });
        return qs;
      },
    }),

    compileBsebLesson100Mcqs({
      classLevel: 9,
      subjectId: "mathematics",
      lessonId: "bseb_c9_math_8",
      lessonTitle: "सांख्यिकी एवं प्रायिकता",
      directMcqs: [
        {
          question: "असमान चौड़ाई वाले वर्ग अंतरालों का आयतचित्र (Histogram) बनाते समय किसकी लंबाई समायोजित की जाती है?",
          answer: "आयत की ऊँचाई (समायोजित बारंबारता द्वारा)",
          wrongs: ["वर्ग चिह्न", "आँकड़ों का परिसर", "संचयी बारंबारता"],
          explanation: "आयतचित्र में आयत का क्षेत्रफल बारंबारता के समानुपाती होता है।",
        },
        {
          question: "प्रेक्षणों 2, 3, 4, 5, 0, 1, 3, 3, 4, 3 का बहुलक (Mode) क्या है?",
          answer: "3 (सबसे अधिक 4 बार आया है)",
          wrongs: ["4", "2", "5"],
          explanation: "आँकड़ों में जो संख्या सबसे अधिक बार दोहराई जाती है, वही बहुलक होती है।",
        },
        {
          question: "प्रायोगिक प्रायिकता (Empirical Probability) का सूत्र क्या है?",
          answer: "अभिप्रयोगों की संख्या जिनमें घटना घटी ÷ कुल अभिप्रयोगों की संख्या",
          wrongs: ["कुल प्रयोग ÷ घटी घटनाएँ", "सदैव 1/2", "दोनों का गुणनफल"],
          explanation: "प्रयोगों पर आधारित प्रायिकता अनुकूल परिणाम / कुल परीक्षण अनुपात है।",
        },
      ],
      facts: [
        { term: "प्राथमिक आँकड़े (Primary Data) किसे कहते हैं?", answer: "अन्वेषक द्वारा स्वयं अपने उद्देश्य से एकत्रित आँकड़े" },
        { term: "दंड आलेख (Bar Graph) और आयतचित्र (Histogram) में मुख्य अंतर", answer: "दंड आलेख में खाली स्थान होता है; आयतचित्र के दंड सटे होते हैं (संतत वर्ग)" },
        { term: "आँकड़ों का समांतर माध्य (Mean) का सूत्र", answer: "सभी प्रेक्षणों का योग / प्रेक्षणों की कुल संख्या" },
        { term: "यदि n विषम हो, तो माध्यिका (Median) का स्थान", answer: "((n + 1) / 2)वाँ प्रेक्षण" },
        { term: "यदि n सम हो, तो माध्यिका का सूत्र", answer: "(n/2)वें और (n/2 + 1)वें प्रेक्षण का औसत" },
        { term: "एक सिक्के को 100 बार उछालने पर 45 बार चित आया, चित की प्रायिकता", answer: "0.45" },
        { term: "किसी घटना के घटित होने व न होने की प्रायिकताओं का योग", answer: "सदैव 1" },
        { term: "वर्ग अंतराल 10–20 की निम्न व उच्च सीमा", answer: "निम्न सीमा 10; उच्च सीमा 20 (माप 10)" },
        { term: "बारंबारता बहुभुज किसके द्वारा खींचा जाता है?", answer: "वर्ग चिह्न एवं बारंबारता के बिंदुओं को मिलाकर" },
        { term: "अतिव्यापी (Overlapping) वर्ग अंतराल की पहचान", answer: "एक वर्ग की ऊपरी सीमा अगले की निचली सीमा हो (जैसे 0–10, 10–20)" },
        { term: "टैली चिह्न (मिलान चिह्न) में 5 की गिनती कैसे लिखते हैं?", answer: "चार खड़ी रेखाओं को एक तिरछी रेखा से काटकर" },
        { term: "लगातार संख्याओं (जैसे 2, 4, 6, 8, 10) का माध्य", answer: "6 (बीच की संख्या)" },
      ],
      numericalGenerator: (count, seedPrefix) => {
        const qs: BoardMcqQuestion[] = [];
        for (let i = 0; i < 12 && qs.length < count; i++) {
          const min = 10 + i * 3;
          const max = 45 + i * 5;
          qs.push(
            makeNumericMcq({
              id: `${seedPrefix}_rng_${i}`,
              classLevel: 9,
              subjectId: "mathematics",
              lessonId: "bseb_c9_math_8",
              lessonTitle: "सांख्यिकी एवं प्रायिकता",
              question: `यदि आँकड़ों का न्यूनतम मान ${min} और अधिकतम मान ${max} हो, तो इन आँकड़ों का परिसर (Range) क्या होगा?`,
              correctValue: max - min,
              offsets: [min, 5, -5, 10],
              explanation: `परिसर = अधिकतम मान − न्यूनतम मान = ${max} − ${min} = ${max - min}।`,
              tag: "परिसर",
              seedStr: `${seedPrefix}_rng_${i}`,
            })
          );
        }
        return qs;
      },
    }),
  ];

  return lessons.flat();
}

export function getBsebMathematicsQuestions(
  classLevel: BoardClassLevel,
  lessonId?: string
): BoardMcqQuestion[] {
  const bank = buildBsebMathematicsBank();
  return bank.filter(
    (q) => q.classLevel === classLevel && (!lessonId || q.lessonId === lessonId)
  );
}
