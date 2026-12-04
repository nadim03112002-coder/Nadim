export type BoardClassLevel = 9 | 10;

export type BoardCategoryId = "science" | "social_science" | "mathematics";

export type BoardSubjectId =
  | "physics"
  | "chemistry"
  | "biology"
  | "history"
  | "geography"
  | "polity"
  | "economics"
  | "mathematics";

export interface BoardCategoryMeta {
  id: BoardCategoryId;
  label: string;
  hindiLabel: string;
  subjects: BoardSubjectId[];
}

export interface BoardSubjectMeta {
  id: BoardSubjectId;
  categoryId: BoardCategoryId;
  name: string;
  hindiName: string;
  accentHex: string;
  shortDesc: string;
}

export interface BoardLessonMeta {
  id: string;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  chapterNo: number;
  title: string;
  hindiTitle: string;
  questionCount: number;
}

export interface BoardMcqQuestion {
  id: string;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  lessonId: string;
  lessonTitle: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  tag: string;
}

export const BOARD_CATEGORIES: BoardCategoryMeta[] = [
  {
    id: "science",
    label: "Science",
    hindiLabel: "विज्ञान",
    subjects: ["physics", "chemistry", "biology"],
  },
  {
    id: "social_science",
    label: "Social Science",
    hindiLabel: "सामाजिक विज्ञान",
    subjects: ["history", "geography", "polity", "economics"],
  },
  {
    id: "mathematics",
    label: "Mathematics",
    hindiLabel: "गणित",
    subjects: ["mathematics"],
  },
];

export const BOARD_SUBJECTS: Record<BoardSubjectId, BoardSubjectMeta> = {
  physics: {
    id: "physics",
    categoryId: "science",
    name: "Physics",
    hindiName: "भौतिकी",
    accentHex: "#0284c7",
    shortDesc: "Laws, formulas, numericals, light & electricity",
  },
  chemistry: {
    id: "chemistry",
    categoryId: "science",
    name: "Chemistry",
    hindiName: "रसायन शास्त्र",
    accentHex: "#7c3aed",
    shortDesc: "Reactions, acids-bases, metals, carbon & atoms",
  },
  biology: {
    id: "biology",
    categoryId: "science",
    name: "Biology",
    hindiName: "जीव विज्ञान",
    accentHex: "#059669",
    shortDesc: "Cells, life processes, genetics, environment",
  },
  history: {
    id: "history",
    categoryId: "social_science",
    name: "History",
    hindiName: "इतिहास",
    accentHex: "#b45309",
    shortDesc: "Revolutions, nationalism, world events & dates",
  },
  geography: {
    id: "geography",
    categoryId: "social_science",
    name: "Geography",
    hindiName: "भूगोल",
    accentHex: "#0d9488",
    shortDesc: "Resources, rivers, agriculture, minerals & maps",
  },
  polity: {
    id: "polity",
    categoryId: "social_science",
    name: "Polity (Civics)",
    hindiName: "नागरिक शास्त्र",
    accentHex: "#2563eb",
    shortDesc: "Democracy, constitution, federalism & parties",
  },
  economics: {
    id: "economics",
    categoryId: "social_science",
    name: "Economics",
    hindiName: "अर्थशास्त्र",
    accentHex: "#ca8a04",
    shortDesc: "Development, sectors, banking, credit & markets",
  },
  mathematics: {
    id: "mathematics",
    categoryId: "mathematics",
    name: "Mathematics",
    hindiName: "गणित",
    accentHex: "#dc2626",
    shortDesc: "Formulas, algebra, trigonometry, geometry & stats",
  },
};

export const BOARD_LESSONS: BoardLessonMeta[] = [
  // ── CLASS 10 PHYSICS ──────────────────────────────────────────────────────
  { id: "c10_phy_1", classLevel: 10, subjectId: "physics", chapterNo: 1, title: "Light: Reflection & Refraction", hindiTitle: "प्रकाश: परावर्तन एवं अपवर्तन", questionCount: 100 },
  { id: "c10_phy_2", classLevel: 10, subjectId: "physics", chapterNo: 2, title: "The Human Eye & Colourful World", hindiTitle: "मानव नेत्र तथा रंगबिरंगा संसार", questionCount: 100 },
  { id: "c10_phy_3", classLevel: 10, subjectId: "physics", chapterNo: 3, title: "Electricity", hindiTitle: "विद्युत", questionCount: 100 },
  { id: "c10_phy_4", classLevel: 10, subjectId: "physics", chapterNo: 4, title: "Magnetic Effects of Electric Current", hindiTitle: "विद्युत धारा के चुंबकीय प्रभाव", questionCount: 100 },
  { id: "c10_phy_5", classLevel: 10, subjectId: "physics", chapterNo: 5, title: "Sources of Energy", hindiTitle: "ऊर्जा के स्रोत", questionCount: 100 },

  // ── CLASS 9 PHYSICS ───────────────────────────────────────────────────────
  { id: "c9_phy_1", classLevel: 9, subjectId: "physics", chapterNo: 1, title: "Motion", hindiTitle: "गति", questionCount: 100 },
  { id: "c9_phy_2", classLevel: 9, subjectId: "physics", chapterNo: 2, title: "Force & Laws of Motion", hindiTitle: "बल तथा गति के नियम", questionCount: 100 },
  { id: "c9_phy_3", classLevel: 9, subjectId: "physics", chapterNo: 3, title: "Gravitation", hindiTitle: "गुरुत्वाकर्षण", questionCount: 100 },
  { id: "c9_phy_4", classLevel: 9, subjectId: "physics", chapterNo: 4, title: "Work & Energy", hindiTitle: "कार्य तथा ऊर्जा", questionCount: 100 },
  { id: "c9_phy_5", classLevel: 9, subjectId: "physics", chapterNo: 5, title: "Sound", hindiTitle: "ध्वनि", questionCount: 100 },

  // ── CLASS 10 CHEMISTRY ────────────────────────────────────────────────────
  { id: "c10_che_1", classLevel: 10, subjectId: "chemistry", chapterNo: 1, title: "Chemical Reactions & Equations", hindiTitle: "रासायनिक अभिक्रियाएँ एवं समीकरण", questionCount: 100 },
  { id: "c10_che_2", classLevel: 10, subjectId: "chemistry", chapterNo: 2, title: "Acids, Bases & Salts", hindiTitle: "अम्ल, क्षारक एवं लवण", questionCount: 100 },
  { id: "c10_che_3", classLevel: 10, subjectId: "chemistry", chapterNo: 3, title: "Metals & Non-metals", hindiTitle: "धातु एवं अधातु", questionCount: 100 },
  { id: "c10_che_4", classLevel: 10, subjectId: "chemistry", chapterNo: 4, title: "Carbon & Its Compounds", hindiTitle: "कार्बन एवं उसके यौगिक", questionCount: 100 },
  { id: "c10_che_5", classLevel: 10, subjectId: "chemistry", chapterNo: 5, title: "Periodic Classification of Elements", hindiTitle: "तत्वों का आवर्त वर्गीकरण", questionCount: 100 },

  // ── CLASS 9 CHEMISTRY ─────────────────────────────────────────────────────
  { id: "c9_che_1", classLevel: 9, subjectId: "chemistry", chapterNo: 1, title: "Matter in Our Surroundings", hindiTitle: "हमारे आस-पास के पदार्थ", questionCount: 100 },
  { id: "c9_che_2", classLevel: 9, subjectId: "chemistry", chapterNo: 2, title: "Is Matter Around Us Pure?", hindiTitle: "क्या हमारे आस-पास के पदार्थ शुद्ध हैं", questionCount: 100 },
  { id: "c9_che_3", classLevel: 9, subjectId: "chemistry", chapterNo: 3, title: "Atoms & Molecules", hindiTitle: "परमाणु एवं अणु", questionCount: 100 },
  { id: "c9_che_4", classLevel: 9, subjectId: "chemistry", chapterNo: 4, title: "Structure of the Atom", hindiTitle: "परमाणु की संरचना", questionCount: 100 },

  // ── CLASS 10 BIOLOGY ──────────────────────────────────────────────────────
  { id: "c10_bio_1", classLevel: 10, subjectId: "biology", chapterNo: 1, title: "Life Processes", hindiTitle: "जैव प्रक्रम", questionCount: 100 },
  { id: "c10_bio_2", classLevel: 10, subjectId: "biology", chapterNo: 2, title: "Control & Coordination", hindiTitle: "नियंत्रण एवं समन्वय", questionCount: 100 },
  { id: "c10_bio_3", classLevel: 10, subjectId: "biology", chapterNo: 3, title: "How Do Organisms Reproduce?", hindiTitle: "जीव जनन कैसे करते हैं", questionCount: 100 },
  { id: "c10_bio_4", classLevel: 10, subjectId: "biology", chapterNo: 4, title: "Heredity & Evolution", hindiTitle: "आनुवंशिकता एवं जैव विकास", questionCount: 100 },
  { id: "c10_bio_5", classLevel: 10, subjectId: "biology", chapterNo: 5, title: "Our Environment & Management", hindiTitle: "हमारा पर्यावरण", questionCount: 100 },

  // ── CLASS 9 BIOLOGY ───────────────────────────────────────────────────────
  { id: "c9_bio_1", classLevel: 9, subjectId: "biology", chapterNo: 1, title: "Fundamental Unit of Life: Cell", hindiTitle: "जीवन की मौलिक इकाई: कोशिका", questionCount: 100 },
  { id: "c9_bio_2", classLevel: 9, subjectId: "biology", chapterNo: 2, title: "Tissues", hindiTitle: "ऊतक", questionCount: 100 },
  { id: "c9_bio_3", classLevel: 9, subjectId: "biology", chapterNo: 3, title: "Diversity in Living Organisms & Health", hindiTitle: "जीवों में विविधता एवं स्वास्थ्य", questionCount: 100 },
  { id: "c9_bio_4", classLevel: 9, subjectId: "biology", chapterNo: 4, title: "Natural Resources & Food Improvement", hindiTitle: "प्राकृतिक संपदा एवं खाद्य सुधार", questionCount: 100 },

  // ── CLASS 10 HISTORY ──────────────────────────────────────────────────────
  { id: "c10_his_1", classLevel: 10, subjectId: "history", chapterNo: 1, title: "Rise of Nationalism in Europe", hindiTitle: "यूरोप में राष्ट्रवाद का उदय", questionCount: 100 },
  { id: "c10_his_2", classLevel: 10, subjectId: "history", chapterNo: 2, title: "Nationalism in India", hindiTitle: "भारत में राष्ट्रवाद", questionCount: 100 },
  { id: "c10_his_3", classLevel: 10, subjectId: "history", chapterNo: 3, title: "The Making of a Global World", hindiTitle: "भूमंडलीकृत विश्व का बनना", questionCount: 100 },
  { id: "c10_his_4", classLevel: 10, subjectId: "history", chapterNo: 4, title: "The Age of Industrialisation", hindiTitle: "औद्योगीकरण का युग", questionCount: 100 },
  { id: "c10_his_5", classLevel: 10, subjectId: "history", chapterNo: 5, title: "Print Culture & Modern World", hindiTitle: "मुद्रण संस्कृति और आधुनिक दुनिया", questionCount: 100 },

  // ── CLASS 9 HISTORY ───────────────────────────────────────────────────────
  { id: "c9_his_1", classLevel: 9, subjectId: "history", chapterNo: 1, title: "The French Revolution", hindiTitle: "फ्रांसीसी क्रांति", questionCount: 100 },
  { id: "c9_his_2", classLevel: 9, subjectId: "history", chapterNo: 2, title: "Socialism in Europe & Russian Revolution", hindiTitle: "यूरोप में समाजवाद एवं रूसी क्रांति", questionCount: 100 },
  { id: "c9_his_3", classLevel: 9, subjectId: "history", chapterNo: 3, title: "Nazism & the Rise of Hitler", hindiTitle: "नात्सीवाद और हिटलर का उदय", questionCount: 100 },
  { id: "c9_his_4", classLevel: 9, subjectId: "history", chapterNo: 4, title: "Forest Society & Colonialism", hindiTitle: "वन्य समाज और उपनिवेशवाद", questionCount: 100 },

  // ── CLASS 10 GEOGRAPHY ────────────────────────────────────────────────────
  { id: "c10_geo_1", classLevel: 10, subjectId: "geography", chapterNo: 1, title: "Resources & Development", hindiTitle: "संसाधन एवं विकास", questionCount: 100 },
  { id: "c10_geo_2", classLevel: 10, subjectId: "geography", chapterNo: 2, title: "Forest, Wildlife & Water Resources", hindiTitle: "वन, वन्यजीव एवं जल संसाधन", questionCount: 100 },
  { id: "c10_geo_3", classLevel: 10, subjectId: "geography", chapterNo: 3, title: "Agriculture", hindiTitle: "कृषि", questionCount: 100 },
  { id: "c10_geo_4", classLevel: 10, subjectId: "geography", chapterNo: 4, title: "Minerals & Energy Resources", hindiTitle: "खनिज तथा ऊर्जा संसाधन", questionCount: 100 },
  { id: "c10_geo_5", classLevel: 10, subjectId: "geography", chapterNo: 5, title: "Manufacturing Industries", hindiTitle: "विनिर्माण उद्योग", questionCount: 100 },
  { id: "c10_geo_6", classLevel: 10, subjectId: "geography", chapterNo: 6, title: "Lifelines of National Economy", hindiTitle: "राष्ट्रीय अर्थव्यवस्था की जीवन रेखाएँ", questionCount: 100 },

  // ── CLASS 9 GEOGRAPHY ─────────────────────────────────────────────────────
  { id: "c9_geo_1", classLevel: 9, subjectId: "geography", chapterNo: 1, title: "India: Size & Location", hindiTitle: "भारत: आकार और स्थिति", questionCount: 100 },
  { id: "c9_geo_2", classLevel: 9, subjectId: "geography", chapterNo: 2, title: "Physical Features of India", hindiTitle: "भारत का भौतिक स्वरूप", questionCount: 100 },
  { id: "c9_geo_3", classLevel: 9, subjectId: "geography", chapterNo: 3, title: "Drainage & River Systems", hindiTitle: "अपवाह तंत्र", questionCount: 100 },
  { id: "c9_geo_4", classLevel: 9, subjectId: "geography", chapterNo: 4, title: "Climate", hindiTitle: "जलवायु", questionCount: 100 },
  { id: "c9_geo_5", classLevel: 9, subjectId: "geography", chapterNo: 5, title: "Natural Vegetation, Wildlife & Population", hindiTitle: "प्राकृतिक वनस्पति तथा जनसंख्या", questionCount: 100 },

  // ── CLASS 10 POLITY ───────────────────────────────────────────────────────
  { id: "c10_pol_1", classLevel: 10, subjectId: "polity", chapterNo: 1, title: "Power Sharing", hindiTitle: "सत्ता की साझेदारी", questionCount: 100 },
  { id: "c10_pol_2", classLevel: 10, subjectId: "polity", chapterNo: 2, title: "Federalism", hindiTitle: "संघवाद", questionCount: 100 },
  { id: "c10_pol_3", classLevel: 10, subjectId: "polity", chapterNo: 3, title: "Gender, Religion & Caste", hindiTitle: "जाति, धर्म और लैंगिक मसले", questionCount: 100 },
  { id: "c10_pol_4", classLevel: 10, subjectId: "polity", chapterNo: 4, title: "Political Parties", hindiTitle: "राजनीतिक दल", questionCount: 100 },
  { id: "c10_pol_5", classLevel: 10, subjectId: "polity", chapterNo: 5, title: "Outcomes of Democracy", hindiTitle: "लोकतंत्र के परिणाम", questionCount: 100 },

  // ── CLASS 9 POLITY ────────────────────────────────────────────────────────
  { id: "c9_pol_1", classLevel: 9, subjectId: "polity", chapterNo: 1, title: "What is Democracy? Why Democracy?", hindiTitle: "लोकतंत्र क्या? लोकतंत्र क्यों?", questionCount: 100 },
  { id: "c9_pol_2", classLevel: 9, subjectId: "polity", chapterNo: 2, title: "Constitutional Design", hindiTitle: "संविधान निर्माण", questionCount: 100 },
  { id: "c9_pol_3", classLevel: 9, subjectId: "polity", chapterNo: 3, title: "Electoral Politics", hindiTitle: "चुनावी राजनीति", questionCount: 100 },
  { id: "c9_pol_4", classLevel: 9, subjectId: "polity", chapterNo: 4, title: "Working of Institutions & Rights", hindiTitle: "संस्थाओं का कामकाज एवं अधिकार", questionCount: 100 },

  // ── CLASS 10 ECONOMICS ────────────────────────────────────────────────────
  { id: "c10_eco_1", classLevel: 10, subjectId: "economics", chapterNo: 1, title: "Development", hindiTitle: "विकास", questionCount: 100 },
  { id: "c10_eco_2", classLevel: 10, subjectId: "economics", chapterNo: 2, title: "Sectors of the Indian Economy", hindiTitle: "भारतीय अर्थव्यवस्था के क्षेत्रक", questionCount: 100 },
  { id: "c10_eco_3", classLevel: 10, subjectId: "economics", chapterNo: 3, title: "Money & Credit", hindiTitle: "मुद्रा और साख", questionCount: 100 },
  { id: "c10_eco_4", classLevel: 10, subjectId: "economics", chapterNo: 4, title: "Globalisation & Indian Economy", hindiTitle: "वैश्वीकरण और भारतीय अर्थव्यवस्था", questionCount: 100 },
  { id: "c10_eco_5", classLevel: 10, subjectId: "economics", chapterNo: 5, title: "Consumer Rights", hindiTitle: "उपभोक्ता अधिकार", questionCount: 100 },

  // ── CLASS 9 ECONOMICS ─────────────────────────────────────────────────────
  { id: "c9_eco_1", classLevel: 9, subjectId: "economics", chapterNo: 1, title: "The Story of Village Palampur", hindiTitle: "पालमपुर गाँव की कहानी", questionCount: 100 },
  { id: "c9_eco_2", classLevel: 9, subjectId: "economics", chapterNo: 2, title: "People as Resource", hindiTitle: "संसाधन के रूप में लोग", questionCount: 100 },
  { id: "c9_eco_3", classLevel: 9, subjectId: "economics", chapterNo: 3, title: "Poverty as a Challenge", hindiTitle: "निर्धनता: एक चुनौती", questionCount: 100 },
  { id: "c9_eco_4", classLevel: 9, subjectId: "economics", chapterNo: 4, title: "Food Security in India", hindiTitle: "भारत में खाद्य सुरक्षा", questionCount: 100 },

  // ── CLASS 10 MATHEMATICS ──────────────────────────────────────────────────
  { id: "c10_math_1", classLevel: 10, subjectId: "mathematics", chapterNo: 1, title: "Real Numbers", hindiTitle: "वास्तविक संख्याएँ", questionCount: 100 },
  { id: "c10_math_2", classLevel: 10, subjectId: "mathematics", chapterNo: 2, title: "Polynomials", hindiTitle: "बहुपद", questionCount: 100 },
  { id: "c10_math_3", classLevel: 10, subjectId: "mathematics", chapterNo: 3, title: "Linear & Quadratic Equations", hindiTitle: "रैखिक एवं द्विघात समीकरण", questionCount: 100 },
  { id: "c10_math_4", classLevel: 10, subjectId: "mathematics", chapterNo: 4, title: "Arithmetic Progressions (AP)", hindiTitle: "समांतर श्रेढियाँ", questionCount: 100 },
  { id: "c10_math_5", classLevel: 10, subjectId: "mathematics", chapterNo: 5, title: "Triangles", hindiTitle: "त्रिभुज", questionCount: 100 },
  { id: "c10_math_6", classLevel: 10, subjectId: "mathematics", chapterNo: 6, title: "Coordinate Geometry", hindiTitle: "निर्देशांक ज्यामिति", questionCount: 100 },
  { id: "c10_math_7", classLevel: 10, subjectId: "mathematics", chapterNo: 7, title: "Trigonometry & Applications", hindiTitle: "त्रिकोणमिति एवं अनुप्रयोग", questionCount: 100 },
  { id: "c10_math_8", classLevel: 10, subjectId: "mathematics", chapterNo: 8, title: "Circles & Areas Related to Circles", hindiTitle: "वृत्त एवं संबंधित क्षेत्रफल", questionCount: 100 },
  { id: "c10_math_9", classLevel: 10, subjectId: "mathematics", chapterNo: 9, title: "Surface Areas & Volumes", hindiTitle: "पृष्ठीय क्षेत्रफल और आयतन", questionCount: 100 },
  { id: "c10_math_10", classLevel: 10, subjectId: "mathematics", chapterNo: 10, title: "Statistics & Probability", hindiTitle: "सांख्यिकी एवं प्रायिकता", questionCount: 100 },

  // ── CLASS 9 MATHEMATICS ───────────────────────────────────────────────────
  { id: "c9_math_1", classLevel: 9, subjectId: "mathematics", chapterNo: 1, title: "Number Systems", hindiTitle: "संख्या पद्धति", questionCount: 100 },
  { id: "c9_math_2", classLevel: 9, subjectId: "mathematics", chapterNo: 2, title: "Polynomials", hindiTitle: "बहुपद", questionCount: 100 },
  { id: "c9_math_3", classLevel: 9, subjectId: "mathematics", chapterNo: 3, title: "Coordinate Geometry & Linear Equations", hindiTitle: "निर्देशांक ज्यामिति एवं रैखिक समीकरण", questionCount: 100 },
  { id: "c9_math_4", classLevel: 9, subjectId: "mathematics", chapterNo: 4, title: "Lines, Angles & Triangles", hindiTitle: "रेखाएँ, कोण एवं त्रिभुज", questionCount: 100 },
  { id: "c9_math_5", classLevel: 9, subjectId: "mathematics", chapterNo: 5, title: "Quadrilaterals & Circles", hindiTitle: "चतुर्भुज एवं वृत्त", questionCount: 100 },
  { id: "c9_math_6", classLevel: 9, subjectId: "mathematics", chapterNo: 6, title: "Heron's Formula", hindiTitle: "हीरोन का सूत्र", questionCount: 100 },
  { id: "c9_math_7", classLevel: 9, subjectId: "mathematics", chapterNo: 7, title: "Surface Areas & Volumes", hindiTitle: "पृष्ठीय क्षेत्रफल और आयतन", questionCount: 100 },
  { id: "c9_math_8", classLevel: 9, subjectId: "mathematics", chapterNo: 8, title: "Statistics & Probability", hindiTitle: "सांख्यिकी एवं प्रायिकता", questionCount: 100 },
];

export function getLessonsForClassSubject(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId
): BoardLessonMeta[] {
  return BOARD_LESSONS.filter(
    (l) => l.classLevel === classLevel && l.subjectId === subjectId
  ).sort((a, b) => a.chapterNo - b.chapterNo);
}
