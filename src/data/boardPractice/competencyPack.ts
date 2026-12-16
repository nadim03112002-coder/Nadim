import type { BoardClassLevel, BoardMcqQuestion, BoardSubjectId } from "./types";

type CompetencySeed = Omit<
  BoardMcqQuestion,
  "id" | "lessonTitle" | "tag"
> & {
  tag?: string;
};

/**
 * Curated 8-Format NEP / Competitive Competency MCQ Pack across Classes 6-10:
 * 1. DIRECT_MCQ
 * 2. MULTI_STATEMENT (कथन 1 / 2)
 * 3. ASSERTION_REASON (अभिकथन A व कारण R)
 * 4. MATCH_COLUMN (सूची-I / सूची-II)
 * 5. CHRONOLOGICAL (कालानुक्रम / सही क्रम)
 * 6. DATA_SUFFICIENCY (कथन I व II की पर्याप्तता)
 * 7. CASE_STUDY (गद्यांश / Case Study)
 * 8. NEGATIVE_NOT (कौन-सा नहीं / असत्य है)
 */
const COMPETENCY_SEEDS: CompetencySeed[] = [
  // ── POLITY (Drafting Committee, Constitution, Federalism, Democracy) ──────
  {
    classLevel: 8,
    subjectId: "polity",
    lessonId: "c8_pol_1",
    subtopic: "Constituent Assembly & Key Features",
    subtopicHi: "संविधान सभा एवं मुख्य विशेषताएँ",
    questionType: "DIRECT_MCQ",
    question: "भारत के संविधान की प्रारूप समिति (Drafting Committee) के अध्यक्ष कौन थे?",
    options: [
      "डॉ. राजेंद्र प्रसाद",
      "डॉ. बी. आर. अम्बेडकर",
      "जवाहरलाल नेहरू",
      "सरदार वल्लभभाई पटेल",
    ],
    correctIndex: 1,
    explanation:
      "संविधान सभा की प्रारूप समिति (Drafting Committee) के अध्यक्ष डॉ. भीमराव अम्बेडकर थे। इसका गठन 29 अगस्त 1947 को किया गया था।",
    tag: "Direct MCQ",
  },
  {
    classLevel: 9,
    subjectId: "polity",
    lessonId: "c9_pol_2",
    subtopic: "Making of the Indian Constitution",
    subtopicHi: "भारतीय संविधान का निर्माण",
    questionType: "DIRECT_MCQ",
    question: "भारत के संविधान की प्रारूप समिति (Drafting Committee) के अध्यक्ष कौन थे?",
    options: [
      "डॉ. राजेंद्र प्रसाद",
      "डॉ. बी. आर. अम्बेडकर",
      "जवाहरलाल नेहरू",
      "सरदार वल्लभभाई पटेल",
    ],
    correctIndex: 1,
    explanation:
      "संविधान सभा की प्रारूप समिति (Drafting Committee) के अध्यक्ष डॉ. भीमराव अम्बेडकर थे। इसका गठन 29 अगस्त 1947 को किया गया था।",
    tag: "Competency MCQ",
  },
  {
    classLevel: 10,
    subjectId: "polity",
    lessonId: "c10_pol_2",
    subtopic: "Three Legislative Lists (Union, State, Concurrent)",
    subtopicHi: "तीन सूचियाँ (संघ, राज्य एवं समवर्ती सूची)",
    questionType: "MULTI_STATEMENT",
    question: "भारतीय संघवाद की तीन सूचियों के संदर्भ में निम्नलिखित कथनों पर विचार कीजिए:\nउपर्युक्त कथनों में से कौन-सा/से सही है/हैं?",
    statements: [
      "1. रक्षा, बैंकिंग और रेल संघ सूची (Union List) के विषय हैं जिन पर केवल संसद कानून बनाती है।",
      "2. शिक्षा और वन समवर्ती सूची में आते हैं; टकराव होने पर राज्य सरकार का कानून मान्य होता है।",
    ],
    options: ["केवल 1", "केवल 2", "1 और 2 दोनों", "न तो 1 और न ही 2"],
    correctIndex: 0,
    explanation:
      "कथन 1 सही है। कथन 2 गलत है क्योंकि समवर्ती सूची में केंद्र व राज्य के कानूनों में टकराव होने पर केंद्र सरकार का कानून मान्य होता है।",
    tag: "Multi-Statement",
  },
  {
    classLevel: 10,
    subjectId: "polity",
    lessonId: "c10_pol_1",
    subtopic: "Belgium vs Sri Lanka Case Studies",
    subtopicHi: "बेल्जियम व श्रीलंका का तुलनात्मक अध्ययन",
    questionType: "CASE_STUDY",
    passage:
      "बेल्जियम में 59% लोग डच और 40% फ्रेंच बोलते थे। 1970–1993 के बीच संविधान में चार संशोधन कर केंद्र में दोनों भाषी मंत्रियों की संख्या बराबर की गई और 'सामुदायिक सरकार' बनाई गई। इसके विपरीत श्रीलंका में 1956 में केवल सिंहली को राजभाषा बनाकर बहुसंख्यकवाद थोपा गया।",
    question: "गद्यांश के आधार पर, बेल्जियम में गृहयुद्ध क्यों टल गया जबकि श्रीलंका में संघर्ष हुआ?",
    options: [
      "बेल्जियम ने सभी भाषाई समूहों के बीच सत्ता की साझेदारी अपनाई",
      "बेल्जियम ने केवल डच भाषा को अनिवार्य बनाया",
      "श्रीलंका ने सामुदायिक सरकार का मॉडल अपनाया",
      "बेल्जियम की आबादी बहुत अधिक थी",
    ],
    correctIndex: 0,
    explanation:
      "बेल्जियम ने विविधता का सम्मान करते हुए सत्ता की साझेदारी की, जबकि श्रीलंका के बहुसंख्यकवाद से तमिलों में अलगाव बढ़ा।",
    tag: "Case Study",
  },
  {
    classLevel: 7,
    subjectId: "polity",
    lessonId: "c7_pol_2",
    subtopic: "Legislature, Chief Minister & Governor",
    subtopicHi: "विधानमंडल, मुख्यमंत्री व राज्यपाल",
    questionType: "NEGATIVE_NOT",
    question: "राज्य सरकार की कार्यप्रणाली के संदर्भ में निम्नलिखित में से कौन-सा कथन सही नहीं है?",
    options: [
      "विधायक (MLA) का चुनाव जनता सीधे मतदान द्वारा करती है",
      "बहुमत दल का नेता सामान्यतः मुख्यमंत्री नियुक्त होता है",
      "राज्य का राज्यपाल 5 वर्षों के लिए जनता द्वारा सीधे चुना जाता है",
      "विधानसभा में जनता के चुने हुए प्रतिनिधि प्रश्न पूछ सकते हैं",
    ],
    correctIndex: 2,
    explanation:
      "राज्यपाल का चुनाव जनता द्वारा नहीं होता, बल्कि उनकी नियुक्ति केंद्र सरकार/राष्ट्रपति द्वारा की जाती है।",
    tag: "Negative Trap",
  },

  // ── ECONOMICS (RBI ₹1 note, GDP, Credit, Consumer Rights) ─────────────────
  {
    classLevel: 10,
    subjectId: "economics",
    lessonId: "c10_eco_3",
    subtopic: "Deposits, Demand Drafts/Cheques & RBI Role",
    subtopicHi: "बैंक जमा, चेक एवं भारतीय रिजर्व बैंक (RBI)",
    questionType: "MULTI_STATEMENT",
    question: "भारतीय रिजर्व बैंक (RBI) के संदर्भ में निम्नलिखित कथनों पर विचार कीजिए:\nउपर्युक्त कथनों में से कौन-सा/से सही है/हैं?",
    statements: [
      "1. यह भारत का केंद्रीय बैंक है और मौद्रिक नीति तैयार करता है।",
      "2. यह भारत में एक रुपये के नोट और सिक्के जारी करता है।",
    ],
    options: ["केवल 1", "केवल 2", "1 और 2 दोनों", "न तो 1 और न ही 2"],
    correctIndex: 0,
    explanation:
      "कथन 1 सही है। कथन 2 गलत है क्योंकि ₹1 का नोट और सभी सिक्के भारत सरकार के वित्त मंत्रालय द्वारा जारी किए जाते हैं, जबकि अन्य सभी करेंसी नोट RBI जारी करता है।",
    tag: "Multi-Statement",
  },
  {
    classLevel: 10,
    subjectId: "economics",
    lessonId: "c10_eco_5",
    subtopic: "Quality Marks (ISI, Agmark, Hallmark)",
    subtopicHi: "मानक चिह्न (ISI, एगमार्क, हॉलमार्क)",
    questionType: "MATCH_COLUMN",
    question: "सूची-I (उत्पाद श्रेणी) को सूची-II (प्रमाणन चिह्न) से सुमेलित कीजिए:",
    matchColumns: {
      list1Title: "सूची-I (उत्पाद)",
      list2Title: "सूची-II (चिह्न)",
      rows: [
        { leftKey: "a", leftText: "प्रेशर कुकर / बिजली के तार", rightKey: "1", rightText: "हॉलमार्क (Hallmark)" },
        { leftKey: "b", leftText: "शहद, आटा व सरसों तेल", rightKey: "2", rightText: "ISI चिह्न" },
        { leftKey: "c", leftText: "सोने के आभूषण", rightKey: "3", rightText: "एगमार्क (Agmark)" },
        { leftKey: "d", leftText: "अंतर्राष्ट्रीय गुणवत्ता प्रबंधन", rightKey: "4", rightText: "ISO" },
      ],
    },
    options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-2, c-1, d-4", "a-2, b-1, c-4, d-3"],
    correctIndex: 0,
    explanation:
      "औद्योगिक/विद्युत वस्तुओं पर ISI (a-2), कृषि खाद्य पर एगमार्क (b-3), स्वर्ण आभूषण पर हॉलमार्क (c-1) तथा गुणवत्ता प्रबंधन हेतु ISO (d-4) चिह्न होता है।",
    tag: "Match Column",
  },
  {
    classLevel: 9,
    subjectId: "economics",
    lessonId: "c9_eco_2",
    subtopic: "Education, Health & Unemployment Types",
    subtopicHi: "शिक्षा, स्वास्थ्य एवं बेरोजगारी के प्रकार",
    questionType: "CASE_STUDY",
    passage:
      "एक छोटे किसान के पास 2 हेक्टेयर भूमि है। उस पर परिवार के 7 सदस्य काम करते हैं, जबकि वास्तव में केवल 4 लोगों के श्रम से ही उतनी ही फसल पैदा हो सकती है। शेष 3 लोगों के हटने पर भी कुल उत्पादन में कोई कमी नहीं आती।",
    question: "इस परिवार के शेष 3 सदस्यों की स्थिति किस प्रकार की बेरोजगारी को दर्शाती है?",
    options: [
      "मौसमी बेरोजगारी",
      "प्रच्छन्न (छिपी हुई) बेरोजगारी",
      "शिक्षित बेरोजगारी",
      "औद्योगिक बेरोजगारी",
    ],
    correctIndex: 1,
    explanation:
      "जब आवश्यकता से अधिक लोग काम में लगे दिखते हैं और उनकी सीमांत उत्पादकता शून्य होती है, तो इसे प्रच्छन्न (Disguised) बेरोजगारी कहते हैं।",
    tag: "Case Study",
  },

  // ── PHYSICS (Archimedes / Mercury density, Electricity, Light, Motion) ────
  {
    classLevel: 9,
    subjectId: "physics",
    lessonId: "c9_phy_3",
    subtopic: "Buoyancy, Archimedes Principle & Relative Density",
    subtopicHi: "उत्प्लावन, आर्किमिडीज सिद्धांत व आपेक्षिक घनत्व",
    questionType: "ASSERTION_REASON",
    assertion: "लोहे की कील पानी में डूब जाती है, लेकिन पारे (Mercury) पर तैरती है।",
    reason: "लोहे का घनत्व पानी के घनत्व से अधिक होता है, लेकिन पारे के घनत्व से कम होता है।",
    question: "नीचे दिए गए अभिकथन और कारण पर विचार कीजिए तथा सही विकल्प चुनिए:",
    options: [
      "A और R दोनों सही हैं, और R, A की सही व्याख्या है।",
      "A और R दोनों सही हैं, लेकिन R, A की सही व्याख्या नहीं है।",
      "A सही है, लेकिन R गलत है।",
      "A गलत है, लेकिन R सही है।",
    ],
    correctIndex: 0,
    explanation:
      "लोहे का घनत्व (~7.87 g/cm³) पानी (1 g/cm³) से अधिक है इसलिए कील पानी में डूबती है; परंतु पारे का घनत्व (~13.6 g/cm³) अधिक है, इसलिए कील पारे पर तैरती है।",
    tag: "Assertion & Reason",
  },
  {
    classLevel: 10,
    subjectId: "physics",
    lessonId: "c10_phy_1",
    subtopic: "Mirror Formula & Magnification",
    subtopicHi: "दर्पण सूत्र एवं आवर्धन",
    questionType: "DATA_SUFFICIENCY",
    question: "एक गोलीय दर्पण की फोकस दूरी ज्ञात करने के लिए निम्न कथनों पर विचार कीजिए:",
    statements: [
      "कथन I: दर्पण के ध्रुव से वस्तु की दूरी u = −30 cm है और वास्तविक प्रतिबिंब v = −60 cm पर बनता है।",
      "कथन II: दर्पण की वक्रता त्रिज्या R = −40 cm दी गई है।",
    ],
    options: [
      "केवल कथन I अकेला पर्याप्त है",
      "केवल कथन II अकेला पर्याप्त है",
      "कथन I अकेला या कथन II अकेला दोनों में से कोई भी पर्याप्त है",
      "कथन I और II दोनों मिलकर भी पर्याप्त नहीं हैं",
    ],
    correctIndex: 2,
    explanation:
      "कथन I से दर्पण सूत्र 1/f = 1/v + 1/u से f = −20 cm निकलता है, और कथन II से सीधे f = R/2 = −20 cm प्राप्त होता है — अतः दोनों में से कोई भी कथन अकेला पर्याप्त है।",
    tag: "Data Sufficiency",
  },
  {
    classLevel: 10,
    subjectId: "physics",
    lessonId: "c10_phy_3",
    subtopic: "Ohm's Law & Factors of Resistance (Resistivity)",
    subtopicHi: "ओम का नियम व प्रतिरोध/प्रतिरोधकता",
    questionType: "MATCH_COLUMN",
    question: "सूची-I (भौतिक राशि) को सूची-II (SI मात्रक) से सुमेलित कीजिए:",
    matchColumns: {
      list1Title: "सूची-I (राशि)",
      list2Title: "सूची-II (SI मात्रक)",
      rows: [
        { leftKey: "a", leftText: "विद्युत धारा (I)", rightKey: "1", rightText: "ओम-मीटर (Ω·m)" },
        { leftKey: "b", leftText: "विभवांतर (V)", rightKey: "2", rightText: "ऐम्पियर (A)" },
        { leftKey: "c", leftText: "प्रतिरोधकता (ρ)", rightKey: "3", rightText: "जूल / किलोवाट-घंटा" },
        { leftKey: "d", leftText: "विद्युत ऊर्जा", rightKey: "4", rightText: "वोल्ट (V)" },
      ],
    },
    options: ["a-2, b-4, c-1, d-3", "a-1, b-2, c-3, d-4", "a-2, b-3, c-4, d-1", "a-4, b-2, c-1, d-3"],
    correctIndex: 0,
    explanation: "धारा → ऐम्पियर (a-2), विभवांतर → वोल्ट (b-4), प्रतिरोधकता → Ω·m (c-1), ऊर्जा → जूल (d-3)।",
    tag: "Match Column",
  },

  // ── BIOLOGY (Vitamins Match Column, Life Processes, Cell) ─────────────────
  {
    classLevel: 6,
    subjectId: "biology",
    lessonId: "c6_bio_1",
    subtopic: "Vitamins, Minerals & Deficiency Diseases",
    subtopicHi: "विटामिन, खनिज एवं अभावजन्य रोग",
    questionType: "MATCH_COLUMN",
    question: "सूची-I को सूची-II से सुमेलित कीजिए और दिए गए कूट से सही उत्तर चुनिए:",
    matchColumns: {
      list1Title: "सूची-I (विटामिन)",
      list2Title: "सूची-II (कमी से होने वाला रोग)",
      rows: [
        { leftKey: "a", leftText: "विटामिन A", rightKey: "1", rightText: "स्कर्वी" },
        { leftKey: "b", leftText: "विटामिन B1", rightKey: "2", rightText: "रतौंधी" },
        { leftKey: "c", leftText: "विटामिन C", rightKey: "3", rightText: "बेरी-बेरी" },
        { leftKey: "d", leftText: "विटामिन D", rightKey: "4", rightText: "रिकेट्स" },
      ],
    },
    options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-1, c-2, d-4", "a-2, b-1, c-3, d-4"],
    correctIndex: 0,
    explanation:
      "विटामिन A की कमी से रतौंधी (a-2), विटामिन B1 से बेरी-बेरी (b-3), विटामिन C से स्कर्वी (c-1), और विटामिन D से रिकेट्स (d-4) रोग होता है। अतः सही कूट a-2, b-3, c-1, d-4 है।",
    tag: "Match Column",
  },
  {
    classLevel: 10,
    subjectId: "biology",
    lessonId: "c10_bio_1",
    subtopic: "Transportation (Heart, Blood, Xylem) & Excretion (Nephron)",
    subtopicHi: "परिवहन (हृदय, जाइलम-फ्लोएम) एवं उत्सर्जन (नेफ्रॉन)",
    questionType: "NEGATIVE_NOT",
    question: "मानव पाचन एवं परिवहन तंत्र के विषय में निम्नलिखित में से कौन-सा कथन सही नहीं है?",
    options: [
      "जाइलम जड़ों से पत्तियों तक जल व खनिज ले जाता है",
      "फ्लोएम पत्तियों से भोजन का स्थानांतरण करता है",
      "मनुष्य के हृदय में कुल तीन कोष्ठ होते हैं",
      "वृक्क की संरचनात्मक व क्रियात्मक इकाई नेफ्रॉन है",
    ],
    correctIndex: 2,
    explanation: "स्तनधारी (मानव) हृदय में 4 कोष्ठ (दो अलिंद और दो निलय) होते हैं, तीन नहीं।",
    tag: "Negative Trap",
  },

  // ── CHEMISTRY (Reactions, pH, Metals, Carbon) ─────────────────────────────
  {
    classLevel: 10,
    subjectId: "chemistry",
    lessonId: "c10_che_1",
    subtopic: "Redox, Corrosion & Rancidity",
    subtopicHi: "उपचयन-अपचयन (रेडॉक्स), संक्षारण व विकृतगंधिता",
    questionType: "ASSERTION_REASON",
    assertion: "आलू के चिप्स की थैलियों में ऑक्सीजन हटाकर नाइट्रोजन (N₂) गैस भरी जाती है।",
    reason: "नाइट्रोजन एक कम सक्रिय (प्रतिऑक्सीकारक) गैस है जो वसा/तेल के उपचयन (विकृतगंधिता) को रोकती है।",
    question: "नीचे दिए गए अभिकथन और कारण पर विचार कीजिए तथा सही विकल्प चुनिए:",
    options: [
      "A और R दोनों सही हैं, और R, A की सही व्याख्या है।",
      "A और R दोनों सही हैं, लेकिन R, A की सही व्याख्या नहीं है।",
      "A सही है, लेकिन R गलत है।",
      "A गलत है, लेकिन R सही है।",
    ],
    correctIndex: 0,
    explanation: "तेल-वसा के ऑक्सीकरण से दुर्गंध/स्वाद बदलता है (विकृतगंधिता); N₂ इसे रोकती है।",
    tag: "Assertion & Reason",
  },
  {
    classLevel: 10,
    subjectId: "chemistry",
    lessonId: "c10_che_2",
    subtopic: "Baking Soda, Washing Soda & Plaster of Paris",
    subtopicHi: "बेकिंग सोडा, धोने का सोडा व प्लास्टर ऑफ पेरिस",
    questionType: "MATCH_COLUMN",
    question: "सूची-I (सामान्य नाम) को सूची-II (रासायनिक सूत्र) से सुमेलित कीजिए:",
    matchColumns: {
      list1Title: "सूची-I (यौगिक)",
      list2Title: "सूची-II (सूत्र)",
      rows: [
        { leftKey: "a", leftText: "विरंजक चूर्ण", rightKey: "1", rightText: "NaHCO₃" },
        { leftKey: "b", leftText: "बेकिंग सोडा", rightKey: "2", rightText: "CaOCl₂" },
        { leftKey: "c", leftText: "धोने का सोडा", rightKey: "3", rightText: "CaSO₄·½H₂O" },
        { leftKey: "d", leftText: "प्लास्टर ऑफ पेरिस", rightKey: "4", rightText: "Na₂CO₃·10H₂O" },
      ],
    },
    options: ["a-2, b-1, c-4, d-3", "a-1, b-2, c-3, d-4", "a-2, b-4, c-1, d-3", "a-4, b-1, c-2, d-3"],
    correctIndex: 0,
    explanation: "विरंजक चूर्ण CaOCl₂ (a-2), बेकिंग सोडा NaHCO₃ (b-1), धोने का सोडा Na₂CO₃·10H₂O (c-4), POP CaSO₄·½H₂O (d-3)।",
    tag: "Match Column",
  },

  // ── HISTORY (Chronology of Freedom Struggle, Europe, Harappa) ──────────────
  {
    classLevel: 10,
    subjectId: "history",
    lessonId: "c10_his_2",
    subtopic: "Champaran, Kheda & Non-Cooperation Movement (1920–22)",
    subtopicHi: "चंपारण, खेड़ा व असहयोग आंदोलन (1920–22)",
    questionType: "CHRONOLOGICAL",
    question: "भारतीय स्वतंत्रता संग्राम की निम्नलिखित घटनाओं को उनके सही कालानुक्रम (Chronological Order) में व्यवस्थित कीजिए:\n1. चंपारण सत्याग्रह\n2. असहयोग आंदोलन\n3. सविनय अवज्ञा (दांडी यात्रा)\n4. भारत छोड़ो आंदोलन",
    options: ["1 → 2 → 3 → 4", "2 → 1 → 3 → 4", "1 → 3 → 2 → 4", "4 → 3 → 2 → 1"],
    correctIndex: 0,
    explanation:
      "चंपारण सत्याग्रह (1917), असहयोग आंदोलन (1920), सविनय अवज्ञा/दांडी यात्रा (1930) तथा भारत छोड़ो आंदोलन (1942) — अतः सही कालानुक्रम 1 → 2 → 3 → 4 है।",
    tag: "Chronological",
  },
  {
    classLevel: 8,
    subjectId: "history",
    lessonId: "c8_his_3",
    subtopic: "Gandhian Movements & Independence (1917–1947)",
    subtopicHi: "गांधीवादी आंदोलन व स्वतंत्रता (1917–1947)",
    questionType: "CHRONOLOGICAL",
    question: "भारतीय राष्ट्रीय आंदोलन की घटनाओं को पहले से बाद के सही कालानुक्रम में सजाइए:\n1. जलियाँवाला बाग हत्याकांड (1919)\n2. चौरी-चौरा घटना (1922)\n3. पूना पैक्ट (1932)\n4. भारत छोड़ो आंदोलन (1942)",
    options: ["1 → 2 → 3 → 4", "2 → 1 → 4 → 3", "1 → 3 → 2 → 4", "3 → 1 → 2 → 4"],
    correctIndex: 0,
    explanation: "13 अप्रैल 1919 → फरवरी 1922 → सितंबर 1932 → अगस्त 1942 सही कालानुक्रम है।",
    tag: "Chronological",
  },

  // ── GEOGRAPHY (Soils, Crops, Plate Tectonics) ─────────────────────────────
  {
    classLevel: 10,
    subjectId: "geography",
    lessonId: "c10_geo_3",
    subtopic: "Cropping Seasons (Kharif, Rabi, Zaid)",
    subtopicHi: "शस्य ऋतुएँ (खरीफ, रबी व जायद)",
    questionType: "MULTI_STATEMENT",
    question: "भारत की शस्य ऋतुओं (फसल मौसम) के संबंध में निम्नलिखित कथनों पर विचार कीजिए:\nइनमें से कौन-सा/से कथन सही है/हैं?",
    statements: [
      "1. रबी फसलें अक्टूबर–दिसंबर में बोई जाती हैं (जैसे गेहूँ, चना, सरसों)।",
      "2. धान (चावल) और मक्का मुख्य खरीफ फसलें हैं जो मानसून की शुरुआत में बोई जाती हैं।",
    ],
    options: ["केवल 1", "केवल 2", "1 और 2 दोनों", "न तो 1 और न ही 2"],
    correctIndex: 2,
    explanation: "गेहूँ-सरसों रबी की तथा धान-मक्का खरीफ की प्रमुख फसलें हैं — दोनों कथन सत्य हैं।",
    tag: "Multi-Statement",
  },

  // ── MATHEMATICS (Data Sufficiency & Competency Sums) ──────────────────────
  {
    classLevel: 10,
    subjectId: "mathematics",
    lessonId: "c10_math_1",
    subtopic: "Euclid's Lemma & Fundamental Theorem of Arithmetic",
    subtopicHi: "यूक्लिड प्रमेयिका एवं अंकगणित का आधारभूत प्रमेय",
    questionType: "DATA_SUFFICIENCY",
    question: "दो धनात्मक पूर्णांकों A और B का लघुत्तम समापवर्त्य LCM(A, B) ज्ञात करने के लिए कौन-सा कथन पर्याप्त है?",
    statements: [
      "कथन I: दोनों संख्याओं का गुणनफल A × B = 720 है और HCF(A, B) = 6 है।",
      "कथन II: केवल A = 24 दिया गया है।",
    ],
    options: [
      "केवल कथन I पर्याप्त है",
      "केवल कथन II पर्याप्त है",
      "दोनों I और II मिलकर आवश्यक हैं",
      "कथन I और II दोनों मिलकर भी पर्याप्त नहीं हैं",
    ],
    correctIndex: 0,
    explanation:
      "सूत्र HCF × LCM = A × B से, कथन I अकेला पर्याप्त है: LCM = 720 / 6 = 120।",
    tag: "Data Sufficiency",
  },
  {
    classLevel: 9,
    subjectId: "mathematics",
    lessonId: "c9_math_4",
    subtopic: "Angle Sum & Triangle Congruence",
    subtopicHi: "त्रिभुज का कोण योग व सर्वांगसमता",
    questionType: "ASSERTION_REASON",
    assertion: "किसी त्रिभुज में एक से अधिक समकोण (90°) नहीं हो सकते।",
    reason: "किसी भी त्रिभुज के तीनों अंतःकोणों का योगफल सदैव 180° होता है।",
    question: "निम्नलिखित अभिकथन (A) और कारण (R) पर विचार कीजिए:",
    options: [
      "A और R दोनों सही हैं, और R, A की सही व्याख्या है।",
      "A और R दोनों सही हैं, लेकिन R, A की सही व्याख्या नहीं है।",
      "A सही है, लेकिन R गलत है।",
      "A गलत है, लेकिन R सही है।",
    ],
    correctIndex: 0,
    explanation: "यदि दो कोण 90° हो जाएँ तो उनका योग 180° होगा और तीसरा कोण 0° हो जाएगा, जो असंभव है।",
    tag: "Assertion & Reason",
  },
];

/**
 * Returns competency MCQs matching (classLevel, subjectId, optional lessonId).
 * Automatically clones CBSE items onto their `bseb_` twin lesson IDs when board === 'bseb'
 * (and attaches a BSEB-safe prefixed ID so bookmarks/progress don't collide).
 */
export function getCompetencyPackQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId?: string,
  board: "cbse" | "bseb" = "cbse"
): BoardMcqQuestion[] {
  const normalizedTargetLesson = lessonId ? lessonId.replace(/^bseb_/, "") : undefined;
  return COMPETENCY_SEEDS.filter(
    (q) =>
      q.classLevel === classLevel &&
      q.subjectId === subjectId &&
      (!normalizedTargetLesson || q.lessonId === normalizedTargetLesson)
  ).map((q, idx) => {
    const resolvedLessonId =
      board === "bseb"
        ? lessonId && lessonId.startsWith("bseb_")
          ? lessonId
          : `bseb_${q.lessonId}`
        : q.lessonId;
    return {
      ...q,
      id: `${board === "bseb" ? "bseb_" : ""}comp_${q.lessonId}_${idx + 1}`,
      lessonId: resolvedLessonId,
      lessonTitle: q.subtopic || q.lessonId,
      tag: q.tag || "Competency MCQ",
    };
  });
}
