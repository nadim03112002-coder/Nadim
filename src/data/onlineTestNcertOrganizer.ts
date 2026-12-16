import type { EntranceClassNumber, EntranceTestQuestion } from '../school-types';

export interface OrganizedLessonBucket<T = any> {
  id: string;
  chapterNo: number;
  lessonTitle: string;
  subject: string;
  classLevel: string;
  bookName: string;
  questions: T[];
}

/**
 * Canonical NCERT CBSE subject display name normalizer.
 */
export function normalizeNcertSubjectLabel(raw: any): string {
  const s = String(raw || '').trim();
  if (!s) return 'General';
  const low = s.toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  const aliasMap: Record<string, string> = {
    physics: 'Physics',
    phy: 'Physics',
    chemistry: 'Chemistry',
    chem: 'Chemistry',
    biology: 'Biology',
    bio: 'Biology',
    science: 'Science',
    'general science': 'Science',
    mathematics: 'Mathematics',
    maths: 'Mathematics',
    math: 'Mathematics',
    history: 'History',
    geography: 'Geography',
    polity: 'Civics / Polity',
    civics: 'Civics / Polity',
    'civics / polity': 'Civics / Polity',
    'political science': 'Civics / Polity',
    economics: 'Economics',
    'social science': 'Social Science',
    sst: 'Social Science',
    hindi: 'Hindi',
    english: 'English',
    sanskrit: 'Sanskrit',
    computer: 'Computer / IT',
    'computer science': 'Computer / IT',
    'information technology': 'Computer / IT',
    evs: 'EVS',
    'evs / gk': 'EVS & GK',
    'evs & gk': 'EVS & GK',
    gk: 'General Knowledge',
    'general knowledge': 'General Knowledge',
    'reasoning & gk': 'GK & Reasoning',
    'gk & reasoning': 'GK & Reasoning',
    reasoning: 'GK & Reasoning',
  };
  return aliasMap[low] || s;
}

/**
 * Canonical NCERT Class Sort Priority:
 * Pre-Nursery -> Nursery -> LKG -> UKG -> Class 1 .. 12 -> Competition
 */
export function getNcertClassSortOrder(classLevel?: string | number | null): number {
  const raw = String(classLevel ?? '').trim().toUpperCase();
  if (!raw) return 999;
  if (raw.includes('PRE') && raw.includes('NUR')) return -3;
  if (raw.includes('NURSERY') || raw === '-2') return -2;
  if (raw.includes('LKG') || raw === 'KG1' || raw === '-1') return -1;
  if (raw.includes('UKG') || raw === 'KG2' || raw === '0') return 0;
  if (raw === 'COMPETITION' || raw === 'COMP' || raw === 'LUCENT') return 500;
  if (raw === 'ALL') return 900;
  const numMatch = raw.match(/\b(1[0-2]|[1-9])\b/);
  if (numMatch) return Number(numMatch[1]);
  return 400;
}

/**
 * Canonical NCERT Subject Sort Priority within a Class.
 */
export function getNcertSubjectSortOrder(subject: string, classLevel?: string | number | null): number {
  const normSubj = normalizeNcertSubjectLabel(subject);
  const clsNum = getNcertClassSortOrder(classLevel);

  // Pre-primary & Primary (Nursery to Class 5): Languages -> Math -> EVS -> GK
  if (clsNum <= 5) {
    const primaryOrder = [
      'English',
      'Hindi',
      'Mathematics',
      'EVS',
      'EVS & GK',
      'General Knowledge',
      'GK & Reasoning',
    ];
    const idx = primaryOrder.indexOf(normSubj);
    if (idx !== -1) return idx;
  }

  // Middle, Secondary & Senior Secondary (Class 6 to 12)
  const secondaryOrder = [
    'Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'Science',
    'History',
    'Geography',
    'Civics / Polity',
    'Economics',
    'Social Science',
    'English',
    'Hindi',
    'Sanskrit',
    'Computer / IT',
    'EVS',
    'General Knowledge',
    'GK & Reasoning',
  ];
  const idx = secondaryOrder.indexOf(normSubj);
  return idx !== -1 ? idx : 100;
}

interface LessonRule {
  chapterNo: number;
  subject?: string;
  title: string;
  keywords: RegExp;
}

const PRE_PRIMARY_ENGLISH_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    title: 'Alphabet, Missing Letters & Order (A–Z)',
    keywords: /alphabet|missing letter|capitalization|phonics/i,
  },
  {
    chapterNo: 2,
    title: 'Vowels (a, e, i, o, u), Articles & CVC Words',
    keywords: /vowel|article|rhyming|spelling|word/i,
  },
  {
    chapterNo: 3,
    title: 'Opposites, Gender & Singular–Plural',
    keywords: /opposite|gender|singular|plural|odd one/i,
  },
  {
    chapterNo: 4,
    title: 'Animal Babies, Homes, Sounds & Picture Words',
    keywords: /animal|young one|home|sound|bird|fruit|colour|color|day|month/i,
  },
  {
    chapterNo: 5,
    title: 'Early Sentences, Action Words & Reading',
    keywords: /sentence|reading|grammar|is\/am\/are|noun|verb|pronoun|preposition/i,
  },
];

const PRIMARY_ENGLISH_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    title: 'Alphabet, Vowels, Phonics & Spelling',
    keywords: /alphabet|missing letter|vowel|rhyming|spelling|capitalization/i,
  },
  {
    chapterNo: 2,
    title: 'Nouns, Pronouns, Gender & Number',
    keywords: /noun|pronoun|collective|gender|singular|plural|irregular plural/i,
  },
  {
    chapterNo: 3,
    title: 'Articles, Adjectives, Degrees & Adverbs',
    keywords: /article|adjective|degree|adverb|comparison/i,
  },
  {
    chapterNo: 4,
    title: 'Verbs, Tenses, Subject–Verb & Modals',
    keywords: /verb|tense|is\/am\/are|modal|subject-verb|conditional/i,
  },
  {
    chapterNo: 5,
    title: 'Prepositions, Conjunctions, Sentences & Punctuation',
    keywords: /preposition|conjunction|sentence|punctuation|prefix|clause|error/i,
  },
  {
    chapterNo: 6,
    title: 'Vocabulary: Opposites, Synonyms, Idioms & Animal World',
    keywords: /opposite|synonym|antonym|idiom|proverb|one.?word|young one|animal|vocabulary|odd one/i,
  },
  {
    chapterNo: 7,
    title: 'Reading Comprehension & Basic Passages',
    keywords: /reading|comprehension|passage/i,
  },
];

const SECONDARY_ENGLISH_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    title: 'Nouns, Pronouns, Determiners & Articles',
    keywords: /noun|pronoun|article|gender|plural|parts of speech/i,
  },
  {
    chapterNo: 2,
    title: 'Verbs, Tenses, Modals & Conditionals',
    keywords: /verb|tense|modal|subject-verb|conditional|future/i,
  },
  {
    chapterNo: 3,
    title: 'Active–Passive Voice & Direct–Indirect Speech',
    keywords: /active-passive|voice|reported speech|direct-indirect/i,
  },
  {
    chapterNo: 4,
    title: 'Clauses, Prepositions, Conjunctions & Error Spotting',
    keywords: /clause|preposition|conjunction|sentence|error|degree|adverb|adjective/i,
  },
  {
    chapterNo: 5,
    title: 'Vocabulary: Synonyms, Antonyms, Idioms & One-Word',
    keywords: /synonym|antonym|opposite|idiom|proverb|one.?word|vocabulary|poetic|prefix/i,
  },
  {
    chapterNo: 6,
    title: 'Reading Comprehension & Unseen Passages',
    keywords: /reading|comprehension|passage/i,
  },
];

const HINDI_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    title: 'वर्णमाला: स्वर, व्यंजन, मात्राएँ व संयुक्त अक्षर',
    keywords: /वर्णमाला|स्वर|व्यंजन|मात्रा|संयुक्त|भाषा|लिपि/i,
  },
  {
    chapterNo: 2,
    title: 'शब्द रचना, शुद्ध वर्तनी व चित्र पहचान',
    keywords: /शब्द रचना|वर्तनी|चित्र|शब्द ज्ञान|शब्दार्थ|वर्गीकरण/i,
  },
  {
    chapterNo: 3,
    title: 'संज्ञा, सर्वनाम, विशेषण, क्रिया व काल',
    keywords: /संज्ञा|सर्वनाम|विशेषण|क्रिया|काल|कारक|व्याकरण|वाक्य/i,
  },
  {
    chapterNo: 4,
    title: 'लिंग, वचन, उपसर्ग, संधि व समास',
    keywords: /लिंग|वचन|एकवचन|स्त्रीलिंग|उपसर्ग|संधि|समास|तत्सम/i,
  },
  {
    chapterNo: 5,
    title: 'विलोम, पर्यायवाची, एक शब्द व मुहावरे-लोकोक्तियाँ',
    keywords: /विलोम|पर्यायवाची|एक शब्द|वाक्यांश|मुहावरे|लोकोक्ति|सामान्य हिंदी/i,
  },
];

const PRE_PRIMARY_MATH_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    title: 'Pre-Number Concepts, Comparison & Shapes',
    keywords: /shape|before-after|comparison|big|small|pattern|odd/i,
  },
  {
    chapterNo: 2,
    title: 'Counting, Numbers, Tens–Ones & Skip Counting',
    keywords: /number|skip|tens|place value|expanded|even|odd/i,
  },
  {
    chapterNo: 3,
    title: 'Simple Addition, Subtraction & Tables',
    keywords: /add|sub|multipl|table|division|math/i,
  },
  {
    chapterNo: 4,
    title: 'Time, Days, Calendar & Indian Money',
    keywords: /clock|time|calendar|money|day|month|measure|length|capacity/i,
  },
];

const PRIMARY_MATH_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    title: 'Numbers, Place Value, Roman Numerals & Divisibility',
    keywords: /number|place value|expanded|before-after|skip|tens|roman|even|odd|prime|divisib|comparing/i,
  },
  {
    chapterNo: 2,
    title: 'Addition, Subtraction, Multiplication, Division & Tables',
    keywords: /add|sub|multipl|divis|table|operation|bodmas/i,
  },
  {
    chapterNo: 3,
    title: 'Factors, Multiples, HCF–LCM, Fractions & Decimals',
    keywords: /factor|lcm|hcf|fraction|decimal|percentage|ratio/i,
  },
  {
    chapterNo: 4,
    title: 'Shapes, Angles, Area, Perimeter & Measurement',
    keywords: /shape|3d|angle|area|perimeter|length|capacity|measure|geometry|pattern/i,
  },
  {
    chapterNo: 5,
    title: 'Time, Calendar, Money & Data Handling',
    keywords: /clock|time|calendar|money|data/i,
  },
];

function getSecondaryMathRules(cls: number): LessonRule[] {
  if (cls === 6) {
    return [
      { chapterNo: 1, title: 'Knowing & Playing with Numbers (HCF/LCM)', keywords: /number|prime|factor|lcm|hcf|divisib|roman|whole|pattern|cube|square/i },
      { chapterNo: 2, title: 'Integers, Fractions & Decimals', keywords: /integer|fraction|decimal|rational/i },
      { chapterNo: 3, title: 'Basic Geometry, Angles & Mensuration', keywords: /geomet|shape|3d|angle|line|triangle|area|perimeter|mensuration|quadrilateral/i },
      { chapterNo: 4, title: 'Algebra, Ratio, Proportion & Data Handling', keywords: /algebra|equation|ratio|proportion|percentage|comparing|data|clock|time|money/i },
    ];
  }
  if (cls === 7) {
    return [
      { chapterNo: 1, title: 'Integers, Fractions, Decimals & Rational Numbers', keywords: /integer|fraction|decimal|rational|number|factor|lcm|hcf|divisib/i },
      { chapterNo: 2, title: 'Simple Equations & Algebraic Expressions', keywords: /equation|algebra|polynomial|identit|exponent|power/i },
      { chapterNo: 3, title: 'Lines, Angles, Triangles & Congruence', keywords: /line|angle|triangle|shape|3d|quadrilateral|geomet/i },
      { chapterNo: 4, title: 'Comparing Quantities, Perimeter, Area & Data Handling', keywords: /comparing|percentage|ratio|proportion|area|perimeter|mensuration|data/i },
    ];
  }
  if (cls === 8) {
    return [
      { chapterNo: 1, title: 'Rational Numbers, Squares, Cubes & Exponents', keywords: /rational|number|square|cube|exponent|power|factor|lcm|divisib/i },
      { chapterNo: 2, title: 'Linear Equations, Algebraic Identities & Factorisation', keywords: /equation|algebra|identit|factoris|polynomial/i },
      { chapterNo: 3, title: 'Quadrilaterals, Shapes & Mensuration', keywords: /quadrilateral|shape|3d|angle|line|triangle|area|perimeter|mensuration/i },
      { chapterNo: 4, title: 'Comparing Quantities, Proportions & Data Handling', keywords: /comparing|percentage|ratio|proportion|data|trigonometry/i },
    ];
  }
  // Class 9 & 10
  return [
    { chapterNo: 1, title: 'Number Systems / Real Numbers & HCF–LCM', keywords: /number|real|rational|lcm|hcf|prime|divisib|square|cube|exponent/i },
    { chapterNo: 2, title: 'Polynomials, Linear & Quadratic Equations', keywords: /polynomial|algebra|equation|identit|factoris|quadratic/i },
    { chapterNo: 3, title: 'Lines, Angles, Triangles, Quadrilaterals & Circles', keywords: /line|angle|triangle|quadrilateral|shape|3d|geomet/i },
    { chapterNo: 4, title: 'Trigonometry, Mensuration, Surface Area & Volume', keywords: /trigonomet|mensuration|area|perimeter/i },
    { chapterNo: 5, title: 'Comparing Quantities, Proportions, Stats & Probability', keywords: /comparing|ratio|proportion|percentage|data|stat|probab/i },
  ];
}

const SECONDARY_SCIENCE_RULES: LessonRule[] = [
  // Physics chapters
  {
    chapterNo: 1,
    subject: 'Physics',
    title: 'Motion, Force, Pressure, Friction & Laws of Motion',
    keywords: /motion|force|pressure|friction|laws of motion|gravity/i,
  },
  {
    chapterNo: 2,
    subject: 'Physics',
    title: 'Light, Human Eye, Shadows & Optics',
    keywords: /light|eye|optic|shadow|mirror|lens/i,
  },
  {
    chapterNo: 3,
    subject: 'Physics',
    title: 'Electricity, Magnets, Sound & Heat',
    keywords: /electric|current|magnet|sound|heat|energy|units|instrument|physics|astronomy|solar/i,
  },
  // Chemistry chapters
  {
    chapterNo: 1,
    subject: 'Chemistry',
    title: 'Matter, Separation, Fibres & Physical/Chemical Changes',
    keywords: /matter|separation|physical & chemical|states of water|chemistry & matter/i,
  },
  {
    chapterNo: 2,
    subject: 'Chemistry',
    title: 'Acids, Bases, Salts & Indicators',
    keywords: /acid|base|salt|indicator/i,
  },
  {
    chapterNo: 3,
    subject: 'Chemistry',
    title: 'Elements, Metals, Non-Metals & Reactions',
    keywords: /element|metal|atom|carbon|combustion|reaction|chemical/i,
  },
  // Biology chapters
  {
    chapterNo: 1,
    subject: 'Biology',
    title: 'Components of Food, Nutrition & Crop Production',
    keywords: /food|nutrition|crop|plant|life cycle/i,
  },
  {
    chapterNo: 2,
    subject: 'Biology',
    title: 'Cell Structure, Microorganisms & Health',
    keywords: /cell|microorganism|health|disease|human body|discoveries & biology/i,
  },
  {
    chapterNo: 3,
    subject: 'Biology',
    title: 'Body Movements, Respiration, Transportation & Environment',
    keywords: /body|respiration|circulation|transport|animal|environment|biology/i,
  },
];

const SECONDARY_SST_RULES: LessonRule[] = [
  // History chapters
  {
    chapterNo: 1,
    subject: 'History',
    title: 'Ancient & Medieval India',
    keywords: /ancient|medieval|harappa|vedic|maurya|mughal/i,
  },
  {
    chapterNo: 2,
    subject: 'History',
    title: 'Modern India, 1857 Revolt & Freedom Struggle',
    keywords: /modern|1857|nationalism|social reformer|french revolution|history/i,
  },
  // Geography chapters
  {
    chapterNo: 1,
    subject: 'Geography',
    title: 'Earth, Inside Our Earth, Atmosphere & Resources',
    keywords: /earth|atmosphere|resources|soil|water cycle|nature|solar/i,
  },
  {
    chapterNo: 2,
    subject: 'Geography',
    title: 'Indian & World Geography, Maps & Parks',
    keywords: /geography|national park|monument|capital|world/i,
  },
  // Civics / Polity chapters
  {
    chapterNo: 1,
    subject: 'Civics / Polity',
    title: 'Indian Constitution, Democracy & Government',
    keywords: /constitution|polity|civics|democracy|equality|parliament/i,
  },
  // Economics chapters
  {
    chapterNo: 1,
    subject: 'Economics',
    title: 'Indian Economy, Markets & Development',
    keywords: /econom|world & national sst/i,
  },
];

const PRIMARY_EVS_GK_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    subject: 'EVS',
    title: 'My Body, Sense Organs, Food & Good Habits',
    keywords: /body|sense|habit|food|health|daily life|safety/i,
  },
  {
    chapterNo: 2,
    subject: 'EVS',
    title: 'Plants, Animals, Birds & Habitats',
    keywords: /plant|animal|bird|fruit|life cycle|nature|ncert evs/i,
  },
  {
    chapterNo: 3,
    subject: 'EVS',
    title: 'Water, Seasons, Helpers & Transport',
    keywords: /water|season|helper|transport|environment|land/i,
  },
  {
    chapterNo: 1,
    subject: 'General Knowledge',
    title: 'National Flag, Symbols, Festivals & Heritage',
    keywords: /national|flag|symbol|festival|heritage|monument|culture|dance/i,
  },
  {
    chapterNo: 2,
    subject: 'General Knowledge',
    title: 'India States, Capitals & World Geography',
    keywords: /capital|state|india|world|geography|day|milestone|award|book/i,
  },
  {
    chapterNo: 3,
    subject: 'General Knowledge',
    title: 'Solar System, Space & Everyday Science GK',
    keywords: /solar|space|planet|invention|science|gk/i,
  },
];

const REASONING_GK_RULES: LessonRule[] = [
  {
    chapterNo: 1,
    subject: 'GK & Reasoning',
    title: 'Verbal Reasoning: Coding–Decoding, Series & Patterns',
    keywords: /coding|series|pattern|reasoning|odd one|calendar|clock/i,
  },
  {
    chapterNo: 2,
    subject: 'GK & Reasoning',
    title: 'Logical Reasoning: Blood Relations & Direction Sense',
    keywords: /blood|direction|logical/i,
  },
  {
    chapterNo: 3,
    subject: 'GK & Reasoning',
    title: 'India & World GK: Capitals, Polity, History & Geography',
    keywords: /india|world|capital|geography|history|polity|civics|constitution|monument|park/i,
  },
  {
    chapterNo: 4,
    subject: 'GK & Reasoning',
    title: 'Science, Books, Culture, Dances & Awards GK',
    keywords: /science|book|culture|dance|award|invention|day|milestone|gk|general/i,
  },
];

function applyRuleSet(
  rawTopic: string,
  defaultSubject: string,
  rules: LessonRule[],
  fallbackTitle: string,
  fallbackChapterNo: number
): { chapterNo: number; subject: string; lessonTitle: string } {
  const topic = String(rawTopic || '').replace(/\s*500$/i, '').trim();
  for (const r of rules) {
    if (r.keywords.test(topic)) {
      return {
        chapterNo: r.chapterNo,
        subject: r.subject || defaultSubject,
        lessonTitle: r.title,
      };
    }
  }
  return {
    chapterNo: fallbackChapterNo,
    subject: defaultSubject,
    lessonTitle: fallbackTitle,
  };
}

/**
 * Organizes raw Entrance/Practice Bank questions for Nursery–Class 10
 * into structured Subject-wise & NCERT CBSE Lesson-wise sets.
 */
export function buildLessonWiseBankSetsForClass<T = any>(
  classLevelNum: EntranceClassNumber,
  classLabel: string,
  rawPool: EntranceTestQuestion[],
  parseQuestion: (raw: any) => T | null
): OrganizedLessonBucket<T>[] {
  if (!Array.isArray(rawPool) || rawPool.length === 0) return [];

  const buckets = new Map<string, OrganizedLessonBucket<T>>();
  const isPrePrimary = classLevelNum <= 0;
  const isPrimary = classLevelNum >= 1 && classLevelNum <= 5;
  const clsNum = Number(classLevelNum);
  const prettyClass =
    classLevelNum <= 0 ? classLabel : `Class ${classLabel}`;

  for (const rawQ of rawPool) {
    const parsed = parseQuestion(rawQ);
    if (!parsed) continue;

    const rawSubj = String(rawQ.subject || 'General').trim();
    const normSubj = normalizeNcertSubjectLabel(rawSubj);
    const topicTag = String(rawQ.topicTag || '').replace(/\s*500$/i, '').trim() || 'Core Practice';

    let resolved = {
      chapterNo: 1,
      subject: normSubj,
      lessonTitle: `${topicTag} (${prettyClass})`,
    };

    if (normSubj === 'English') {
      const rules = isPrePrimary
        ? PRE_PRIMARY_ENGLISH_RULES
        : isPrimary
        ? PRIMARY_ENGLISH_RULES
        : SECONDARY_ENGLISH_RULES;
      resolved = applyRuleSet(
        topicTag,
        'English',
        rules,
        'English Grammar & Vocabulary Practice',
        rules.length + 1
      );
    } else if (normSubj === 'Hindi') {
      resolved = applyRuleSet(
        topicTag,
        'Hindi',
        HINDI_RULES,
        'हिंदी व्याकरण एवं शब्द-बोध अभ्यास',
        HINDI_RULES.length + 1
      );
    } else if (normSubj === 'Mathematics') {
      const rules = isPrePrimary
        ? PRE_PRIMARY_MATH_RULES
        : isPrimary
        ? PRIMARY_MATH_RULES
        : getSecondaryMathRules(clsNum);
      resolved = applyRuleSet(
        topicTag,
        'Mathematics',
        rules,
        'Mathematics Mixed Concept Practice',
        rules.length + 1
      );
    } else if (normSubj === 'EVS & GK' || normSubj === 'EVS' || normSubj === 'General Knowledge') {
      resolved = applyRuleSet(
        topicTag,
        normSubj === 'General Knowledge' ? 'General Knowledge' : 'EVS',
        PRIMARY_EVS_GK_RULES,
        'EVS & General Awareness',
        4
      );
    } else if (normSubj === 'Science') {
      resolved = applyRuleSet(
        topicTag,
        'Science',
        SECONDARY_SCIENCE_RULES,
        'General Science Practice',
        4
      );
    } else if (normSubj === 'Social Science') {
      resolved = applyRuleSet(
        topicTag,
        'Social Science',
        SECONDARY_SST_RULES,
        'Social Science Integrated Practice',
        3
      );
    } else if (normSubj === 'GK & Reasoning') {
      resolved = applyRuleSet(
        topicTag,
        'GK & Reasoning',
        REASONING_GK_RULES,
        'General Knowledge & Reasoning',
        REASONING_GK_RULES.length + 1
      );
    }

    const bucketKey = `${classLabel}__${resolved.subject.toLowerCase()}__${resolved.chapterNo}__${resolved.lessonTitle.toLowerCase()}`;
    let existing = buckets.get(bucketKey);
    if (!existing) {
      existing = {
        id: `ncert_bank_${classLabel}_${resolved.subject.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_ch${resolved.chapterNo}`,
        chapterNo: resolved.chapterNo,
        lessonTitle: resolved.lessonTitle,
        subject: resolved.subject,
        classLevel: classLabel,
        bookName: 'NCERT CBSE Practice Bank',
        questions: [],
      };
      buckets.set(bucketKey, existing);
    }

    existing.questions.push({
      ...(parsed as any),
      subject: resolved.subject,
      topic: topicTag,
      subtopic: topicTag,
      topicTitle: resolved.lessonTitle,
      chapterTitle: `Ch ${resolved.chapterNo} · ${resolved.lessonTitle}`,
    });
  }

  return Array.from(buckets.values()).sort(
    (a, b) =>
      getNcertSubjectSortOrder(a.subject, a.classLevel) -
        getNcertSubjectSortOrder(b.subject, b.classLevel) ||
      a.chapterNo - b.chapterNo ||
      a.lessonTitle.localeCompare(b.lessonTitle)
  );
}
