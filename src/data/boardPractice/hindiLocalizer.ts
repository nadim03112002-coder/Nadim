import { BOARD_LESSONS, type BoardMcqQuestion } from "./types";
import {
  PHYSICS_ATOMS_HI,
  PHYSICS_DIRECT_EXPS_HI,
  PHYSICS_DIRECT_QS_HI,
} from "./hiDictPhysics";
import {
  CHEMISTRY_ATOMS_HI,
  CHEMISTRY_DIRECT_EXPS_HI,
  CHEMISTRY_DIRECT_QS_HI,
} from "./hiDictChemistry";
import {
  BIOLOGY_ATOMS_HI,
  BIOLOGY_DIRECT_EXPS_HI,
  BIOLOGY_DIRECT_QS_HI,
} from "./hiDictBiology";
import {
  SOCIAL_ATOMS_HI,
  SOCIAL_DIRECT_EXPS_HI,
  SOCIAL_DIRECT_QS_HI,
} from "./hiDictSocial";
import {
  MATH_ATOMS_HI,
  MATH_DIRECT_EXPS_HI,
  MATH_DIRECT_QS_HI,
} from "./hiDictMath";

export type PracticeLang = "hi" | "en";

const LESSON_HINDI_MAP: Record<string, string> = Object.fromEntries(
  BOARD_LESSONS.map((l) => [l.title, l.hindiTitle])
);

const LESSON_HINDI_BY_ID: Record<string, string> = Object.fromEntries(
  BOARD_LESSONS.map((l) => [l.id, l.hindiTitle])
);

const COMMON_ATOM_HINDI: Record<string, string> = {
  "None of the above": "इनमें से कोई नहीं",
  "Cannot be determined": "निर्धारित नहीं किया जा सकता",
  "All of the above": "उपरोक्त सभी",
};

const DIRECT_QUESTION_HINDI: Record<string, string> = {
  ...PHYSICS_DIRECT_QS_HI,
  ...CHEMISTRY_DIRECT_QS_HI,
  ...BIOLOGY_DIRECT_QS_HI,
  ...SOCIAL_DIRECT_QS_HI,
  ...MATH_DIRECT_QS_HI,
};

const DIRECT_EXPLANATION_HINDI: Record<string, string> = {
  ...PHYSICS_DIRECT_EXPS_HI,
  ...CHEMISTRY_DIRECT_EXPS_HI,
  ...BIOLOGY_DIRECT_EXPS_HI,
  ...SOCIAL_DIRECT_EXPS_HI,
  ...MATH_DIRECT_EXPS_HI,
};

const ATOM_HINDI: Record<string, string> = {
  ...COMMON_ATOM_HINDI,
  ...PHYSICS_ATOMS_HI,
  ...CHEMISTRY_ATOMS_HI,
  ...BIOLOGY_ATOMS_HI,
  ...SOCIAL_ATOMS_HI,
  ...MATH_ATOMS_HI,
};

const CHEM_SPECIES_HI: Record<string, string> = {
  "H₂O (Water)": "H₂O (जल)",
  "CO₂ (Carbon dioxide)": "CO₂ (कार्बन डाइऑक्साइड)",
  "NH₃ (Ammonia)": "NH₃ (अमोनिया)",
  "CH₄ (Methane)": "CH₄ (मेथेन)",
  "NaCl (Sodium chloride)": "NaCl (सोडियम क्लोराइड)",
  "CaCO₃ (Calcium carbonate)": "CaCO₃ (कैल्सियम कार्बोनेट)",
  "H₂SO₄ (Sulphuric acid)": "H₂SO₄ (सल्फ्यूरिक अम्ल)",
  "HNO₃ (Nitric acid)": "HNO₃ (नाइट्रिक अम्ल)",
  "NaOH (Sodium hydroxide)": "NaOH (सोडियम हाइड्रॉक्साइड)",
  "C₆H₁₂O₆ (Glucose)": "C₆H₁₂O₆ (ग्लूकोज)",
  "O₂ (Oxygen gas)": "O₂ (ऑक्सीजन गैस)",
  "N₂ (Nitrogen gas)": "N₂ (नाइट्रोजन गैस)",
};

const ELEMENT_NAME_HI: Record<string, string> = {
  Sodium: "सोडियम",
  Magnesium: "मैग्नीशियम",
  Aluminium: "ऐलुमिनियम",
  Carbon: "कार्बन",
  Nitrogen: "नाइट्रोजन",
  Oxygen: "ऑक्सीजन",
  Chlorine: "क्लोरीन",
  Argon: "आर्गन",
  Neon: "नियॉन",
  Fluorine: "फ्लोरीन",
};

function toHindiLessonName(lessonId: string, englishTitle: string): string {
  return (
    LESSON_HINDI_BY_ID[lessonId] ||
    LESSON_HINDI_MAP[englishTitle] ||
    englishTitle
  );
}

function translateOpticalMedium(medium: string): string {
  return medium
    .replace(/^glass\b/i, "काँच")
    .replace(/^glycerine\b/i, "ग्लिसरीन")
    .replace(/^dense flint\b/i, "सघन फ्लिंट काँच")
    .replace(/^quartz\b/i, "क्वार्ट्ज")
    .replace(/^medium ([A-Z])\b/, "माध्यम $1")
    .replace(/^water\b/i, "जल");
}

function translateElementPhrase(phrase: string): string {
  return phrase.replace(/^([A-Za-z]+)\s*\(/, (_, name: string) => {
    const hi = ELEMENT_NAME_HI[name];
    return hi ? `${hi} (` : `${name} (`;
  });
}

function translateNumericUnitSuffix(text: string): string {
  const trimmed = text.trim();
  let m = trimmed.match(/^([-+]?\d+(?:\.\d+)?)\s+times$/i);
  if (m) return `${m[1]} बार`;

  m = trimmed.match(/^([-+]?\d+(?:\.\d+)?(?:\s*×\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)?)\s+electrons$/i);
  if (m) return `${m[1]} इलेक्ट्रॉन`;

  m = trimmed.match(/^([-+]?\d+(?:\.\d+)?)\s+moles$/i);
  if (m) return `${m[1]} मोल`;

  m = trimmed.match(/^([-+]?\d+(?:\.\d+)?)\s+units$/i);
  if (m) return `${m[1]} मात्रक`;

  m = trimmed.match(/^([-+]?\d+(?:\.\d+)?)\s+Joules$/i);
  if (m) return `${m[1]} जूल`;

  m = trimmed.match(/^([-+]?\d+(?:\.\d+)?)\s+Watts$/i);
  if (m) return `${m[1]} वाट`;

  return trimmed;
}

export function translateAtom(text: string): string {
  if (!text) return text;
  const exact = ATOM_HINDI[text];
  if (exact) return exact;
  const trimmed = text.trim();
  if (ATOM_HINDI[trimmed]) return ATOM_HINDI[trimmed];
  return translateNumericUnitSuffix(trimmed);
}

function splitTwoFactSide(side: string): [string, string] | null {
  const s = side.trim();
  if (!s.endsWith(")")) return null;
  let depth = 0;
  for (let i = s.length - 1; i >= 0; i--) {
    const ch = s[i];
    if (ch === ")") depth++;
    else if (ch === "(") {
      depth--;
      if (depth === 0) {
        if (i > 0 && s[i - 1] === " ") {
          return [s.slice(0, i).trimEnd(), s.slice(i + 1, -1)];
        }
        return null;
      }
    }
  }
  return null;
}

function splitArrowPair(text: string): [string, string] | null {
  const sep = " → ";
  let idx = text.indexOf(sep);
  while (idx !== -1) {
    const left = text.slice(0, idx);
    const right = text.slice(idx + sep.length);
    if (ATOM_HINDI[left] && ATOM_HINDI[right]) {
      return [left, right];
    }
    idx = text.indexOf(sep, idx + sep.length);
  }
  idx = text.indexOf(sep);
  if (idx !== -1) {
    return [text.slice(0, idx), text.slice(idx + sep.length)];
  }
  return null;
}

function translateOption(opt: string): string {
  if (ATOM_HINDI[opt]) return ATOM_HINDI[opt];

  // 1. Dual-fact combo option: `${f1.term} (${f1.answer}) AND ${f2.term} (${f2.answer})`
  if (opt.includes(" AND ")) {
    const parts = opt.split(" AND ");
    if (parts.length === 2) {
      const p1 = splitTwoFactSide(parts[0]);
      const p2 = splitTwoFactSide(parts[1]);
      if (p1 && p2) {
        return `${translateAtom(p1[0])} (${translateAtom(p1[1])}) और ${translateAtom(p2[0])} (${translateAtom(p2[1])})`;
      }
    }
  }

  // 2. Pair option: `${f1.term} → ${f1.answer}`
  if (opt.includes(" → ")) {
    const pair = splitArrowPair(opt);
    if (pair) {
      return `${translateAtom(pair[0])} → ${translateAtom(pair[1])}`;
    }
  }

  return translateAtom(opt);
}

function translateOrdinalRank(n: string): string {
  if (n === "1" || n === "1st") return "प्रथम (1वें)";
  if (n === "2" || n === "2nd") return "द्वितीय (2वें)";
  if (n === "3" || n === "3rd") return "तृतीय (3रे)";
  return `${n}वें`;
}

function translateNumericalQuestion(q: string): string | null {
  // ── Physics ──
  let m = q.match(/^The radius of curvature of a spherical mirror is (.+)\. What is its focal length\?$/);
  if (m) return `एक गोलीय दर्पण की वक्रता त्रिज्या ${m[1]} है। इसकी फोकस दूरी क्या होगी?`;

  m = q.match(/^A lens has focal length f = (.+)\. Find its optical power in Dioptre \(D\):$/);
  if (m) return `एक लेंस की फोकस दूरी f = ${m[1]} है। डायोप्टर (D) में इसकी क्षमता ज्ञात करें:`;

  m = q.match(/^A concave mirror produces a real image at (.+) in front of it when the object is placed at (.+) in front\. Find the magnitude of magnification \|m\|:$/);
  if (m) return `एक अवतल दर्पण वस्तु को ${m[2]} सामने रखने पर ${m[1]} सामने वास्तविक प्रतिबिंब बनाता है। आवर्धन का परिमाण |m| ज्ञात करें:`;

  m = q.match(/^Speed of light in vacuum is 3 × 10⁸ m\/s\. Find speed of light in (.+) \(in × 10⁸ m\/s\):$/);
  if (m) return `निर्वात में प्रकाश की चाल 3 × 10⁸ m/s है। ${translateOpticalMedium(m[1])} में प्रकाश की चाल (× 10⁸ m/s में) ज्ञात करें:`;

  m = q.match(/^The far point of a myopic person is (.+) in front of the eye\. Find the power of the concave lens required to correct it:$/);
  if (m) return `निकट दृष्टि दोष वाले व्यक्ति का दूर बिंदु आँख से ${m[1]} सामने है। इसे ठीक करने के लिए आवश्यक अवतल लेंस की क्षमता ज्ञात करें:`;

  m = q.match(/^The near point of a hypermetropic eye is (.+) \(normal = 25 cm\)\. What is the power of the convex lens required for reading\?$/);
  if (m) return `दूर दृष्टि दोष वाली आँख का निकट बिंदु ${m[1]} है (सामान्य = 25 cm)। पढ़ने के लिए आवश्यक उत्तल लेंस की क्षमता क्या होगी?`;

  m = q.match(/^In a (\d+°) glass prism, if angle of incidence is (.+) and angle of emergence is (.+), calculate the angle of deviation δ:$/);
  if (m) return `${m[1]} वाले काँच के प्रिज्म में यदि आपतन कोण ${m[2]} तथा निर्गत कोण ${m[3]} है, तो विचलन कोण δ ज्ञात करें:`;

  m = q.match(/^A current of (.+) flows through a resistor of (.+)\. Calculate the potential difference across it:$/);
  if (m) return `${m[2]} के प्रतिरोधक से ${m[1]} की धारा प्रवाहित होती है। इसके सिरों के बीच विभवांतर ज्ञात करें:`;

  m = q.match(/^Three resistors of (.+), (.+), and (.+) are connected in series\. Total equivalent resistance is:$/);
  if (m) return `${m[1]}, ${m[2]} तथा ${m[3]} के तीन प्रतिरोधक श्रेणीक्रम में जुड़े हैं। कुल समतुल्य प्रतिरोध होगा:`;

  m = q.match(/^Two resistors of (.+) and (.+) are connected in parallel\. Find their equivalent resistance:$/);
  if (m) return `${m[1]} और ${m[2]} के दो प्रतिरोधक पार्श्वक्रम (समानांतर क्रम) में जुड़े हैं। समतुल्य प्रतिरोध ज्ञात करें:`;

  m = q.match(/^If (.+) current flows through a (.+) resistor for (.+) seconds, calculate heat produced \(H = I²Rt\):$/);
  if (m) return `यदि ${m[2]} प्रतिरोधक से ${m[3]} सेकंड तक ${m[1]} धारा प्रवाहित हो, तो उत्पन्न ऊष्मा (H = I²Rt) ज्ञात करें:`;

  m = q.match(/^An electric appliance connected to (.+) draws (.+) current\. What is its power consumption\?$/);
  if (m) return `${m[1]} पर जुड़ा एक विद्युत उपकरण ${m[2]} धारा लेता है। इसकी विद्युत शक्ति (Power) कितनी होगी?`;

  m = q.match(/^An Alternating Current \(AC\) supply has frequency (.+)\. How many times does it reverse its direction in (\d+) second\(s\)\?$/);
  if (m) return `प्रत्यावर्ती धारा (AC) की आवृत्ति ${m[1]} है। ${m[2]} सेकंड में यह अपनी दिशा कितनी बार बदलेगी?`;

  m = q.match(/^An electric heater rated (.+) works on a (.+) domestic line\. How much current does it draw\?$/);
  if (m) return `${m[1]} का एक विद्युत हीटर ${m[2]} घरेलू लाइन पर चलता है। यह कितनी धारा खींचेगा?`;

  m = q.match(/^A typical solar cell develops (.+) when exposed to sunlight\. What voltage is produced by (\d+) such cells connected in series\?$/);
  if (m) return `एक सौर सेल धूप में ${m[1]} उत्पन्न करता है। श्रेणीक्रम में जुड़े ऐसे ${m[2]} सेलों से कुल कितना वोल्टेज मिलेगा?`;

  m = q.match(/^If the calorific value of LPG is (.+), how much heat energy is produced by burning (.+) of LPG completely\?$/);
  if (m) return `यदि LPG का कैलोरी मान ${m[1]} है, तो ${m[2]} LPG को पूर्णतः जलाने पर कितनी ऊष्मा ऊर्जा मिलेगी?`;

  m = q.match(/^Convert (.+) into m\/s:$/);
  if (m) return `${m[1]} को m/s में बदलें:`;

  m = q.match(/^A car starts with initial velocity u = (.+) and accelerates uniformly at (.+) for (.+)\. Find its final velocity:$/);
  if (m) return `एक कार प्रारंभिक वेग u = ${m[1]} से चलकर ${m[3]} तक ${m[2]} के एकसमान त्वरण से चलती है। इसका अंतिम वेग ज्ञात करें:`;

  m = q.match(/^Starting from rest, a train accelerates uniformly at (.+) for (\d+) seconds\. Find the distance covered:$/);
  if (m) return `विरामावस्था से चलकर एक ट्रेन ${m[2]} सेकंड तक ${m[1]} त्वरण से चलती है। तय की गई दूरी ज्ञात करें:`;

  m = q.match(/^What net force is needed to give a mass of (.+) an acceleration of (.+)\?$/);
  if (m) return `${m[1]} द्रव्यमान में ${m[2]} का त्वरण उत्पन्न करने के लिए कितने बल की आवश्यकता होगी?`;

  m = q.match(/^A bullet of mass (.+) is fired horizontally at (.+) from a (.+) pistol\. Find the recoil speed of the pistol:$/);
  if (m) return `${m[3]} की पिस्तौल से ${m[1]} की गोली ${m[2]} वेग से दागी जाती है। पिस्तौल का प्रतिक्षेप वेग (Recoil speed) ज्ञात करें:`;

  m = q.match(/^An object has mass (.+)\. Using g = (.+), find its weight on the Moon \(1\/6th of Earth\):$/);
  if (m) return `एक वस्तु का द्रव्यमान ${m[1]} है। g = ${m[2]} मानकर चंद्रमा पर इसका भार (पृथ्वी का 1/6) ज्ञात करें:`;

  m = q.match(/^A thrust of (.+) acts perpendicularly over an area of (.+)\. Calculate the pressure exerted:$/);
  if (m) return `${m[2]} क्षेत्रफल पर लंबवत ${m[1]} का प्रणोद (बल) लगता है। आरोपित दाब की गणना करें:`;

  m = q.match(/^Calculate the kinetic energy of an object of mass (.+) moving with a uniform velocity of (.+):$/);
  if (m) return `${m[2]} के एकसमान वेग से गतिमान ${m[1]} द्रव्यमान की वस्तु की गतिज ऊर्जा ज्ञात करें:`;

  m = q.match(/^Find the potential energy gained by a (.+) mass lifted to a height of (.+) \(take g = (.+)\):$/);
  if (m) return `${m[1]} द्रव्यमान को ${m[2]} की ऊँचाई तक उठाने में संचित स्थितिज ऊर्जा ज्ञात करें (g = ${m[3]}):`;

  m = q.match(/^A sound wave has frequency (.+) and wavelength (.+)\. Find its speed:$/);
  if (m) return `एक ध्वनि तरंग की आवृत्ति ${m[1]} और तरंगदैर्घ्य ${m[2]} है। इसकी चाल ज्ञात करें:`;

  m = q.match(/^A ship emits a SONAR pulse and receives the echo after (.+)\. If sound speed in seawater is (.+), find the depth of the sea:$/);
  if (m) return `एक जहाज SONAR तरंग भेजता है और ${m[1]} बाद प्रतिध्वनि सुनता है। समुद्र में ध्वनि की चाल ${m[2]} हो तो समुद्र की गहराई ज्ञात करें:`;

  // ── Chemistry ──
  m = q.match(/^In balanced:\s*(.+),\s*find total sum \(a \+ b\):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में गुणांकों का योगफल (a + b) ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find sum \(a \+ b\):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में गुणांकों का योगफल (a + b) ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find coefficient a \(H₂\):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में H₂ का गुणांक a ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find value of coefficient ([a-z]) \((.+)\):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में ${m[3]} के गुणांक ${m[2]} का मान ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find O₂ coefficient ([a-z]):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में O₂ का गुणांक ${m[2]} ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find HCl coefficient ([a-z]):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में HCl का गुणांक ${m[2]} ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find NO₂ coefficient ([a-z]):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में NO₂ का गुणांक ${m[2]} ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find Na coefficient ([a-z]):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में Na का गुणांक ${m[2]} ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*find CuO coefficient ([a-z]):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में CuO का गुणांक ${m[2]} ज्ञात करें:`;

  m = q.match(/^In balanced:\s*(.+),\s*total gas molecules produced per (.+):$/);
  if (m) return `संतुलित समीकरण ${m[1]} में प्रति ${m[2]} से बनने वाले कुल गैस अणुओं की संख्या ज्ञात करें:`;

  m = q.match(/^Concentrated Gastric HCl juice inside stomach \(~(\d+(?:\.\d+)?) pH\)$/);
  if (m) return `आमाशय में सांद्र जठर HCl रस (~${m[1]} pH) का मान होता है:`;

  if (q === "Pure lemon juice pH is approximately:") {
    return "शुद्ध नींबू के रस का pH मान लगभग कितना होता है?";
  }
  if (q === "Pure distilled water has pH:") {
    return "शुद्ध आसुत जल का pH मान होता है:";
  }
  if (q === "Milk of Magnesia (antacid) has pH around:") {
    return "मिल्क ऑफ मैग्नीशिया (ऐन्टैसिड) का pH मान लगभग होता है:";
  }
  m = q.match(/^(.+) Sodium Hydroxide \(NaOH\) solution has pH:$/);
  if (m) return `${m[1]} सोडियम हाइड्रॉक्साइड (NaOH) विलयन का pH मान होता है:`;

  m = q.match(/^If \[H⁺\] = (.+) mol\/L, what is the pH of the solution\?$/);
  if (m) return `यदि विलयन में [H⁺] = ${m[1]} mol/L है, तो विलयन का pH मान क्या होगा?`;

  if (q === "Number of water molecules of crystallisation in Washing Soda (Na₂CO₃·xH₂O):") {
    return "धोने के सोडा (Na₂CO₃·xH₂O) में क्रिस्टलन के जल अणुओं की संख्या है:";
  }
  if (q === "Number of water molecules of crystallisation in Blue Copper Sulphate (CuSO₄·xH₂O):") {
    return "नीले कॉपर सल्फेट (CuSO₄·xH₂O) में क्रिस्टलन के जल अणुओं की संख्या है:";
  }
  if (q === "Number of water molecules of crystallisation in Gypsum (CaSO₄·xH₂O):") {
    return "जिप्सम (CaSO₄·xH₂O) में क्रिस्टलन के जल अणुओं की संख्या है:";
  }

  m = q.match(/^How many Hydrogen \(H\) atoms are present in an alkane molecule containing (.+) Carbon atom\(s\)\?$/);
  if (m) return `${m[1]} कार्बन परमाणु वाले ऐल्केन अणु में कितने हाइड्रोजन (H) परमाणु होते हैं?`;

  m = q.match(/^Using Bohr's 2n² rule, what is the maximum number of electrons shell number n = (.+) can hold\?$/);
  if (m) return `बोर के 2n² नियम के अनुसार, कक्षा संख्या n = ${m[1]} में अधिकतम कितने इलेक्ट्रॉन आ सकते हैं?`;

  m = q.match(/^What is the valency of (.+) in Group (.+)\?$/);
  if (m) return `समूह ${m[2]} में ${translateElementPhrase(m[1])} की संयोजकता क्या है?`;

  m = q.match(/^Convert (.+) onto the Kelvin scale \(use T\(K\) = T\(°C\) \+ 273\):$/);
  if (m) return `${m[1]} को केल्विन पैमाने में बदलें (T(K) = T(°C) + 273):`;

  m = q.match(/^A solution contains (.+) of common salt dissolved in (.+) of water\. Calculate its mass-by-mass percentage concentration:$/);
  if (m) return `एक विलयन में ${m[2]} जल में ${m[1]} साधारण नमक घुला है। इसकी द्रव्यमान प्रतिशत सांद्रता ज्ञात करें:`;

  m = q.match(/^Calculate the molecular \/ formula unit mass of (.+) \(in u\):$/);
  if (m) return `${CHEM_SPECIES_HI[m[1]] || m[1]} का आणविक / सूत्र इकाई द्रव्यमान (u में) ज्ञात करें:`;

  m = q.match(/^How many moles are present in (.+) of Water \(H₂O, molar mass = 18 g\/mol\)\?$/);
  if (m) return `${m[1]} जल (H₂O, मोलर द्रव्यमान = 18 g/mol) में कितने मोल उपस्थित हैं?`;

  m = q.match(/^An atom contains (\d+) protons and (\d+) neutrons in its nucleus\. What is its Mass Number \(A\)\?$/);
  if (m) return `एक परमाणु के नाभिक में ${m[1]} प्रोटॉन और ${m[2]} न्यूट्रॉन हैं। इसकी द्रव्यमान संख्या (A) क्या होगी?`;

  // ── Biology ──
  if (q === "How many chambers are present in a human (mammalian) heart?") {
    return "मानव (स्तनधारी) हृदय में कितने कोष्ठ (चैंबर) होते हैं?";
  }
  if (q === "How many chambers are present in the heart of fishes?") {
    return "मछलियों के हृदय में कितने कोष्ठ होते हैं?";
  }
  if (q === "How many chambers are present in amphibian & most reptile hearts?") {
    return "उभयचर और अधिकांश सरीसृपों के हृदय में कितने कोष्ठ होते हैं?";
  }
  m = q.match(/^How many ATP molecules are released during complete aerobic respiration of (\d+) glucose molecule\?$/);
  if (m) return `${m[1]} ग्लूकोज अणु के पूर्ण वायवीय श्वसन में कितने ATP अणु मुक्त होते हैं?`;

  m = q.match(/^How many ATP molecules are produced in anaerobic respiration of (\d+) glucose molecule\?$/);
  if (m) return `${m[1]} ग्लूकोज अणु के अवायवीय श्वसन में कितने ATP अणु बनते हैं?`;

  if (q === "Number of carbon atoms in one Glucose molecule:") {
    return "एक ग्लूकोज अणु में कार्बन परमाणुओं की संख्या होती है:";
  }
  if (q === "Number of carbon atoms in one Pyruvate molecule:") {
    return "एक पायरुवेट अणु में कार्बन परमाणुओं की संख्या होती है:";
  }
  if (q === "Normal resting heartbeat rate per minute of a healthy human adult:") {
    return "स्वस्थ वयस्क मनुष्य की सामान्य विश्राम अवस्था में प्रति मिनट हृदय स्पंदन दर है:";
  }
  if (q === "Approximate normal systolic blood pressure in mm Hg:") {
    return "mm Hg में सामान्य प्रकुंचन (सिस्टोलिक) रक्तचाप लगभग कितना होता है?";
  }
  if (q === "Approximate normal diastolic blood pressure in mm Hg:") {
    return "mm Hg में सामान्य अनुशिथिलन (डायस्टोलिक) रक्तचाप लगभग कितना होता है?";
  }
  m = q.match(/^In a food chain \(Grass → Deer → Lion\), if Grass holds (.+) of energy, how much energy reaches the Lion \(3rd trophic level\) by 10% Law\?$/);
  if (m) return `एक आहार श्रृंखला (घास → हिरण → शेर) में यदि घास में ${m[1]} ऊर्जा है, तो 10% नियम से शेर (तीसरे पोषी स्तर) को कितनी ऊर्जा मिलेगी?`;

  // ── History & Geography ──
  if (q === "How many Indian states does the Tropic of Cancer pass through?") {
    return "कर्क रेखा भारत के कितने राज्यों से होकर गुजरती है?";
  }
  if (q === "How many total states currently exist in the Republic of India?") {
    return "भारत गणराज्य में वर्तमान में कुल कितने राज्य हैं?";
  }
  if (q === "How many Union Territories currently exist in India?") {
    return "भारत में वर्तमान में कुल कितने केंद्र शासित प्रदेश हैं?";
  }
  if (q === "India's global rank in area among all countries:") {
    return "क्षेत्रफल की दृष्टि से विश्व के सभी देशों में भारत का स्थान है:";
  }
  if (q === "Approximate East–West time difference across India in hours:") {
    return "भारत के पूर्व–पश्चिम विस्तार में समय का अंतर लगभग कितने घंटे का है?";
  }

  // ── Polity & Economics ──
  if (q === "Total elected seats in the Lok Sabha (House of the People):") {
    return "लोकसभा में कुल निर्वाचित सीटों की संख्या है:";
  }
  if (q === "Minimum voting age in India (in years):") {
    return "भारत में मतदान करने की न्यूनतम आयु (वर्षों में) है:";
  }
  if (q === "Minimum age required to contest a Lok Sabha election (in years):") {
    return "लोकसभा चुनाव लड़ने के लिए न्यूनतम आयु (वर्षों में) है:";
  }
  if (q === "Minimum age required to become Member of Rajya Sabha (in years):") {
    return "राज्यसभा का सदस्य बनने के लिए न्यूनतम आयु (वर्षों में) है:";
  }
  if (q === "Minimum age required to become President of India (in years):") {
    return "भारत का राष्ट्रपति बनने के लिए न्यूनतम आयु (वर्षों में) है:";
  }
  if (q === "Normal tenure of a Lok Sabha / State Assembly in India (in years):") {
    return "भारत में लोकसभा / विधानसभा का सामान्य कार्यकाल (वर्षों में) होता है:";
  }
  if (q === "Number of Lok Sabha constituencies reserved for Scheduled Castes (SC):") {
    return "लोकसभा में अनुसूचित जाति (SC) के लिए आरक्षित निर्वाचन क्षेत्रों की संख्या है:";
  }
  if (q === "Number of Lok Sabha constituencies reserved for Scheduled Tribes (ST):") {
    return "लोकसभा में अनुसूचित जनजाति (ST) के लिए आरक्षित निर्वाचन क्षेत्रों की संख्या है:";
  }

  // ── Mathematics ──
  m = q.match(/^Find HCF\((.+)\):$/);
  if (m) return `HCF(${m[1]}) (म.स.) ज्ञात करें:`;

  m = q.match(/^Given HCF\((.+)\) = (.+), find LCM\((.+)\):$/);
  if (m) return `यदि HCF(${m[1]}) = ${m[2]} है, तो LCM(${m[3]}) (ल.स.) ज्ञात करें:`;

  m = q.match(/^When (\d+) is divided by (\d+) using Euclid's Lemma \(a = bq \+ r\), what is the remainder r\?$/);
  if (m) return `यूक्लिड विभाजन प्रमेयिका (a = bq + r) से ${m[1]} को ${m[2]} से भाग देने पर शेषफल r क्या होगा?`;

  m = q.match(/^Find the sum of zeroes \(α \+ β\) of the quadratic polynomial (.+):$/);
  if (m) return `द्विघात बहुपद ${m[1]} के शून्यकों का योगफल (α + β) ज्ञात करें:`;

  m = q.match(/^Find the product of zeroes \(α·β\) of the quadratic polynomial (.+):$/);
  if (m) return `द्विघात बहुपद ${m[1]} के शून्यकों का गुणनफल (α·β) ज्ञात करें:`;

  m = q.match(/^Calculate the Discriminant D = b² − 4ac for (.+):$/);
  if (m) return `समीकरण ${m[1]} का विविक्तकर D = b² − 4ac ज्ञात करें:`;

  m = q.match(/^Solve the linear pair: (.+) and (.+)\. Find the value of x:$/);
  if (m) return `रैखिक समीकरण युग्म ${m[1]} और ${m[2]} को हल करें। x का मान ज्ञात करें:`;

  m = q.match(/^Find the (\d+)(?:th|st|nd|rd) term of the AP: (.+)$/);
  if (m) return `समांतर श्रेढ़ी (AP) ${m[2]} का ${m[1]}वाँ पद ज्ञात करें:`;

  m = q.match(/^Find the sum of first (\d+) terms of the AP: (.+)$/);
  if (m) return `समांतर श्रेढ़ी (AP) ${m[2]} के प्रथम ${m[1]} पदों का योगफल ज्ञात करें:`;

  m = q.match(/^In ΔABC, DE ∥ BC with AD = (.+), DB = (.+), and AE = (.+)\. Find EC:$/);
  if (m) return `ΔABC में DE ∥ BC है, जहाँ AD = ${m[1]}, DB = ${m[2]} और AE = ${m[3]} है। EC ज्ञात करें:`;

  m = q.match(/^In a right-angled triangle, the two perpendicular legs measure (.+) and (.+)\. Find the hypotenuse:$/);
  if (m) return `एक समकोण त्रिभुज की दो लंबवत भुजाएँ ${m[1]} और ${m[2]} हैं। इसका कर्ण ज्ञात करें:`;

  m = q.match(/^Find the distance between points A\((.+)\) and B\((.+)\):$/);
  if (m) return `बिंदुओं A(${m[1]}) और B(${m[2]}) के बीच की दूरी ज्ञात करें:`;

  m = q.match(/^What is the x-coordinate of the midpoint of segment joining \((.+)\) and \((.+)\)\?$/);
  if (m) return `बिंदुओं (${m[1]}) और (${m[2]}) को मिलाने वाले रेखाखंड के मध्य-बिंदु का x-निर्देशांक क्या है?`;

  m = q.match(/^Evaluate the exact value of: (.+):$/);
  if (m) return `सही मान ज्ञात करें: ${m[1]}:`;

  m = q.match(/^When the Sun's angle of elevation is (\d+°), a vertical tower casts a shadow of (.+)\. What is the height of the tower\?$/);
  if (m) return `जब सूर्य का उन्नयन कोण ${m[1]} है, तो एक मीनार की छाया ${m[2]} है। मीनार की ऊँचाई क्या होगी?`;

  m = q.match(/^From a point Q at distance (.+) from circle centre O, the tangent length is (.+)\. Find the radius of the circle:$/);
  if (m) return `वृत्त के केंद्र O से ${m[1]} दूर बिंदु Q से स्पर्श रेखा की लंबाई ${m[2]} है। वृत्त की त्रिज्या ज्ञात करें:`;

  m = q.match(/^Using π = 22\/7, find the area of a circle whose radius is (.+):$/);
  if (m) return `π = 22/7 मानकर, ${m[1]} त्रिज्या वाले वृत्त का क्षेत्रफल ज्ञात करें:`;

  m = q.match(/^A cube has edge (.+)\. Find its Volume \(in cm³\):$/);
  if (m) return `एक घन की भुजा ${m[1]} है। इसका आयतन (cm³ में) ज्ञात करें:`;

  m = q.match(/^A cube has edge (.+)\. Find its Total Surface Area \(in cm²\):$/);
  if (m) return `एक घन की भुजा ${m[1]} है। इसका कुल पृष्ठीय क्षेत्रफल (cm² में) ज्ञात करें:`;

  m = q.match(/^If Mean = (.+) and Median = (.+), find the Mode using empirical formula:$/);
  if (m) return `यदि माध्य = ${m[1]} और माध्यक = ${m[2]} है, तो आनुभविक सूत्र से बहुलक ज्ञात करें:`;

  m = q.match(/^Find the class mark \(mid-value\) of the class interval (.+):$/);
  if (m) return `वर्ग अंतराल ${m[1]} का वर्ग चिह्न (मध्य मान) ज्ञात करें:`;

  m = q.match(/^Evaluate \((.+)\)\^\((.+)\):$/);
  if (m) return `(${m[1]})^(${m[2]}) का मान ज्ञात करें:`;

  m = q.match(/^Simplify: (.+) when n = (.+) \(or general value\):$/);
  if (m) return `सरल करें: ${m[1]} जब n = ${m[2]} हो:`;

  m = q.match(/^Simplify \((.+)\):$/);
  if (m) return `सरल करें: (${m[1]}):`;

  m = q.match(/^Find the value of polynomial (.+) at (.+):$/);
  if (m) return `${m[2]} पर बहुपद ${m[1]} का मान ज्ञात करें:`;

  m = q.match(/^Using a² − b² = \(a\+b\)\(a−b\), evaluate (.+):$/);
  if (m) return `a² − b² = (a+b)(a−b) का उपयोग कर ${m[1]} का मान ज्ञात करें:`;

  m = q.match(/^If \((.+)\) is a solution of the equation (.+), find the value of k:$/);
  if (m) return `यदि (${m[1]}) समीकरण ${m[2]} का एक हल है, तो k का मान ज्ञात करें:`;

  m = q.match(/^In a triangle, two angles are (.+) and (.+)\. Find the third angle:$/);
  if (m) return `एक त्रिभुज के दो कोण ${m[1]} और ${m[2]} हैं। तीसरा कोण ज्ञात करें:`;

  m = q.match(/^An arc subtends an angle of (.+) at a point on the remaining circle\. What angle does it subtend at the centre\?$/);
  if (m) return `एक चाप शेष वृत्त के किसी बिंदु पर ${m[1]} का कोण अंतरित करता है। केंद्र पर अंतरित कोण क्या होगा?`;

  m = q.match(/^Find the area of a triangle with sides (.+), (.+), and (.+) using Heron's formula:$/);
  if (m) return `हीरोन के सूत्र से ${m[1]}, ${m[2]} और ${m[3]} भुजाओं वाले त्रिभुज का क्षेत्रफल ज्ञात करें:`;

  m = q.match(/^What is the semi-perimeter \(s\) of a triangle whose sides are (.+), (.+), and (.+)\?$/);
  if (m) return `${m[1]}, ${m[2]} और ${m[3]} भुजाओं वाले त्रिभुज का अर्ध-परिमाप (s) क्या होगा?`;

  m = q.match(/^Find Curved Surface Area of a cone with radius (.+) and slant height (.+) \(use π = 22\/7\):$/);
  if (m) return `${m[1]} त्रिज्या और ${m[2]} तिर्यक ऊँचाई वाले शंकु का वक्र पृष्ठीय क्षेत्रफल ज्ञात करें (π = 22/7):`;

  m = q.match(/^Find the Surface Area of a sphere of radius (.+) \(use π = 22\/7\):$/);
  if (m) return `${m[1]} त्रिज्या वाले गोले का पृष्ठीय क्षेत्रफल ज्ञात करें (π = 22/7):`;

  m = q.match(/^Find the Range of marks: (.+):$/);
  if (m) return `अंकों ${m[1]} का परिसर (Range) ज्ञात करें:`;

  m = q.match(/^Find the Mean of five consecutive numbers: (.+):$/);
  if (m) return `पाँच क्रमागत संख्याओं ${m[1]} का माध्य ज्ञात करें:`;

  return null;
}

function translateWrapperQuestion(q: string, lessonId: string, lessonTitle: string): string | null {
  const hiLesson = toHindiLessonName(lessonId, lessonTitle);

  let m = q.match(/^(.+) is associated with \/ equal to:$/);
  if (m) {
    return `${translateAtom(m[1])} निम्न में से किससे संबंधित / किसके बराबर है?`;
  }

  m = q.match(/^In "([^"]+)", which concept corresponds to "([^"]+)"\?$/);
  if (m) {
    return `"${toHindiLessonName(lessonId, m[1])}" अध्याय में "${translateAtom(m[2])}" किस अवधारणा से संबंधित है?`;
  }

  m = q.match(/^Which statement about (.+) is factually CORRECT\? \(Q-Ref (\d+)\)$/);
  if (m) {
    return `${hiLesson} के बारे में कौन-सा कथन तथ्यात्मक रूप से सही है? (प्र. ${m[2]})`;
  }

  m = q.match(/^Identify the INCORRECT match related to (.+) \(Set (\d+)\):$/);
  if (m) {
    return `${hiLesson} से संबंधित गलत मिलान पहचानें (सेट ${m[2]}):`;
  }

  m = q.match(/^\[Revision Drill #(\d+)\] Regarding (.+), identify the accurate detail for "([^"]+)":$/);
  if (m) {
    return `[अभ्यास #${m[1]}] ${hiLesson} के अंतर्गत "${translateAtom(m[3])}" के लिए सही उत्तर चुनें:`;
  }

  m = q.match(/^Which pair of facts from "([^"]+)" has BOTH items matched correctly\? \(Check #(\d+)\)$/);
  if (m) {
    return `"${hiLesson}" से दोनों सही तथ्यों वाली जोड़ी पहचानें (जाँच #${m[2]}):`;
  }

  return null;
}

function translateNumericalExplanation(exp: string): string | null {
  // ── Physics ──
  let m = exp.match(/^Using f = R \/ 2 = (.+) \/ 2 = (.+)\.$/);
  if (m) return `सूत्र f = R / 2 = ${m[1]} / 2 = ${m[2]}।`;

  m = exp.match(/^P = 1 \/ f\(m\) = 1 \/ (.+) = (.+)\.$/);
  if (m) return `P = 1 / f(m) = 1 / ${m[1]} = ${m[2]}।`;

  m = exp.match(/^\|m\| = v \/ u = (.+) \/ (.+) = (.+)\.$/);
  if (m) return `|m| = v / u = ${m[1]} / ${m[2]} = ${m[3]}।`;

  m = exp.match(/^v = c \/ n = (.+)\.$/);
  if (m) return `v = c / n = ${m[1]}।`;

  m = exp.match(/^For myopia correction, f = −far point = −(.+), so P = (.+)\.$/);
  if (m) return `निकट दृष्टि दोष निवारण हेतु f = −दूर बिंदु = −${m[1]}, अतः P = ${m[2]}।`;

  m = exp.match(/^P = (.+)\.$/);
  if (m && exp.includes("D.")) return `P = ${m[1]}।`;

  m = exp.match(/^Using prism relation δ = i \+ e − A = (.+)\.$/);
  if (m) return `प्रिज्म सूत्र δ = i + e − A = ${m[1]}।`;

  m = exp.match(/^By Ohm's law, V = I × R = (.+)\.$/);
  if (m) return `ओम के नियम से V = I × R = ${m[1]}।`;

  m = exp.match(/^In series, Rₛ = R₁ \+ R₂ \+ R₃ = (.+)\.$/);
  if (m) return `श्रेणीक्रम में Rₛ = R₁ + R₂ + R₃ = ${m[1]}।`;

  m = exp.match(/^1\/Rₚ = (.+) → Rₚ = (.+)\.$/);
  if (m) return `1/Rₚ = ${m[1]} → Rₚ = ${m[2]}।`;

  m = exp.match(/^H = I²Rt = (.+) Joules\.$/);
  if (m) return `H = I²Rt = ${m[1]} जूल।`;

  m = exp.match(/^Power P = V × I = (.+)\.$/);
  if (m) return `शक्ति P = V × I = ${m[1]}।`;

  m = exp.match(/^Each cycle reverses twice, so reversals = (.+) times\.$/);
  if (m) return `प्रत्येक चक्र में 2 बार दिशा बदलती है, अतः दिशा परिवर्तन = ${m[1]} बार।`;

  m = exp.match(/^Current I = P \/ V = (.+)\.$/);
  if (m) return `धारा I = P / V = ${m[1]}।`;

  m = exp.match(/^In series, voltages add up: (.+)\.$/);
  if (m) return `श्रेणीक्रम में वोल्टता जुड़ती है: ${m[1]}।`;

  m = exp.match(/^Heat = mass × calorific value = (.+)\.$/);
  if (m) return `ऊष्मा = द्रव्यमान × कैलोरी मान = ${m[1]}।`;

  m = exp.match(/^(\d+) × \(5\/18\) = (.+)\.$/);
  if (m) return `${m[1]} × (5/18) = ${m[2]}।`;

  m = exp.match(/^v = u \+ at = (.+)\.$/);
  if (m) return `v = u + at = ${m[1]}।`;

  m = exp.match(/^s = ut \+ ½at² = (.+)\.$/);
  if (m) return `s = ut + ½at² = ${m[1]}।`;

  m = exp.match(/^F = m × a = (.+)\.$/);
  if (m) return `F = m × a = ${m[1]}।`;

  m = exp.match(/^By momentum conservation, M·V = m·v → V = (.+)\.$/);
  if (m) return `संवेग संरक्षण से M·V = m·v → V = ${m[1]}।`;

  m = exp.match(/^Wₑ = (.+); on Moon Wₘ = Wₑ \/ 6 = (.+)\.$/);
  if (m) return `पृथ्वी पर भार Wₑ = ${m[1]}; चंद्रमा पर Wₘ = Wₑ / 6 = ${m[2]}।`;

  m = exp.match(/^Pressure P = Thrust \/ Area = (.+)\.$/);
  if (m) return `दाब P = प्रणोद / क्षेत्रफल = ${m[1]}।`;

  m = exp.match(/^KE = ½mv² = (.+)\.$/);
  if (m) return `गतिज ऊर्जा KE = ½mv² = ${m[1]}।`;

  m = exp.match(/^PE = mgh = (.+)\.$/);
  if (m) return `स्थितिज ऊर्जा PE = mgh = ${m[1]}।`;

  m = exp.match(/^Wave speed v = ν × λ = (.+)\.$/);
  if (m) return `तरंग चाल v = ν × λ = ${m[1]}।`;

  m = exp.match(/^Depth d = \(v × t\) \/ 2 = (.+)\.$/);
  if (m) return `गहराई d = (v × t) / 2 = ${m[1]}।`;

  // ── Chemistry ──
  if (exp === "3Fe + 4H₂O → Fe₃O₄ + 4H₂.") return "संतुलित समीकरण: 3Fe + 4H₂O → Fe₃O₄ + 4H₂।";
  m = exp.match(/^2H₂ \+ O₂ → 2H₂O, so a=(\d+), b=(\d+) -> sum=(\d+)\.$/);
  if (m) return `2H₂ + O₂ → 2H₂O, अतः a=${m[1]}, b=${m[2]} → योग = ${m[3]}।`;
  m = exp.match(/^(\d+)\s+SO₂ \+ (\d+)\s+SO₃ = (\d+) gas molecules\.$/);
  if (m) return `${m[1]} SO₂ + ${m[2]} SO₃ = कुल ${m[3]} गैस अणु।`;
  if (/^(N₂|2KClO₃|2Al|CH₄|2Pb|MnO₂|2Na|C₃H₈|2Cu)/.test(exp)) {
    return exp.replace(/, so (\d+) \+ (\d+) = (\d+)\./, ", अतः $1 + $2 = $3।").replace(/\.$/, "।");
  }
  m = exp.match(/^Strong gastric acid has pH around (.+)\.$/);
  if (m) return `प्रबल जठर अम्ल (HCl) का pH लगभग ${m[1]} होता है।`;
  m = exp.match(/^Lemon juice is acidic with pH ~(.+)\.$/);
  if (m) return `नींबू का रस अम्लीय होता है, इसका pH लगभग ${m[1]} है।`;
  m = exp.match(/^Pure neutral water has pH = (.+)\.$/);
  if (m) return `शुद्ध उदासीन जल का pH = ${m[1]} होता है।`;
  m = exp.match(/^Milk of magnesia is mild base with pH ~(.+)\.$/);
  if (m) return `मिल्क ऑफ मैग्नीशिया दुर्बल क्षारक है, इसका pH लगभग ${m[1]} होता है।`;
  m = exp.match(/^Strong 1M NaOH sits at the alkaline top pH (.+)\.$/);
  if (m) return `प्रबल 1M NaOH क्षारीय स्केल के शीर्ष pH ${m[1]} पर होता है।`;
  m = exp.match(/^pH = −log₁₀\((.+)\) = (\d+) \(Basic\)\.$/);
  if (m) return `pH = −log₁₀(${m[1]}) = ${m[2]} (क्षारीय)।`;
  m = exp.match(/^pH = −log₁₀\((.+)\) = (\d+)\.$/);
  if (m) return `pH = −log₁₀(${m[1]}) = ${m[2]}।`;
  m = exp.match(/^Washing soda is (.+)\.$/);
  if (m) return `धोने के सोडा का सूत्र ${m[1]} है।`;
  m = exp.match(/^Blue vitriol is (.+)\.$/);
  if (m) return `नीले थोथे (कॉपर सल्फेट) का सूत्र ${m[1]} है।`;
  m = exp.match(/^Gypsum is (.+)\.$/);
  if (m) return `जिप्सम का सूत्र ${m[1]} है।`;

  m = exp.match(/^Using Alkane formula CₙH₂ₙ₊₂ for n = (\d+): H = (.+)\.$/);
  if (m) return `ऐल्केन सूत्र CₙH₂ₙ₊₂ में n = ${m[1]} रखने पर: H = ${m[2]}।`;

  m = exp.match(/^Max capacity = 2n² = (.+) electrons\.$/);
  if (m) return `अधिकतम क्षमता = 2n² = ${m[1]} इलेक्ट्रॉन।`;

  m = exp.match(/^([\d,\s]+) -> (\d+) valence electrons?$/);
  if (m) return `इलेक्ट्रॉनिक विन्यास ${m[1]} → ${m[2]} संयोजी इलेक्ट्रॉन।`;
  m = exp.match(/^([\d,\s]+) -> valency (.+)$/);
  if (m) return `इलेक्ट्रॉनिक विन्यास ${m[1]} → संयोजकता ${m[2]}।`;
  m = exp.match(/^([\d,\s]+) -> octet complete, valency = (\d+)$/);
  if (m) return `इलेक्ट्रॉनिक विन्यास ${m[1]} → अष्टक पूर्ण, संयोजकता = ${m[2]}।`;

  m = exp.match(/^T\(K\) = (.+)\.$/);
  if (m) return `T(K) = ${m[1]}।`;

  m = exp.match(/^Total mass = (.+); % = (.+)\.$/);
  if (m) return `कुल द्रव्यमान = ${m[1]}; प्रतिशत = ${m[2]}।`;

  m = exp.match(/^Summing standard atomic masses gives (.+)\.$/);
  if (m) return `मानक परमाणु द्रव्यमानों को जोड़ने पर ${m[1]} प्राप्त होता है।`;

  m = exp.match(/^Moles n = given mass \/ molar mass = (.+) moles\.$/);
  if (m) return `मोल n = दिया गया द्रव्यमान / मोलर द्रव्यमान = ${m[1]} मोल।`;

  m = exp.match(/^Mass Number A = Protons \+ Neutrons = (.+)\.$/);
  if (m) return `द्रव्यमान संख्या A = प्रोटॉन + न्यूट्रॉन = ${m[1]}।`;

  // ── Biology ──
  m = exp.match(/^(\d+) atria \+ (\d+) ventricles = (\d+) chambers\.$/);
  if (m) return `${m[1]} अलिंद + ${m[2]} निलय = ${m[3]} कोष्ठ।`;
  if (exp === "Fishes have 2-chambered hearts (single circulation).") {
    return "मछलियों में 2 कोष्ठीय हृदय होता है (एकल परिसंचरण)।";
  }
  if (exp === "Amphibians & most reptiles have 3-chambered hearts.") {
    return "उभयचर और अधिकांश सरीसृपों में 3 कोष्ठीय हृदय होता है।";
  }
  m = exp.match(/^Aerobic respiration yields ~(\d+) ATP vs only (\d+) ATP in anaerobic\.$/);
  if (m) return `वायवीय श्वसन में ~${m[1]} ATP बनते हैं जबकि अवायवीय में केवल ${m[2]} ATP।`;
  m = exp.match(/^Anaerobic fermentation produces only (\d+) ATP\.$/);
  if (m) return `अवायवीय किण्वन में केवल ${m[1]} ATP बनते हैं।`;
  m = exp.match(/^Glucose C₆H₁₂O₆ has (\d+) carbon atoms\.$/);
  if (m) return `ग्लूकोज C₆H₁₂O₆ में ${m[1]} कार्बन परमाणु होते हैं।`;
  m = exp.match(/^Glycolysis splits 6-C glucose into two (\d+)-C pyruvate molecules\.$/);
  if (m) return `ग्लाइकोलाइसिस 6-कार्बन ग्लूकोज को दो ${m[1]}-कार्बन पायरुवेट अणुओं में तोड़ता है।`;
  m = exp.match(/^Average normal heart rate is (\d+) beats\/min\.$/);
  if (m) return `सामान्य औसत हृदय स्पंदन दर ${m[1]} धड़कन/मिनट होती है।`;
  m = exp.match(/^Normal BP is (.+) mm Hg\.$/);
  if (m) return `सामान्य रक्तचाप ${m[1]} mm Hg होता है।`;
  m = exp.match(/^Deer gets 10% \((.+)\), and Lion gets 10% of Deer = (.+)\.$/);
  if (m) return `हिरण को 10% (${m[1]}) तथा शेर को हिरण का 10% = ${m[2]} प्राप्त होता है।`;

  // ── History & Geography ──
  if (exp === "Gujarat, Rajasthan, MP, Chhattisgarh, Jharkhand, WB, Tripura, Mizoram (8 states).") {
    return "गुजरात, राजस्थान, मध्य प्रदेश, छत्तीसगढ़, झारखंड, पश्चिम बंगाल, त्रिपुरा, मिज़ोरम (8 राज्य)।";
  }
  if (exp === "India has 28 States and 8 Union Territories.") {
    return "भारत में 28 राज्य और 8 केंद्र शासित प्रदेश हैं।";
  }
  if (exp === "India currently has 8 Union Territories.") {
    return "भारत में वर्तमान में 8 केंद्र शासित प्रदेश हैं।";
  }
  if (exp === "Russia, Canada, USA, China, Brazil, Australia, then India (7th).") {
    return "रूस, कनाडा, अमेरिका, चीन, ब्राज़ील, ऑस्ट्रेलिया के बाद भारत (7वाँ स्थान)।";
  }
  if (exp === "~30° longitude × 4 min = 120 min = 2 hours.") {
    return "~30° देशांतर × 4 मिनट = 120 मिनट = 2 घंटे।";
  }

  // ── Polity & Economics ──
  if (exp === "India is divided into 543 parliamentary constituencies for Lok Sabha.") {
    return "लोकसभा के लिए भारत को 543 संसदीय निर्वाचन क्षेत्रों में बाँटा गया है।";
  }
  if (exp === "Under 61st Amendment, citizens aged 18+ can vote.") {
    return "61वें संविधान संशोधन के तहत 18 वर्ष या अधिक आयु के नागरिक मतदान कर सकते हैं।";
  }
  if (exp === "Minimum age for Lok Sabha/Vidhan Sabha is 25 years.") {
    return "लोकसभा/विधानसभा चुनाव के लिए न्यूनतम आयु 25 वर्ष है।";
  }
  if (exp === "Rajya Sabha candidates must be at least 30 years old.") {
    return "राज्यसभा उम्मीदवार की आयु कम से कम 30 वर्ष होनी चाहिए।";
  }
  if (exp === "President/Vice-President minimum age is 35 years.") {
    return "राष्ट्रपति/उपराष्ट्रपति पद के लिए न्यूनतम आयु 35 वर्ष है।";
  }
  if (exp === "General elections are held every 5 years.") {
    return "आम चुनाव प्रत्येक 5 वर्ष में होते हैं।";
  }
  if (exp === "Currently 84 seats are reserved for SC in Lok Sabha.") {
    return "वर्तमान में लोकसभा में अनुसूचित जाति (SC) के लिए 84 सीटें आरक्षित हैं।";
  }
  if (exp === "Currently 47 seats are reserved for ST in Lok Sabha.") {
    return "वर्तमान में लोकसभा में अनुसूचित जनजाति (ST) के लिए 47 सीटें आरक्षित हैं।";
  }

  // ── Mathematics ──
  m = exp.match(/^Prime factorisation gives HCF\((.+)\) = (.+)\.$/);
  if (m) return `अभाज्य गुणनखंडन से HCF(${m[1]}) = ${m[2]}।`;

  m = exp.match(/^LCM = (.+)\.$/);
  if (m) return `LCM = ${m[1]}।`;

  m = exp.match(/^(.+), so remainder r = (.+)\.$/);
  if (m) return `${m[1]}, अतः शेषफल r = ${m[2]}।`;

  m = exp.match(/^Sum α \+ β = (.+)\.$/);
  if (m) return `शून्यकों का योगफल α + β = ${m[1]}।`;

  m = exp.match(/^Product αβ = (.+)\.$/);
  if (m) return `शून्यकों का गुणनफल αβ = ${m[1]}।`;

  m = exp.match(/^Adding both equations gives (.+)\.$/);
  if (m) return `दोनों समीकरणों को जोड़ने पर ${m[1]}।`;

  m = exp.match(/^By Thales Theorem, (.+)\.$/);
  if (m) return `थेल्स प्रमेय से, ${m[1]}।`;

  m = exp.match(/^Hypotenuse = (.+)\.$/);
  if (m) return `कर्ण = ${m[1]}।`;

  m = exp.match(/^d = (.+) units\.$/);
  if (m) return `दूरी d = ${m[1]} मात्रक।`;

  m = exp.match(/^Midpoint x = (.+)\.$/);
  if (m) return `मध्य-बिंदु x = ${m[1]}।`;

  m = exp.match(/^tan 45° = height \/ shadow → (.+)\.$/);
  if (m) return `tan 45° = ऊँचाई / छाया → ${m[1]}।`;

  m = exp.match(/^Since OT ⊥ PQ, r = (.+)\.$/);
  if (m) return `चूँकि OT ⊥ PQ, त्रिज्या r = ${m[1]}।`;

  m = exp.match(/^Area = (.+)\.$/);
  if (m) return `क्षेत्रफल = ${m[1]}।`;

  m = exp.match(/^Volume of cube = (.+)\.$/);
  if (m) return `घन का आयतन = ${m[1]}।`;

  m = exp.match(/^TSA of cube = (.+)\.$/);
  if (m) return `घन का कुल पृष्ठीय क्षेत्रफल = ${m[1]}।`;

  m = exp.match(/^Mode = (.+)\.$/);
  if (m) return `बहुलक = ${m[1]}।`;

  m = exp.match(/^Class mark = (.+)\.$/);
  if (m) return `वर्ग चिह्न = ${m[1]}।`;

  m = exp.match(/^√a × √a = a, so (.+)\.$/);
  if (m) return `√a × √a = a, अतः ${m[1]}।`;

  m = exp.match(/^Third angle = (.+)\.$/);
  if (m) return `तीसरा कोण = ${m[1]}।`;

  m = exp.match(/^Angle at centre = 2 × angle at circumference = (.+)\.$/);
  if (m) return `केंद्र पर कोण = 2 × परिधि पर कोण = ${m[1]}।`;

  m = exp.match(/^s = (\d+); Area = (.+)\.$/);
  if (m) return `अर्ध-परिमाप s = ${m[1]}; क्षेत्रफल = ${m[2]}।`;

  m = exp.match(/^s = \((.+)\) \/ 2 = (.+)\.$/);
  if (m) return `अर्ध-परिमाप s = (${m[1]}) / 2 = ${m[2]}।`;

  m = exp.match(/^CSA = πrl = (.+)\.$/);
  if (m) return `वक्र पृष्ठीय क्षेत्रफल CSA = πrl = ${m[1]}।`;

  m = exp.match(/^SA = 4πr² = (.+)\.$/);
  if (m) return `पृष्ठीय क्षेत्रफल SA = 4πr² = ${m[1]}।`;

  m = exp.match(/^Range = Highest − Lowest = (.+)\.$/);
  if (m) return `परिसर (Range) = अधिकतम − न्यूनतम = ${m[1]}।`;

  m = exp.match(/^Mean of symmetric consecutive numbers is the middle term = (.+)\.$/);
  if (m) return `क्रमागत सममित संख्याओं का माध्य बीच का पद होता है = ${m[1]}।`;

  // Pure formula math explanations like D = ..., aₙ = ..., Sₙ = ..., p(x) = ... (never prose facts)
  if (
    /^(?:D =|aₙ =|Sₙ =|p\(|[\d−(])/.test(exp) &&
    !/[a-zA-Z]{3,}/.test(exp.replace(/\b(?:sin|cos|tan|cot|sec|cosec)\b/gi, ""))
  ) {
    return exp.replace(/\.$/, "।");
  }

  return null;
}

function splitColonFactExp(body: string): [string, string] | null {
  const sep = ": ";
  let idx = body.indexOf(sep);
  while (idx !== -1) {
    const left = body.slice(0, idx);
    const right = body.slice(idx + sep.length);
    if (ATOM_HINDI[left] || ATOM_HINDI[right]) {
      return [left, right];
    }
    idx = body.indexOf(sep, idx + sep.length);
  }
  idx = body.indexOf(sep);
  if (idx !== -1) {
    return [body.slice(0, idx), body.slice(idx + sep.length)];
  }
  return null;
}

function translateExplanation(exp: string, lessonId: string, lessonTitle: string): string {
  // 1. Direct curated explanation
  const direct = DIRECT_EXPLANATION_HINDI[exp];
  if (direct) return direct;

  // 2. Numerical explanation
  const numExp = translateNumericalExplanation(exp);
  if (numExp) return numExp;

  // 3. Reverse recall: `"${fact.answer}" directly refers to ${fact.term}.`
  let m = exp.match(/^"([^"]+)" directly refers to (.+)\.$/);
  if (m) {
    return `"${translateAtom(m[1])}" का सीधा संबंध "${translateAtom(m[2])}" से है।`;
  }

  // 4. Odd match: `Actually, ${f1.term} is ${f1.answer}, whereas the other three pairs are correct.`
  m = exp.match(/^Actually, (.+), whereas the other three pairs are correct\.$/);
  if (m) {
    const core = m[1];
    // Split on " is " trying exact ATOM_HINDI matches first
    const sep = " is ";
    // Pass 1: both left and right exist in ATOM_HINDI
    let idx = core.indexOf(sep);
    while (idx !== -1) {
      const left = core.slice(0, idx);
      const right = core.slice(idx + sep.length);
      if (ATOM_HINDI[left] && ATOM_HINDI[right]) {
        return `सही तथ्य: ${translateAtom(left)} → ${translateAtom(right)} है, जबकि अन्य तीनों मिलान सही हैं।`;
      }
      idx = core.indexOf(sep, idx + sep.length);
    }
    // Pass 2: at least one side exists in ATOM_HINDI (handles numeric/symbolic answers like "5.6" when term contains " is ")
    idx = core.indexOf(sep);
    while (idx !== -1) {
      const left = core.slice(0, idx);
      const right = core.slice(idx + sep.length);
      if (ATOM_HINDI[left] || ATOM_HINDI[right]) {
        return `सही तथ्य: ${translateAtom(left)} → ${translateAtom(right)} है, जबकि अन्य तीनों मिलान सही हैं।`;
      }
      idx = core.indexOf(sep, idx + sep.length);
    }
    const firstIs = core.indexOf(sep);
    if (firstIs !== -1) {
      const left = core.slice(0, firstIs);
      const right = core.slice(firstIs + sep.length);
      return `सही तथ्य: ${translateAtom(left)} → ${translateAtom(right)} है, जबकि अन्य तीनों मिलान सही हैं।`;
    }
  }

  // 5. Dual fact check: `Both ${f1.term} → ${f1.answer} and ${f2.term} → ${f2.answer} are accurate NCERT/BSEB facts.`
  m = exp.match(/^Both (.+) are accurate NCERT\/BSEB facts\.$/);
  if (m) {
    const inner = m[1];
    const parts = inner.split(" and ");
    // First pass: require BOTH sides of both facts to exist in ATOM_HINDI (handles "and" inside a term/answer)
    for (let i = 1; i < parts.length; i++) {
      const h1 = parts.slice(0, i).join(" and ");
      const h2 = parts.slice(i).join(" and ");
      if (h1.includes(" → ") && h2.includes(" → ")) {
        const p1 = splitArrowPair(h1);
        const p2 = splitArrowPair(h2);
        if (
          p1 &&
          p2 &&
          ATOM_HINDI[p1[0]] &&
          ATOM_HINDI[p1[1]] &&
          ATOM_HINDI[p2[0]] &&
          ATOM_HINDI[p2[1]]
        ) {
          return `दोनों तथ्य "${translateAtom(p1[0])} → ${translateAtom(p1[1])}" और "${translateAtom(p2[0])} → ${translateAtom(p2[1])}" NCERT/BSEB के अनुसार सही हैं।`;
        }
      }
    }
    // Fallback pass if one side is numeric/symbolic not in ATOM_HINDI
    for (let i = 1; i < parts.length; i++) {
      const h1 = parts.slice(0, i).join(" and ");
      const h2 = parts.slice(i).join(" and ");
      if (h1.includes(" → ") && h2.includes(" → ")) {
        const p1 = splitArrowPair(h1);
        const p2 = splitArrowPair(h2);
        if (p1 && p2 && (ATOM_HINDI[p1[0]] || ATOM_HINDI[p1[1]]) && (ATOM_HINDI[p2[0]] || ATOM_HINDI[p2[1]])) {
          return `दोनों तथ्य "${translateAtom(p1[0])} → ${translateAtom(p1[1])}" और "${translateAtom(p2[0])} → ${translateAtom(p2[1])}" NCERT/BSEB के अनुसार सही हैं।`;
        }
      }
    }
  }

  // 6. Statement check: `${f1.term} correctly matches ${f1.answer}.`
  m = exp.match(/^(.+) correctly matches (.+)\.$/);
  if (m) {
    return `${translateAtom(m[1])} का सही मिलान "${translateAtom(m[2])}" है।`;
  }

  // 7. Forward fact: `${fact.term}: ${fact.answer} (${lessonTitle}).`
  const lessonSuffix = ` (${lessonTitle}).`;
  if (exp.endsWith(lessonSuffix)) {
    const body = exp.slice(0, -lessonSuffix.length);
    const pair = splitColonFactExp(body);
    const hiLesson = toHindiLessonName(lessonId, lessonTitle);
    if (pair) {
      return `${translateAtom(pair[0])}: ${translateAtom(pair[1])} (${hiLesson})।`;
    }
  }

  // 8. Drill fact: `${f1.term}: ${f1.answer}.`
  if (exp.endsWith(".")) {
    const body = exp.slice(0, -1);
    const pair = splitColonFactExp(body);
    if (pair) {
      return `${translateAtom(pair[0])}: ${translateAtom(pair[1])}।`;
    }
  }

  return translateAtom(exp);
}

export function localizeBoardQuestion(
  q: BoardMcqQuestion,
  lang: PracticeLang
): BoardMcqQuestion {
  if (lang === "en" || q.id.startsWith("bseb_") || q.lessonId.startsWith("bseb_")) {
    return q;
  }

  const hiLessonTitle = toHindiLessonName(q.lessonId, q.lessonTitle);

  // If question is already authored in Hindi/Devanagari (e.g. primary Hindi / 8-format competency bank), keep text intact
  if (/[\u0900-\u097F]/.test(q.question || "")) {
    return {
      ...q,
      lessonTitle: hiLessonTitle,
      subtopic: q.subtopicHi || q.subtopic,
    };
  }

  const translatedPrompt =
    DIRECT_QUESTION_HINDI[q.question] ||
    translateNumericalQuestion(q.question) ||
    translateWrapperQuestion(q.question, q.lessonId, q.lessonTitle) ||
    translateAtom(q.question);

  const translatedOptions = q.options.map((opt) => translateOption(opt)) as [
    string,
    string,
    string,
    string,
  ];

  const translatedExp = translateExplanation(q.explanation, q.lessonId, q.lessonTitle);

  return {
    ...q,
    lessonTitle: hiLessonTitle,
    subtopic: q.subtopicHi || q.subtopic,
    question: translatedPrompt,
    options: translatedOptions,
    explanation: translatedExp,
  };
}

export { translateOrdinalRank };
