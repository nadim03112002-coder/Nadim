import type {
  AnnualActivityCategory,
  AnnualActivityFrequency,
  AnnualActivityItem,
  AnnualActivityPlanConfig,
  AnnualActivityWing,
  School,
} from "../school-types";

export interface AcademicMonthMeta {
  monthIndex: number; // 4..12, 1..3
  name: string;
  nameHi: string;
  shortName: string;
  themeHeadline: string;
}

export const ACADEMIC_MONTHS: AcademicMonthMeta[] = [
  { monthIndex: 4, name: "April", nameHi: "अप्रैल", shortName: "Apr", themeHeadline: "New Session Welcome & Earth Care" },
  { monthIndex: 5, name: "May", nameHi: "मई", shortName: "May", themeHeadline: "Creativity, Mother's Day & Summer Camp" },
  { monthIndex: 6, name: "June", nameHi: "जून", shortName: "Jun", themeHeadline: "Yoga Day, Environment & Reopening" },
  { monthIndex: 7, name: "July", nameHi: "जुलाई", shortName: "Jul", themeHeadline: "Van Mahotsav, Reading & House Clubs" },
  { monthIndex: 8, name: "August", nameHi: "अगस्त", shortName: "Aug", themeHeadline: "Patriotism, Rakhi & Term Prep" },
  { monthIndex: 9, name: "September", nameHi: "सितंबर", shortName: "Sep", themeHeadline: "Teachers' Day, Hindi Diwas & Half-Yearly" },
  { monthIndex: 10, name: "October", nameHi: "अक्टूबर", shortName: "Oct", themeHeadline: "Gandhi Jayanti, Festive Crafts & PTM" },
  { monthIndex: 11, name: "November", nameHi: "नवंबर", shortName: "Nov", themeHeadline: "Bal Diwas, Science Expo & Heritage" },
  { monthIndex: 12, name: "December", nameHi: "दिसंबर", shortName: "Dec", themeHeadline: "Annual Sports Meet & Winter Carnival" },
  { monthIndex: 1, name: "January", nameHi: "जनवरी", shortName: "Jan", themeHeadline: "New Year Goals, Republic Day & Pre-Boards" },
  { monthIndex: 2, name: "February", nameHi: "फरवरी", shortName: "Feb", themeHeadline: "Basant Panchami, Annual Day & Revision" },
  { monthIndex: 3, name: "March", nameHi: "मार्च", shortName: "Mar", themeHeadline: "Annual Examinations & Graduation PTM" },
];

export const ANNUAL_CATEGORY_META: Record<
  AnnualActivityCategory,
  { label: string; labelHi: string; chipClass: string; printBg: string; printColor: string }
> = {
  ACADEMIC: {
    label: "Academic & Exams",
    labelHi: "शैक्षणिक व परीक्षा",
    chipClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
    printBg: "#EFF6FF",
    printColor: "#1D4ED8",
  },
  SATURDAY_CLUB: {
    label: "Saturday Bagless / CCA",
    labelHi: "शनिवार क्लब",
    chipClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
    printBg: "#EEF2FF",
    printColor: "#4338CA",
  },
  CULTURAL: {
    label: "Cultural & Fest",
    labelHi: "सांस्कृतिक कार्यक्रम",
    chipClass: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    printBg: "#FFFBEB",
    printColor: "#B45309",
  },
  SPORTS: {
    label: "Sports & Yoga",
    labelHi: "खेलकूद व योग",
    chipClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    printBg: "#ECFDF5",
    printColor: "#047857",
  },
  SCIENCE_ECO: {
    label: "Science, Tech & Eco",
    labelHi: "विज्ञान व पर्यावरण",
    chipClass: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30",
    printBg: "#F0FDFA",
    printColor: "#0F766E",
  },
  PTM_PARENT: {
    label: "PTM & Parent Connect",
    labelHi: "अभिभावक बैठक",
    chipClass: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30",
    printBg: "#FAF5FF",
    printColor: "#7E22CE",
  },
  SAFETY_HEALTH: {
    label: "Health & Safety Drill",
    labelHi: "स्वास्थ्य व सुरक्षा",
    chipClass: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30",
    printBg: "#ECFEFF",
    printColor: "#0E7490",
  },
  HOLIDAY: {
    label: "Festival / Vacation",
    labelHi: "अवकाश / त्यौहार",
    chipClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    printBg: "#FFF1F2",
    printColor: "#BE123C",
  },
};

export const ANNUAL_FREQUENCY_META: Record<
  AnnualActivityFrequency,
  { label: string; labelHi: string; cadenceNote: string }
> = {
  WEEKLY_SAT: { label: "Saturday Club (4x/Month)", labelHi: "साप्ताहिक शनिवार", cadenceNote: "Every Sat" },
  BIWEEKLY: { label: "Bi-Weekly (2x/Month)", labelHi: "पाक्षिक (15 दिन)", cadenceNote: "2x / Month" },
  MONTHLY: { label: "Monthly (1x/Month)", labelHi: "मासिक", cadenceNote: "1x / Month" },
  TERM_EXAM: { label: "Term / Exam Cycle", labelHi: "त्रैमासिक / परीक्षा", cadenceNote: "Term Wise" },
  ANNUAL: { label: "Annual / Mega Event", labelHi: "वार्षिक विशेष", cadenceNote: "Yearly" },
};

export const ANNUAL_WING_META: Record<
  AnnualActivityWing,
  { label: string; shortLabel: string; classesHint: string }
> = {
  ALL: { label: "All Wings (Whole School)", shortLabel: "All Classes", classesHint: "Nursery - Class 12" },
  PRE_PRIMARY: { label: "Pre-Primary Wing", shortLabel: "Pre-Primary", classesHint: "Nursery, LKG, UKG" },
  PRIMARY: { label: "Primary Wing", shortLabel: "Class 1 - 5", classesHint: "Class 1 to 5" },
  MIDDLE: { label: "Middle Wing", shortLabel: "Class 6 - 8", classesHint: "Class 6 to 8" },
  SENIOR: { label: "Senior Wing", shortLabel: "Class 9 - 12", classesHint: "Class 9 to 12" },
};

export function inferSessionStartYear(sessionLabel?: string, startMonthFallback = 4): number {
  const match = String(sessionLabel || "").match(/(20\d{2})/);
  if (match) return Number(match[1]);
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return m >= startMonthFallback ? y : y - 1;
}

export function getCalendarYearForAcademicMonth(monthIndex: number, startYear: number, startMonth = 4): number {
  if (startMonth <= 1) return startYear;
  return monthIndex >= startMonth ? startYear : startYear + 1;
}

export function getOrderedAcademicMonths(startMonthOrSession?: number | { startDate?: string | null; endDate?: string | null } | null): AcademicMonthMeta[] {
  let startMonth = 4;
  if (typeof startMonthOrSession === "number" && startMonthOrSession >= 1 && startMonthOrSession <= 12) {
    startMonth = startMonthOrSession;
  } else if (startMonthOrSession && typeof startMonthOrSession === "object" && startMonthOrSession.startDate && /^\d{4}-\d{2}/.test(startMonthOrSession.startDate)) {
    const parsed = parseInt(startMonthOrSession.startDate.slice(5, 7), 10);
    if (parsed >= 1 && parsed <= 12) startMonth = parsed;
  }
  if (startMonth === 4) return ACADEMIC_MONTHS;
  const byMonthNum = new Map<number, AcademicMonthMeta>();
  ACADEMIC_MONTHS.forEach((m) => byMonthNum.set(m.monthIndex, m));
  const ordered: AcademicMonthMeta[] = [];
  for (let i = 0; i < 12; i++) {
    const idx = ((startMonth - 1 + i) % 12) + 1;
    const meta = byMonthNum.get(idx);
    if (meta) ordered.push(meta);
  }
  return ordered;
}

function getNthWeekdayYmd(year: number, monthIndex: number, weekday: number, nth: number): string {
  const first = new Date(year, monthIndex - 1, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  const day = 1 + offset + (nth - 1) * 7;
  const maxDay = new Date(year, monthIndex, 0).getDate();
  const clamped = Math.min(day, maxDay);
  return `${year}-${String(monthIndex).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}

function fixedYmd(year: number, monthIndex: number, day: number): string {
  const maxDay = new Date(year, monthIndex, 0).getDate();
  const clamped = Math.min(Math.max(1, day), maxDay);
  return `${year}-${String(monthIndex).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}

interface RawTemplateEntry {
  monthIndex: number;
  day?: number;
  nthSaturday?: 1 | 2 | 3 | 4;
  weekSlot: string;
  title: string;
  titleHi: string;
  category: AnnualActivityCategory;
  frequency: AnnualActivityFrequency;
  wing: AnnualActivityWing;
  description: string;
}

const MASTER_YEARLY_TEMPLATE_ENTRIES: RawTemplateEntry[] = [
  // ── APRIL (Session Opening & Earth Care) — 8 Activities ──
  {
    monthIndex: 4,
    day: 1,
    weekSlot: "01 Apr",
    title: "New Academic Session Welcome Assembly",
    titleHi: "नया सत्र स्वागत व तिलक समारोह",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Welcome ceremony for students, class rules orientation, book/diary setup, and morning pledge.",
  },
  {
    monthIndex: 4,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Red & Yellow Colour Day + Thumb Painting",
    titleHi: "कलर डे व फिंगर पेंटिंग",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRE_PRIMARY",
    description: "Joyful bagless colour recognition, clay play, and finger painting for Nursery–UKG.",
  },
  {
    monthIndex: 4,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Beautiful Handwriting & Calligraphy Contest",
    titleHi: "सुलेख व कैलीग्राफी प्रतियोगिता",
    category: "ACADEMIC",
    frequency: "WEEKLY_SAT",
    wing: "PRIMARY",
    description: "Hindi and English neat handwriting challenge to build strong notebook habits from April.",
  },
  {
    monthIndex: 4,
    day: 14,
    weekSlot: "14 Apr",
    title: "Ambedkar Jayanti & Equality Assembly",
    titleHi: "अंबेडकर जयंती व संविधान चेतना सभा",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "MIDDLE",
    description: "Special morning talk, constitution values quiz, and essay reading.",
  },
  {
    monthIndex: 4,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Good Touch, Bad Touch & Hygiene Workshop",
    titleHi: "स्वास्थ्य, स्वच्छता व सुरक्षा कार्यशाला",
    category: "SAFETY_HEALTH",
    frequency: "BIWEEKLY",
    wing: "ALL",
    description: "Age-wise child safety awareness, handwash habit, nail & uniform hygiene check.",
  },
  {
    monthIndex: 4,
    day: 22,
    weekSlot: "22 Apr",
    title: "Earth Day Poster, Save Water & Sapling Drive",
    titleHi: "पृथ्वी दिवस व जल संरक्षण अभियान",
    category: "SCIENCE_ECO",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Eco-club poster competition, Save Water pledge, and campus flower-bed plantation.",
  },
  {
    monthIndex: 4,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "House Formation & Morning Yoga Kickoff",
    titleHi: "हाउस विभाजन व योग अभ्यास",
    category: "SPORTS",
    frequency: "WEEKLY_SAT",
    wing: "ALL",
    description: "Division of students into 4 school houses with house captain badges & Surya Namaskar drill.",
  },
  {
    monthIndex: 4,
    day: 29,
    weekSlot: "Month End",
    title: "Orientation PTM & Parent App Training",
    titleHi: "अभिभावक परिचय बैठक व ऐप प्रशिक्षण",
    category: "PTM_PARENT",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Meet class teachers, review annual planner, and activate parent portal & fee alerts.",
  },

  // ── MAY (Creativity, Family & Summer Safety) — 7 Activities ──
  {
    monthIndex: 5,
    day: 1,
    weekSlot: "01 May",
    title: "Labour Day Thank-You Card for Helpers",
    titleHi: "श्रम दिवस आभार कार्ड गतिविधि",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "PRIMARY",
    description: "Students craft thank-you cards for school drivers, cleaners, and security guards.",
  },
  {
    monthIndex: 5,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Fruit Chaat, Lemonade & Healthy Tiffin Day",
    titleHi: "हेल्दी टिफिन व फ्रूट सलाद डे",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRE_PRIMARY",
    description: "No-flame summer salad & nimbu-pani activity teaching nutrition and sharing.",
  },
  {
    monthIndex: 5,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Mother's Day Greeting Card & Poem Celebration",
    titleHi: "मातृ दिवस कार्ड व कविता वाचन",
    category: "CULTURAL",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Handmade photo cards, poem recitation, and special appreciation note for mothers.",
  },
  {
    monthIndex: 5,
    day: 14,
    weekSlot: "Mid May",
    title: "Periodic Test 1 (PA-1 / Unit Test 1)",
    titleHi: "प्रथम आवधिक परीक्षा (PA-1)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "First unit test cycle before summer vacation to check April–May syllabus foundation.",
  },
  {
    monthIndex: 5,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Summer Hobby Camp (Art, Dance, Vedic Maths)",
    titleHi: "समर कैंप व क्रिएटिव वर्कशॉप",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "ALL",
    description: "Fun art craft, dance, origami, spoken English games, and mental maths puzzles.",
  },
  {
    monthIndex: 5,
    day: 20,
    weekSlot: "20 May",
    title: "Heatwave Safety & Holiday Homework Briefing",
    titleHi: "ग्रीष्म सुरक्षा व हॉलिडे होमवर्क गाइड",
    category: "SAFETY_HEALTH",
    frequency: "BIWEEKLY",
    wing: "ALL",
    description: "Hydration awareness and creative project-based summer holiday homework distribution.",
  },
  {
    monthIndex: 5,
    day: 22,
    weekSlot: "Late May",
    title: "Summer Vacation Begins",
    titleHi: "ग्रीष्मकालीन अवकाश प्रारंभ",
    category: "HOLIDAY",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Summer break starts; online creative tasks & reading challenge remain active on portal.",
  },

  // ── JUNE (Yoga, Environment & Reopening) — 5 Activities ──
  {
    monthIndex: 6,
    day: 5,
    weekSlot: "05 Jun",
    title: "World Environment Day Home Sapling Challenge",
    titleHi: "विश्व पर्यावरण दिवस पौधारोपण",
    category: "SCIENCE_ECO",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Students plant 1 sapling at home during vacation and upload photo to classroom community.",
  },
  {
    monthIndex: 6,
    day: 21,
    weekSlot: "21 Jun",
    title: "International Yoga Day Celebration",
    titleHi: "अंतर्राष्ट्रीय योग दिवस समारोह",
    category: "SPORTS",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Mass morning yoga, Pranayama, and Surya Namaskar session for students, staff & parents.",
  },
  {
    monthIndex: 6,
    day: 24,
    weekSlot: "Late Jun",
    title: "School Reopens After Summer Vacation",
    titleHi: "अवकाश के बाद विद्यालय पुनः प्रारंभ",
    category: "ACADEMIC",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Holiday project showcase desk, attendance welcome, and Term 1 pacing start.",
  },
  {
    monthIndex: 6,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Holiday Homework Exhibition & Show-and-Tell",
    titleHi: "हॉलिडे प्रोजेक्ट प्रदर्शनी",
    category: "SATURDAY_CLUB",
    frequency: "MONTHLY",
    wing: "PRIMARY",
    description: "Students present summer craft models and reading journals in class exhibition.",
  },
  {
    monthIndex: 6,
    day: 29,
    weekSlot: "Month End",
    title: "PA-1 Result Review PTM",
    titleHi: "PA-1 परिणाम व अभिभावक बैठक",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Review of Unit Test 1 notebooks and early academic feedback with parents.",
  },

  // ── JULY (Monsoon, Reading & House Competitions) — 8 Activities ──
  {
    monthIndex: 7,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Paper Boat, Umbrella Craft & Green Colour Day",
    titleHi: "ग्रीन डे व मानसून क्राफ्ट",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRE_PRIMARY",
    description: "Green dress code, monsoon rhymes, paper boat craft, and leaf-printing fun.",
  },
  {
    monthIndex: 7,
    day: 7,
    weekSlot: "1st Week",
    title: "Van Mahotsav & Medicinal Garden Plantation",
    titleHi: "वन महोत्सव व पौधारोपण सप्ताह",
    category: "SCIENCE_ECO",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Class-wise tree adoption and planting Tulsi, Neem & Neem-giloy in school garden.",
  },
  {
    monthIndex: 7,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Inter-House Spell Bee & Vocabulary Quiz",
    titleHi: "स्पेलिंग बी व शब्दकोश प्रतियोगिता",
    category: "ACADEMIC",
    frequency: "WEEKLY_SAT",
    wing: "PRIMARY",
    description: "English and Hindi spelling rounds, word-chain challenge, and dictionary race.",
  },
  {
    monthIndex: 7,
    day: 15,
    weekSlot: "15 Jul",
    title: "Book Reading Marathon & Storytelling Hour",
    titleHi: "पुस्तक पठन व कहानी वाचन दिवस",
    category: "ACADEMIC",
    frequency: "BIWEEKLY",
    wing: "ALL",
    description: "Library reading hour, book review slips, and story dramatization.",
  },
  {
    monthIndex: 7,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Clay Modelling & Best-Out-Of-Waste Competition",
    titleHi: "क्ले मॉडलिंग व वेस्ट-टू-बेस्ट कला",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "MIDDLE",
    description: "Eco-friendly pen stands, bird feeders, and decorative crafts from recycled bottles/paper.",
  },
  {
    monthIndex: 7,
    day: 24,
    weekSlot: "24 Jul",
    title: "Dental, Vision & General Health Camp",
    titleHi: "स्वास्थ्य, दंत व नेत्र जांच शिविर",
    category: "SAFETY_HEALTH",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Height, weight, BMI, eye checkup, and dental screening record updated in student profile.",
  },
  {
    monthIndex: 7,
    day: 26,
    weekSlot: "26 Jul",
    title: "Kargil Vijay Diwas Tribute Assembly",
    titleHi: "कारगिल विजय दिवस श्रद्धांजलि सभा",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "SENIOR",
    description: "Patriotic speeches, wall magazine tribute, and armed forces bravery stories.",
  },
  {
    monthIndex: 7,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Indoor Chess, Carrom & Skipping League",
    titleHi: "इनडोर चेस, कैरम व रोप स्किपिंग",
    category: "SPORTS",
    frequency: "WEEKLY_SAT",
    wing: "ALL",
    description: "Inter-house board games championship and primary fitness challenges.",
  },

  // ── AUGUST (Patriotism, Festivals & Skills) — 9 Activities ──
  {
    monthIndex: 8,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Friendship Band & Rakhi Making Competition",
    titleHi: "राखी निर्माण व थाली सजावट",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "ALL",
    description: "Creative hand-made Rakhis (some donated to soldiers/police) and festive craft display.",
  },
  {
    monthIndex: 8,
    day: 9,
    weekSlot: "09 Aug",
    title: "Periodic Assessment 2 (PA-2) Cycle",
    titleHi: "द्वितीय आवधिक परीक्षा (PA-2)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Mid-term unit evaluation across core subjects prior to Half-Yearly exams.",
  },
  {
    monthIndex: 8,
    day: 12,
    weekSlot: "12 Aug",
    title: "Tricolour Badge, Kite Craft & Patriotic Art",
    titleHi: "तिरंगा कला व देशभक्ति पोस्टर",
    category: "CULTURAL",
    frequency: "BIWEEKLY",
    wing: "PRE_PRIMARY",
    description: "Tri-colour collage, national symbols flashcard quiz, and freedom fighter fancy dress.",
  },
  {
    monthIndex: 8,
    day: 15,
    weekSlot: "15 Aug",
    title: "Independence Day Flag Hoisting & Cultural Fest",
    titleHi: "स्वतंत्रता दिवस ध्वजारोहण व समारोह",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Flag hoisting, march past, patriotic group song/dance, and merit prize distribution.",
  },
  {
    monthIndex: 8,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Janmashtami Matki Decoration & Flute Craft",
    titleHi: "जन्माष्टमी मटकी सज्जा व झांकी",
    category: "CULTURAL",
    frequency: "MONTHLY",
    wing: "PRE_PRIMARY",
    description: "Festive costume showcase, decorative matki contest, and cultural storytelling.",
  },
  {
    monthIndex: 8,
    day: 23,
    weekSlot: "23 Aug",
    title: "Cyber Safety & Career Orientation Seminar",
    titleHi: "साइबर सुरक्षा व करियर मार्गदर्शन",
    category: "SAFETY_HEALTH",
    frequency: "BIWEEKLY",
    wing: "SENIOR",
    description: "Smart internet habits, screen balance, and stream/exam guidance for Class 9–12.",
  },
  {
    monthIndex: 8,
    day: 29,
    weekSlot: "29 Aug",
    title: "National Sports Day & Kho-Kho / Kabaddi Trials",
    titleHi: "राष्ट्रीय खेल दिवस व कबड्डी प्रतियोगिता",
    category: "SPORTS",
    frequency: "ANNUAL",
    wing: "MIDDLE",
    description: "Major Dhyan Chand tribute, track warmups, Kho-Kho, Kabaddi & Tug-of-War matches.",
  },
  {
    monthIndex: 8,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Mental Maths & Abacus Rapid Fire",
    titleHi: "मेंटल मैथ्स व त्वरित गणना",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRIMARY",
    description: "Tables relay, puzzle cubes, and speed math rounds across Class 1 to 8.",
  },
  {
    monthIndex: 8,
    day: 30,
    weekSlot: "Month End",
    title: "August PTM & Term-1 Readiness Check",
    titleHi: "मासिक पीटीएम व अर्धवार्षिक तैयारी",
    category: "PTM_PARENT",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Attendance audit, PA-2 answer scripts review, and Term-1 timetable sharing.",
  },

  // ── SEPTEMBER (Teachers' Day, Hindi Diwas & Half-Yearly) — 8 Activities ──
  {
    monthIndex: 9,
    day: 5,
    weekSlot: "05 Sep",
    title: "Teachers' Day Celebration & Student Teachers",
    titleHi: "शिक्षक दिवस समारोह",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Senior students conduct morning classes, teacher honour ceremony, and gratitude cards.",
  },
  {
    monthIndex: 9,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Grandparents' Day Cultural Tea & Storytelling",
    titleHi: "दादा-दादी / नाना-नानी सम्मान दिवस",
    category: "PTM_PARENT",
    frequency: "ANNUAL",
    wing: "PRE_PRIMARY",
    description: "Special cultural morning celebrating grandparents with folk songs and fun games.",
  },
  {
    monthIndex: 9,
    day: 14,
    weekSlot: "14 Sep",
    title: "Hindi Diwas Kavita, Doha & Essay Competition",
    titleHi: "हिंदी दिवस कविता व निबंध प्रतियोगिता",
    category: "ACADEMIC",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Shudh Hindi Lekhan, Doha recitation, and extempore speech competition.",
  },
  {
    monthIndex: 9,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Half-Yearly Syllabus Revision & Doubt Clinic",
    titleHi: "अर्धवार्षिक परीक्षा रिवीजन व डाउट सत्र",
    category: "ACADEMIC",
    frequency: "WEEKLY_SAT",
    wing: "ALL",
    description: "Focused sample-paper solving and remedial guidance before Term-1 exams.",
  },
  {
    monthIndex: 9,
    day: 18,
    weekSlot: "Mid Sep",
    title: "Half-Yearly / Term-1 Examinations",
    titleHi: "अर्धवार्षिक परीक्षा (Term-1 Exam)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Major Term-1 written & practical exams with hall-ticket sitting schedule.",
  },
  {
    monthIndex: 9,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Fire Safety & Earthquake Evacuation Drill",
    titleHi: "अग्नि सुरक्षा व आपदा मॉक ड्रिल",
    category: "SAFETY_HEALTH",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Practical emergency assembly drill and safety briefing across campus blocks.",
  },
  {
    monthIndex: 9,
    day: 27,
    weekSlot: "27 Sep",
    title: "Swachhata Pakhwada & Campus Zero-Plastic Day",
    titleHi: "स्वच्छता पखवाड़ा व प्लास्टिक मुक्त दिवस",
    category: "SCIENCE_ECO",
    frequency: "BIWEEKLY",
    wing: "ALL",
    description: "Classroom cleanliness awards, waste segregation bins, and eco slogan parade.",
  },
  {
    monthIndex: 9,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Show & Tell / Fancy Dress (Community Helpers)",
    titleHi: "फैंसी ड्रेस व शो एंड टेल",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRE_PRIMARY",
    description: "Confidence building on stage dressed as Doctors, Teachers, Soldiers, Farmers.",
  },

  // ── OCTOBER (Gandhi Jayanti, Term-1 Result & Festive Craft) — 8 Activities ──
  {
    monthIndex: 10,
    day: 2,
    weekSlot: "02 Oct",
    title: "Gandhi & Shastri Jayanti Peace & Swachhata Walk",
    titleHi: "गांधी-शास्त्री जयंती व स्वच्छता अभियान",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Bhajan assembly, truth & non-violence skits, and campus cleanliness drive.",
  },
  {
    monthIndex: 10,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Half-Yearly Result Day & Mega PTM",
    titleHi: "अर्धवार्षिक परीक्षा परिणाम व मेगा पीटीएम",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Term-1 Report Card showcase, topper felicitation, and Term-2 target setting.",
  },
  {
    monthIndex: 10,
    day: 10,
    weekSlot: "Mid Oct",
    title: "Dussehra Ramlila Enactment & Puppet Show",
    titleHi: "दशहरा पपेट शो व नाट्य मंचन",
    category: "CULTURAL",
    frequency: "MONTHLY",
    wing: "PRIMARY",
    description: "Story of victory of good over evil through student puppetry and stage play.",
  },
  {
    monthIndex: 10,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Inter-House English Debate & Elocution",
    titleHi: "वाद-विवाद व भाषण प्रतियोगिता",
    category: "ACADEMIC",
    frequency: "WEEKLY_SAT",
    wing: "SENIOR",
    description: "Structured debate on technology, reading habits, and youth leadership.",
  },
  {
    monthIndex: 10,
    day: 16,
    weekSlot: "16 Oct",
    title: "World Food Day — Zero Food Waste Pledge",
    titleHi: "विश्व खाद्य दिवस — नो वेस्ट टिफिन",
    category: "SAFETY_HEALTH",
    frequency: "BIWEEKLY",
    wing: "ALL",
    description: "Balanced diet poster talk and tiffin hygiene appreciation stickers.",
  },
  {
    monthIndex: 10,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Diwali Diya Painting, Toran & Rangoli Fest",
    titleHi: "दीपावली दीया सज्जा व रंगोली प्रतियोगिता",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "ALL",
    description: "Eco-friendly flower & colour Rangoli, clay Diya decoration, and green Diwali pledge.",
  },
  {
    monthIndex: 10,
    day: 24,
    weekSlot: "24 Oct",
    title: "Coding, Scratch & Computer Poster Challenge",
    titleHi: "कंप्यूटर, कोडिंग व डिजिटल पोस्टर",
    category: "SCIENCE_ECO",
    frequency: "MONTHLY",
    wing: "MIDDLE",
    description: "Hands-on Scratch animation / Paint / Presentation design showcase in computer lab.",
  },
  {
    monthIndex: 10,
    day: 28,
    weekSlot: "Late Oct",
    title: "Diwali & Chhath Puja Festive Break",
    titleHi: "दीपावली व छठ महापर्व अवकाश",
    category: "HOLIDAY",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Festive vacation schedule announced in Student Portal & Holiday calendar.",
  },

  // ── NOVEMBER (Bal Diwas, Science Exhibition & Heritage) — 8 Activities ──
  {
    monthIndex: 11,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Origami, Paper Mask & Origami Zoo Day",
    titleHi: "ओरिगामी व पेपर क्राफ्ट डे",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRE_PRIMARY",
    description: "Creative animal masks and folded paper art for fine-motor development.",
  },
  {
    monthIndex: 11,
    day: 11,
    weekSlot: "11 Nov",
    title: "National Education Day & Library Quiz",
    titleHi: "राष्ट्रीय शिक्षा दिवस व ज्ञान क्विज़",
    category: "ACADEMIC",
    frequency: "ANNUAL",
    wing: "MIDDLE",
    description: "General knowledge buzzer quiz and reading award badges.",
  },
  {
    monthIndex: 11,
    day: 14,
    weekSlot: "14 Nov",
    title: "Bal Diwas Fun Fair, Fancy Dress & Teacher Skits",
    titleHi: "बाल दिवस मेला व विशेष कार्यक्रम",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "No-class joy day: teachers perform cultural assembly, fun games stalls & treats for children.",
  },
  {
    monthIndex: 11,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Annual Science, Maths & Robotics Exhibition",
    titleHi: "वार्षिक विज्ञान व गणित मॉडल प्रदर्शनी",
    category: "SCIENCE_ECO",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Working solar/hydro/robotics models, math puzzles, and parent showcase gallery.",
  },
  {
    monthIndex: 11,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Educational Picnic / Museum & Heritage Tour",
    titleHi: "शैक्षणिक भ्रमण व पिकनिक टूर",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Guided day excursion to Science Museum / Botanical Park / Heritage site with teachers.",
  },
  {
    monthIndex: 11,
    day: 25,
    weekSlot: "25 Nov",
    title: "Constitution Day Preamble & Mock Parliament",
    titleHi: "संविधान दिवस व बाल संसद सत्र",
    category: "ACADEMIC",
    frequency: "ANNUAL",
    wing: "SENIOR",
    description: "Reading of Indian Constitution Preamble and student parliamentary debate.",
  },
  {
    monthIndex: 11,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Good Manners, Traffic Rules & Road Safety Quiz",
    titleHi: "सड़क सुरक्षा व यातायात नियम अभ्यास",
    category: "SAFETY_HEALTH",
    frequency: "BIWEEKLY",
    wing: "PRIMARY",
    description: "Interactive traffic signal demo, zebra crossing safety, and school bus etiquette.",
  },
  {
    monthIndex: 11,
    day: 29,
    weekSlot: "Month End",
    title: "November PTM & Science Expo Certificates",
    titleHi: "मासिक पीटीएम व प्रमाणपत्र वितरण",
    category: "PTM_PARENT",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Parent feedback desk and Science Exhibition winners appreciation.",
  },

  // ── DECEMBER (Annual Sports Meet, PA-3 & Winter Carnival) — 8 Activities ──
  {
    monthIndex: 12,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Periodic Assessment 3 (PA-3 / Unit Test)",
    titleHi: "तृतीय आवधिक परीक्षा (PA-3)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Term-2 mid evaluation exam to lock preparation before final quarter.",
  },
  {
    monthIndex: 12,
    day: 10,
    weekSlot: "10 Dec",
    title: "Human Rights & Kindness Wall Activity",
    titleHi: "दयालुता व मानवाधिकार जागरूकता",
    category: "CULTURAL",
    frequency: "BIWEEKLY",
    wing: "MIDDLE",
    description: "Classroom gratitude board and winter clothes/book sharing drive for needy children.",
  },
  {
    monthIndex: 12,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Annual Sports Meet & Athletics Championship",
    titleHi: "वार्षिक खेलकूद महोत्सव",
    category: "SPORTS",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "100m/200m sprints, relay races, lemon-spoon, frog jump, tug-of-war & medal ceremony.",
  },
  {
    monthIndex: 12,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "National Mathematics Day Puzzle & Ramanujan Quiz",
    titleHi: "राष्ट्रीय गणित दिवस व पज़ल मेला",
    category: "ACADEMIC",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Geometry art, sudoku, mental speed rounds celebrating Srinivasa Ramanujan.",
  },
  {
    monthIndex: 12,
    day: 23,
    weekSlot: "23 Dec",
    title: "Christmas Carnival, Carol Singing & Gift Exchange",
    titleHi: "शीतकालीन कार्निवल व क्रिसमस उत्सव",
    category: "CULTURAL",
    frequency: "MONTHLY",
    wing: "PRE_PRIMARY",
    description: "Santa parade, craft tree decoration, carol singing, and Secret-Friend gift sharing.",
  },
  {
    monthIndex: 12,
    day: 24,
    weekSlot: "24 Dec",
    title: "Winter Health Check & Uniform Warmth Audit",
    titleHi: "शीतकालीन स्वास्थ्य व सुरक्षा जांच",
    category: "SAFETY_HEALTH",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Winter wellness tips, flu prevention guide, and student hygiene verification.",
  },
  {
    monthIndex: 12,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "PA-3 Progress PTM & Annual Function Auditions",
    titleHi: "PA-3 परिणाम पीटीएम व वार्षिकोत्सव ऑडिशन",
    category: "PTM_PARENT",
    frequency: "MONTHLY",
    wing: "ALL",
    description: "Parent review of PA-3 marks and cultural talent selection for Annual Day.",
  },
  {
    monthIndex: 12,
    day: 28,
    weekSlot: "Late Dec",
    title: "Winter Vacation & New Year Break",
    titleHi: "शीतकालीन अवकाश",
    category: "HOLIDAY",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Short winter cold-wave break as per district/school holiday notification.",
  },

  // ── JANUARY (Republic Day, Makar Sankranti & Pre-Boards) — 8 Activities ──
  {
    monthIndex: 1,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "New Year Goal Card & Resolution Board",
    titleHi: "नववर्ष लक्ष्य कार्ड व संकल्प सभा",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRIMARY",
    description: "Students write 3 academic & kindness goals for the new calendar year.",
  },
  {
    monthIndex: 1,
    day: 12,
    weekSlot: "12 Jan",
    title: "National Youth Day Speech & Biography Talk",
    titleHi: "राष्ट्रीय युवा दिवस (स्वामी विवेकानंद जयंती)",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "SENIOR",
    description: "Inspirational quotes wall, elocution on self-confidence and youth leadership.",
  },
  {
    monthIndex: 1,
    day: 14,
    weekSlot: "14 Jan",
    title: "Makar Sankranti Safe Kite Craft Workshop",
    titleHi: "मकर संक्रांति व सुरक्षित पतंग कला",
    category: "SATURDAY_CLUB",
    frequency: "MONTHLY",
    wing: "PRE_PRIMARY",
    description: "Paper kite decoration, sesame-sweet nutrition talk, and bird-safety awareness.",
  },
  {
    monthIndex: 1,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Pre-Board / Periodic Test 4 (PA-4) & Mock Papers",
    titleHi: "प्री-बोर्ड / चतुर्थ आवधिक परीक्षा (PA-4)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "SENIOR",
    description: "Full-syllabus practice papers & OMR/Board pattern mock examination for senior/board classes.",
  },
  {
    monthIndex: 1,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Inter-House Folk Dance & Patriotic Song Audition",
    titleHi: "लोकनृत्य व समूह गान प्रतियोगिता",
    category: "CULTURAL",
    frequency: "WEEKLY_SAT",
    wing: "ALL",
    description: "Regional folk heritage performance & patriotic choir rehearsal for Republic Day.",
  },
  {
    monthIndex: 1,
    day: 23,
    weekSlot: "23 Jan",
    title: "Netaji Subhas Chandra Bose Jayanti Assembly",
    titleHi: "नेताजी सुभाष चंद्र बोस जयंती (पराक्रम दिवस)",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "MIDDLE",
    description: "Parakram Diwas march past rehearsal and historical quiz.",
  },
  {
    monthIndex: 1,
    day: 26,
    weekSlot: "26 Jan",
    title: "Republic Day Parade, Tableau & Merit Awards",
    titleHi: "गणतंत्र दिवस परेड व पुरस्कार वितरण",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Tricolour unfurling, cultural parade, constitution pledge, and student achievement medals.",
  },
  {
    monthIndex: 1,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Stress-Free Exam & Memory Tips Workshop",
    titleHi: "तनाव मुक्त परीक्षा व टाइम-मैनेजमेंट",
    category: "SAFETY_HEALTH",
    frequency: "BIWEEKLY",
    wing: "SENIOR",
    description: "Revision planner, sleep hygiene, and exam confidence session with teachers.",
  },

  // ── FEBRUARY (Basant Panchami, Annual Day & Farewell) — 7 Activities ──
  {
    monthIndex: 2,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Basant Panchami Yellow Day & Saraswati Vandana",
    titleHi: "बसंत पंचमी व सरस्वती पूजन उत्सव",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Yellow attire, Saraswati Vandana prayer, poetry recitation & Vidyarambh blessing.",
  },
  {
    monthIndex: 2,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Grand Annual Function (Vaarshikotsav) & Prize Night",
    titleHi: "भव्य वार्षिकोत्सव व पुरस्कार समारोह",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Flagship cultural evening, Principal annual report, 100% attendance & topper trophies.",
  },
  {
    monthIndex: 2,
    day: 15,
    weekSlot: "Mid Feb",
    title: "Senior Class Farewell & Blessings Ceremony",
    titleHi: "विदाई समारोह (Farewell) व आशीर्वाद",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "SENIOR",
    description: "Memorable farewell titles, group photo, and best-wishes mementos for outgoing seniors.",
  },
  {
    monthIndex: 2,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Practical, Viva & Project File Submission Week",
    titleHi: "प्रैक्टिकल व प्रोजेक्ट फाइल जमा सप्ताह",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Final notebook completion check, lab viva, and Admit Card preparation.",
  },
  {
    monthIndex: 2,
    day: 21,
    weekSlot: "21 Feb",
    title: "International Mother Language Day Story Circle",
    titleHi: "मातृभाषा दिवस कथा वाचन",
    category: "ACADEMIC",
    frequency: "MONTHLY",
    wing: "PRIMARY",
    description: "Folk proverbs, clean pronunciation, and bilingual reading fun.",
  },
  {
    monthIndex: 2,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Pre-Exam Admit Card PTM & Fee Clearance",
    titleHi: "एडमिट कार्ड वितरण व वार्षिक परीक्षा पीटीएम",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Final Exam timetable briefing, 1st/2nd sitting guide, and Hall Ticket handover.",
  },
  {
    monthIndex: 2,
    day: 28,
    weekSlot: "28 Feb",
    title: "National Science Day (C.V. Raman Tribute)",
    titleHi: "राष्ट्रीय विज्ञान दिवस प्रयोग प्रदर्शन",
    category: "SCIENCE_ECO",
    frequency: "ANNUAL",
    wing: "MIDDLE",
    description: "Live classroom science magic experiments and curiosity quiz.",
  },

  // ── MARCH (Annual Examinations, Result & UKG Graduation) — 6 Activities ──
  {
    monthIndex: 3,
    day: 5,
    weekSlot: "1st Week",
    title: "Annual / Final Board-Pattern Examinations",
    titleHi: "वार्षिक परीक्षा (Final Annual Exam)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Full-year summative assessments conducted with hall tickets and verified sitting plan.",
  },
  {
    monthIndex: 3,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Textbook Donation & Eco-Reuse Book Bank",
    titleHi: "पुस्तक दान व बुक-बैंक अभियान",
    category: "SCIENCE_ECO",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Students gently donate usable storybooks/textbooks to the school library book bank.",
  },
  {
    monthIndex: 3,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "UKG Tiny-Tots Convocation & Graduation Day",
    titleHi: "यूकेजी ग्रेजुएशन व दीक्षांत समारोह",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "PRE_PRIMARY",
    description: "Adorable cap-and-gown graduation ceremony for UKG kids stepping up to Class 1.",
  },
  {
    monthIndex: 3,
    day: 22,
    weekSlot: "22 Mar",
    title: "World Water Day & Summer Readiness Assembly",
    titleHi: "विश्व जल दिवस व जल संरक्षण संकल्प",
    category: "SAFETY_HEALTH",
    frequency: "ANNUAL",
    wing: "PRIMARY",
    description: "Save every drop slogan activity and summer safety check before session close.",
  },
  {
    monthIndex: 3,
    day: 27,
    weekSlot: "Late Mar",
    title: "Final Result Declaration, Marksheet & Rank Awards",
    titleHi: "वार्षिक परीक्षा परिणाम व मेरिट पुरस्कार",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    description: "Annual Report Card publishing, class toppers & 100% attendance trophies, and next-class promotion.",
  },
  {
    monthIndex: 3,
    day: 30,
    weekSlot: "Session End",
    title: "Next Session Booklist & Admission Upgrade Desk",
    titleHi: "आगामी सत्र बुक-लिस्ट व कक्षा प्रमोशन",
    category: "ACADEMIC",
    frequency: "ANNUAL",
    wing: "ALL",
    description: "Next class roll-over briefing, kit/uniform desk, and April reopening timetable.",
  },
];

export function buildStandardAnnualActivityTemplate(
  sessionLabel?: string,
  startMonth = 4
): AnnualActivityItem[] {
  const startYear = inferSessionStartYear(sessionLabel, startMonth);
  const nowIso = new Date().toISOString();

  return MASTER_YEARLY_TEMPLATE_ENTRIES.map((entry, idx) => {
    const calYear = getCalendarYearForAcademicMonth(entry.monthIndex, startYear, startMonth);
    const date = entry.day
      ? fixedYmd(calYear, entry.monthIndex, entry.day)
      : entry.nthSaturday
        ? getNthWeekdayYmd(calYear, entry.monthIndex, 6, entry.nthSaturday)
        : undefined;

    return {
      id: `act_tpl_${entry.monthIndex}_${idx + 1}`,
      title: entry.title,
      titleHi: entry.titleHi,
      monthIndex: entry.monthIndex,
      date,
      weekSlot: entry.weekSlot,
      category: entry.category,
      frequency: entry.frequency,
      wing: entry.wing,
      targetClasses: ANNUAL_WING_META[entry.wing].classesHint,
      description: entry.description,
      notifyParents: entry.wing === "ALL" || entry.category === "PTM_PARENT" || entry.category === "HOLIDAY" || entry.frequency !== "WEEKLY_SAT",
      notifyTeachers: true,
      showOnWebsite: true,
      status: "PLANNED",
      createdAt: nowIso,
    };
  });
}

const CACHE_KEY = (schoolId: string) => `nst_annual_activity_plan_v1_${schoolId}`;

export function persistAnnualActivityCache(
  schoolId: string,
  plan: AnnualActivityPlanConfig
) {
  if (!schoolId || typeof window === "undefined") return;
  try {
    localStorage.setItem(CACHE_KEY(schoolId), JSON.stringify(plan));
  } catch {}
}

export function loadCachedAnnualActivityPlan(
  schoolId: string
): AnnualActivityPlanConfig | null {
  if (!schoolId || typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY(schoolId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed as AnnualActivityPlanConfig;
  } catch {
    return null;
  }
}

export function resolveAnnualActivityPlan(
  school?: Partial<School> | null
): AnnualActivityPlanConfig {
  const raw = school?.annualActivityPlan;
  if (raw && Array.isArray(raw.items)) {
    return {
      sessionLabel: raw.sessionLabel || "",
      schoolNote: raw.schoolNote || "",
      publishedToParents: raw.publishedToParents !== false,
      publishedToWebsite: raw.publishedToWebsite !== false,
      updatedAt: raw.updatedAt,
      updatedBy: raw.updatedBy,
      items: raw.items,
    };
  }
  const cached = school?.id ? loadCachedAnnualActivityPlan(school.id) : null;
  if (cached) {
    return {
      sessionLabel: cached.sessionLabel || "",
      schoolNote: cached.schoolNote || "",
      publishedToParents: cached.publishedToParents !== false,
      publishedToWebsite: cached.publishedToWebsite !== false,
      updatedAt: cached.updatedAt,
      updatedBy: cached.updatedBy,
      items: cached.items,
    };
  }
  return {
    sessionLabel: "",
    schoolNote: "",
    publishedToParents: true,
    publishedToWebsite: true,
    items: [],
  };
}

export function sortAnnualActivities(items: AnnualActivityItem[], startMonth = 4): AnnualActivityItem[] {
  const orderMap = new Map<number, number>();
  getOrderedAcademicMonths(startMonth).forEach((m, idx) => orderMap.set(m.monthIndex, idx));
  return [...items].sort((a, b) => {
    const mA = orderMap.get(a.monthIndex) ?? 99;
    const mB = orderMap.get(b.monthIndex) ?? 99;
    if (mA !== mB) return mA - mB;
    const dA = a.date || "9999-99-99";
    const dB = b.date || "9999-99-99";
    if (dA !== dB) return dA.localeCompare(dB);
    return (a.title || "").localeCompare(b.title || "");
  });
}

export function matchesStudentClassToWing(
  className: string | undefined,
  wing: AnnualActivityWing
): boolean {
  if (wing === "ALL") return true;
  const raw = String(className || "").toLowerCase().trim();
  if (!raw) return true;
  if (/(nur|lkg|ukg|kg|prep|play)/i.test(raw)) return wing === "PRE_PRIMARY";
  const m = raw.match(/\d+/);
  const num = m ? Number(m[0]) : 0;
  if (num >= 1 && num <= 5) return wing === "PRIMARY";
  if (num >= 6 && num <= 8) return wing === "MIDDLE";
  if (num >= 9) return wing === "SENIOR";
  return true;
}

const EXAM_TITLE_PATTERN =
  /\b(exam|exams|examination|test|tests|unit\s*test|pa-?\d|result|results|admit\s*card|hall\s*ticket|assessment|evaluation|marksheet|report\s*card|practical|viva|pre-?board|half-?yearly|annual\s*exam|supplementary)\b|परीक्षा|परिणाम|रिजल्ट|एडमिट|मूल्यांकन|प्रैक्टिकल|प्री-बोर्ड/i;

export function isExamScheduleActivity(
  item: Pick<AnnualActivityItem, "category" | "frequency" | "title" | "titleHi">
): boolean {
  if (item.frequency === "TERM_EXAM") return true;
  const text = `${item.title || ""} ${item.titleHi || ""}`;
  if (item.category === "ACADEMIC" && EXAM_TITLE_PATTERN.test(text)) return true;
  if (item.category === "PTM_PARENT" && EXAM_TITLE_PATTERN.test(text)) return true;
  return false;
}

export interface CuratedActivityPreset {
  key: string;
  monthIndex: number;
  day?: number;
  nthSaturday?: 1 | 2 | 3 | 4;
  weekSlot: string;
  title: string;
  titleHi: string;
  category: AnnualActivityCategory;
  frequency: AnnualActivityFrequency;
  wing: AnnualActivityWing;
  venue?: string;
  description: string;
}

export const EXTRA_CURRICULAR_PRESETS: CuratedActivityPreset[] = [
  {
    key: "preset_robotics_coding",
    monthIndex: 7,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Coding, AI Awareness & Robotics Lab Showcase",
    titleHi: "कोडिंग, एआई व रोबोटिक्स कार्यशाला",
    category: "SCIENCE_ECO",
    frequency: "ANNUAL",
    wing: "MIDDLE",
    venue: "Computer & Innovation Lab",
    description: "Hands-on logic building, block coding, smart sensor demos, and responsible AI learning.",
  },
  {
    key: "preset_debate_elocution",
    monthIndex: 8,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Inter-House Debate, Extempore & GK Quiz",
    titleHi: "अंतर-सदनीय वाद-विवाद व सामान्य ज्ञान क्विज़",
    category: "SATURDAY_CLUB",
    frequency: "MONTHLY",
    wing: "SENIOR",
    venue: "School Auditorium",
    description: "Stage confidence, bilingual speaking, rapid-fire GK buzzer rounds, and trophy points.",
  },
  {
    key: "preset_book_fair",
    monthIndex: 11,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Annual Book Fair, Storytelling & Author Hour",
    titleHi: "वार्षिक पुस्तक मेला व कहानी वाचन उत्सव",
    category: "CULTURAL",
    frequency: "ANNUAL",
    wing: "ALL",
    venue: "School Library & Courtyard",
    description: "Reading passports, bookmark crafts, parent book browsing, and library reading challenges.",
  },
  {
    key: "preset_heritage_trip",
    monthIndex: 11,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Educational Field Trip & Science Museum Excursion",
    titleHi: "शैक्षणिक भ्रमण व विज्ञान संग्रहालय यात्रा",
    category: "SCIENCE_ECO",
    frequency: "ANNUAL",
    wing: "ALL",
    venue: "City Science Centre / Heritage Park",
    description: "Supervised outdoor educational excursion with parent consent slips and field observation notes.",
  },
  {
    key: "preset_grandparents_day",
    monthIndex: 10,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Grandparents Honor Day & Family Talent Morning",
    titleHi: "दादा-दादी सम्मान दिवस व पारिवारिक कार्यक्रम",
    category: "PTM_PARENT",
    frequency: "ANNUAL",
    wing: "PRE_PRIMARY",
    venue: "Main Assembly Stage",
    description: "Heartwarming folk songs, rangoli, indoor games, and storytelling with grandparents.",
  },
  {
    key: "preset_art_waste_expo",
    monthIndex: 7,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Best-Out-Of-Waste, Craft & Clay Art Exhibition",
    titleHi: "वेस्ट से बेस्ट, शिल्प व क्ले आर्ट प्रदर्शनी",
    category: "SATURDAY_CLUB",
    frequency: "WEEKLY_SAT",
    wing: "PRIMARY",
    venue: "Activity Hall",
    description: "Eco-friendly craft models, origami, diya/pot decoration, and creative gallery walk.",
  },
  {
    key: "preset_olympiad_prep",
    monthIndex: 9,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Math, Science & English Olympiad Talent Drive",
    titleHi: "ओलंपियाड प्रतिभा चयन व अभ्यास सत्र",
    category: "ACADEMIC",
    frequency: "MONTHLY",
    wing: "ALL",
    venue: "Respective Classrooms",
    description: "Logical reasoning & aptitude mock practice to prepare bright minds for national Olympiads.",
  },
  {
    key: "preset_financial_market_day",
    monthIndex: 12,
    nthSaturday: 3,
    weekSlot: "3rd Saturday",
    title: "Bal Bazaar: Financial Literacy & Entrepreneurship Day",
    titleHi: "बाल बाज़ार व वित्तीय साक्षरता दिवस",
    category: "SATURDAY_CLUB",
    frequency: "ANNUAL",
    wing: "MIDDLE",
    venue: "School Playground Stalls",
    description: "Students run mini stalls, practice budgeting, digital/cash billing math, and teamwork.",
  },
  {
    key: "preset_cyber_safety",
    monthIndex: 1,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Cyber Safety, Anti-Bullying & Screen Detox Seminar",
    titleHi: "साइबर सुरक्षा व डिजिटल संतुलन कार्यशाला",
    category: "SAFETY_HEALTH",
    frequency: "ANNUAL",
    wing: "SENIOR",
    venue: "Seminar Hall",
    description: "Safe internet habits, password hygiene, digital manners, and mental wellness talk.",
  },
  {
    key: "preset_plantation_rally",
    monthIndex: 7,
    day: 15,
    weekSlot: "15 Jul",
    title: "Van Mahotsav Green Campus & Tree Plantation Rally",
    titleHi: "वन महोत्सव वृक्षारोपण व हरित कैंपस रैली",
    category: "SCIENCE_ECO",
    frequency: "ANNUAL",
    wing: "ALL",
    venue: "School Garden & Neighbourhood",
    description: "Each class adopts and names a sapling with eco-club watering schedule for the year.",
  },
  {
    key: "preset_first_aid_safety",
    monthIndex: 8,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "First-Aid, Road Traffic & Fire Safety Mock Drill",
    titleHi: "प्राथमिक उपचार, ट्रैफिक व सुरक्षा मॉक ड्रिल",
    category: "SAFETY_HEALTH",
    frequency: "BIWEEKLY",
    wing: "ALL",
    venue: "School Courtyard",
    description: "Practical bandaging, emergency helpline awareness, school bus discipline, and evacuation drill.",
  },
  {
    key: "preset_career_alumni",
    monthIndex: 2,
    nthSaturday: 1,
    weekSlot: "1st Saturday",
    title: "Career Counseling & Senior Alumni Mentorship Meet",
    titleHi: "करियर मार्गदर्शन व पूर्व छात्र संवाद",
    category: "PTM_PARENT",
    frequency: "ANNUAL",
    wing: "SENIOR",
    venue: "Auditorium",
    description: "Stream selection, competitive exam roadmap, and Q&A with successful alumni and mentors.",
  },
];

export const EXAM_RESULT_PRESETS: CuratedActivityPreset[] = [
  {
    key: "exam_pa1",
    monthIndex: 5,
    day: 14,
    weekSlot: "Mid May",
    title: "Unit Test 1 / Periodic Assessment 1 (PA-1)",
    titleHi: "प्रथम इकाई परीक्षा (Unit Test 1 / PA-1)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Examination Hall / Classrooms",
    description: "First periodic written test covering April–May foundational chapters.",
  },
  {
    key: "exam_pa1_result",
    monthIndex: 7,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "PA-1 Result Review & Copy Inspection PTM",
    titleHi: "PA-1 परीक्षा परिणाम व उत्तर-पुस्तिका अवलोकन पीटीएम",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Respective Classrooms",
    description: "Answer sheet showcase, subject teacher feedback, and early improvement plan.",
  },
  {
    key: "exam_pa2",
    monthIndex: 8,
    day: 21,
    weekSlot: "3rd Week Aug",
    title: "Unit Test 2 / Periodic Assessment 2 (PA-2)",
    titleHi: "द्वितीय इकाई परीक्षा (Unit Test 2 / PA-2)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Examination Classrooms",
    description: "Mid-term evaluation before Half-Yearly exams across all core subjects.",
  },
  {
    key: "exam_half_yearly_practical",
    monthIndex: 9,
    day: 12,
    weekSlot: "2nd Week Sep",
    title: "Half-Yearly Oral, Practical & Notebook Assessment",
    titleHi: "अर्धवार्षिक मौखिक, प्रैक्टिकल व कॉपी मूल्यांकन",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Labs & Classrooms",
    description: "Internal assessment marks, lab viva, reading test, and project file grading.",
  },
  {
    key: "exam_half_yearly",
    monthIndex: 9,
    day: 18,
    weekSlot: "3rd Week Sep",
    title: "Half-Yearly / Term-1 Main Examinations",
    titleHi: "अर्धवार्षिक मुख्य परीक्षा (Half-Yearly Exam)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Main Exam Centre / Sitting Plan",
    description: "Term-1 summative written examinations conducted with official Admit Card & timetable.",
  },
  {
    key: "exam_half_yearly_result",
    monthIndex: 10,
    nthSaturday: 2,
    weekSlot: "2nd Saturday",
    title: "Half-Yearly Result Declaration & Rank Card PTM",
    titleHi: "अर्धवार्षिक परीक्षा परिणाम व रैंक कार्ड वितरण",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "School Campus & Portal",
    description: "Publishing Term-1 marksheet, merit badges, and parent-teacher review meeting.",
  },
  {
    key: "exam_pa3",
    monthIndex: 12,
    day: 12,
    weekSlot: "2nd Week Dec",
    title: "Unit Test 3 / Periodic Assessment 3 (PA-3)",
    titleHi: "तृतीय इकाई परीक्षा (Unit Test 3 / PA-3)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Classrooms",
    description: "Term-2 mid-quarter assessment to verify syllabus completion and revision.",
  },
  {
    key: "exam_preboard",
    monthIndex: 1,
    day: 16,
    weekSlot: "3rd Week Jan",
    title: "Pre-Board / Pre-Annual Full-Syllabus Mock Exam",
    titleHi: "प्री-बोर्ड / प्री-वार्षिक संपूर्ण पाठ्यक्रम परीक्षा",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "SENIOR",
    venue: "Board Pattern Exam Hall",
    description: "Full-syllabus practice papers with strict board timing and invigilation.",
  },
  {
    key: "exam_admit_card",
    monthIndex: 2,
    nthSaturday: 4,
    weekSlot: "4th Saturday",
    title: "Annual Exam Admit Card Issue & Timetable Briefing",
    titleHi: "वार्षिक परीक्षा एडमिट कार्ड वितरण व समय-सारणी निर्देश",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Admin Counter & Classrooms",
    description: "Hall Ticket handover, roll number slip verification, and exam discipline rules.",
  },
  {
    key: "exam_annual_final",
    monthIndex: 3,
    day: 5,
    weekSlot: "1st Week Mar",
    title: "Annual / Final Examinations (All Classes)",
    titleHi: "वार्षिक मुख्य परीक्षा (Annual Final Exam)",
    category: "ACADEMIC",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Exam Rooms / Verified Sitting Plan",
    description: "Final session-end written examinations across all subjects.",
  },
  {
    key: "exam_annual_result",
    monthIndex: 3,
    day: 27,
    weekSlot: "Late Mar",
    title: "Final Result Declaration, Marksheet & Rank Awards",
    titleHi: "वार्षिक परीक्षा परिणाम, अंकपत्र व मेरिट सम्मान समारोह",
    category: "PTM_PARENT",
    frequency: "TERM_EXAM",
    wing: "ALL",
    venue: "Main Assembly & Classrooms",
    description: "Annual Report Card publication, class toppers & 100% attendance trophies, and promotion.",
  },
];

export function buildPresetAnnualActivityItem(
  preset: CuratedActivityPreset,
  sessionLabel?: string,
  startMonth = 4
): AnnualActivityItem {
  const startYear = inferSessionStartYear(sessionLabel, startMonth);
  const calYear = getCalendarYearForAcademicMonth(preset.monthIndex, startYear, startMonth);
  const date = preset.day
    ? fixedYmd(calYear, preset.monthIndex, preset.day)
    : preset.nthSaturday
      ? getNthWeekdayYmd(calYear, preset.monthIndex, 6, preset.nthSaturday)
      : undefined;

  return {
    id: `act_${preset.key}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: preset.title,
    titleHi: preset.titleHi,
    monthIndex: preset.monthIndex,
    date,
    weekSlot: preset.weekSlot,
    category: preset.category,
    frequency: preset.frequency,
    wing: preset.wing,
    targetClasses: ANNUAL_WING_META[preset.wing].classesHint,
    venue: preset.venue || "School Campus",
    description: preset.description,
    notifyParents: true,
    notifyTeachers: true,
    showOnWebsite: true,
    status: "PLANNED",
    createdAt: new Date().toISOString(),
  };
}

