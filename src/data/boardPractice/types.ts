import { PRIMARY_BSEB_LESSONS, PRIMARY_CBSE_LESSONS } from "./primaryLessons";
import { SENIOR_BSEB_LESSONS, SENIOR_CBSE_LESSONS } from "./seniorSecondaryLessons";
import { expandLessonsWithSplits } from "./chapterSplits";
import type { MCQQuestionType } from "../../types";

export type BoardClassLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type BoardCategoryId =
  | "primary_core"
  | "science"
  | "social_science"
  | "mathematics";

export type BoardSubjectId =
  | "physics"
  | "chemistry"
  | "biology"
  | "history"
  | "geography"
  | "polity"
  | "economics"
  | "mathematics"
  | "hindi"
  | "english"
  | "evs"
  | "gk";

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

export type BoardEdition = "cbse" | "bseb";

export interface BoardLessonMeta {
  id: string;
  classLevel: BoardClassLevel;
  subjectId: BoardSubjectId;
  chapterNo: number;
  title: string;
  hindiTitle: string;
  questionCount: number;
  subtopics?: string[];
  hindiSubtopics?: string[];
}

export interface BoardMatchColumnData {
  list1Title?: string;
  list2Title?: string;
  rows: Array<{
    leftKey: string;
    leftText: string;
    rightKey: string;
    rightText: string;
  }>;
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
  subtopic?: string;
  subtopicHi?: string;
  questionType?: MCQQuestionType;
  statements?: string[];
  assertion?: string;
  reason?: string;
  matchColumns?: BoardMatchColumnData;
  passage?: string;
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

export const PRIMARY_CATEGORIES: BoardCategoryMeta[] = [
  {
    id: "primary_core",
    label: "Hindi, English, EVS & GK",
    hindiLabel: "हिंदी, अंग्रेजी, पर्यावरण एवं जी.के.",
    subjects: ["hindi", "english", "evs", "gk"],
  },
  {
    id: "mathematics",
    label: "Primary Mathematics",
    hindiLabel: "प्राथमिक गणित",
    subjects: ["mathematics"],
  },
];

export function getCategoriesForClass(classLevel: BoardClassLevel): BoardCategoryMeta[] {
  return classLevel <= 5 ? PRIMARY_CATEGORIES : BOARD_CATEGORIES;
}

export function getAllSubjectIdsForClass(classLevel: BoardClassLevel): BoardSubjectId[] {
  return classLevel <= 5
    ? ["hindi", "english", "mathematics", "evs", "gk"]
    : ["physics", "chemistry", "biology", "mathematics", "history", "geography", "polity", "economics"];
}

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
  hindi: {
    id: "hindi",
    categoryId: "primary_core",
    name: "Hindi",
    hindiName: "हिंदी",
    accentHex: "#ea580c",
    shortDesc: "Varnamala, grammar, passages, poems & vocabulary",
  },
  english: {
    id: "english",
    categoryId: "primary_core",
    name: "English",
    hindiName: "अंग्रेजी (English)",
    accentHex: "#4f46e5",
    shortDesc: "Grammar, reading passages, opposites & tenses",
  },
  evs: {
    id: "evs",
    categoryId: "primary_core",
    name: "EVS (Environmental Studies)",
    hindiName: "पर्यावरण अध्ययन (EVS)",
    accentHex: "#16a34a",
    shortDesc: "Nature, body, food, water, habitats & transport",
  },
  gk: {
    id: "gk",
    categoryId: "primary_core",
    name: "General Knowledge",
    hindiName: "सामान्य ज्ञान (GK)",
    accentHex: "#0891b2",
    shortDesc: "India symbols, capitals, science & world facts",
  },
};

export const BOARD_LESSONS: BoardLessonMeta[] = [
  ...PRIMARY_CBSE_LESSONS,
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

  // ── CLASS 8 PHYSICS ───────────────────────────────────────────────────────
  { id: "c8_phy_1", classLevel: 8, subjectId: "physics", chapterNo: 1, title: "Force, Pressure & Friction", hindiTitle: "बल, दाब एवं घर्षण", questionCount: 100 },
  { id: "c8_phy_2", classLevel: 8, subjectId: "physics", chapterNo: 2, title: "Sound", hindiTitle: "ध्वनि", questionCount: 100 },
  { id: "c8_phy_3", classLevel: 8, subjectId: "physics", chapterNo: 3, title: "Chemical Effects of Current & Natural Phenomena", hindiTitle: "विद्युत धारा के रासायनिक प्रभाव एवं प्राकृतिक परिघटनाएँ", questionCount: 100 },
  { id: "c8_phy_4", classLevel: 8, subjectId: "physics", chapterNo: 4, title: "Light, Stars & The Solar System", hindiTitle: "प्रकाश, तारे एवं सौर परिवार", questionCount: 100 },

  // ── CLASS 7 PHYSICS ───────────────────────────────────────────────────────
  { id: "c7_phy_1", classLevel: 7, subjectId: "physics", chapterNo: 1, title: "Heat & Temperature", hindiTitle: "ऊष्मा एवं तापमान", questionCount: 100 },
  { id: "c7_phy_2", classLevel: 7, subjectId: "physics", chapterNo: 2, title: "Motion & Time", hindiTitle: "गति एवं समय", questionCount: 100 },
  { id: "c7_phy_3", classLevel: 7, subjectId: "physics", chapterNo: 3, title: "Electric Current, Effects & Light", hindiTitle: "विद्युत धारा के प्रभाव एवं प्रकाश", questionCount: 100 },

  // ── CLASS 6 PHYSICS ───────────────────────────────────────────────────────
  { id: "c6_phy_1", classLevel: 6, subjectId: "physics", chapterNo: 1, title: "Motion & Measurement of Distances", hindiTitle: "गति एवं दूरियों का मापन", questionCount: 100 },
  { id: "c6_phy_2", classLevel: 6, subjectId: "physics", chapterNo: 2, title: "Light, Shadows & Reflections", hindiTitle: "प्रकाश, छायाएँ एवं परावर्तन", questionCount: 100 },
  { id: "c6_phy_3", classLevel: 6, subjectId: "physics", chapterNo: 3, title: "Electricity, Circuits & Fun with Magnets", hindiTitle: "विद्युत परिपथ एवं चुंबकों द्वारा मनोरंजन", questionCount: 100 },

  // ── CLASS 8 CHEMISTRY ─────────────────────────────────────────────────────
  { id: "c8_che_1", classLevel: 8, subjectId: "chemistry", chapterNo: 1, title: "Synthetic Fibres & Plastics", hindiTitle: "संश्लेषित रेशे और प्लास्टिक", questionCount: 100 },
  { id: "c8_che_2", classLevel: 8, subjectId: "chemistry", chapterNo: 2, title: "Materials: Metals & Non-Metals", hindiTitle: "पदार्थ: धातु और अधातु", questionCount: 100 },
  { id: "c8_che_3", classLevel: 8, subjectId: "chemistry", chapterNo: 3, title: "Coal & Petroleum", hindiTitle: "कोयला और पेट्रोलियम", questionCount: 100 },
  { id: "c8_che_4", classLevel: 8, subjectId: "chemistry", chapterNo: 4, title: "Combustion & Flame", hindiTitle: "दहन और ज्वाला", questionCount: 100 },

  // ── CLASS 7 CHEMISTRY ─────────────────────────────────────────────────────
  { id: "c7_che_1", classLevel: 7, subjectId: "chemistry", chapterNo: 1, title: "Acids, Bases & Salts", hindiTitle: "अम्ल, क्षारक और लवण", questionCount: 100 },
  { id: "c7_che_2", classLevel: 7, subjectId: "chemistry", chapterNo: 2, title: "Physical & Chemical Changes", hindiTitle: "भौतिक एवं रासायनिक परिवर्तन", questionCount: 100 },
  { id: "c7_che_3", classLevel: 7, subjectId: "chemistry", chapterNo: 3, title: "Fibre to Fabric & Water Conservation", hindiTitle: "रेशों से वस्त्र तक एवं जल संरक्षण", questionCount: 100 },

  // ── CLASS 6 CHEMISTRY ─────────────────────────────────────────────────────
  { id: "c6_che_1", classLevel: 6, subjectId: "chemistry", chapterNo: 1, title: "Sorting Materials into Groups", hindiTitle: "वस्तुओं के समूह बनाना", questionCount: 100 },
  { id: "c6_che_2", classLevel: 6, subjectId: "chemistry", chapterNo: 2, title: "Separation of Substances", hindiTitle: "पदार्थों का पृथक्करण", questionCount: 100 },
  { id: "c6_che_3", classLevel: 6, subjectId: "chemistry", chapterNo: 3, title: "Changes Around Us & Air Around Us", hindiTitle: "हमारे चारों ओर के परिवर्तन एवं वायु", questionCount: 100 },

  // ── CLASS 8 BIOLOGY ───────────────────────────────────────────────────────
  { id: "c8_bio_1", classLevel: 8, subjectId: "biology", chapterNo: 1, title: "Crop Production & Management", hindiTitle: "फसल उत्पादन एवं प्रबंध", questionCount: 100 },
  { id: "c8_bio_2", classLevel: 8, subjectId: "biology", chapterNo: 2, title: "Microorganisms: Friend & Foe", hindiTitle: "सूक्ष्मजीव: मित्र एवं शत्रु", questionCount: 100 },
  { id: "c8_bio_3", classLevel: 8, subjectId: "biology", chapterNo: 3, title: "Cell Structure, Reproduction & Adolescence", hindiTitle: "कोशिका संरचना, जनन एवं किशोरावस्था", questionCount: 100 },
  { id: "c8_bio_4", classLevel: 8, subjectId: "biology", chapterNo: 4, title: "Conservation of Plants, Animals & Pollution", hindiTitle: "पौधे-जंतुओं का संरक्षण एवं प्रदूषण", questionCount: 100 },

  // ── CLASS 7 BIOLOGY ───────────────────────────────────────────────────────
  { id: "c7_bio_1", classLevel: 7, subjectId: "biology", chapterNo: 1, title: "Nutrition in Plants & Animals", hindiTitle: "पादपों एवं प्राणियों में पोषण", questionCount: 100 },
  { id: "c7_bio_2", classLevel: 7, subjectId: "biology", chapterNo: 2, title: "Respiration & Transportation in Organisms", hindiTitle: "जीवों में श्वसन एवं परिवहन", questionCount: 100 },
  { id: "c7_bio_3", classLevel: 7, subjectId: "biology", chapterNo: 3, title: "Reproduction in Plants & Forests", hindiTitle: "पादप में जनन एवं वन हमारी जीवन रेखा", questionCount: 100 },

  // ── CLASS 6 BIOLOGY ───────────────────────────────────────────────────────
  { id: "c6_bio_1", classLevel: 6, subjectId: "biology", chapterNo: 1, title: "Components of Food", hindiTitle: "भोजन के घटक", questionCount: 100 },
  { id: "c6_bio_2", classLevel: 6, subjectId: "biology", chapterNo: 2, title: "Getting to Know Plants & Body Movements", hindiTitle: "पौधों को जानिए एवं शरीर में गति", questionCount: 100 },
  { id: "c6_bio_3", classLevel: 6, subjectId: "biology", chapterNo: 3, title: "The Living Organisms & Their Surroundings", hindiTitle: "सजीव एवं उनका परिवेश", questionCount: 100 },

  // ── CLASS 8 HISTORY ───────────────────────────────────────────────────────
  { id: "c8_his_1", classLevel: 8, subjectId: "history", chapterNo: 1, title: "British Expansion & The Revolt of 1857", hindiTitle: "कंपनी शासन का विस्तार एवं 1857 की क्रांति", questionCount: 100 },
  { id: "c8_his_2", classLevel: 8, subjectId: "history", chapterNo: 2, title: "Ruling the Countryside, Tribals & Crafts", hindiTitle: "ग्रामीण शासन, जनजातीय समाज एवं शिल्प", questionCount: 100 },
  { id: "c8_his_3", classLevel: 8, subjectId: "history", chapterNo: 3, title: "Social Reform & National Movement (1870–1947)", hindiTitle: "समाज सुधार एवं राष्ट्रीय आंदोलन", questionCount: 100 },

  // ── CLASS 7 HISTORY ───────────────────────────────────────────────────────
  { id: "c7_his_1", classLevel: 7, subjectId: "history", chapterNo: 1, title: "New Kings, Kingdoms & Delhi Sultanate", hindiTitle: "नए राजा-राज्य एवं दिल्ली सल्तनत", questionCount: 100 },
  { id: "c7_his_2", classLevel: 7, subjectId: "history", chapterNo: 2, title: "The Mughal Empire & Architecture", hindiTitle: "मुगल साम्राज्य एवं स्थापत्य कला", questionCount: 100 },
  { id: "c7_his_3", classLevel: 7, subjectId: "history", chapterNo: 3, title: "Devotional Paths (Bhakti-Sufi) & Regional Cultures", hindiTitle: "भक्ति-सूफी परंपराएँ एवं क्षेत्रीय संस्कृतियाँ", questionCount: 100 },

  // ── CLASS 6 HISTORY ───────────────────────────────────────────────────────
  { id: "c6_his_1", classLevel: 6, subjectId: "history", chapterNo: 1, title: "Earliest Societies & The Harappan Cities", hindiTitle: "आरंभिक समाज एवं हड़प्पा सभ्यता", questionCount: 100 },
  { id: "c6_his_2", classLevel: 6, subjectId: "history", chapterNo: 2, title: "Vedic Age, Janapadas & New Ideas", hindiTitle: "वैदिक काल, महाजनपद, बौद्ध एवं जैन धर्म", questionCount: 100 },
  { id: "c6_his_3", classLevel: 6, subjectId: "history", chapterNo: 3, title: "Mauryan Empire: Ashoka to Gupta Kingdoms", hindiTitle: "मौर्य साम्राज्य (अशोक) से गुप्त काल तक", questionCount: 100 },

  // ── CLASS 8 GEOGRAPHY ─────────────────────────────────────────────────────
  { id: "c8_geo_1", classLevel: 8, subjectId: "geography", chapterNo: 1, title: "Resources: Land, Soil, Water & Wildlife", hindiTitle: "संसाधन: भूमि, मृदा, जल एवं वन्यजीव", questionCount: 100 },
  { id: "c8_geo_2", classLevel: 8, subjectId: "geography", chapterNo: 2, title: "Minerals, Power Resources & Agriculture", hindiTitle: "खनिज, शक्ति संसाधन एवं कृषि", questionCount: 100 },
  { id: "c8_geo_3", classLevel: 8, subjectId: "geography", chapterNo: 3, title: "Industries & Human Resources", hindiTitle: "उद्योग एवं मानव संसाधन", questionCount: 100 },

  // ── CLASS 7 GEOGRAPHY ─────────────────────────────────────────────────────
  { id: "c7_geo_1", classLevel: 7, subjectId: "geography", chapterNo: 1, title: "Environment & Inside Our Earth", hindiTitle: "पर्यावरण एवं हमारी पृथ्वी के अंदर", questionCount: 100 },
  { id: "c7_geo_2", classLevel: 7, subjectId: "geography", chapterNo: 2, title: "Our Changing Earth, Air & Water", hindiTitle: "बदलती पृथ्वी, वायुमंडल एवं जल", questionCount: 100 },
  { id: "c7_geo_3", classLevel: 7, subjectId: "geography", chapterNo: 3, title: "Natural Vegetation, Settlements & Deserts", hindiTitle: "प्राकृतिक वनस्पति, बस्तियाँ एवं मरुस्थल", questionCount: 100 },

  // ── CLASS 6 GEOGRAPHY ─────────────────────────────────────────────────────
  { id: "c6_geo_1", classLevel: 6, subjectId: "geography", chapterNo: 1, title: "Solar System & Globe: Latitudes-Longitudes", hindiTitle: "सौरमंडल में पृथ्वी एवं ग्लोब: अक्षांश-देशांतर", questionCount: 100 },
  { id: "c6_geo_2", classLevel: 6, subjectId: "geography", chapterNo: 2, title: "Motions of the Earth & Maps", hindiTitle: "पृथ्वी की गतियाँ एवं मानचित्र", questionCount: 100 },
  { id: "c6_geo_3", classLevel: 6, subjectId: "geography", chapterNo: 3, title: "Major Domains, Landforms & Our Country India", hindiTitle: "प्रमुख परिमंडल, स्थलरूप एवं हमारा देश भारत", questionCount: 100 },

  // ── CLASS 8 POLITY ────────────────────────────────────────────────────────
  { id: "c8_pol_1", classLevel: 8, subjectId: "polity", chapterNo: 1, title: "The Indian Constitution & Secularism", hindiTitle: "भारतीय संविधान एवं धर्मनिरपेक्षता", questionCount: 100 },
  { id: "c8_pol_2", classLevel: 8, subjectId: "polity", chapterNo: 2, title: "Parliament, Laws & The Judiciary", hindiTitle: "संसद, कानून निर्माण एवं न्यायपालिका", questionCount: 100 },
  { id: "c8_pol_3", classLevel: 8, subjectId: "polity", chapterNo: 3, title: "Marginalisation & Social Justice", hindiTitle: "हाशियाकरण की समझ एवं सामाजिक न्याय", questionCount: 100 },

  // ── CLASS 7 POLITY ────────────────────────────────────────────────────────
  { id: "c7_pol_1", classLevel: 7, subjectId: "polity", chapterNo: 1, title: "On Equality & Role of Government in Health", hindiTitle: "समानता एवं स्वास्थ्य में सरकार की भूमिका", questionCount: 100 },
  { id: "c7_pol_2", classLevel: 7, subjectId: "polity", chapterNo: 2, title: "How State Government Works", hindiTitle: "राज्य शासन कैसे काम करता है", questionCount: 100 },
  { id: "c7_pol_3", classLevel: 7, subjectId: "polity", chapterNo: 3, title: "Understanding Media, Gender & Democracy", hindiTitle: "संचार माध्यम, लैंगिक समानता एवं लोकतंत्र", questionCount: 100 },

  // ── CLASS 6 POLITY ────────────────────────────────────────────────────────
  { id: "c6_pol_1", classLevel: 6, subjectId: "polity", chapterNo: 1, title: "Understanding Diversity & Discrimination", hindiTitle: "विविधता की समझ एवं भेदभाव", questionCount: 100 },
  { id: "c6_pol_2", classLevel: 6, subjectId: "polity", chapterNo: 2, title: "What is Government? & Panchayati Raj", hindiTitle: "सरकार क्या है एवं पंचायती राज", questionCount: 100 },
  { id: "c6_pol_3", classLevel: 6, subjectId: "polity", chapterNo: 3, title: "Rural & Urban Administration", hindiTitle: "गाँव एवं नगर प्रशासन", questionCount: 100 },

  // ── CLASS 8 ECONOMICS ─────────────────────────────────────────────────────
  { id: "c8_eco_1", classLevel: 8, subjectId: "economics", chapterNo: 1, title: "Public Facilities, Water & Infrastructure", hindiTitle: "जनसुविधाएँ एवं आर्थिक आधारभूत संरचना", questionCount: 100 },
  { id: "c8_eco_2", classLevel: 8, subjectId: "economics", chapterNo: 2, title: "Law, Workers' Rights & Consumer Protection", hindiTitle: "कानून, श्रमिक अधिकार एवं उपभोक्ता संरक्षण", questionCount: 100 },

  // ── CLASS 7 ECONOMICS ─────────────────────────────────────────────────────
  { id: "c7_eco_1", classLevel: 7, subjectId: "economics", chapterNo: 1, title: "Markets Around Us & Chain of Markets", hindiTitle: "हमारे आस-पास के बाज़ार एवं बाज़ार श्रृंखला", questionCount: 100 },
  { id: "c7_eco_2", classLevel: 7, subjectId: "economics", chapterNo: 2, title: "A Shirt in the Market & Cooperatives", hindiTitle: "बाज़ार में एक कमीज़ एवं सहकारी व्यापार", questionCount: 100 },

  // ── CLASS 6 ECONOMICS ─────────────────────────────────────────────────────
  { id: "c6_eco_1", classLevel: 6, subjectId: "economics", chapterNo: 1, title: "Rural & Urban Livelihoods", hindiTitle: "ग्रामीण एवं शहरी आजीविका", questionCount: 100 },
  { id: "c6_eco_2", classLevel: 6, subjectId: "economics", chapterNo: 2, title: "Economic Activities, Barter & Money Basics", hindiTitle: "आर्थिक क्रियाएँ, वस्तु-विनिमय एवं मुद्रा परिचय", questionCount: 100 },

  // ── CLASS 8 MATHEMATICS ───────────────────────────────────────────────────
  { id: "c8_math_1", classLevel: 8, subjectId: "mathematics", chapterNo: 1, title: "Rational Numbers, Squares & Cubes", hindiTitle: "परिमेय संख्याएँ, वर्ग एवं घन", questionCount: 100 },
  { id: "c8_math_2", classLevel: 8, subjectId: "mathematics", chapterNo: 2, title: "Linear Equations & Algebraic Identities", hindiTitle: "रैखिक समीकरण एवं बीजीय सर्वसमिकाएँ", questionCount: 100 },
  { id: "c8_math_3", classLevel: 8, subjectId: "mathematics", chapterNo: 3, title: "Quadrilaterals & Mensuration", hindiTitle: "चतुर्भुज एवं क्षेत्रमिति", questionCount: 100 },
  { id: "c8_math_4", classLevel: 8, subjectId: "mathematics", chapterNo: 4, title: "Comparing Quantities (CI, Discount & Tax)", hindiTitle: "राशियों की तुलना (चक्रवृद्धि ब्याज व बट्टा)", questionCount: 100 },
  { id: "c8_math_5", classLevel: 8, subjectId: "mathematics", chapterNo: 5, title: "Exponents, Proportions & Data Handling", hindiTitle: "घातांक, अनुपात एवं आँकड़ों का प्रबंधन", questionCount: 100 },

  // ── CLASS 7 MATHEMATICS ───────────────────────────────────────────────────
  { id: "c7_math_1", classLevel: 7, subjectId: "mathematics", chapterNo: 1, title: "Integers, Fractions & Decimals", hindiTitle: "पूर्णांक, भिन्न एवं दशमलव", questionCount: 100 },
  { id: "c7_math_2", classLevel: 7, subjectId: "mathematics", chapterNo: 2, title: "Simple Equations, Lines & Angles", hindiTitle: "सरल समीकरण, रेखाएँ एवं कोण", questionCount: 100 },
  { id: "c7_math_3", classLevel: 7, subjectId: "mathematics", chapterNo: 3, title: "Triangles, Congruence & Symmetry", hindiTitle: "त्रिभुज, सर्वांगसमता एवं सममिति", questionCount: 100 },
  { id: "c7_math_4", classLevel: 7, subjectId: "mathematics", chapterNo: 4, title: "Comparing Quantities (Percentage & Profit-Loss)", hindiTitle: "प्रतिशत एवं लाभ-हानि", questionCount: 100 },
  { id: "c7_math_5", classLevel: 7, subjectId: "mathematics", chapterNo: 5, title: "Perimeter, Area, Exponents & Algebra", hindiTitle: "परिमाप, क्षेत्रफल, घातांक एवं बीजगणित", questionCount: 100 },

  // ── CLASS 6 MATHEMATICS ───────────────────────────────────────────────────
  { id: "c6_math_1", classLevel: 6, subjectId: "mathematics", chapterNo: 1, title: "Knowing & Playing with Numbers (HCF/LCM)", hindiTitle: "संख्याओं की जानकारी (म.स. एवं ल.स.)", questionCount: 100 },
  { id: "c6_math_2", classLevel: 6, subjectId: "mathematics", chapterNo: 2, title: "Whole Numbers & Integers", hindiTitle: "पूर्ण संख्याएँ एवं पूर्णांक", questionCount: 100 },
  { id: "c6_math_3", classLevel: 6, subjectId: "mathematics", chapterNo: 3, title: "Fractions & Decimals", hindiTitle: "भिन्न एवं दशमलव", questionCount: 100 },
  { id: "c6_math_4", classLevel: 6, subjectId: "mathematics", chapterNo: 4, title: "Basic Geometry & Mensuration", hindiTitle: "आधारभूत ज्यामिति एवं क्षेत्रमिति", questionCount: 100 },
  { id: "c6_math_5", classLevel: 6, subjectId: "mathematics", chapterNo: 5, title: "Algebra, Ratio & Proportion", hindiTitle: "बीजगणित, अनुपात एवं समानुपात", questionCount: 100 },
  ...SENIOR_CBSE_LESSONS,
];

// ── BIHAR BOARD (BSEB / SCERT) CHAPTER CATALOG ──────────────────────────────
export const BSEB_LESSONS: BoardLessonMeta[] = [
  ...PRIMARY_BSEB_LESSONS,
  // ── BSEB CLASS 10 PHYSICS ─────────────────────────────────────────────────
  { id: "bseb_c10_phy_1", classLevel: 10, subjectId: "physics", chapterNo: 1, title: "Reflection & Refraction of Light (BSEB)", hindiTitle: "प्रकाश का परावर्तन तथा अपवर्तन", questionCount: 100 },
  { id: "bseb_c10_phy_2", classLevel: 10, subjectId: "physics", chapterNo: 2, title: "Human Eye & Colourful World (BSEB)", hindiTitle: "मानव नेत्र तथा रंगबिरंगा संसार", questionCount: 100 },
  { id: "bseb_c10_phy_3", classLevel: 10, subjectId: "physics", chapterNo: 3, title: "Electric Current & Circuits (BSEB)", hindiTitle: "विद्युत धारा एवं परिपथ", questionCount: 100 },
  { id: "bseb_c10_phy_4", classLevel: 10, subjectId: "physics", chapterNo: 4, title: "Magnetic Effects of Current (BSEB)", hindiTitle: "विद्युत धारा के चुंबकीय प्रभाव", questionCount: 100 },
  { id: "bseb_c10_phy_5", classLevel: 10, subjectId: "physics", chapterNo: 5, title: "Sources of Energy (BSEB)", hindiTitle: "ऊर्जा के स्रोत", questionCount: 100 },

  // ── BSEB CLASS 9 PHYSICS ──────────────────────────────────────────────────
  { id: "bseb_c9_phy_1", classLevel: 9, subjectId: "physics", chapterNo: 1, title: "Motion (BSEB)", hindiTitle: "गति एवं चाल", questionCount: 100 },
  { id: "bseb_c9_phy_2", classLevel: 9, subjectId: "physics", chapterNo: 2, title: "Force & Laws of Motion (BSEB)", hindiTitle: "बल तथा गति के नियम", questionCount: 100 },
  { id: "bseb_c9_phy_3", classLevel: 9, subjectId: "physics", chapterNo: 3, title: "Gravitation & Flotation (BSEB)", hindiTitle: "गुरुत्वाकर्षण एवं उत्प्लावन", questionCount: 100 },
  { id: "bseb_c9_phy_4", classLevel: 9, subjectId: "physics", chapterNo: 4, title: "Work, Energy & Power (BSEB)", hindiTitle: "कार्य, ऊर्जा और शक्ति", questionCount: 100 },
  { id: "bseb_c9_phy_5", classLevel: 9, subjectId: "physics", chapterNo: 5, title: "Sound Waves (BSEB)", hindiTitle: "ध्वनि तरंगें", questionCount: 100 },

  // ── BSEB CLASS 10 CHEMISTRY ───────────────────────────────────────────────
  { id: "bseb_c10_che_1", classLevel: 10, subjectId: "chemistry", chapterNo: 1, title: "Chemical Reactions & Equations (BSEB)", hindiTitle: "रासायनिक अभिक्रियाएँ एवं समीकरण", questionCount: 100 },
  { id: "bseb_c10_che_2", classLevel: 10, subjectId: "chemistry", chapterNo: 2, title: "Acids, Bases & Salts (BSEB)", hindiTitle: "अम्ल, भस्म एवं लवण", questionCount: 100 },
  { id: "bseb_c10_che_3", classLevel: 10, subjectId: "chemistry", chapterNo: 3, title: "Metals & Non-metals (BSEB)", hindiTitle: "धातु एवं अधातु", questionCount: 100 },
  { id: "bseb_c10_che_4", classLevel: 10, subjectId: "chemistry", chapterNo: 4, title: "Carbon & Its Compounds (BSEB)", hindiTitle: "कार्बन एवं इसके यौगिक", questionCount: 100 },
  { id: "bseb_c10_che_5", classLevel: 10, subjectId: "chemistry", chapterNo: 5, title: "Periodic Classification (BSEB)", hindiTitle: "तत्वों का आवर्त वर्गीकरण", questionCount: 100 },

  // ── BSEB CLASS 9 CHEMISTRY ────────────────────────────────────────────────
  { id: "bseb_c9_che_1", classLevel: 9, subjectId: "chemistry", chapterNo: 1, title: "Matter in Our Surroundings (BSEB)", hindiTitle: "हमारे आस-पास के पदार्थ", questionCount: 100 },
  { id: "bseb_c9_che_2", classLevel: 9, subjectId: "chemistry", chapterNo: 2, title: "Pure Substances & Mixtures (BSEB)", hindiTitle: "शुद्ध पदार्थ एवं मिश्रण", questionCount: 100 },
  { id: "bseb_c9_che_3", classLevel: 9, subjectId: "chemistry", chapterNo: 3, title: "Atoms, Molecules & Mole Concept (BSEB)", hindiTitle: "परमाणु, अणु एवं मोल", questionCount: 100 },
  { id: "bseb_c9_che_4", classLevel: 9, subjectId: "chemistry", chapterNo: 4, title: "Structure of Atom (BSEB)", hindiTitle: "परमाणु की संरचना", questionCount: 100 },

  // ── BSEB CLASS 10 BIOLOGY ─────────────────────────────────────────────────
  { id: "bseb_c10_bio_1", classLevel: 10, subjectId: "biology", chapterNo: 1, title: "Life Processes: Nutrition to Excretion (BSEB)", hindiTitle: "जैव प्रक्रम (पोषण, श्वसन, परिवहन, उत्सर्जन)", questionCount: 100 },
  { id: "bseb_c10_bio_2", classLevel: 10, subjectId: "biology", chapterNo: 2, title: "Control & Coordination (BSEB)", hindiTitle: "नियंत्रण एवं समन्वय", questionCount: 100 },
  { id: "bseb_c10_bio_3", classLevel: 10, subjectId: "biology", chapterNo: 3, title: "Reproduction in Organisms (BSEB)", hindiTitle: "जीव जनन कैसे करते हैं", questionCount: 100 },
  { id: "bseb_c10_bio_4", classLevel: 10, subjectId: "biology", chapterNo: 4, title: "Heredity & Organic Evolution (BSEB)", hindiTitle: "आनुवंशिकता एवं जैव विकास", questionCount: 100 },
  { id: "bseb_c10_bio_5", classLevel: 10, subjectId: "biology", chapterNo: 5, title: "Our Environment & Resources (BSEB)", hindiTitle: "हमारा पर्यावरण एवं संसाधन प्रबंधन", questionCount: 100 },

  // ── BSEB CLASS 9 BIOLOGY ──────────────────────────────────────────────────
  { id: "bseb_c9_bio_1", classLevel: 9, subjectId: "biology", chapterNo: 1, title: "Cell: Fundamental Unit of Life (BSEB)", hindiTitle: "कोशिका: जीवन की आधारभूत इकाई", questionCount: 100 },
  { id: "bseb_c9_bio_2", classLevel: 9, subjectId: "biology", chapterNo: 2, title: "Plant & Animal Tissues (BSEB)", hindiTitle: "पादप एवं जंतु ऊतक", questionCount: 100 },
  { id: "bseb_c9_bio_3", classLevel: 9, subjectId: "biology", chapterNo: 3, title: "Diversity & Health-Disease (BSEB)", hindiTitle: "जीवों में विविधता व स्वास्थ्य-रोग", questionCount: 100 },
  { id: "bseb_c9_bio_4", classLevel: 9, subjectId: "biology", chapterNo: 4, title: "Food Improvement & Resources (BSEB)", hindiTitle: "खाद्य संसाधन एवं प्राकृतिक संपदा", questionCount: 100 },

  // ── BSEB CLASS 10 HISTORY (इतिहास की दुनिया - भाग 2) ──────────────────────
  { id: "bseb_c10_his_1", classLevel: 10, subjectId: "history", chapterNo: 1, title: "Nationalism in Europe (BSEB Ch-1)", hindiTitle: "यूरोप में राष्ट्रवाद", questionCount: 100 },
  { id: "bseb_c10_his_2", classLevel: 10, subjectId: "history", chapterNo: 2, title: "Socialism & Communism (BSEB Ch-2)", hindiTitle: "समाजवाद एवं साम्यवाद", questionCount: 100 },
  { id: "bseb_c10_his_3", classLevel: 10, subjectId: "history", chapterNo: 3, title: "Nationalist Movement in Indo-China (BSEB Ch-3)", hindiTitle: "हिंद-चीन में राष्ट्रवादी आंदोलन", questionCount: 100 },
  { id: "bseb_c10_his_4", classLevel: 10, subjectId: "history", chapterNo: 4, title: "Nationalism in India & Champaran (BSEB Ch-4)", hindiTitle: "भारत में राष्ट्रवाद (चंपारण व किसान सभा)", questionCount: 100 },
  { id: "bseb_c10_his_5", classLevel: 10, subjectId: "history", chapterNo: 5, title: "Economy & Livelihood (BSEB Ch-5)", hindiTitle: "अर्थव्यवस्था और आजीविका", questionCount: 100 },
  { id: "bseb_c10_his_6", classLevel: 10, subjectId: "history", chapterNo: 6, title: "Urbanisation & Patna History (BSEB Ch-6)", hindiTitle: "शहरीकरण एवं शहरी जीवन (पटना सहित)", questionCount: 100 },
  { id: "bseb_c10_his_7", classLevel: 10, subjectId: "history", chapterNo: 7, title: "Trade & Globalisation (BSEB Ch-7)", hindiTitle: "व्यापार और भूमंडलीकरण", questionCount: 100 },
  { id: "bseb_c10_his_8", classLevel: 10, subjectId: "history", chapterNo: 8, title: "Press, Culture & Nationalism (BSEB Ch-8)", hindiTitle: "प्रेस, संस्कृति एवं राष्ट्रवाद", questionCount: 100 },

  // ── BSEB CLASS 9 HISTORY (इतिहास की दुनिया - भाग 1) ───────────────────────
  { id: "bseb_c9_his_1", classLevel: 9, subjectId: "history", chapterNo: 1, title: "Geographical Discoveries (BSEB Ch-1)", hindiTitle: "भौगोलिक खोजें", questionCount: 100 },
  { id: "bseb_c9_his_2", classLevel: 9, subjectId: "history", chapterNo: 2, title: "American & French Revolutions (BSEB Ch-2/3)", hindiTitle: "अमेरिकी एवं फ्रांसीसी क्रांति", questionCount: 100 },
  { id: "bseb_c9_his_3", classLevel: 9, subjectId: "history", chapterNo: 3, title: "World Wars & Nazism (BSEB Ch-4/5)", hindiTitle: "विश्व युद्धों का इतिहास एवं नात्सीवाद", questionCount: 100 },
  { id: "bseb_c9_his_4", classLevel: 9, subjectId: "history", chapterNo: 4, title: "Tribal Revolts: Birsa Munda & Forest Society (BSEB)", hindiTitle: "वन्य समाज, बिरसा मुंडा व कृषि समाज", questionCount: 100 },

  // ── BSEB CLASS 10 GEOGRAPHY & DISASTER MANAGEMENT (भारत: संसाधन एवं उपयोग) ──
  { id: "bseb_c10_geo_1", classLevel: 10, subjectId: "geography", chapterNo: 1, title: "Resources & Soil Conservation (BSEB)", hindiTitle: "भारत: संसाधन एवं मृदा संरक्षण", questionCount: 100 },
  { id: "bseb_c10_geo_2", classLevel: 10, subjectId: "geography", chapterNo: 2, title: "Water, Forest & Wildlife Resources (BSEB)", hindiTitle: "जल, वन एवं वन्य प्राणी संसाधन", questionCount: 100 },
  { id: "bseb_c10_geo_3", classLevel: 10, subjectId: "geography", chapterNo: 3, title: "Minerals & Energy Resources (BSEB)", hindiTitle: "खनिज एवं शक्ति (ऊर्जा) संसाधन", questionCount: 100 },
  { id: "bseb_c10_geo_4", classLevel: 10, subjectId: "geography", chapterNo: 4, title: "Agriculture & Manufacturing Industries (BSEB)", hindiTitle: "कृषि एवं निर्माण उद्योग", questionCount: 100 },
  { id: "bseb_c10_geo_5", classLevel: 10, subjectId: "geography", chapterNo: 5, title: "Transport, Communication & Trade (BSEB)", hindiTitle: "परिवहन, संचार एवं व्यापार", questionCount: 100 },
  { id: "bseb_c10_geo_6", classLevel: 10, subjectId: "geography", chapterNo: 6, title: "Bihar: Agriculture, Rivers & Forests (BSEB)", hindiTitle: "बिहार: कृषि, नदियाँ एवं वन संसाधन", questionCount: 100 },
  { id: "bseb_c10_geo_7", classLevel: 10, subjectId: "geography", chapterNo: 7, title: "Bihar: Industries, Population & Maps (BSEB)", hindiTitle: "बिहार: उद्योग, जनसंख्या एवं मानचित्र अध्ययन", questionCount: 100 },
  { id: "bseb_c10_geo_8", classLevel: 10, subjectId: "geography", chapterNo: 8, title: "Disaster Management: Flood & Drought (BSEB)", hindiTitle: "आपदा प्रबंधन: प्राकृतिक आपदा, बाढ़ व सुखाड़", questionCount: 100 },
  { id: "bseb_c10_geo_9", classLevel: 10, subjectId: "geography", chapterNo: 9, title: "Disaster Management: Earthquake & Tsunami (BSEB)", hindiTitle: "आपदा प्रबंधन: भूकंप एवं सुनामी", questionCount: 100 },
  { id: "bseb_c10_geo_10", classLevel: 10, subjectId: "geography", chapterNo: 10, title: "Disaster Management: Rescue & Communication (BSEB)", hindiTitle: "आपदा प्रबंधन: जीवन रक्षक प्रबंधन व संचार", questionCount: 100 },

  // ── BSEB CLASS 9 GEOGRAPHY & DISASTER MANAGEMENT (भारत: भूमि एवं लोग) ───
  { id: "bseb_c9_geo_1", classLevel: 9, subjectId: "geography", chapterNo: 1, title: "India: Location & Extent (BSEB Ch-1)", hindiTitle: "भारत: स्थिति एवं विस्तार", questionCount: 100 },
  { id: "bseb_c9_geo_2", classLevel: 9, subjectId: "geography", chapterNo: 2, title: "Physical Features of India (BSEB Ch-2)", hindiTitle: "भारत का भौतिक स्वरूप", questionCount: 100 },
  { id: "bseb_c9_geo_3", classLevel: 9, subjectId: "geography", chapterNo: 3, title: "Drainage & River Systems (BSEB Ch-3)", hindiTitle: "अपवाह तंत्र (भारत एवं बिहार की नदियाँ)", questionCount: 100 },
  { id: "bseb_c9_geo_4", classLevel: 9, subjectId: "geography", chapterNo: 4, title: "Climate & Monsoon (BSEB Ch-4)", hindiTitle: "जलवायु एवं मानसून", questionCount: 100 },
  { id: "bseb_c9_geo_5", classLevel: 9, subjectId: "geography", chapterNo: 5, title: "Natural Vegetation & Wildlife (BSEB Ch-5)", hindiTitle: "प्राकृतिक वनस्पति एवं वन्य प्राणी", questionCount: 100 },
  { id: "bseb_c9_geo_6", classLevel: 9, subjectId: "geography", chapterNo: 6, title: "Population: India & Bihar (BSEB Ch-6)", hindiTitle: "जनसंख्या (भारत एवं बिहार)", questionCount: 100 },
  { id: "bseb_c9_geo_7", classLevel: 9, subjectId: "geography", chapterNo: 7, title: "Neighbouring Countries & Maps (BSEB Ch-7/8)", hindiTitle: "भारत के पड़ोसी देश एवं मानचित्र अध्ययन", questionCount: 100 },
  { id: "bseb_c9_geo_8", classLevel: 9, subjectId: "geography", chapterNo: 8, title: "Disaster Management: Man-Made & Regional (BSEB)", hindiTitle: "आपदा प्रबंधन: मानवीय, अग्निकांड व क्षेत्रीय आपदाएँ", questionCount: 100 },

  // ── BSEB CLASS 10 POLITY (लोकतांत्रिक राजनीति - भाग 2) ──────────────────
  { id: "bseb_c10_pol_1", classLevel: 10, subjectId: "polity", chapterNo: 1, title: "Power Sharing in Democracy (BSEB)", hindiTitle: "लोकतंत्र में सत्ता की साझेदारी", questionCount: 100 },
  { id: "bseb_c10_pol_2", classLevel: 10, subjectId: "polity", chapterNo: 2, title: "Federalism & Bihar Panchayati Raj (BSEB)", hindiTitle: "सत्ता की कार्यप्रणाली व बिहार पंचायती राज", questionCount: 100 },
  { id: "bseb_c10_pol_3", classLevel: 10, subjectId: "polity", chapterNo: 3, title: "JP Total Revolution, Movements & Parties (BSEB)", hindiTitle: "जनसंघर्ष (संपूर्ण क्रांति), सूचना अधिकार व दल", questionCount: 100 },
  { id: "bseb_c10_pol_4", classLevel: 10, subjectId: "polity", chapterNo: 4, title: "Outcomes & Challenges of Democracy (BSEB)", hindiTitle: "लोकतंत्र की उपलब्धियाँ व चुनौतियाँ", questionCount: 100 },

  // ── BSEB CLASS 9 POLITY (लोकतांत्रिक राजनीति - भाग 1) ───────────────────
  { id: "bseb_c9_pol_1", classLevel: 9, subjectId: "polity", chapterNo: 1, title: "Evolution & Meaning of Democracy (BSEB)", hindiTitle: "लोकतंत्र का क्रमिक विकास व अर्थ", questionCount: 100 },
  { id: "bseb_c9_pol_2", classLevel: 9, subjectId: "polity", chapterNo: 2, title: "Constitution & Electoral Politics (BSEB)", hindiTitle: "संविधान निर्माण व चुनावी राजनीति", questionCount: 100 },
  { id: "bseb_c9_pol_3", classLevel: 9, subjectId: "polity", chapterNo: 3, title: "Institutions & Fundamental Rights (BSEB)", hindiTitle: "संसदीय संस्थाएँ एवं मौलिक अधिकार", questionCount: 100 },

  // ── BSEB CLASS 10 ECONOMICS (हमारी अर्थव्यवस्था - भाग 2) ──────────────────
  { id: "bseb_c10_eco_1", classLevel: 10, subjectId: "economics", chapterNo: 1, title: "Economy & Bihar Development (BSEB Ch-1)", hindiTitle: "अर्थव्यवस्था एवं विकास (बिहार सहित)", questionCount: 100 },
  { id: "bseb_c10_eco_2", classLevel: 10, subjectId: "economics", chapterNo: 2, title: "State & National Income (BSEB Ch-2)", hindiTitle: "राज्य एवं राष्ट्र की आय", questionCount: 100 },
  { id: "bseb_c10_eco_3", classLevel: 10, subjectId: "economics", chapterNo: 3, title: "Money, Credit & Financial Institutions (BSEB Ch-3/4)", hindiTitle: "मुद्रा, बचत, साख व वित्तीय संस्थाएँ", questionCount: 100 },
  { id: "bseb_c10_eco_4", classLevel: 10, subjectId: "economics", chapterNo: 4, title: "Employment, Globalisation & Consumer Rights (BSEB)", hindiTitle: "रोजगार, वैश्वीकरण व उपभोक्ता जागरण", questionCount: 100 },

  // ── BSEB CLASS 9 ECONOMICS (बिहार की ग्रामीण अर्थव्यवस्था) ────────────────
  { id: "bseb_c9_eco_1", classLevel: 9, subjectId: "economics", chapterNo: 1, title: "Economic Story of a Bihar Village (BSEB)", hindiTitle: "बिहार के एक गाँव की आर्थिक कहानी", questionCount: 100 },
  { id: "bseb_c9_eco_2", classLevel: 9, subjectId: "economics", chapterNo: 2, title: "Human Resource, Poverty & Food Security (BSEB)", hindiTitle: "मानव संसाधन, गरीबी, बेरोजगारी व खाद्य सुरक्षा", questionCount: 100 },

  // ── BSEB CLASS 10 MATHEMATICS ─────────────────────────────────────────────
  { id: "bseb_c10_math_1", classLevel: 10, subjectId: "mathematics", chapterNo: 1, title: "Real Numbers (BSEB)", hindiTitle: "वास्तविक संख्याएँ", questionCount: 100 },
  { id: "bseb_c10_math_2", classLevel: 10, subjectId: "mathematics", chapterNo: 2, title: "Polynomials (BSEB)", hindiTitle: "बहुपद", questionCount: 100 },
  { id: "bseb_c10_math_3", classLevel: 10, subjectId: "mathematics", chapterNo: 3, title: "Linear & Quadratic Equations (BSEB)", hindiTitle: "रैखिक एवं द्विघात समीकरण", questionCount: 100 },
  { id: "bseb_c10_math_4", classLevel: 10, subjectId: "mathematics", chapterNo: 4, title: "Arithmetic Progressions (BSEB)", hindiTitle: "समांतर श्रेढ़ी (A.P.)", questionCount: 100 },
  { id: "bseb_c10_math_5", classLevel: 10, subjectId: "mathematics", chapterNo: 5, title: "Triangles & Similarity (BSEB)", hindiTitle: "त्रिभुज एवं समरूपता", questionCount: 100 },
  { id: "bseb_c10_math_6", classLevel: 10, subjectId: "mathematics", chapterNo: 6, title: "Coordinate Geometry (BSEB)", hindiTitle: "नियामक (निर्देशांक) ज्यामिति", questionCount: 100 },
  { id: "bseb_c10_math_7", classLevel: 10, subjectId: "mathematics", chapterNo: 7, title: "Trigonometry & Heights-Distances (BSEB)", hindiTitle: "त्रिकोणमिति एवं ऊँचाई-दूरी", questionCount: 100 },
  { id: "bseb_c10_math_8", classLevel: 10, subjectId: "mathematics", chapterNo: 8, title: "Circles & Areas Related to Circles (BSEB)", hindiTitle: "वृत्त एवं वृत्त से संबंधित क्षेत्रफल", questionCount: 100 },
  { id: "bseb_c10_math_9", classLevel: 10, subjectId: "mathematics", chapterNo: 9, title: "Surface Areas & Volumes (BSEB)", hindiTitle: "पृष्ठीय क्षेत्रफल एवं आयतन", questionCount: 100 },
  { id: "bseb_c10_math_10", classLevel: 10, subjectId: "mathematics", chapterNo: 10, title: "Statistics & Probability (BSEB)", hindiTitle: "सांख्यिकी एवं प्रायिकता", questionCount: 100 },

  // ── BSEB CLASS 9 MATHEMATICS ──────────────────────────────────────────────
  { id: "bseb_c9_math_1", classLevel: 9, subjectId: "mathematics", chapterNo: 1, title: "Number Systems (BSEB)", hindiTitle: "संख्या पद्धति", questionCount: 100 },
  { id: "bseb_c9_math_2", classLevel: 9, subjectId: "mathematics", chapterNo: 2, title: "Polynomials (BSEB)", hindiTitle: "बहुपद", questionCount: 100 },
  { id: "bseb_c9_math_3", classLevel: 9, subjectId: "mathematics", chapterNo: 3, title: "Coordinate Geometry & Linear Equations (BSEB)", hindiTitle: "नियामक ज्यामिति एवं रैखिक समीकरण", questionCount: 100 },
  { id: "bseb_c9_math_4", classLevel: 9, subjectId: "mathematics", chapterNo: 4, title: "Lines, Angles & Triangles (BSEB)", hindiTitle: "रेखाएँ, कोण एवं त्रिभुज", questionCount: 100 },
  { id: "bseb_c9_math_5", classLevel: 9, subjectId: "mathematics", chapterNo: 5, title: "Quadrilaterals & Circles (BSEB)", hindiTitle: "चतुर्भुज एवं वृत्त", questionCount: 100 },
  { id: "bseb_c9_math_6", classLevel: 9, subjectId: "mathematics", chapterNo: 6, title: "Heron's Formula (BSEB)", hindiTitle: "हीरोन का सूत्र", questionCount: 100 },
  { id: "bseb_c9_math_7", classLevel: 9, subjectId: "mathematics", chapterNo: 7, title: "Surface Areas & Volumes (BSEB)", hindiTitle: "पृष्ठीय क्षेत्रफल एवं आयतन", questionCount: 100 },
  { id: "bseb_c9_math_8", classLevel: 9, subjectId: "mathematics", chapterNo: 8, title: "Statistics & Probability (BSEB)", hindiTitle: "सांख्यिकी एवं प्रायिकता", questionCount: 100 },

  // ── BSEB CLASS 8 PHYSICS (विज्ञान) ─────────────────────────────────────────
  { id: "bseb_c8_phy_1", classLevel: 8, subjectId: "physics", chapterNo: 1, title: "Force, Pressure & Friction (BSEB)", hindiTitle: "बल, दाब और घर्षण", questionCount: 100 },
  { id: "bseb_c8_phy_2", classLevel: 8, subjectId: "physics", chapterNo: 2, title: "Sound & Waves (BSEB)", hindiTitle: "ध्वनि एवं कंपन", questionCount: 100 },
  { id: "bseb_c8_phy_3", classLevel: 8, subjectId: "physics", chapterNo: 3, title: "Chemical Effects of Current & Lightning (BSEB)", hindiTitle: "विद्युत धारा के रासायनिक प्रभाव एवं तड़ित", questionCount: 100 },
  { id: "bseb_c8_phy_4", classLevel: 8, subjectId: "physics", chapterNo: 4, title: "Light, Eye & Solar System (BSEB)", hindiTitle: "प्रकाश, नेत्र एवं सौर परिवार", questionCount: 100 },

  // ── BSEB CLASS 7 PHYSICS (विज्ञान) ─────────────────────────────────────────
  { id: "bseb_c7_phy_1", classLevel: 7, subjectId: "physics", chapterNo: 1, title: "Heat, Temperature & Winds (BSEB)", hindiTitle: "ऊष्मा, ताप एवं हवा-आँधी", questionCount: 100 },
  { id: "bseb_c7_phy_2", classLevel: 7, subjectId: "physics", chapterNo: 2, title: "Motion, Speed & Time (BSEB)", hindiTitle: "गति, चाल और समय", questionCount: 100 },
  { id: "bseb_c7_phy_3", classLevel: 7, subjectId: "physics", chapterNo: 3, title: "Electric Current & Light (BSEB)", hindiTitle: "विद्युत धारा के प्रभाव एवं प्रकाश", questionCount: 100 },

  // ── BSEB CLASS 6 PHYSICS (विज्ञान) ─────────────────────────────────────────
  { id: "bseb_c6_phy_1", classLevel: 6, subjectId: "physics", chapterNo: 1, title: "Motion & Measurement of Distances (BSEB)", hindiTitle: "दूरी मापन एवं गति", questionCount: 100 },
  { id: "bseb_c6_phy_2", classLevel: 6, subjectId: "physics", chapterNo: 2, title: "Light, Shadows & Reflections (BSEB)", hindiTitle: "प्रकाश, छाया एवं परावर्तन", questionCount: 100 },
  { id: "bseb_c6_phy_3", classLevel: 6, subjectId: "physics", chapterNo: 3, title: "Electricity & Magnets (BSEB)", hindiTitle: "बल्ब जलाओ जगमग-जगमग एवं चुंबक", questionCount: 100 },

  // ── BSEB CLASS 8 CHEMISTRY (विज्ञान) ───────────────────────────────────────
  { id: "bseb_c8_che_1", classLevel: 8, subjectId: "chemistry", chapterNo: 1, title: "Synthetic Fibres & Plastics (BSEB)", hindiTitle: "संश्लेषित रेशे और प्लास्टिक", questionCount: 100 },
  { id: "bseb_c8_che_2", classLevel: 8, subjectId: "chemistry", chapterNo: 2, title: "Metals & Non-Metals (BSEB)", hindiTitle: "धातु एवं अधातु", questionCount: 100 },
  { id: "bseb_c8_che_3", classLevel: 8, subjectId: "chemistry", chapterNo: 3, title: "Coal & Petroleum (BSEB)", hindiTitle: "कोयला और पेट्रोलियम (ईंधन की कहानी)", questionCount: 100 },
  { id: "bseb_c8_che_4", classLevel: 8, subjectId: "chemistry", chapterNo: 4, title: "Combustion & Flame (BSEB)", hindiTitle: "दहन और ज्वाला: चीजों का जलना", questionCount: 100 },

  // ── BSEB CLASS 7 CHEMISTRY (विज्ञान) ───────────────────────────────────────
  { id: "bseb_c7_che_1", classLevel: 7, subjectId: "chemistry", chapterNo: 1, title: "Acids, Bases & Salts (BSEB)", hindiTitle: "पदार्थों की प्रकृति: अम्ल, क्षार एवं लवण", questionCount: 100 },
  { id: "bseb_c7_che_2", classLevel: 7, subjectId: "chemistry", chapterNo: 2, title: "Physical & Chemical Changes (BSEB)", hindiTitle: "भौतिक एवं रासायनिक परिवर्तन", questionCount: 100 },
  { id: "bseb_c7_che_3", classLevel: 7, subjectId: "chemistry", chapterNo: 3, title: "Wool, Silk & Water Conservation (BSEB)", hindiTitle: "जंतुओं से रेशा (ऊन-रेशम) एवं जल", questionCount: 100 },

  // ── BSEB CLASS 6 CHEMISTRY (विज्ञान) ───────────────────────────────────────
  { id: "bseb_c6_che_1", classLevel: 6, subjectId: "chemistry", chapterNo: 1, title: "Sorting Materials into Groups (BSEB)", hindiTitle: "वस्तुओं के समूह एवं पदार्थ के गुण", questionCount: 100 },
  { id: "bseb_c6_che_2", classLevel: 6, subjectId: "chemistry", chapterNo: 2, title: "Separation of Substances (BSEB)", hindiTitle: "पदार्थों का पृथक्करण", questionCount: 100 },
  { id: "bseb_c6_che_3", classLevel: 6, subjectId: "chemistry", chapterNo: 3, title: "Changes Around Us & Air (BSEB)", hindiTitle: "हमारे चारों ओर के परिवर्तन एवं वायु", questionCount: 100 },

  // ── BSEB CLASS 8 BIOLOGY (विज्ञान) ─────────────────────────────────────────
  { id: "bseb_c8_bio_1", classLevel: 8, subjectId: "biology", chapterNo: 1, title: "Crop Production & Management (BSEB)", hindiTitle: "फसल उत्पादन एवं प्रबंधन", questionCount: 100 },
  { id: "bseb_c8_bio_2", classLevel: 8, subjectId: "biology", chapterNo: 2, title: "Microorganisms: Friend & Foe (BSEB)", hindiTitle: "सूक्ष्मजीवों का संसार: मित्र एवं शत्रु", questionCount: 100 },
  { id: "bseb_c8_bio_3", classLevel: 8, subjectId: "biology", chapterNo: 3, title: "Cell, Reproduction & Adolescence (BSEB)", hindiTitle: "कोशिका, जंतुओं में प्रजनन एवं किशोरावस्था", questionCount: 100 },
  { id: "bseb_c8_bio_4", classLevel: 8, subjectId: "biology", chapterNo: 4, title: "Conservation & Air/Water Pollution (BSEB)", hindiTitle: "जैव-विविधता संरक्षण एवं प्रदूषण", questionCount: 100 },

  // ── BSEB CLASS 7 BIOLOGY (विज्ञान) ─────────────────────────────────────────
  { id: "bseb_c7_bio_1", classLevel: 7, subjectId: "biology", chapterNo: 1, title: "Nutrition in Plants & Animals (BSEB)", hindiTitle: "पौधों एवं जंतुओं में पोषण", questionCount: 100 },
  { id: "bseb_c7_bio_2", classLevel: 7, subjectId: "biology", chapterNo: 2, title: "Respiration & Blood Transportation (BSEB)", hindiTitle: "जीवों में श्वसन एवं रक्त संवहन", questionCount: 100 },
  { id: "bseb_c7_bio_3", classLevel: 7, subjectId: "biology", chapterNo: 3, title: "Plant Reproduction & Forests (BSEB)", hindiTitle: "पौधों में जनन एवं वन तथा उपज", questionCount: 100 },

  // ── BSEB CLASS 6 BIOLOGY (विज्ञान) ─────────────────────────────────────────
  { id: "bseb_c6_bio_1", classLevel: 6, subjectId: "biology", chapterNo: 1, title: "Components of Food (BSEB)", hindiTitle: "भोजन के घटक एवं पोषण", questionCount: 100 },
  { id: "bseb_c6_bio_2", classLevel: 6, subjectId: "biology", chapterNo: 2, title: "Plants & Movement in Living Beings (BSEB)", hindiTitle: "पौधों की दुनिया एवं सजीवों में गति", questionCount: 100 },
  { id: "bseb_c6_bio_3", classLevel: 6, subjectId: "biology", chapterNo: 3, title: "Living Organisms & Habitat (BSEB)", hindiTitle: "सजीव एवं उनका आवास", questionCount: 100 },

  // ── BSEB CLASS 8 HISTORY (अतीत से वर्तमान - भाग 3) ───────────────────────
  { id: "bseb_c8_his_1", classLevel: 8, subjectId: "history", chapterNo: 1, title: "British Rule & 1857 Revolt in Bihar (BSEB)", hindiTitle: "अंग्रेजी शासन एवं 1857 का संग्राम (कुँवर सिंह)", questionCount: 100 },
  { id: "bseb_c8_his_2", classLevel: 8, subjectId: "history", chapterNo: 2, title: "Rural Life, Tribals & Crafts (BSEB)", hindiTitle: "ग्रामीण जीवन, आदिवासी विद्रोह एवं शिल्प", questionCount: 100 },
  { id: "bseb_c8_his_3", classLevel: 8, subjectId: "history", chapterNo: 3, title: "Social Reform & Freedom Struggle (BSEB)", hindiTitle: "समाज सुधार, चंपारण एवं स्वतंत्रता आंदोलन", questionCount: 100 },

  // ── BSEB CLASS 7 HISTORY (अतीत से वर्तमान - भाग 2) ───────────────────────
  { id: "bseb_c7_his_1", classLevel: 7, subjectId: "history", chapterNo: 1, title: "Medieval Dynasties & Delhi Sultanate (BSEB)", hindiTitle: "नए राज्य एवं दिल्ली सल्तनत", questionCount: 100 },
  { id: "bseb_c7_his_2", classLevel: 7, subjectId: "history", chapterNo: 2, title: "Mughal Empire, Sher Shah & Architecture (BSEB)", hindiTitle: "मुगल साम्राज्य, शेरशाह सूरी एवं स्थापत्य", questionCount: 100 },
  { id: "bseb_c7_his_3", classLevel: 7, subjectId: "history", chapterNo: 3, title: "Bhakti-Sufi & Regional Cultures (BSEB)", hindiTitle: "भक्ति-सूफी संत एवं क्षेत्रीय संस्कृति", questionCount: 100 },

  // ── BSEB CLASS 6 HISTORY (अतीत से वर्तमान - भाग 1) ───────────────────────
  { id: "bseb_c6_his_1", classLevel: 6, subjectId: "history", chapterNo: 1, title: "Stone Age & Harappan Civilisation (BSEB)", hindiTitle: "आरंभिक मानव एवं हड़प्पा सभ्यता", questionCount: 100 },
  { id: "bseb_c6_his_2", classLevel: 6, subjectId: "history", chapterNo: 2, title: "Vedic Culture, Magadha, Buddha & Mahavira (BSEB)", hindiTitle: "वैदिक संस्कृति, मगध, बुद्ध एवं महावीर", questionCount: 100 },
  { id: "bseb_c6_his_3", classLevel: 6, subjectId: "history", chapterNo: 3, title: "Mauryan Empire (Patliputra) & Gupta Age (BSEB)", hindiTitle: "मौर्य साम्राज्य (पाटलिपुत्र) से गुप्त काल", questionCount: 100 },

  // ── BSEB CLASS 8 GEOGRAPHY (हमारी दुनिया - भाग 3) ────────────────────────
  { id: "bseb_c8_geo_1", classLevel: 8, subjectId: "geography", chapterNo: 1, title: "Resources: Land, Soil & Water (BSEB)", hindiTitle: "संसाधन: भूमि, मृदा एवं जल", questionCount: 100 },
  { id: "bseb_c8_geo_2", classLevel: 8, subjectId: "geography", chapterNo: 2, title: "Minerals, Energy & Agriculture (BSEB)", hindiTitle: "खनिज, ऊर्जा संसाधन एवं कृषि", questionCount: 100 },
  { id: "bseb_c8_geo_3", classLevel: 8, subjectId: "geography", chapterNo: 3, title: "Industries & Human Resource (BSEB)", hindiTitle: "उद्योग एवं मानव संसाधन", questionCount: 100 },

  // ── BSEB CLASS 7 GEOGRAPHY (हमारी दुनिया - भाग 2) ────────────────────────
  { id: "bseb_c7_geo_1", classLevel: 7, subjectId: "geography", chapterNo: 1, title: "Interior of Earth & Rocks (BSEB)", hindiTitle: "पृथ्वी के अंदर ताक-झाँक एवं चट्टानें", questionCount: 100 },
  { id: "bseb_c7_geo_2", classLevel: 7, subjectId: "geography", chapterNo: 2, title: "Atmosphere, Hydrosphere & Landforms (BSEB)", hindiTitle: "वायुमंडल, जल चक्र एवं स्थलरूप", questionCount: 100 },
  { id: "bseb_c7_geo_3", classLevel: 7, subjectId: "geography", chapterNo: 3, title: "Human Environment, Bihar & Regions (BSEB)", hindiTitle: "मानव पर्यावरण एवं विभिन्न प्रदेश", questionCount: 100 },

  // ── BSEB CLASS 6 GEOGRAPHY (हमारी दुनिया - भाग 1) ────────────────────────
  { id: "bseb_c6_geo_1", classLevel: 6, subjectId: "geography", chapterNo: 1, title: "Solar System & Globe: Latitudes-Longitudes (BSEB)", hindiTitle: "हमारा सौरमंडल एवं पृथ्वी पर अक्षांश-देशांतर", questionCount: 100 },
  { id: "bseb_c6_geo_2", classLevel: 6, subjectId: "geography", chapterNo: 2, title: "Motions of Earth & Maps (BSEB)", hindiTitle: "पृथ्वी की गतियाँ एवं मानचित्र अध्ययन", questionCount: 100 },
  { id: "bseb_c6_geo_3", classLevel: 6, subjectId: "geography", chapterNo: 3, title: "Realms of Earth & Bihar/India (BSEB)", hindiTitle: "पृथ्वी के परिमंडल, भारत एवं बिहार दर्शन", questionCount: 100 },

  // ── BSEB CLASS 8 POLITY (सामाजिक, आर्थिक एवं राजनीतिक जीवन - भाग 3) ────────
  { id: "bseb_c8_pol_1", classLevel: 8, subjectId: "polity", chapterNo: 1, title: "Indian Constitution & Secularism (BSEB)", hindiTitle: "भारतीय संविधान एवं धर्मनिरपेक्षता", questionCount: 100 },
  { id: "bseb_c8_pol_2", classLevel: 8, subjectId: "polity", chapterNo: 2, title: "Parliament, Laws & Judiciary (BSEB)", hindiTitle: "संसद, कानून निर्माण एवं न्यायपालिका", questionCount: 100 },
  { id: "bseb_c8_pol_3", classLevel: 8, subjectId: "polity", chapterNo: 3, title: "Social Justice & Marginalised Groups (BSEB)", hindiTitle: "सामाजिक न्याय एवं हाशिए के समुदाय", questionCount: 100 },

  // ── BSEB CLASS 7 POLITY (सामाजिक, आर्थिक एवं राजनीतिक जीवन - भाग 2) ────────
  { id: "bseb_c7_pol_1", classLevel: 7, subjectId: "polity", chapterNo: 1, title: "Equality & Public Health Services (BSEB)", hindiTitle: "लोकतंत्र में समानता एवं स्वास्थ्य सेवाएँ", questionCount: 100 },
  { id: "bseb_c7_pol_2", classLevel: 7, subjectId: "polity", chapterNo: 2, title: "State Government & Legislature (BSEB)", hindiTitle: "राज्य सरकार एवं विधानमंडल की कार्यप्रणाली", questionCount: 100 },
  { id: "bseb_c7_pol_3", classLevel: 7, subjectId: "polity", chapterNo: 3, title: "Media, Gender & Social Equality (BSEB)", hindiTitle: "मीडिया, लैंगिक समझ एवं समानता", questionCount: 100 },

  // ── BSEB CLASS 6 POLITY (सामाजिक, आर्थिक एवं राजनीतिक जीवन - भाग 1) ────────
  { id: "bseb_c6_pol_1", classLevel: 6, subjectId: "polity", chapterNo: 1, title: "Diversity & Social Equality (BSEB)", hindiTitle: "विविधता की समझ एवं भेदभाव से बचाव", questionCount: 100 },
  { id: "bseb_c6_pol_2", classLevel: 6, subjectId: "polity", chapterNo: 2, title: "Government & Gram Panchayat (BSEB)", hindiTitle: "सरकार, ग्राम सभा एवं पंचायती राज", questionCount: 100 },
  { id: "bseb_c6_pol_3", classLevel: 6, subjectId: "polity", chapterNo: 3, title: "Rural & Urban Local Administration (BSEB)", hindiTitle: "ग्रामीण एवं शहरी स्थानीय प्रशासन", questionCount: 100 },

  // ── BSEB CLASS 8 ECONOMICS ────────────────────────────────────────────────
  { id: "bseb_c8_eco_1", classLevel: 8, subjectId: "economics", chapterNo: 1, title: "Public Facilities & Basic Infrastructure (BSEB)", hindiTitle: "जनसुविधाएँ एवं बुनियादी ढाँचा", questionCount: 100 },
  { id: "bseb_c8_eco_2", classLevel: 8, subjectId: "economics", chapterNo: 2, title: "Consumer Rights & Labour Laws (BSEB)", hindiTitle: "उपभोक्ता अधिकार एवं श्रमिक सुरक्षा कानून", questionCount: 100 },

  // ── BSEB CLASS 7 ECONOMICS ────────────────────────────────────────────────
  { id: "bseb_c7_eco_1", classLevel: 7, subjectId: "economics", chapterNo: 1, title: "Local Markets, Haat & Market Chain (BSEB)", hindiTitle: "स्थानीय बाज़ार, हाट एवं बाज़ार श्रृंखला", questionCount: 100 },
  { id: "bseb_c7_eco_2", classLevel: 7, subjectId: "economics", chapterNo: 2, title: "Weavers, Cooperatives & Fair Trade (BSEB)", hindiTitle: "बुनकर, सहकारी समिति एवं उचित व्यापार", questionCount: 100 },

  // ── BSEB CLASS 6 ECONOMICS ────────────────────────────────────────────────
  { id: "bseb_c6_eco_1", classLevel: 6, subjectId: "economics", chapterNo: 1, title: "Rural & Urban Livelihoods in Bihar (BSEB)", hindiTitle: "बिहार में ग्रामीण एवं शहरी आजीविका", questionCount: 100 },
  { id: "bseb_c6_eco_2", classLevel: 6, subjectId: "economics", chapterNo: 2, title: "Occupations, Barter & Money Basics (BSEB)", hindiTitle: "व्यवसाय, वस्तु-विनिमय एवं मुद्रा", questionCount: 100 },

  // ── BSEB CLASS 8 MATHEMATICS (गणित) ───────────────────────────────────────
  { id: "bseb_c8_math_1", classLevel: 8, subjectId: "mathematics", chapterNo: 1, title: "Rational Numbers, Squares & Cubes (BSEB)", hindiTitle: "परिमेय संख्याएँ, वर्ग-वर्गमूल एवं घन-घनमूल", questionCount: 100 },
  { id: "bseb_c8_math_2", classLevel: 8, subjectId: "mathematics", chapterNo: 2, title: "Linear Equations & Algebraic Identities (BSEB)", hindiTitle: "एक चर वाले रैखिक समीकरण एवं बीजीय सर्वसमिकाएँ", questionCount: 100 },
  { id: "bseb_c8_math_3", classLevel: 8, subjectId: "mathematics", chapterNo: 3, title: "Polygons, Quadrilaterals & Mensuration (BSEB)", hindiTitle: "चतुर्भुज की समझ एवं क्षेत्रमिति", questionCount: 100 },
  { id: "bseb_c8_math_4", classLevel: 8, subjectId: "mathematics", chapterNo: 4, title: "Comparing Quantities: CI & Discount (BSEB)", hindiTitle: "राशियों की तुलना (चक्रवृद्धि ब्याज व बट्टा)", questionCount: 100 },
  { id: "bseb_c8_math_5", classLevel: 8, subjectId: "mathematics", chapterNo: 5, title: "Exponents, Proportions & Probability (BSEB)", hindiTitle: "घातांक, अनुपात एवं प्रायिकता", questionCount: 100 },

  // ── BSEB CLASS 7 MATHEMATICS (गणित) ───────────────────────────────────────
  { id: "bseb_c7_math_1", classLevel: 7, subjectId: "mathematics", chapterNo: 1, title: "Integers, Fractions & Decimals (BSEB)", hindiTitle: "पूर्णांक, भिन्न एवं दशमलव संख्याएँ", questionCount: 100 },
  { id: "bseb_c7_math_2", classLevel: 7, subjectId: "mathematics", chapterNo: 2, title: "Simple Equations, Lines & Angles (BSEB)", hindiTitle: "सरल समीकरण, रेखाएँ एवं कोण", questionCount: 100 },
  { id: "bseb_c7_math_3", classLevel: 7, subjectId: "mathematics", chapterNo: 3, title: "Triangles, Congruence & Symmetry (BSEB)", hindiTitle: "त्रिभुज, सर्वांगसमता एवं सममिति", questionCount: 100 },
  { id: "bseb_c7_math_4", classLevel: 7, subjectId: "mathematics", chapterNo: 4, title: "Percentage, Profit-Loss & Simple Interest (BSEB)", hindiTitle: "प्रतिशत, लाभ-हानि एवं साधारण ब्याज", questionCount: 100 },
  { id: "bseb_c7_math_5", classLevel: 7, subjectId: "mathematics", chapterNo: 5, title: "Perimeter, Area, Exponents & Algebra (BSEB)", hindiTitle: "परिमाप, क्षेत्रफल, घातांक एवं बीजगणित", questionCount: 100 },

  // ── BSEB CLASS 6 MATHEMATICS (गणित) ───────────────────────────────────────
  { id: "bseb_c6_math_1", classLevel: 6, subjectId: "mathematics", chapterNo: 1, title: "Number System, Factors, HCF & LCM (BSEB)", hindiTitle: "संख्याओं की समझ (म.स. एवं ल.स.)", questionCount: 100 },
  { id: "bseb_c6_math_2", classLevel: 6, subjectId: "mathematics", chapterNo: 2, title: "Whole Numbers & Integers (BSEB)", hindiTitle: "पूर्ण संख्याएँ एवं पूर्णांक", questionCount: 100 },
  { id: "bseb_c6_math_3", classLevel: 6, subjectId: "mathematics", chapterNo: 3, title: "Fractions & Decimals (BSEB)", hindiTitle: "भिन्न एवं दशमलव", questionCount: 100 },
  { id: "bseb_c6_math_4", classLevel: 6, subjectId: "mathematics", chapterNo: 4, title: "Basic Geometry & Mensuration (BSEB)", hindiTitle: "ज्यामिति की प्रारंभिक अवधारणा एवं क्षेत्रमिति", questionCount: 100 },
  { id: "bseb_c6_math_5", classLevel: 6, subjectId: "mathematics", chapterNo: 5, title: "Algebra, Ratio & Proportion (BSEB)", hindiTitle: "बीजगणित, अनुपात एवं समानुपात", questionCount: 100 },
  ...SENIOR_BSEB_LESSONS,
];

let cachedExpandedCbseLessons: BoardLessonMeta[] | null = null;
let cachedExpandedBsebLessons: BoardLessonMeta[] | null = null;

export function getAllLessonsForBoard(board: BoardEdition = "cbse"): BoardLessonMeta[] {
  if (board === "bseb") {
    if (!cachedExpandedBsebLessons) {
      cachedExpandedBsebLessons = expandLessonsWithSplits(BSEB_LESSONS);
    }
    return cachedExpandedBsebLessons;
  }
  if (!cachedExpandedCbseLessons) {
    cachedExpandedCbseLessons = expandLessonsWithSplits(BOARD_LESSONS);
  }
  return cachedExpandedCbseLessons;
}

export function getLessonsForClassSubject(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  board: BoardEdition = "cbse"
): BoardLessonMeta[] {
  const source = getAllLessonsForBoard(board);
  return source
    .filter((l) => l.classLevel === classLevel && l.subjectId === subjectId)
    .sort((a, b) => a.chapterNo - b.chapterNo);
}
