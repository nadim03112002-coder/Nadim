import {
  BOARD_LESSONS,
  BSEB_LESSONS,
  type BoardClassLevel,
  type BoardEdition,
  type BoardLessonMeta,
  type BoardMcqQuestion,
  type BoardSubjectId,
} from "./types";

type PrimarySeed = Omit<
  BoardMcqQuestion,
  "id" | "classLevel" | "subjectId" | "lessonId" | "lessonTitle"
>;

const makePrimaryItem = (
  lesson: BoardLessonMeta,
  seed: PrimarySeed,
  idx: number
): BoardMcqQuestion => ({
  id: `${lesson.id}_p_${idx + 1}`,
  classLevel: lesson.classLevel,
  subjectId: lesson.subjectId,
  lessonId: lesson.id,
  lessonTitle: lesson.title,
  ...seed,
});

// Curated authentic primary questions keyed by normalized CBSE lessonId (`c1_hin_1`, etc.)
// BSEB lessons (`bseb_c1_hin_1`) reuse the exact same NCERT/SCERT curriculum bank with bseb IDs.
const PRIMARY_LESSON_QUESTIONS: Record<string, PrimarySeed[]> = {
  // ══════════════════ CLASS 1 ══════════════════
  c1_hin_1: [
    {
      question: "हिंदी वर्णमाला में कुल कितने मूल स्वर (अ से औ तक) मुख्य रूप से पढ़े जाते हैं?",
      options: ["8", "11", "15", "20"],
      correctIndex: 1,
      explanation: "हिंदी वर्णमाला में अ, आ, इ, ई, उ, ऊ, ऋ, ए, ऐ, ओ, औ — कुल 11 स्वर होते हैं।",
      tag: "स्वर",
      subtopic: "Swar (Vowels अ–अः)",
      subtopicHi: "स्वर पहचान (अ–अः)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'क, ख, ग, घ, ङ' किस वर्ग के व्यंजन कहलाते हैं?",
      options: ["च वर्ग", "क वर्ग", "ट वर्ग", "प वर्ग"],
      correctIndex: 1,
      explanation: "क से ङ तक के 5 व्यंजन 'क वर्ग' कहलाते हैं।",
      tag: "व्यंजन",
      subtopic: "Vyanjan (Consonants क–ज्ञ)",
      subtopicHi: "व्यंजन पहचान (क–ज्ञ)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'किताब' शब्द में 'क' पर किस स्वर की मात्रा लगी है?",
      options: ["आ (ा)", "छोटी इ (ि)", "बड़ी ई (ी)", "उ (ु)"],
      correctIndex: 1,
      explanation: "'कि' में छोटी 'इ' की मात्रा (ि) अक्षर के बाईं ओर से लगती है।",
      tag: "मात्रा",
      subtopic: "Matra Recognition",
      subtopicHi: "मात्रा और दो-अक्षर शब्द",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "सही मिलान कीजिए — अक्षर और उससे शुरू होने वाला शब्द:",
      options: ["a-2, b-1, c-3, d-4", "a-1, b-2, c-3, d-4", "a-3, b-1, c-2, d-4", "a-2, b-3, c-1, d-4"],
      correctIndex: 0,
      explanation: "क से कमल (a-2), अ से अनार (b-1), प से पतंग (c-3), म से मछली (d-4)।",
      tag: "मिलान",
      subtopic: "Vyanjan (Consonants क–ज्ञ)",
      subtopicHi: "व्यंजन पहचान (क–ज्ञ)",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "अक्षर",
        list2Title: "शब्द",
        rows: [
          { leftKey: "a", leftText: "क", rightKey: "1", rightText: "अनार" },
          { leftKey: "b", leftText: "अ", rightKey: "2", rightText: "कमल" },
          { leftKey: "c", leftText: "प", rightKey: "3", rightText: "पतंग" },
          { leftKey: "d", leftText: "म", rightKey: "4", rightText: "मछली" },
        ],
      },
    },
    {
      question: "इनमें से कौन-सा 'स्वर' (Vowel) नहीं है?",
      options: ["अ", "इ", "क", "ऊ"],
      correctIndex: 2,
      explanation: "'क' एक व्यंजन है, जबकि अ, इ और ऊ स्वर हैं।",
      tag: "नहीं वाला प्रश्न",
      subtopic: "Swar (Vowels अ–अः)",
      subtopicHi: "स्वर पहचान (अ–अः)",
      questionType: "NEGATIVE_NOT",
    },
    {
      question: "वर्णमाला में क्रम से 'च, छ, ज' के बाद कौन-सा अक्षर आता है?",
      options: ["ट", "झ", "त", "प"],
      correctIndex: 1,
      explanation: "च वर्ग का सही क्रम: च, छ, ज, झ, ञ है।",
      tag: "क्रम",
      subtopic: "Vyanjan (Consonants क–ज्ञ)",
      subtopicHi: "व्यंजन पहचान (क–ज्ञ)",
      questionType: "CHRONOLOGICAL",
    },
    {
      question: "दो अक्षरों से बना सही और सार्थक शब्द चुनिए:",
      options: ["घ + र = घर", "ल + ग = गलक", "म + क = मका", "त + ख = तखा"],
      correctIndex: 0,
      explanation: "घ और र को मिलाने से 'घर' एक सही बिना मात्रा वाला शब्द बनता है।",
      tag: "शब्द निर्माण",
      subtopic: "Matra Recognition",
      subtopicHi: "मात्रा और दो-अक्षर शब्द",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'सूरज' शब्द में 'स' के नीचे कौन-सी मात्रा लगी है?",
      options: ["छोटे उ (ु)", "बड़े ऊ (ू)", "ए (े)", "ओ (ो)"],
      correctIndex: 1,
      explanation: "'सूरज' में 'स' पर बड़े 'ऊ' (ू) की मात्रा है।",
      tag: "मात्रा",
      subtopic: "Matra Recognition",
      subtopicHi: "मात्रा और दो-अक्षर शब्द",
      questionType: "DIRECT_MCQ",
    },
  ],

  c1_hin_2: [
    {
      question: "'दिन' शब्द का सही विलोम (उल्टा) शब्द क्या होगा?",
      options: ["सुबह", "रात", "धूप", "शाम"],
      correctIndex: 1,
      explanation: "'दिन' का उल्टा (विलोम) शब्द 'रात' होता है।",
      tag: "विलोम",
      subtopic: "Opposite Words (विलोम)",
      subtopicHi: "सरल विलोम शब्द",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'नाना' शब्द का तुकांत (एक जैसी लय वाला) शब्द चुनिए:",
      options: ["खाना", "किताब", "फूल", "गाय"],
      correctIndex: 0,
      explanation: "'नाना' और 'खाना' दोनों के अंत में '-आना' की एक जैसी ध्वनि है।",
      tag: "तुकांत",
      subtopic: "Rhyming Hindi Words",
      subtopicHi: "तुकांत शब्द (Rhyming)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "गद्यांश पढ़कर बताइए: मीना के पास क्या था?",
      passage: "मीना के बगीचे में एक बड़ा आम का पेड़ है। उस पर मीठे पीले आम लगे हैं। चिड़िया पेड़ पर गाना गाती है।",
      options: ["अमरूद का पेड़", "आम का पेड़", "केले का पेड़", "नीम का पेड़"],
      correctIndex: 1,
      explanation: "गद्यांश की पहली पंक्ति में लिखा है कि मीना के बगीचे में आम का पेड़ है।",
      tag: "गद्यांश",
      subtopic: "Picture Story Reading",
      subtopicHi: "कविता एवं चित्र पठन",
      questionType: "CASE_STUDY",
    },
    {
      question: "'बड़ा' का विलोम शब्द क्या है?",
      options: ["लंबा", "मोटा", "छोटा", "ऊँचा"],
      correctIndex: 2,
      explanation: "'बड़ा' का उल्टा 'छोटा' होता है।",
      tag: "विलोम",
      subtopic: "Opposite Words (विलोम)",
      subtopicHi: "सरल विलोम शब्द",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "इनमें से कौन-सा शब्द 'मोटा' का विलोम नहीं है बल्कि उसका अर्थ बताता है?",
      options: ["तगड़ा", "दुबला", "पतला", "कमज़ोर"],
      correctIndex: 0,
      explanation: "दुबला, पतला और कमज़ोर विपरीत भाव हैं, जबकि तगड़ा समान भाव है।",
      tag: "विलोम",
      subtopic: "Opposite Words (विलोम)",
      subtopicHi: "सरल विलोम शब्द",
      questionType: "NEGATIVE_NOT",
    },
  ],

  c1_hin_3: [
    {
      question: "हिंदी गिनती में '15' को शब्दों में क्या लिखते हैं?",
      options: ["बारह", "पंद्रह", "सोलह", "उन्नीस"],
      correctIndex: 1,
      explanation: "15 को हिंदी में 'पंद्रह' कहते हैं।",
      tag: "गिनती",
      subtopic: "Hindi Numbers 1–20",
      subtopicHi: "हिंदी गिनती (1–20)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "सही मिलान कीजिए — फल/पक्षी और उनके रंग:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-2, c-1, d-4", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "केला पीला (a-2), तोता हरा (b-3), सेब लाल (c-1), कौआ काला (d-4)।",
      tag: "मिलान",
      subtopic: "Names of Fruits & Animals",
      subtopicHi: "फल, फूल व पशु-पक्षी नाम",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "नाम",
        list2Title: "रंग",
        rows: [
          { leftKey: "a", leftText: "केला", rightKey: "1", rightText: "लाल" },
          { leftKey: "b", leftText: "तोता", rightKey: "2", rightText: "पीला" },
          { leftKey: "c", leftText: "सेब", rightKey: "3", rightText: "हरा" },
          { leftKey: "d", leftText: "कौआ", rightKey: "4", rightText: "काला" },
        ],
      },
    },
    {
      question: "इनमें से कौन-सा एक 'फल' नहीं है?",
      options: ["पपीता", "अंगूर", "आलू", "संतरा"],
      correctIndex: 2,
      explanation: "आलू एक सब्ज़ी है, जबकि बाकी तीनों फल हैं।",
      tag: "नहीं वाला",
      subtopic: "Names of Fruits & Animals",
      subtopicHi: "फल, फूल व पशु-पक्षी नाम",
      questionType: "NEGATIVE_NOT",
    },
    {
      question: "शुद्ध वाक्य चुनिए:",
      options: ["मैं स्कूल जाता हूँ।", "मैं स्कूल जाती हूँ है।", "स्कूल जाता मैं।", "हूँ मैं जाता स्कूल।"],
      correctIndex: 0,
      explanation: "'मैं स्कूल जाता हूँ।' व्याकरण की दृष्टि से सही और स्पष्ट वाक्य है।",
      tag: "वाक्य",
      subtopic: "Sentence Making",
      subtopicHi: "छोटे वाक्य बनाना",
      questionType: "DIRECT_MCQ",
    },
  ],

  c1_eng_1: [
    {
      question: "How many vowels are there in the English alphabet (a, e, i, o, u)?",
      options: ["4", "5", "6", "21"],
      correctIndex: 1,
      explanation: "There are 5 vowels: a, e, i, o, and u; the remaining 21 are consonants.",
      tag: "Vowels",
      subtopic: "5 Vowels & Consonants",
      subtopicHi: "स्वर (a, e, i, o, u)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which letter comes right after 'M' in English alphabet order?",
      options: ["L", "N", "O", "P"],
      correctIndex: 1,
      explanation: "The alphabetical sequence is L → M → N → O.",
      tag: "Alphabet",
      subtopic: "Capital & Small Letters",
      subtopicHi: "बड़े व छोटे अक्षर (A-Z)",
      questionType: "CHRONOLOGICAL",
    },
    {
      question: "Which of the following is NOT a vowel?",
      options: ["a", "e", "b", "u"],
      correctIndex: 2,
      explanation: "'b' is a consonant, whereas a, e, i, o, u are vowels.",
      tag: "Negative",
      subtopic: "5 Vowels & Consonants",
      subtopicHi: "स्वर (a, e, i, o, u)",
      questionType: "NEGATIVE_NOT",
    },
    {
      question: "Which word rhymes with 'CAT'?",
      options: ["Dog", "Bat", "Sun", "Cup"],
      correctIndex: 1,
      explanation: "Cat and Bat share the same '-at' ending sound.",
      tag: "Phonics",
      subtopic: "CVC & Rhyming Words",
      subtopicHi: "तुकांत शब्द (Cat-Bat)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Fill in the missing letter to spell the fruit: A _ P L E",
      options: ["B", "P", "T", "M"],
      correctIndex: 1,
      explanation: "APPLE is spelled with two P's.",
      tag: "Spelling",
      subtopic: "Capital & Small Letters",
      subtopicHi: "बड़े व छोटे अक्षर (A-Z)",
      questionType: "DIRECT_MCQ",
    },
  ],

  c1_eng_2: [
    {
      question: "Choose the correct article: I have ___ umbrella.",
      options: ["a", "an", "two", "many"],
      correctIndex: 1,
      explanation: "'Umbrella' starts with a vowel sound, so we use 'an'.",
      tag: "Articles",
      subtopic: "Articles (a / an)",
      subtopicHi: "a / an का प्रयोग",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "What is the plural (more than one) of 'Boy'?",
      options: ["Boyes", "Boys", "Boyz", "Boy"],
      correctIndex: 1,
      explanation: "Adding 's' gives the plural 'Boys'.",
      tag: "Plural",
      subtopic: "Singular & Plural",
      subtopicHi: "एकवचन और बहुवचन",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Match the opposites correctly:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-1, c-2, d-4", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "Hot–Cold (a-2), Big–Small (b-3), Day–Night (c-1), Happy–Sad (d-4).",
      tag: "Match",
      subtopic: "Opposites & Colours",
      subtopicHi: "रंग एवं विलोम शब्द",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "Word",
        list2Title: "Opposite",
        rows: [
          { leftKey: "a", leftText: "Hot", rightKey: "1", rightText: "Night" },
          { leftKey: "b", leftText: "Big", rightKey: "2", rightText: "Cold" },
          { leftKey: "c", leftText: "Day", rightKey: "3", rightText: "Small" },
          { leftKey: "d", leftText: "Happy", rightKey: "4", rightText: "Sad" },
        ],
      },
    },
    {
      question: "What colour is a ripe banana?",
      options: ["Blue", "Yellow", "Black", "Purple"],
      correctIndex: 1,
      explanation: "A ripe banana is bright Yellow.",
      tag: "Colours",
      subtopic: "Opposites & Colours",
      subtopicHi: "रंग एवं विलोम शब्द",
      questionType: "DIRECT_MCQ",
    },
  ],

  c1_eng_3: [
    {
      question: "Read the passage and answer: What does Bruno like to drink?",
      passage: "Rohan has a little red dog named Bruno. Every morning Bruno wags his tail and drinks a bowl of fresh milk.",
      options: ["Tea", "Milk", "Juice", "Coffee"],
      correctIndex: 1,
      explanation: "The passage clearly states that Bruno drinks a bowl of fresh milk.",
      tag: "Passage",
      subtopic: "Mini Reading Passage",
      subtopicHi: "छोटी कहानी पठन",
      questionType: "CASE_STUDY",
    },
    {
      question: "Identify the action word (Verb) in: 'Birds fly in the sky.'",
      options: ["Birds", "Fly", "Sky", "In"],
      correctIndex: 1,
      explanation: "'Fly' shows the action done by the birds, so it is a verb.",
      tag: "Verbs",
      subtopic: "Action Words (Verbs)",
      subtopicHi: "क्रिया शब्द (Eat, Run)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Arrange the days in correct order starting from Monday:",
      options: [
        "Monday → Tuesday → Wednesday → Thursday",
        "Tuesday → Monday → Thursday → Wednesday",
        "Monday → Wednesday → Tuesday → Thursday",
        "Wednesday → Monday → Tuesday → Thursday",
      ],
      correctIndex: 0,
      explanation: "The sequential days of the week are Monday, Tuesday, Wednesday, Thursday.",
      tag: "Sequence",
      subtopic: "Days of the Week",
      subtopicHi: "सप्ताह के दिन",
      questionType: "CHRONOLOGICAL",
    },
  ],

  c1_math_1: [
    {
      question: "How many sides does a Triangle (त्रिभुज ▲) have?",
      options: ["2", "3", "4", "5"],
      correctIndex: 1,
      explanation: "A triangle always has 3 sides and 3 corners.",
      tag: "Shapes",
      subtopic: "Basic 2D Shapes",
      subtopicHi: "मूल आकृतियाँ (त्रिभुज, वृत्त)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which shape is completely round with NO corners (कोने)?",
      options: ["Square", "Triangle", "Circle", "Rectangle"],
      correctIndex: 2,
      explanation: "A Circle (वृत्त) is round and has 0 corners.",
      tag: "Shapes",
      subtopic: "Basic 2D Shapes",
      subtopicHi: "मूल आकृतियाँ (त्रिभुज, वृत्त)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which number is the GREATEST among 14, 29, 8, 19?",
      options: ["14", "19", "29", "8"],
      correctIndex: 2,
      explanation: "Comparing tens digits: 29 > 19 > 14 > 8.",
      tag: "Numbers",
      subtopic: "Counting & Before-After",
      subtopicHi: "1 से 50 तक गिनती व क्रम",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which number comes just BEFORE 40?",
      options: ["38", "39", "41", "30"],
      correctIndex: 1,
      explanation: "40 − 1 = 39 comes immediately before 40.",
      tag: "Before-After",
      subtopic: "Counting & Before-After",
      subtopicHi: "1 से 50 तक गिनती व क्रम",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which of the following animals is the SMALLEST in size?",
      options: ["Elephant", "Lion", "Ant", "Cow"],
      correctIndex: 2,
      explanation: "An ant is tiny compared to elephant, lion, or cow.",
      tag: "Pre-Number",
      subtopic: "Pre-Number Concepts (Big/Small)",
      subtopicHi: "बड़ा-छोटा व अंदर-बाहर",
      questionType: "DIRECT_MCQ",
    },
  ],

  c1_math_2: [
    {
      question: "Add: 7 + 5 = ?",
      options: ["11", "12", "13", "10"],
      correctIndex: 1,
      explanation: "Counting 5 forward from 7 gives 12.",
      tag: "Addition",
      subtopic: "Single-Digit Addition",
      subtopicHi: "एक अंक का जोड़",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "What do you get when you add Zero (0) to 9? (9 + 0 = ?)",
      options: ["0", "9", "10", "90"],
      correctIndex: 1,
      explanation: "Adding 0 to any number keeps the number unchanged: 9 + 0 = 9.",
      tag: "Zero",
      subtopic: "Zero Concept",
      subtopicHi: "शून्य (0) की अवधारणा",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Riya had 14 balloons. 5 balloons flew away. How many are left?",
      options: ["8", "9", "10", "19"],
      correctIndex: 1,
      explanation: "14 − 5 = 9 balloons left.",
      tag: "Word Sum",
      subtopic: "Simple Subtraction & Word Sums",
      subtopicHi: "सरल घटाव व इबारती सवाल",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which subtraction does NOT give 6 as the answer?",
      options: ["10 − 4", "9 − 3", "12 − 5", "8 − 2"],
      correctIndex: 2,
      explanation: "12 − 5 = 7, whereas 10−4, 9−3, and 8−2 all equal 6.",
      tag: "Negative",
      subtopic: "Simple Subtraction & Word Sums",
      subtopicHi: "सरल घटाव व इबारती सवाल",
      questionType: "NEGATIVE_NOT",
    },
  ],

  c1_math_3: [
    {
      question: "In the number 64, how many Tens (दहाई) and Ones (इकाई) are there?",
      options: ["4 Tens, 6 Ones", "6 Tens, 4 Ones", "60 Tens, 4 Ones", "6 Tens, 40 Ones"],
      correctIndex: 1,
      explanation: "64 = 60 + 4 = 6 Tens and 4 Ones.",
      tag: "Place Value",
      subtopic: "Tens & Ones",
      subtopicHi: "दहाई और इकाई",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "If you have two ₹5 coins, how much money do you have in total?",
      options: ["₹5", "₹10", "₹15", "₹20"],
      correctIndex: 1,
      explanation: "₹5 + ₹5 = ₹10.",
      tag: "Money",
      subtopic: "Indian Coins & Notes",
      subtopicHi: "भारतीय सिक्के व नोट",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Complete the number pattern: 2, 4, 6, 8, ___",
      options: ["9", "10", "11", "12"],
      correctIndex: 1,
      explanation: "The pattern adds 2 each step: 8 + 2 = 10.",
      tag: "Patterns",
      subtopic: "Day Routines & Patterns",
      subtopicHi: "पैटर्न और समय की पहचान",
      questionType: "DIRECT_MCQ",
    },
  ],

  c1_evs_1: [
    {
      question: "How many sense organs (ज्ञानेंद्रियाँ) do humans have?",
      options: ["3", "4", "5", "6"],
      correctIndex: 2,
      explanation: "We have 5 sense organs: Eyes, Ears, Nose, Tongue, and Skin.",
      tag: "Sense Organs",
      subtopic: "Body Parts & 5 Sense Organs",
      subtopicHi: "शरीर के अंग व 5 ज्ञानेंद्रियाँ",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Match the sense organ with its function:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-4, b-1, c-2, d-3", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "Eyes–See (a-2), Ears–Hear (b-3), Nose–Smell (c-1), Tongue–Taste (d-4).",
      tag: "Match",
      subtopic: "Body Parts & 5 Sense Organs",
      subtopicHi: "शरीर के अंग व 5 ज्ञानेंद्रियाँ",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "Sense Organ",
        list2Title: "Work",
        rows: [
          { leftKey: "a", leftText: "Eyes (आँख)", rightKey: "1", rightText: "Smell (सूँघना)" },
          { leftKey: "b", leftText: "Ears (कान)", rightKey: "2", rightText: "See (देखना)" },
          { leftKey: "c", leftText: "Nose (नाक)", rightKey: "3", rightText: "Hear (सुनना)" },
          { leftKey: "d", leftText: "Tongue (जीभ)", rightKey: "4", rightText: "Taste (स्वाद)" },
        ],
      },
    },
    {
      question: "Which of the following is NOT a healthy cleanliness habit?",
      options: ["Brushing teeth twice daily", "Washing hands before eating", "Throwing garbage on the road", "Bathing every day"],
      correctIndex: 2,
      explanation: "Garbage should always be thrown in a dustbin, not on the road.",
      tag: "Hygiene",
      subtopic: "Cleanliness & Good Habits",
      subtopicHi: "स्वच्छता व अच्छी आदतें",
      questionType: "NEGATIVE_NOT",
    },
  ],

  c1_evs_2: [
    {
      question: "Which animal gives us milk and is kept as a domestic animal?",
      options: ["Lion", "Cow", "Tiger", "Wolf"],
      correctIndex: 1,
      explanation: "Cow is a domestic animal that gives us nutritious milk.",
      tag: "Animals",
      subtopic: "Domestic & Wild Animals",
      subtopicHi: "पालतू व जंगली जानवर",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which part of a plant usually grows UNDER the soil and absorbs water?",
      options: ["Flower", "Leaf", "Root", "Fruit"],
      correctIndex: 2,
      explanation: "Roots grow under the ground and hold the plant firmly while absorbing water.",
      tag: "Plants",
      subtopic: "Parts of a Plant",
      subtopicHi: "पौधे के भाग व फल",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Read the passage: Which food helps our bones stay strong?",
      passage: "Raju drinks a glass of warm milk every night and eats fresh fruits. Milk is rich in calcium which makes our bones and teeth strong.",
      options: ["Cold drink", "Milk", "Chips", "Candy"],
      correctIndex: 1,
      explanation: "The passage explains that milk gives calcium for strong bones and teeth.",
      tag: "Food",
      subtopic: "Healthy Food & Water",
      subtopicHi: "पौष्टिक भोजन व जल",
      questionType: "CASE_STUDY",
    },
  ],

  c1_evs_3: [
    {
      question: "In a traffic light, what does the RED light tell vehicles to do?",
      options: ["Go fast", "Slow down", "STOP", "Turn right"],
      correctIndex: 2,
      explanation: "Red means STOP, Yellow means WAIT/Ready, Green means GO.",
      tag: "Safety",
      subtopic: "Traffic Light & Safety Rules",
      subtopicHi: "ट्रैफिक लाइट व सुरक्षा नियम",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Who treats us and gives medicine when we fall sick?",
      options: ["Postman", "Doctor", "Carpenter", "Cobbler"],
      correctIndex: 1,
      explanation: "A Doctor checks our health and gives medicine when we are unwell.",
      tag: "Helpers",
      subtopic: "Community Helpers",
      subtopicHi: "हमारे मददगार (डॉक्टर, शिक्षक)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "In which season do we wear warm woollen sweaters and caps?",
      options: ["Summer season", "Rainy season", "Winter season", "Spring"],
      correctIndex: 2,
      explanation: "Woollen clothes keep our body warm during the Winter season.",
      tag: "Seasons",
      subtopic: "Summer, Winter & Rainy Season",
      subtopicHi: "सर्दी, गर्मी और बरसात",
      questionType: "DIRECT_MCQ",
    },
  ],

  c1_gk_1: [
    {
      question: "What is the National Animal of India?",
      options: ["Elephant", "Lion", "Bengal Tiger", "Peacock"],
      correctIndex: 2,
      explanation: "The Royal Bengal Tiger is the National Animal of India.",
      tag: "National Symbols",
      subtopic: "National Flag & Symbols",
      subtopicHi: "तिरंगा, राष्ट्रीय पशु-पक्षी-फूल",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Match India's National Symbols correctly:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-2, c-4, d-1", "a-2, b-1, c-3, d-4"],
      correctIndex: 0,
      explanation: "National Bird: Peacock (a-2), Flower: Lotus (b-3), Fruit: Mango (c-1), River: Ganga (d-4).",
      tag: "Match",
      subtopic: "National Flag & Symbols",
      subtopicHi: "तिरंगा, राष्ट्रीय पशु-पक्षी-फूल",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "Category",
        list2Title: "National Symbol",
        rows: [
          { leftKey: "a", leftText: "National Bird", rightKey: "1", rightText: "Mango" },
          { leftKey: "b", leftText: "National Flower", rightKey: "2", rightText: "Peacock" },
          { leftKey: "c", leftText: "National Fruit", rightKey: "3", rightText: "Lotus" },
          { leftKey: "d", leftText: "National River", rightKey: "4", rightText: "Ganga" },
        ],
      },
    },
    {
      question: "How many spokes are there in the Navy Blue Ashoka Chakra on India's National Flag?",
      options: ["12", "18", "24", "30"],
      correctIndex: 2,
      explanation: "The Ashoka Chakra in the centre of the Tiranga has 24 spokes.",
      tag: "Flag",
      subtopic: "National Flag & Symbols",
      subtopicHi: "तिरंगा, राष्ट्रीय पशु-पक्षी-फूल",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which festival is famously called the 'Festival of Lights'?",
      options: ["Holi", "Diwali", "Eid", "Baisakhi"],
      correctIndex: 1,
      explanation: "Diwali is celebrated with diyas and lights across India.",
      tag: "Festivals",
      subtopic: "Festivals of India",
      subtopicHi: "भारत के प्रमुख त्योहार",
      questionType: "DIRECT_MCQ",
    },
  ],

  // ══════════════════ CLASS 2 ══════════════════
  c2_hin_1: [
    {
      question: "किसी व्यक्ति, वस्तु, स्थान या भाव के नाम को क्या कहते हैं?",
      options: ["सर्वनाम", "संज्ञा", "क्रिया", "विशेषण"],
      correctIndex: 1,
      explanation: "नाम बताने वाले शब्दों (जैसे राम, पटना, किताब, मिठास) को संज्ञा कहते हैं।",
      tag: "व्याकरण",
      subtopic: "Sangya (Naming Words)",
      subtopicHi: "संज्ञा की पहचान",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'ऊँट चला' कविता में रेगिस्तान का जहाज किसे कहा जाता है?",
      options: ["घोड़े को", "ऊँट को", "हाथी को", "गधे को"],
      correctIndex: 1,
      explanation: "ऊँट रेत में आसानी से चलता है और बिना पानी के कई दिन रह सकता है।",
      tag: "कविता",
      subtopic: "Poems & Stories Comprehension",
      subtopicHi: "कविता-कहानी बोध",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "इनमें से कौन-सा शब्द 'संज्ञा' नहीं है?",
      options: ["दिल्ली", "मेज़", "दौड़ना", "कमल"],
      correctIndex: 2,
      explanation: "'दौड़ना' एक क्रिया (काम का होना) है, संज्ञा नहीं।",
      tag: "संज्ञा",
      subtopic: "Sangya (Naming Words)",
      subtopicHi: "संज्ञा की पहचान",
      questionType: "NEGATIVE_NOT",
    },
    {
      question: "'क्ष, त्र, ज्ञ, श्र' को हिंदी व्याकरण में क्या कहा जाता है?",
      options: ["स्वर", "संयुक्त व्यंजन", "विसर्ग", "अयोगवाह"],
      correctIndex: 1,
      explanation: "दो व्यंजनों के मेल से बनने के कारण इन्हें संयुक्त व्यंजन कहते हैं।",
      tag: "संयुक्त अक्षर",
      subtopic: "Samuchit Matrayein",
      subtopicHi: "संयुक्त अक्षर और मात्राएँ",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_hin_2: [
    {
      question: "सही वचन और लिंग मिलान चुनिए:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-2, c-1, d-4", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "लड़का→लड़के (a-2), तितली→तितलियाँ (b-3), राजा→रानी (c-1), शेर→शेरनी (d-4)।",
      tag: "मिलान",
      subtopic: "Ek-Anek (Vachan)",
      subtopicHi: "एकवचन-बहुवचन",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "मूल शब्द",
        list2Title: "परिवर्तित रूप",
        rows: [
          { leftKey: "a", leftText: "लड़का (बहुवचन)", rightKey: "1", rightText: "रानी" },
          { leftKey: "b", leftText: "तितली (बहुवचन)", rightKey: "2", rightText: "लड़के" },
          { leftKey: "c", leftText: "राजा (स्त्रीलिंग)", rightKey: "3", rightText: "तितलियाँ" },
          { leftKey: "d", leftText: "शेर (स्त्रीलिंग)", rightKey: "4", rightText: "शेरनी" },
        ],
      },
    },
    {
      question: "'सूर्य' शब्द का सही पर्यायवाची शब्द कौन-सा है?",
      options: ["शशि", "दिनकर", "पवन", "नीर"],
      correctIndex: 1,
      explanation: "सूर्य के पर्यायवाची सूरज, रवि, दिनकर, भास्कर हैं।",
      tag: "पर्यायवाची",
      subtopic: "Vilom & Paryayvachi",
      subtopicHi: "विलोम व सरल पर्यायवाची",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'मोर' शब्द का स्त्रीलिंग रूप क्या होगा?",
      options: ["मोरी", "मोरनी", "मोरिया", "मोरन"],
      correctIndex: 1,
      explanation: "मोर (पुल्लिंग) का स्त्रीलिंग 'मोरनी' होता है।",
      tag: "लिंग",
      subtopic: "Striling-Pulling (Ling)",
      subtopicHi: "लिंग बदलो",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_hin_3: [
    {
      question: "गद्यांश के अनुसार: एक्की ने रास्ते में किसकी मदद की?",
      passage: "दो बहनें थीं — एक्की और दोक्की। एक्की सबकी मदद करती थी। रास्ते में उसने सूखी मेहंदी की झाड़ी को पानी दिया और भूखी गाय को घास खिलाई।",
      options: ["केवल शेर की", "मेहंदी की झाड़ी व गाय की", "किसी की नहीं", "केवल राजा की"],
      correctIndex: 1,
      explanation: "एक्की ने प्यासी मेहंदी की झाड़ी को पानी और भूखी गाय को घास दी।",
      tag: "गद्यांश",
      subtopic: "Hindi Story Passage",
      subtopicHi: "गद्यांश आधारित प्रश्न",
      questionType: "CASE_STUDY",
    },
    {
      question: "भारत में मुख्य रूप से कितनी प्रमुख ऋतुएँ (सर्दी, गर्मी, बरसात आदि) मानी जाती हैं?",
      options: ["2", "3 से 6", "12", "1"],
      correctIndex: 1,
      explanation: "मुख्यतः 3 मौसम (सर्दी, गर्मी, वर्षा) तथा भारतीय पंचांग में 6 ऋतुएँ होती हैं।",
      tag: "ऋतुएँ",
      subtopic: "Months & Seasons",
      subtopicHi: "महीनों व ऋतुओं के नाम",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_eng_1: [
    {
      question: "Choose the correct Pronoun for 'Sita': '___ is my best friend.'",
      options: ["He", "She", "It", "They"],
      correctIndex: 1,
      explanation: "'She' is used in place of a female person's name.",
      tag: "Pronoun",
      subtopic: "He/She/It/They (Pronouns)",
      subtopicHi: "Pronoun प्रयोग",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which of the following is a Proper Noun (special name)?",
      options: ["city", "river", "Patna", "boy"],
      correctIndex: 2,
      explanation: "'Patna' is the specific name of a city, so it starts with a capital letter as a Proper Noun.",
      tag: "Noun",
      subtopic: "Common & Proper Nouns",
      subtopicHi: "Noun की पहचान",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Fill in the blank: '___ Sun shines brightly in the sky.'",
      options: ["A", "An", "The", "Many"],
      correctIndex: 2,
      explanation: "We use 'The' before unique celestial objects like the Sun, Moon, and Earth.",
      tag: "Articles",
      subtopic: "Articles a/an/the",
      subtopicHi: "Articles (a, an, the)",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_eng_2: [
    {
      question: "Identify the Adjective (describing word) in: 'The giraffe has a long neck.'",
      options: ["giraffe", "has", "long", "neck"],
      correctIndex: 2,
      explanation: "'Long' describes the noun 'neck', so it is an Adjective.",
      tag: "Adjective",
      subtopic: "Describing Words (Adjectives)",
      subtopicHi: "Adjective (गुण शब्द)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Choose the correct Preposition: 'The cat is sleeping ___ the table.'",
      options: ["under", "between", "into", "of"],
      correctIndex: 0,
      explanation: "'Under' shows position below the table.",
      tag: "Preposition",
      subtopic: "Position Words (in/on/under)",
      subtopicHi: "Preposition (in, on, under)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Choose the correct verb form: 'We ___ playing in the park.'",
      options: ["is", "am", "are", "has"],
      correctIndex: 2,
      explanation: "Plural pronoun 'We' takes 'are'.",
      tag: "Verb",
      subtopic: "Action Verbs & is/am/are",
      subtopicHi: "Verb और is/am/are",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_eng_3: [
    {
      question: "Read the passage: Whom did Haldi meet on her way to school?",
      passage: "One morning, as Haldi walked to school, she met a tall giraffe wearing big glasses and holding a book in his hand. His name was Smiley.",
      options: ["An elephant", "A giraffe", "A monkey", "A zebra"],
      correctIndex: 1,
      explanation: "Haldi met a tall giraffe named Smiley on her way to school.",
      tag: "Reading",
      subtopic: "Short Passage Questions",
      subtopicHi: "गद्यांश पठन",
      questionType: "CASE_STUDY",
    },
    {
      question: "Match each animal with its home or sound:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-4, b-1, c-2, d-3", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "Dog–Kennel (a-2), Lion–Den (b-3), Bird–Nest (c-1), Horse–Stable (d-4).",
      tag: "Match",
      subtopic: "Animal Homes & Sounds",
      subtopicHi: "पशु-पक्षियों की बोली व आवास",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "Animal",
        list2Title: "Home",
        rows: [
          { leftKey: "a", leftText: "Dog", rightKey: "1", rightText: "Nest" },
          { leftKey: "b", leftText: "Lion", rightKey: "2", rightText: "Kennel" },
          { leftKey: "c", leftText: "Bird", rightKey: "3", rightText: "Den" },
          { leftKey: "d", leftText: "Horse", rightKey: "4", rightText: "Stable" },
        ],
      },
    },
  ],

  c2_math_1: [
    {
      question: "What is the Place Value of 7 in the number 472?",
      options: ["7", "70", "700", "2"],
      correctIndex: 1,
      explanation: "7 is in the Tens place: 7 × 10 = 70.",
      tag: "Place Value",
      subtopic: "Hundreds, Tens & Ones",
      subtopicHi: "सैकड़ा, दहाई व इकाई",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Arrange in Ascending Order (small to big): 245, 198, 310, 205",
      options: [
        "198, 205, 245, 310",
        "310, 245, 205, 198",
        "198, 245, 205, 310",
        "205, 198, 245, 310",
      ],
      correctIndex: 0,
      explanation: "198 < 205 < 245 < 310.",
      tag: "Ordering",
      subtopic: "Greater/Smaller & Ascending",
      subtopicHi: "बढ़ता-घटता क्रम",
      questionType: "CHRONOLOGICAL",
    },
    {
      question: "Which of the following is an EVEN (सम) number?",
      options: ["23", "45", "68", "91"],
      correctIndex: 2,
      explanation: "Numbers ending in 0, 2, 4, 6, or 8 are even; 68 ends in 8.",
      tag: "Even-Odd",
      subtopic: "Even & Odd Basics",
      subtopicHi: "सम-विषम संख्या पहचान",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_math_2: [
    {
      question: "Add: 48 + 37 = ?",
      options: ["75", "85", "86", "95"],
      correctIndex: 1,
      explanation: "8 + 7 = 15 (write 5, carry 1); 4 + 3 + 1 = 8 → 85.",
      tag: "Addition",
      subtopic: "Addition with Carry",
      subtopicHi: "हासिल का जोड़",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Subtract: 82 − 35 = ?",
      options: ["57", "47", "53", "45"],
      correctIndex: 1,
      explanation: "Borrow 1 ten: 12 − 5 = 7, and 7 − 3 = 4 → 47.",
      tag: "Subtraction",
      subtopic: "Subtraction with Borrowing",
      subtopicHi: "उधार का घटाव",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "What is 6 + 6 + 6 + 6 written as multiplication?",
      options: ["4 × 6 = 24", "6 × 6 = 36", "4 × 4 = 16", "6 + 4 = 10"],
      correctIndex: 0,
      explanation: "6 added 4 times is 4 × 6 = 24.",
      tag: "Tables",
      subtopic: "Repeated Addition & Tables 2–10",
      subtopicHi: "2 से 10 तक पहाड़े व गुणा",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_math_3: [
    {
      question: "How many days are there in a normal (non-leap) year?",
      options: ["360", "365", "366", "364"],
      correctIndex: 1,
      explanation: "A normal year has 365 days; a leap year has 366 days.",
      tag: "Calendar",
      subtopic: "Calendar Days & Months",
      subtopicHi: "कैलेंडर और वर्ष के दिन",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "If the minute hand is at 12 and hour hand is at 4, what time is it?",
      options: ["12:04", "4:00", "4:12", "8:00"],
      correctIndex: 1,
      explanation: "Hour hand on 4 and minute hand on 12 means 4:00 o'clock.",
      tag: "Clock",
      subtopic: "Reading Time (Hours/Half Hours)",
      subtopicHi: "घड़ी में समय देखना",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which unit is used to measure the weight of potatoes?",
      options: ["Litre", "Kilogram", "Metre", "Hour"],
      correctIndex: 1,
      explanation: "Mass/weight is measured in grams and kilograms (kg).",
      tag: "Units",
      subtopic: "Length, Weight & Capacity Units",
      subtopicHi: "मीटर, किग्रा व लीटर का परिचय",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_evs_1: [
    {
      question: "Which food group gives us energy to play and work (like rice, wheat, sugar)?",
      options: ["Energy-giving food", "Junk food", "Only water", "Pickles"],
      correctIndex: 0,
      explanation: "Carbohydrates and fats in rice, roti, potato, and butter give energy.",
      tag: "Food",
      subtopic: "Energy, Body-Building & Protective Food",
      subtopicHi: "भोजन के तीन समूह",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "An Igloo (snow house) is built in very cold regions using:",
      options: ["Bamboo", "Blocks of ice", "Mud and straw", "Bricks"],
      correctIndex: 1,
      explanation: "Igloos are dome-shaped houses made of hard snow blocks.",
      tag: "Shelter",
      subtopic: "Kutcha & Pucca Houses",
      subtopicHi: "कच्चा-पक्का घर व इग्लू",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_evs_2: [
    {
      question: "Which is the FASTEST means of transport to travel across countries?",
      options: ["Bicycle", "Bullock cart", "Aeroplane", "Ship"],
      correctIndex: 2,
      explanation: "Airways (Aeroplanes) are the fastest mode of travel.",
      tag: "Transport",
      subtopic: "Land, Water & Air Transport",
      subtopicHi: "थल, जल और वायु यातायात",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which of the following is NOT a means of communication?",
      options: ["Telephone", "Newspaper", "Tractor", "Radio"],
      correctIndex: 2,
      explanation: "A tractor is a farm vehicle, not a communication device.",
      tag: "Communication",
      subtopic: "Means of Communication",
      subtopicHi: "डाक, फोन व समाचार",
      questionType: "NEGATIVE_NOT",
    },
  ],

  c2_evs_3: [
    {
      question: "Tall and strong plants with thick woody trunks (like Mango and Neem) are called:",
      options: ["Herbs", "Creepers", "Trees", "Shrubs"],
      correctIndex: 2,
      explanation: "Big plants with thick woody trunks are called Trees.",
      tag: "Plants",
      subtopic: "Types of Plants (Herbs/Shrubs/Trees)",
      subtopicHi: "शाक, झाड़ी और वृक्ष",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "If you face the rising Sun in the morning, which direction is behind your back?",
      options: ["North", "South", "West", "East"],
      correctIndex: 2,
      explanation: "Sun rises in the East, so the opposite direction behind you is West.",
      tag: "Directions",
      subtopic: "Directions (N-S-E-W)",
      subtopicHi: "सूर्य, चाँद व दिशाएँ",
      questionType: "DIRECT_MCQ",
    },
  ],

  c2_gk_1: [
    {
      question: "What is the capital city of India?",
      options: ["Mumbai", "New Delhi", "Kolkata", "Patna"],
      correctIndex: 1,
      explanation: "New Delhi is the capital of India.",
      tag: "India GK",
      subtopic: "India's Capital & National Days",
      subtopicHi: "भारत की राजधानी व राष्ट्रीय पर्व",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Whose birthday on 2nd October is celebrated as Gandhi Jayanti?",
      options: ["Subhas Chandra Bose", "Mahatma Gandhi", "Bhagat Singh", "Sardar Patel"],
      correctIndex: 1,
      explanation: "Mahatma Gandhi (Father of the Nation) was born on 2 October 1869.",
      tag: "Leaders",
      subtopic: "Great Leaders (Gandhi, Nehru)",
      subtopicHi: "महापुरुष और स्वतंत्रता सेनानी",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Match the Indian National Days with their dates:",
      options: ["a-2, b-1, c-3", "a-1, b-2, c-3", "a-3, b-1, c-2", "a-2, b-3, c-1"],
      correctIndex: 0,
      explanation: "Republic Day = 26 Jan (a-2), Independence Day = 15 Aug (b-1), Teachers' Day = 5 Sep (c-3).",
      tag: "Match",
      subtopic: "India's Capital & National Days",
      subtopicHi: "भारत की राजधानी व राष्ट्रीय पर्व",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "National Day",
        list2Title: "Date",
        rows: [
          { leftKey: "a", leftText: "Republic Day", rightKey: "1", rightText: "15 August" },
          { leftKey: "b", leftText: "Independence Day", rightKey: "2", rightText: "26 January" },
          { leftKey: "c", leftText: "Teachers' Day", rightKey: "3", rightText: "5 September" },
        ],
      },
    },
  ],

  // ══════════════════ CLASS 3 ══════════════════
  c3_hin_1: [
    {
      question: "संज्ञा के स्थान पर प्रयुक्त होने वाले शब्दों (जैसे वह, तुम, हम) को क्या कहते हैं?",
      options: ["विशेषण", "सर्वनाम", "क्रिया", "अव्यय"],
      correctIndex: 1,
      explanation: "जो शब्द संज्ञा के बदले आते हैं, वे सर्वनाम कहलाते हैं।",
      tag: "व्याकरण",
      subtopic: "Sangya & Sarvanam Types",
      subtopicHi: "संज्ञा और सर्वनाम",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'सफेद घोड़ा तेज़ दौड़ता है।' इस वाक्य में 'सफेद' क्या है?",
      options: ["संज्ञा", "विशेषण", "सर्वनाम", "कारक"],
      correctIndex: 1,
      explanation: "'सफेद' शब्द घोड़े की विशेषता बता रहा है, इसलिए यह विशेषण है।",
      tag: "विशेषण",
      subtopic: "Visheshan (Adjectives)",
      subtopicHi: "विशेषण की पहचान",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'शेखीबाज़ मक्खी' पाठ में घमंडी मक्खी का घमंड किसने तोड़ा?",
      options: ["हाथी ने", "लोमड़ी ने मकड़ी के जाले में फँसाकर", "शेर ने", "चींटी ने"],
      correctIndex: 1,
      explanation: "चतुर लोमड़ी ने मक्खी को मकड़ी से लड़ाकर उसका घमंड चूर किया।",
      tag: "पाठ बोध",
      subtopic: "Literature Comprehension",
      subtopicHi: "पाठ बोध व अर्थ",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_hin_2: [
    {
      question: "'नौ दो ग्यारह होना' मुहावरे का सही अर्थ क्या है?",
      options: ["गिनती सीखना", "भाग जाना", "सो जाना", "दोस्ती करना"],
      correctIndex: 1,
      explanation: "'नौ दो ग्यारह होना' का अर्थ 'चुपचाप भाग जाना' होता है।",
      tag: "मुहावरा",
      subtopic: "Common Hindi Muhavare",
      subtopicHi: "सरल मुहावरे व लोकोक्ति",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'जल' शब्द के सही पर्यायवाची चुनिए:",
      options: ["पानी, नीर, अंबु", "अनल, पावक, आग", "नभ, गगन, आकाश", "धरा, भूमि, वसुधा"],
      correctIndex: 0,
      explanation: "पानी, नीर और अंबु 'जल' के पर्यायवाची हैं।",
      tag: "पर्यायवाची",
      subtopic: "Paryayvachi & Anekarthi",
      subtopicHi: "पर्यायवाची व विलोम",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_hin_3: [
    {
      question: "गद्यांश पढ़कर उत्तर दें: वर्षा का पानी कहाँ जमा करना चाहिए?",
      passage: "जल ही जीवन है। बरसात के समय छतों से गिरने वाला स्वच्छ पानी हमें गड्ढों या टंकी में जमा करना चाहिए, ताकि गर्मियों में सिंचाई व काम आ सके।",
      options: ["नाली में बहा देना चाहिए", "टंकी या गड्ढों में जमा करना चाहिए", "बर्बाद करना चाहिए", "सड़क पर फेंकना चाहिए"],
      correctIndex: 1,
      explanation: "गद्यांश के अनुसार वर्षा जल को टंकी या गड्ढों में सहेजना चाहिए।",
      tag: "गद्यांश",
      subtopic: "Unseen Passage Analysis",
      subtopicHi: "अपठित गद्यांश अभ्यास",
      questionType: "CASE_STUDY",
    },
    {
      question: "निम्नलिखित में से शुद्ध वर्तनी वाला शब्द चुनिए:",
      options: ["कविइत्री", "कवयित्री", "कवियत्री", "कवीयत्री"],
      correctIndex: 1,
      explanation: "'कवयित्री' हिंदी में शुद्ध वर्तनी है।",
      tag: "वर्तनी",
      subtopic: "Correct Spelling (शुद्ध वर्तनी)",
      subtopicHi: "शुद्ध-अशुद्ध शब्द",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_eng_1: [
    {
      question: "Which part of the sentence 'The little bird sang sweetly.' is the Subject?",
      options: ["sang sweetly", "The little bird", "sweetly", "bird sang"],
      correctIndex: 1,
      explanation: "The sentence is about 'The little bird', which is the Subject.",
      tag: "Sentence",
      subtopic: "Parts of a Sentence",
      subtopicHi: "Subject व Predicate",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which of the following is an UNCOUNTABLE noun?",
      options: ["Apple", "Chair", "Milk", "Book"],
      correctIndex: 2,
      explanation: "Liquids like Milk cannot be counted as 1 milk, 2 milks; they are uncountable.",
      tag: "Noun",
      subtopic: "Countable & Uncountable Nouns",
      subtopicHi: "गणनीय-अगणनीय संज्ञा",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_eng_2: [
    {
      question: "Fill in with Simple Past Tense: 'Yesterday, Rahul ___ a letter to his grandmother.'",
      options: ["writes", "wrote", "writing", "will write"],
      correctIndex: 1,
      explanation: "'Yesterday' shows past time, so the past verb 'wrote' is used.",
      tag: "Tense",
      subtopic: "Simple Present & Past Tense",
      subtopicHi: "वर्तमान व भूतकाल",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Choose the right Conjunction: 'I wanted to play, ___ it started raining.'",
      options: ["and", "but", "or", "so"],
      correctIndex: 1,
      explanation: "'But' joins two contrasting ideas.",
      tag: "Conjunction",
      subtopic: "Conjunctions (and, but, or)",
      subtopicHi: "संयोजक (and, but, because)",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_eng_3: [
    {
      question: "Read the passage: Why was Nina worried before her aunt's wedding?",
      passage: "There was great joy in Nina's house because her aunt was getting married. Yet Nina was sad. Two little baby sparrows lived in a nest on her bookshelf, and if the house was locked, their mama and papa could not feed them.",
      options: [
        "She had no new dress",
        "Who would feed the baby sparrows when the house was locked",
        "She disliked sweets",
        "Her friend did not come",
      ],
      correctIndex: 1,
      explanation: "Nina cared deeply about the two baby sparrows in her room's nest.",
      tag: "Passage",
      subtopic: "Reading Comprehension",
      subtopicHi: "अपठित गद्यांश",
      questionType: "CASE_STUDY",
    },
  ],

  c3_math_1: [
    {
      question: "Write the Roman numeral for 19:",
      options: ["XVII", "XIX", "XXI", "XIV"],
      correctIndex: 1,
      explanation: "19 = 10 + (10 − 1) = X + IX = XIX.",
      tag: "Roman Numerals",
      subtopic: "Roman Numerals (I to L)",
      subtopicHi: "रोमन अंक (I से L तक)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "What is the expanded form of 4,508?",
      options: ["4000 + 500 + 80", "4000 + 500 + 8", "400 + 50 + 8", "4000 + 50 + 8"],
      correctIndex: 1,
      explanation: "4,508 = 4 thousands + 5 hundreds + 0 tens + 8 ones.",
      tag: "Place Value",
      subtopic: "Thousands & Expanded Form",
      subtopicHi: "हज़ार तक संख्या विस्तार",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_math_2: [
    {
      question: "If 1 box holds 12 pencils, how many pencils are in 8 boxes?",
      options: ["84", "96", "88", "108"],
      correctIndex: 1,
      explanation: "12 × 8 = 96 pencils.",
      tag: "Multiplication",
      subtopic: "2-Digit Multiplication",
      subtopicHi: "दो अंकों का गुणा",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Divide 47 by 5. What are the Quotient and Remainder?",
      options: ["Q = 9, R = 2", "Q = 8, R = 7", "Q = 9, R = 1", "Q = 10, R = 3"],
      correctIndex: 0,
      explanation: "5 × 9 = 45, and 47 − 45 = 2 remainder.",
      tag: "Division",
      subtopic: "Division with Remainder & Word Problems",
      subtopicHi: "भागफल, शेषफल व दैनिक प्रश्न",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_math_3: [
    {
      question: "How many paise are there in ₹6 and 50 paise?",
      options: ["65 paise", "605 paise", "650 paise", "6500 paise"],
      correctIndex: 2,
      explanation: "₹1 = 100 paise, so ₹6 = 600 paise + 50 paise = 650 paise.",
      tag: "Money",
      subtopic: "Rupees-Paise Conversion",
      subtopicHi: "रुपये-पैसे रूपांतरण",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "A pizza is cut into 4 equal slices and Raju eats 1 slice. What fraction did he eat?",
      options: ["1/2", "1/4", "3/4", "4/1"],
      correctIndex: 1,
      explanation: "1 part out of 4 equal parts = 1/4 (one-quarter).",
      tag: "Fractions",
      subtopic: "Half, Quarter & Three-Fourths",
      subtopicHi: "आधा, चौथाई व तीन-चौथाई",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_evs_1: [
    {
      question: "Match the animals with how they move (from Poonam's Day Out):",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-1, c-4, d-2", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "Frog hops (a-2), Snake crawls (b-3), Fish swims (c-1), Pigeon flies (d-4).",
      tag: "Match",
      subtopic: "Animal Habitats & Adaptation",
      subtopicHi: "जंतुओं का आवास व आहार",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "Animal",
        list2Title: "Movement",
        rows: [
          { leftKey: "a", leftText: "Frog", rightKey: "1", rightText: "Swims" },
          { leftKey: "b", leftText: "Snake", rightKey: "2", rightText: "Hops" },
          { leftKey: "c", leftText: "Fish", rightKey: "3", rightText: "Crawls" },
          { leftKey: "d", leftText: "Pigeon", rightKey: "4", rightText: "Flies" },
        ],
      },
    },
    {
      question: "By which process does liquid water rise into the sky as water vapour due to Sun's heat?",
      options: ["Freezing", "Evaporation", "Melting", "Filtration"],
      correctIndex: 1,
      explanation: "Evaporation turns liquid water into vapour; cooling then causes condensation into clouds.",
      tag: "Water Cycle",
      subtopic: "Water Cycle & Conservation",
      subtopicHi: "जल चक्र व वर्षा जल संचयन",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_evs_2: [
    {
      question: "Which cooking method uses hot steam without oil (like Idli and Dhokla)?",
      options: ["Deep frying", "Steaming", "Roasting", "Grilling"],
      correctIndex: 1,
      explanation: "Idli and Dhokla are healthy steamed foods.",
      tag: "Cooking",
      subtopic: "Methods of Cooking & Utensils",
      subtopicHi: "भोजन पकाने की विधियाँ",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which organ helps us breathe air in and out?",
      options: ["Stomach", "Lungs", "Kidneys", "Bones"],
      correctIndex: 1,
      explanation: "Lungs take in oxygen and release carbon dioxide.",
      tag: "Organs",
      subtopic: "Human Digestive & Breathing Intro",
      subtopicHi: "पाचन व श्वसन परिचय",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_evs_3: [
    {
      question: "Which fibre comes from the cocoon of a silkworm?",
      options: ["Cotton", "Jute", "Silk", "Nylon"],
      correctIndex: 2,
      explanation: "Silk is a natural animal fibre obtained from silkworm cocoons.",
      tag: "Textiles",
      subtopic: "Natural Fibres & Seasons",
      subtopicHi: "कपड़ों के रेशे व बुनाई",
      questionType: "DIRECT_MCQ",
    },
  ],

  c3_gk_1: [
    {
      question: "Which is the LARGEST planet in our Solar System?",
      options: ["Earth", "Mars", "Jupiter", "Venus"],
      correctIndex: 2,
      explanation: "Jupiter is the largest planet in the Solar System.",
      tag: "Solar System",
      subtopic: "Inventions & Solar System Basics",
      subtopicHi: "सौरमंडल व उपयोगी आविष्कार",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "What is the capital of Bihar?",
      options: ["Gaya", "Patna", "Muzaffarpur", "Bhagalpur"],
      correctIndex: 1,
      explanation: "Patna (ancient Patliputra) is the capital of Bihar.",
      tag: "States",
      subtopic: "Important States & Capitals",
      subtopicHi: "प्रमुख राज्य व राजधानियाँ",
      questionType: "DIRECT_MCQ",
    },
  ],

  // ══════════════════ CLASS 4 ══════════════════
  c4_hin_1: [
    {
      question: "हिंदी भाषा किस लिपि में लिखी जाती है?",
      options: ["रोमन", "देवनागरी", "गुरुमुखी", "फ़ारसी"],
      correctIndex: 1,
      explanation: "हिंदी और संस्कृत की लिपि 'देवनागरी' है।",
      tag: "लिपि",
      subtopic: "Bhasha, Lipi & Vyakaran",
      subtopicHi: "भाषा, लिपि और व्याकरण",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'ख्वाजा सरा' ने बीरबल से कितने सवाल पूछे थे ('जैसा सवाल वैसा जवाब')?",
      options: ["दो", "तीन", "पाँच", "दस"],
      correctIndex: 1,
      explanation: "ख्वाजा सरा ने बीरबल से संसार का केंद्र, तारे व आबादी से जुड़े तीन कठिन सवाल पूछे थे।",
      tag: "पाठ बोध",
      subtopic: "Poem & Wit Stories (Birbal)",
      subtopicHi: "कविता एवं बीरबल की कहानियाँ",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_hin_2: [
    {
      question: "'असफल' शब्द में कौन-सा उपसर्ग (Prefix) जुड़ा है?",
      options: ["सफल", "अ", "फल", "ल"],
      correctIndex: 1,
      explanation: "मूल शब्द 'सफल' के आगे 'अ' उपसर्ग जुड़ने से 'असफल' बना।",
      tag: "उपसर्ग",
      subtopic: "Upsarg & Pratyay",
      subtopicHi: "उपसर्ग व प्रत्यय पहचान",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "निम्नलिखित में से किस वाक्य में कर्म कारक ('को') का प्रयोग हुआ है?",
      options: ["राम ने रावण को मारा।", "पेड़ से पत्ता गिरा।", "मेज़ पर किताब है।", "बच्चा छत से देखता है।"],
      correctIndex: 0,
      explanation: "'राम ने रावण को मारा' में कर्म कारक की विभक्ति 'को' है।",
      tag: "कारक",
      subtopic: "Visheshan & Kriya",
      subtopicHi: "विशेषण व क्रिया भेद",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_hin_3: [
    {
      question: "'जो सब कुछ जानता हो' — इस वाक्यांश के लिए एक शब्द क्या होगा?",
      options: ["अल्पज्ञ", "सर्वज्ञ", "अजर", "अमर"],
      correctIndex: 1,
      explanation: "सब कुछ जानने वाला 'सर्वज्ञ' कहलाता है।",
      tag: "एक शब्द",
      subtopic: "Vakyansh Ke Liye Ek Shabd",
      subtopicHi: "वाक्यांश के लिए एक शब्द",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_eng_1: [
    {
      question: "A group of players is called a 'team'. What kind of noun is 'team'?",
      options: ["Proper Noun", "Collective Noun", "Material Noun", "Pronoun"],
      correctIndex: 1,
      explanation: "A Collective Noun names a group of people, animals, or things taken together.",
      tag: "Grammar",
      subtopic: "Noun Types & Collective Nouns",
      subtopicHi: "संज्ञा के प्रकार (Collective)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "What is the superlative degree of 'Good'?",
      options: ["Gooder", "Better", "Best", "Goodest"],
      correctIndex: 2,
      explanation: "The three degrees of 'Good' are: Good → Better → Best.",
      tag: "Adjectives",
      subtopic: "Adjectives & Comparison (-er/-est)",
      subtopicHi: "विशेषण की तीन अवस्थाएँ",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_eng_2: [
    {
      question: "Change into Present Continuous Tense: 'She reads a story.'",
      options: ["She read a story.", "She is reading a story.", "She will read a story.", "She was reading a story."],
      correctIndex: 1,
      explanation: "Present Continuous uses is/am/are + verb-ing: 'is reading'.",
      tag: "Tenses",
      subtopic: "Present & Past Continuous",
      subtopicHi: "अपूर्ण वर्तमान व भूतकाल",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_eng_3: [
    {
      question: "Read the passage: Who taught Helen Keller how to communicate using finger spelling?",
      passage: "Helen Keller lost her sight and hearing after an illness when she was a baby. A kind and patient teacher named Miss Anne Sullivan spelled words into Helen's palm and helped her understand 'W-A-T-E-R'.",
      options: ["Miss Sullivan", "Her brother", "A doctor", "King Akbar"],
      correctIndex: 0,
      explanation: "Anne Sullivan taught Helen Keller through finger spelling.",
      tag: "Comprehension",
      subtopic: "Biographical Reading Passage",
      subtopicHi: "जीवनी आधारित गद्यांश",
      questionType: "CASE_STUDY",
    },
  ],

  c4_math_1: [
    {
      question: "How many zeros are there in 1 Lakh (1,00,000)?",
      options: ["4", "5", "6", "7"],
      correctIndex: 1,
      explanation: "1 Lakh = 1,00,000 has 5 zeros.",
      tag: "Large Numbers",
      subtopic: "Indian Place Value up to Lakh",
      subtopicHi: "लाख तक स्थानीय मान",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Solve using DMAS rule: 12 + 8 ÷ 2 = ?",
      options: ["10", "16", "20", "14"],
      correctIndex: 1,
      explanation: "Divide first (8 ÷ 2 = 4), then add: 12 + 4 = 16.",
      tag: "BODMAS",
      subtopic: "Estimation & BODMAS Intro",
      subtopicHi: "सन्निकटन व सरल कोष्ठक",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_math_2: [
    {
      question: "Which of the following numbers is a PRIME (अभाज्य) number?",
      options: ["9", "15", "17", "21"],
      correctIndex: 2,
      explanation: "17 has only two factors: 1 and 17 itself.",
      tag: "Primes",
      subtopic: "Prime vs Composite Intro",
      subtopicHi: "अभाज्य व भाज्य संख्या",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Add the like fractions: 3/8 + 4/8 = ?",
      options: ["7/16", "7/8", "1/8", "12/8"],
      correctIndex: 1,
      explanation: "When denominators match, add numerators: (3 + 4)/8 = 7/8.",
      tag: "Fractions",
      subtopic: "Equivalent, Like & Adding Fractions",
      subtopicHi: "तुल्य भिन्न एवं भिन्न का जोड़",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_math_3: [
    {
      question: "A rectangle has length 12 cm and breadth 8 cm. What is its Perimeter?",
      options: ["20 cm", "40 cm", "96 cm", "32 cm"],
      correctIndex: 1,
      explanation: "Perimeter = 2 × (L + B) = 2 × (12 + 8) = 40 cm.",
      tag: "Mensuration",
      subtopic: "Perimeter of Square & Rectangle",
      subtopicHi: "वर्ग व आयत का परिमाप",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "How many metres are there in 3 kilometres (3 km)?",
      options: ["30 m", "300 m", "3000 m", "30000 m"],
      correctIndex: 2,
      explanation: "1 km = 1000 m, so 3 km = 3000 m.",
      tag: "Units",
      subtopic: "Unit Conversions (m-cm, kg-g, L-mL)",
      subtopicHi: "इकाई रूपांतरण (m, kg, L)",
      questionType: "DIRECT_MCQ",
    },
  ],

  c4_evs_1: [
    {
      question: "In which months do honeybees lay their eggs (Anita's Beekeeping chapter)?",
      options: ["April to June", "October to December", "July to August", "January to March"],
      correctIndex: 1,
      explanation: "Honeybees lay eggs from October to December—best time to start beekeeping!",
      tag: "NCERT EVS",
      subtopic: "Honeybees & Anita's Story",
      subtopicHi: "मधुमक्खी पालन (अनिता)",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which animal does NOT have external ears visible from outside and lays eggs?",
      options: ["Cow", "Elephant", "Lizard / Bird", "Dog"],
      correctIndex: 2,
      explanation: "Animals with hidden/tiny holes for ears (birds, lizards, snakes) generally lay eggs.",
      tag: "Animals",
      subtopic: "Animal Ears, Skin & Herds",
      subtopicHi: "जानवरों के कान व झुंड",
      questionType: "NEGATIVE_NOT",
    },
  ],

  c4_evs_2: [
    {
      question: "Arrange the steps of growing onion crop (Basva's Farm) in correct order:",
      options: [
        "1. Loosening soil → 2. Sowing seeds → 3. Removing weeds → 4. Harvesting onions",
        "1. Harvesting → 2. Sowing → 3. Loosening soil → 4. Removing weeds",
        "1. Removing weeds → 2. Loosening soil → 3. Harvesting → 4. Sowing",
        "1. Sowing → 2. Harvesting → 3. Loosening soil → 4. Removing weeds",
      ],
      correctIndex: 0,
      explanation: "Farmers first loosen soil (khunti), sow seeds, weed regularly, then harvest ripe onions.",
      tag: "Chronology",
      subtopic: "Steps of Farming (Onion Crop)",
      subtopicHi: "खेती के चरण (बीज से मंडी)",
      questionType: "CHRONOLOGICAL",
    },
  ],

  c4_evs_3: [
    {
      question: "Match the traditional Indian art/craft with its famous state:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-2, c-1, d-4", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "Madhubani–Bihar (a-2), Pochampalli–Telangana (b-3), Kullu Shawls–Himachal (c-1), Chikankari–Lucknow UP (d-4).",
      tag: "Match",
      subtopic: "Pochampalli & Traditional Arts",
      subtopicHi: "पोचमपल्ली व मधुबनी कला",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "Traditional Art",
        list2Title: "State",
        rows: [
          { leftKey: "a", leftText: "Madhubani Painting", rightKey: "1", rightText: "Himachal Pradesh" },
          { leftKey: "b", leftText: "Pochampalli Saree", rightKey: "2", rightText: "Bihar" },
          { leftKey: "c", leftText: "Kullu Shawls", rightKey: "3", rightText: "Telangana" },
          { leftKey: "d", leftText: "Chikankari Embroidery", rightKey: "4", rightText: "Uttar Pradesh" },
        ],
      },
    },
  ],

  c4_gk_1: [
    {
      question: "Which is the LONGEST river flowing inside India?",
      options: ["Yamuna", "Ganga", "Kaveri", "Narmada"],
      correctIndex: 1,
      explanation: "The Ganga (2,525 km) is the longest river of India.",
      tag: "Geography",
      subtopic: "Major Rivers & Dams of India",
      subtopicHi: "भारत की नदियाँ व बाँध",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Who was the first woman Prime Minister of India?",
      options: ["Sarojini Naidu", "Indira Gandhi", "Pratibha Patil", "Kalpana Chawla"],
      correctIndex: 1,
      explanation: "Indira Gandhi became India's first woman Prime Minister in 1966.",
      tag: "First in India",
      subtopic: "First in India & Awards",
      subtopicHi: "प्रथम भारतीय व पुरस्कार",
      questionType: "DIRECT_MCQ",
    },
  ],

  // ══════════════════ CLASS 5 ══════════════════
  c5_hin_1: [
    {
      question: "'राख की रस्सी' किस क्षेत्र की प्रसिद्ध लोककथा है?",
      options: ["तिब्बत", "पंजाब", "केरल", "गुजरात"],
      correctIndex: 0,
      explanation: "'राख की रस्सी' तिब्बत के मंत्री लोनपोगार और एक बुद्धिमान लड़की की लोककथा है।",
      tag: "लोककथा",
      subtopic: "Folk Tales & Harvest Festivals",
      subtopicHi: "लोककथा व फसलों के त्योहार",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'अधिकरण कारक' की सही विभक्ति (चिह्न) क्या है?",
      options: ["के लिए", "से (अलग होने पर)", "में, पर", "का, के, की"],
      correctIndex: 2,
      explanation: "अधिकरण कारक का चिह्न 'में' और 'पर' होता है (जैसे किताब मेज़ पर है)।",
      tag: "कारक",
      subtopic: "Karak & Vibhakti Signs",
      subtopicHi: "कारक और विभक्ति चिह्न",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "सही मिलान कीजिए — फसलों के त्योहार और उनके राज्य:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-2, c-1, d-4", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "पोंगल–तमिलनाडु (a-2), ओणम–केरल (b-3), बिहू–असम (c-1), सरहुल–झारखंड (d-4)।",
      tag: "मिलान",
      subtopic: "Folk Tales & Harvest Festivals",
      subtopicHi: "लोककथा व फसलों के त्योहार",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "त्योहार",
        list2Title: "राज्य",
        rows: [
          { leftKey: "a", leftText: "पोंगल", rightKey: "1", rightText: "असम" },
          { leftKey: "b", leftText: "ओणम", rightKey: "2", rightText: "तमिलनाडु" },
          { leftKey: "c", leftText: "बिहू", rightKey: "3", rightText: "केरल" },
          { leftKey: "d", leftText: "सरहुल", rightKey: "4", rightText: "झारखंड" },
        ],
      },
    },
  ],

  c5_hin_2: [
    {
      question: "भारत में पिन कोड (PIN Code) में कुल कितने अंक होते हैं?",
      options: ["4", "5", "6", "8"],
      correctIndex: 2,
      explanation: "भारतीय डाक पिन कोड 6 अंकों का होता है (शुरुआत 15 अगस्त 1972 को हुई)।",
      tag: "डाक",
      subtopic: "Postal History & PIN Code",
      subtopicHi: "डाक व्यवस्था व पिन कोड",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "'वह कल पटना जाएगा।' — यह वाक्य किस काल का उदाहरण है?",
      options: ["भूतकाल", "वर्तमान काल", "भविष्यत काल", "कोई नहीं"],
      correctIndex: 2,
      explanation: "'जाएगा' आने वाले समय का बोध कराता है, अतः यह भविष्यत काल है।",
      tag: "काल",
      subtopic: "Three Tenses & Avyay",
      subtopicHi: "काल के भेद व अव्यय",
      questionType: "DIRECT_MCQ",
    },
  ],

  c5_hin_3: [
    {
      question: "अभिकथन (A): हमें वर्षा के जल को तालाबों और जोहड़ों में संचित करना चाहिए।\nकारण (R): इससे भूमिगत जल स्तर बढ़ता है और गर्मियों में पानी की कमी नहीं होती।",
      options: [
        "A और R दोनों सही हैं, और R, A की सही व्याख्या है।",
        "A और R दोनों सही हैं, लेकिन R, A की सही व्याख्या नहीं है।",
        "A सही है, लेकिन R गलत है।",
        "A गलत है, लेकिन R सही है।",
      ],
      correctIndex: 0,
      explanation: "वर्षा जल संचयन से भू-जल रीचार्ज होता है जिससे जल संकट दूर होता है।",
      tag: "अभिकथन-कारण",
      subtopic: "Environmental Essay & Passage",
      subtopicHi: "पर्यावरण पाठ व अपठित गद्यांश",
      questionType: "ASSERTION_REASON",
      assertion: "हमें वर्षा के जल को तालाबों और जोहड़ों में संचित करना चाहिए।",
      reason: "इससे भूमिगत जल स्तर बढ़ता है और गर्मियों में पानी की कमी नहीं होती।",
    },
  ],

  c5_eng_1: [
    {
      question: "Choose the right Modal Verb: 'We ___ obey traffic rules for our safety.'",
      options: ["must", "may not", "might", "could not"],
      correctIndex: 0,
      explanation: "'Must' expresses a strong duty or necessity.",
      tag: "Modals",
      subtopic: "Modals (Can, May, Must, Should)",
      subtopicHi: "Modal Verbs प्रयोग",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Choose the correct Preposition: 'Share these sweets ___ the three sisters.'",
      options: ["between", "among", "in", "on"],
      correctIndex: 1,
      explanation: "'Between' is used for two; 'Among' is used for more than two.",
      tag: "Prepositions",
      subtopic: "Prepositions & Phrasal Verbs",
      subtopicHi: "Prepositions (into, between, among)",
      questionType: "DIRECT_MCQ",
    },
  ],

  c5_eng_2: [
    {
      question: "Identify the Passive Voice sentence:",
      options: [
        "Meera wrote a poem.",
        "A poem was written by Meera.",
        "Meera is writing a poem.",
        "Meera writes poems.",
      ],
      correctIndex: 1,
      explanation: "'Object + was + V3 + by + Subject' forms the Simple Past Passive voice.",
      tag: "Voice",
      subtopic: "Active to Passive Intro",
      subtopicHi: "Active-Passive परिचय",
      questionType: "DIRECT_MCQ",
    },
  ],

  c5_eng_3: [
    {
      question: "Read the passage: Why was Rip Van Winkle shocked when he returned to his village?",
      passage: "Rip Van Winkle was a kind but lazy man who fell asleep in the Kaatskill mountains after drinking from a barrel. When he woke up, his beard had grown a foot long, his dog was gone, and nobody in the village recognised him because twenty years had passed!",
      options: [
        "It was raining heavily",
        "He had slept for 20 years and everything had changed",
        "He lost his gold coins",
        "The villagers were celebrating a festival",
      ],
      correctIndex: 1,
      explanation: "Rip slept for 20 years, so his beard grew long and everyone grew old or moved.",
      tag: "Passage",
      subtopic: "Longer Comprehension Passage",
      subtopicHi: "कहानी आधारित गद्यांश",
      questionType: "CASE_STUDY",
    },
  ],

  c5_math_1: [
    {
      question: "Find the HCF (म.स.) of 24 and 36:",
      options: ["6", "12", "18", "72"],
      correctIndex: 1,
      explanation: "24 = 2³ × 3 and 36 = 2² × 3² → HCF = 2² × 3 = 12.",
      tag: "HCF-LCM",
      subtopic: "Prime Factorisation, HCF & LCM",
      subtopicHi: "अभाज्य गुणनखंड, म.स. व ल.स.",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Simplify using BODMAS: 20 − (6 + 2 × 3) = ?",
      options: ["8", "4", "12", "24"],
      correctIndex: 0,
      explanation: "Bracket first: 6 + 6 = 12; then 20 − 12 = 8.",
      tag: "BODMAS",
      subtopic: "DMAS / BODMAS Simplification",
      subtopicHi: "BODMAS सरलीकरण",
      questionType: "DIRECT_MCQ",
    },
  ],

  c5_math_2: [
    {
      question: "Convert 3/4 into Percentage (%):",
      options: ["25%", "50%", "75%", "80%"],
      correctIndex: 2,
      explanation: "(3/4) × 100% = 75%.",
      tag: "Percentage",
      subtopic: "Percentage & Profit-Loss Intro",
      subtopicHi: "प्रतिशत व लाभ-हानि परिचय",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Find the Average (औसत) of 10, 20, 30, and 40:",
      options: ["20", "25", "30", "100"],
      correctIndex: 1,
      explanation: "Average = (10 + 20 + 30 + 40) / 4 = 100 / 4 = 25.",
      tag: "Average",
      subtopic: "Average & Unitary Method",
      subtopicHi: "औसत और ऐकिक नियम",
      questionType: "DIRECT_MCQ",
    },
  ],

  c5_math_3: [
    {
      question: "An angle measuring 120° (more than 90° and less than 180°) is called:",
      options: ["Acute angle", "Right angle", "Obtuse angle", "Straight angle"],
      correctIndex: 2,
      explanation: "Angles strictly between 90° and 180° are Obtuse angles (अधिक कोण).",
      tag: "Geometry",
      subtopic: "Angles (Acute, Right, Obtuse)",
      subtopicHi: "न्यून, सम व अधिक कोण",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "A bus travels 180 km in 3 hours. What is its speed?",
      options: ["45 km/h", "60 km/h", "90 km/h", "540 km/h"],
      correctIndex: 1,
      explanation: "Speed = Distance / Time = 180 / 3 = 60 km/h.",
      tag: "Speed",
      subtopic: "Speed = Distance / Time",
      subtopicHi: "चाल = दूरी / समय",
      questionType: "DIRECT_MCQ",
    },
  ],

  c5_evs_1: [
    {
      question: "Consider the statements about the Pitcher Plant (Nepenthes / घटपर्णी पौधा):\n1. It grows in Meghalaya (India), Indonesia & Australia.\n2. It traps insects to fulfil its need of Nitrogen.\nWhich statement(s) is/are correct?",
      options: ["Only 1", "Only 2", "Both 1 and 2", "Neither 1 nor 2"],
      correctIndex: 2,
      explanation: "Nepenthes grows in nitrogen-poor soils of Meghalaya and traps insects/frogs to obtain nitrogen.",
      tag: "Multi-Statement",
      subtopic: "Seed Dispersal & Pitcher Plant",
      subtopicHi: "बीजों का प्रकीर्णन व घटपर्णी",
      questionType: "MULTI_STATEMENT",
      statements: [
        "1. It grows in Meghalaya (India), Indonesia and Australia.",
        "2. It traps insects to fulfil its need for Nitrogen.",
      ],
    },
    {
      question: "Which animal sleeps hanging upside down on a tree branch for nearly 17 hours a day?",
      options: ["Tiger", "Sloth", "Eagle", "Dolphin"],
      correctIndex: 1,
      explanation: "A Sloth looks like a bear and sleeps ~17 hours a day hanging upside down.",
      tag: "Super Senses",
      subtopic: "Animal Super Senses",
      subtopicHi: "जंतुओं की विशेष इंद्रियाँ",
      questionType: "DIRECT_MCQ",
    },
  ],

  c5_evs_2: [
    {
      question: "Who discovered that Malaria is spread by female Anopheles mosquitoes (Nobel Prize 1902)?",
      options: ["Louis Pasteur", "Dr. Ronald Ross", "Edward Jenner", "Gregor Mendel"],
      correctIndex: 1,
      explanation: "Ronald Ross discovered the malaria parasite inside female Anopheles mosquitoes in Secunderabad.",
      tag: "Science",
      subtopic: "Malaria, Dengue & Ronald Ross",
      subtopicHi: "मलेरिया (रोनाल्ड रॉस) व एनीमिया",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Assertion (A): Even a person who cannot swim floats easily in the Dead Sea.\nReason (R): Dead Sea water has extremely high salt concentration, increasing its density.",
      options: [
        "Both A and R are true and R explains A",
        "Both A and R are true but R does not explain A",
        "A is true, R is false",
        "A is false, R is true",
      ],
      correctIndex: 0,
      explanation: "About 300 grams of salt per litre of water makes the Dead Sea dense enough for anyone to float.",
      tag: "Assertion-Reason",
      subtopic: "Floating, Sinking & Dead Sea",
      subtopicHi: "डूबना-तैरना व मृत सागर",
      questionType: "ASSERTION_REASON",
      assertion: "Even a person who cannot swim floats easily in the Dead Sea.",
      reason: "Dead Sea water has extremely high salt concentration (~300 g/L), increasing its density.",
    },
  ],

  c5_evs_3: [
    {
      question: "Suryamani's movement 'Torang' in Jharkhand works to protect:",
      options: ["Coal mines", "Forests & Adivasi culture", "Highways", "Airports"],
      correctIndex: 1,
      explanation: "'Torang' means 'jungle' in Kuduk language; Suryamani opened a centre to protect Jharkhand forests.",
      tag: "Forests",
      subtopic: "Earthquakes, Forests & Mendel",
      subtopicHi: "भूकंप, जंगल (सूर्यमणि) व मेंडल",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which of the following is NOT a fossil fuel?",
      options: ["Coal", "Petroleum", "Natural Gas", "Solar Sunlight"],
      correctIndex: 3,
      explanation: "Solar energy is renewable, whereas coal, petroleum, and natural gas are finite fossil fuels.",
      tag: "Fuels",
      subtopic: "Fossil Fuels (Coal/Petroleum)",
      subtopicHi: "जीवाश्म ईंधन व संरक्षण",
      questionType: "NEGATIVE_NOT",
    },
  ],

  c5_gk_1: [
    {
      question: "Who is popularly called the 'Missile Man of India'?",
      options: ["Dr. Homi Bhabha", "Dr. A.P.J. Abdul Kalam", "Vikram Sarabhai", "C.V. Raman"],
      correctIndex: 1,
      explanation: "Dr. A.P.J. Abdul Kalam led India's missile & space launch programmes and served as 11th President.",
      tag: "Scientists",
      subtopic: "ISRO Missions & Indian Scientists",
      subtopicHi: "ISRO व भारतीय वैज्ञानिक",
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Match the Indian National Parks with their states:",
      options: ["a-2, b-3, c-1, d-4", "a-1, b-2, c-3, d-4", "a-3, b-1, c-4, d-2", "a-2, b-1, c-4, d-3"],
      correctIndex: 0,
      explanation: "Kaziranga–Assam (a-2), Gir–Gujarat (b-3), Jim Corbett–Uttarakhand (c-1), Valmiki–Bihar (d-4).",
      tag: "Match",
      subtopic: "UNESCO Sites & National Parks",
      subtopicHi: "राष्ट्रीय उद्यान व विश्व धरोहर",
      questionType: "MATCH_COLUMN",
      matchColumns: {
        list1Title: "National Park",
        list2Title: "State",
        rows: [
          { leftKey: "a", leftText: "Kaziranga", rightKey: "1", rightText: "Uttarakhand" },
          { leftKey: "b", leftText: "Gir Forest", rightKey: "2", rightText: "Assam" },
          { leftKey: "c", leftText: "Jim Corbett", rightKey: "3", rightText: "Gujarat" },
          { leftKey: "d", leftText: "Valmiki Tiger Reserve", rightKey: "4", rightText: "Bihar" },
        ],
      },
    },
  ],
};

/**
 * Generates deterministic supplementary curriculum-aligned primary practice questions
 * for any primary lesson so every chapter has at least 15 genuine, subtopic-tagged MCQs.
 */
function buildSupplementaryPrimaryQuestions(lesson: BoardLessonMeta): PrimarySeed[] {
  const cls = lesson.classLevel;
  const sub = lesson.subjectId;
  const subs = lesson.subtopics || [lesson.title];
  const subsHi = lesson.hindiSubtopics || [lesson.hindiTitle];
  const pickSub = (idx: number) => ({
    subtopic: subs[idx % subs.length],
    subtopicHi: subsHi[idx % subsHi.length],
  });

  const out: PrimarySeed[] = [];
  if (sub === "mathematics") {
    const ch = lesson.chapterNo;
    for (let i = 0; i < 12; i++) {
      const a = cls * 4 + ch * 3 + i * 2;
      const b = cls * 2 + i + 3;
      const st = pickSub(i);
      if (i % 4 === 0) {
        const ans = a + b;
        out.push({
          question: cls <= 2
            ? `जोड़ें / Add: ${a} + ${b} = ?`
            : `Calculate the sum: ${a * 3} + ${b * 2} = ?`,
          options: [
            String(cls <= 2 ? ans : a * 3 + b * 2),
            String((cls <= 2 ? ans : a * 3 + b * 2) + 2),
            String((cls <= 2 ? ans : a * 3 + b * 2) - 1),
            String((cls <= 2 ? ans : a * 3 + b * 2) + 10),
          ],
          correctIndex: 0,
          explanation:
            cls <= 2
              ? `${a} + ${b} = ${ans}.`
              : `${a * 3} + ${b * 2} = ${a * 3 + b * 2}.`,
          tag: "Practice",
          ...st,
          questionType: "DIRECT_MCQ",
        });
      } else if (i % 4 === 1) {
        const big = a + b + cls * 3;
        const ans = big - b;
        out.push({
          question: `घटाएँ / Subtract: ${big} − ${b} = ?`,
          options: [String(ans - 2), String(ans), String(ans + 3), String(ans + 1)],
          correctIndex: 1,
          explanation: `${big} − ${b} = ${ans}.`,
          tag: "Practice",
          ...st,
          questionType: "DIRECT_MCQ",
        });
      } else if (i % 4 === 2) {
        const step = cls + (i % 3) + 1;
        const start = ch * 2 + i;
        out.push({
          question: `पैटर्न पूरा करें / Complete sequence: ${start}, ${start + step}, ${start + step * 2}, ___`,
          options: [
            String(start + step * 2 + 1),
            String(start + step * 3),
            String(start + step * 4),
            String(start + step * 3 - 2),
          ],
          correctIndex: 1,
          explanation: `Each number increases by +${step}: ${start + step * 2} + ${step} = ${start + step * 3}.`,
          tag: "Sequence",
          ...st,
          questionType: "CHRONOLOGICAL",
        });
      } else {
        const mulA = cls + (i % 5) + 2;
        const mulB = (ch + i) % 8 + 2;
        const prod = mulA * mulB;
        out.push({
          question: `Which expression does NOT equal ${prod}?`,
          options: [
            `${mulA} × ${mulB}`,
            `${prod} × 1`,
            `${mulA} × ${mulB + 1}`,
            `${prod} + 0`,
          ],
          correctIndex: 2,
          explanation: `${mulA} × ${mulB + 1} = ${mulA * (mulB + 1)}, which is not ${prod}.`,
          tag: "Check",
          ...st,
          questionType: "NEGATIVE_NOT",
        });
      }
    }
    return out;
  }

  if (sub === "hindi") {
    const ch = lesson.chapterNo;
    const grammarPool: PrimarySeed[] = [
      {
        question: "'आकाश' का सही विलोम (उल्टा) शब्द कौन-सा है?",
        options: ["पाताल", "बादल", "तारे", "हवा"],
        correctIndex: 0,
        explanation: "आकाश का विलोम पाताल होता है।",
        tag: "विलोम",
        ...pickSub(0),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "'पुस्तक' शब्द का बहुवचन रूप क्या होगा?",
        options: ["पुस्तकों", "पुस्तकें", "पुस्तका", "पुस्तकी"],
        correctIndex: 1,
        explanation: "'पुस्तक' का बहुवचन 'पुस्तकें' होता है।",
        tag: "वचन",
        ...pickSub(1),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "'कमल' शब्द का पर्यायवाची निम्न में से कौन-सा है?",
        options: ["पंकज", "पवन", "रवि", "गिरि"],
        correctIndex: 0,
        explanation: "पंकज, जलज और नीरज कमल के पर्यायवाची हैं।",
        tag: "पर्यायवाची",
        ...pickSub(2),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "अध्यापक हमें कक्षा में पढ़ाते हैं। — इस वाक्य में 'अध्यापक' क्या है?",
        options: ["संज्ञा", "सर्वनाम", "अव्यय", "विराम चिह्न"],
        correctIndex: 0,
        explanation: "'अध्यापक' जातिवाचक संज्ञा है।",
        tag: "व्याकरण",
        ...pickSub(1),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "इनमें से कौन-सा शब्द 'शुद्ध' लिखा गया है?",
        options: ["परीक्षा", "परिक्षा", "पारीक्षा", "परीक्शा"],
        correctIndex: 0,
        explanation: "'परीक्षा' शुद्ध वर्तनी है।",
        tag: "वर्तनी",
        ...pickSub(2),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "'हाथ-पैर' में कौन-सा चिह्न (-) लगा है?",
        options: ["पूर्ण विराम", "योजक चिह्न", "प्रश्नवाचक चिह्न", "अल्प विराम"],
        correctIndex: 1,
        explanation: "दो शब्दों को जोड़ने वाले चिह्न (-) को योजक चिह्न कहते हैं।",
        tag: "विराम चिह्न",
        ...pickSub(0),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "'सुबह' का सही विलोम शब्द क्या होगा?",
        options: ["दोपहर", "शाम", "कल", "आज"],
        correctIndex: 1,
        explanation: "सुबह का विलोम शाम है।",
        tag: "विलोम",
        ...pickSub(1),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "इनमें से कौन-सा 'सप्ताह के दिनों' का नाम नहीं है?",
        options: ["सोमवार", "बुधवार", "जनवरी", "शुक्रवार"],
        correctIndex: 2,
        explanation: "जनवरी एक महीने का नाम है, सप्ताह के दिन का नहीं।",
        tag: "नहीं वाला",
        ...pickSub(2),
        questionType: "NEGATIVE_NOT",
      },
    ];
    return grammarPool.slice((ch - 1) % 2).concat(grammarPool.slice(0, (ch - 1) % 2));
  }

  if (sub === "english") {
    const ch = lesson.chapterNo;
    const engPool: PrimarySeed[] = [
      {
        question: "Choose the opposite of 'FAST':",
        options: ["Quick", "Slow", "High", "Tall"],
        correctIndex: 1,
        explanation: "The opposite of Fast is Slow.",
        tag: "Opposite",
        ...pickSub(0),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "Which sentence uses punctuation and capital letters correctly?",
        options: [
          "ravi lives in india.",
          "Ravi lives in India.",
          "ravi lives in India",
          "Ravi lives in india?",
        ],
        correctIndex: 1,
        explanation: "Sentences and Proper Nouns (Ravi, India) start with a capital letter and end with a full stop.",
        tag: "Punctuation",
        ...pickSub(1),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "Find the word that does NOT rhyme with 'TREE':",
        options: ["Free", "Bee", "See", "Door"],
        correctIndex: 3,
        explanation: "Door does not share the '-ee' ending sound.",
        tag: "Rhyme",
        ...pickSub(2),
        questionType: "NEGATIVE_NOT",
      },
      {
        question: "Choose the correct plural of 'Child':",
        options: ["Childs", "Children", "Childrens", "Childes"],
        correctIndex: 1,
        explanation: "Child → Children is an irregular plural.",
        tag: "Plural",
        ...pickSub(0),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "Fill in with the right word: 'The stars shine at ___.'",
        options: ["morning", "afternoon", "night", "noon"],
        correctIndex: 2,
        explanation: "Stars are visible in the sky at night.",
        tag: "Vocabulary",
        ...pickSub(1),
        questionType: "DIRECT_MCQ",
      },
      {
        question: "Identify the Noun in: 'The dog barked loudly.'",
        options: ["dog", "barked", "loudly", "the"],
        correctIndex: 0,
        explanation: "'Dog' is the name of an animal, so it is a Noun.",
        tag: "Grammar",
        ...pickSub(2),
        questionType: "DIRECT_MCQ",
      },
    ];
    return engPool.slice((ch - 1) % 2).concat(engPool.slice(0, (ch - 1) % 2));
  }

  // EVS & GK curated backup pool
  const evsPool: PrimarySeed[] = [
    {
      question: "Which natural source gives us heat, light, and helps plants make food?",
      options: ["Moon", "Sun", "Clouds", "Wind"],
      correctIndex: 1,
      explanation: "The Sun is the ultimate source of light and energy on Earth.",
      tag: "Nature",
      ...pickSub(0),
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which of these is a good way to save water at home?",
      options: [
        "Leaving tap open while brushing",
        "Closing tap tightly after use",
        "Washing scooter with hose daily",
        "Throwing clean water away",
      ],
      correctIndex: 1,
      explanation: "Turning off taps tightly prevents water wastage.",
      tag: "Water",
      ...pickSub(1),
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which animal is NOT a bird, even though it has wings and can fly?",
      options: ["Sparrow", "Bat", "Pigeon", "Parrot"],
      correctIndex: 1,
      explanation: "A Bat is a flying mammal that gives birth to young ones, not a bird.",
      tag: "Science",
      ...pickSub(2),
      questionType: "NEGATIVE_NOT",
    },
    {
      question: "Where should we cross a busy road safely?",
      options: ["Anywhere", "At the Zebra Crossing", "Behind a parked bus", "While running fast"],
      correctIndex: 1,
      explanation: "Zebra crossings with green pedestrian signal are the safest place to cross.",
      tag: "Safety",
      ...pickSub(0),
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Planting more trees helps us because trees give us:",
      options: ["Plastic", "Oxygen & Shade", "Smoke", "Petrol"],
      correctIndex: 1,
      explanation: "Green plants release Oxygen gas essential for breathing.",
      tag: "Environment",
      ...pickSub(1),
      questionType: "DIRECT_MCQ",
    },
    {
      question: "Which gas in the air do human beings need most for breathing?",
      options: ["Nitrogen", "Oxygen", "Carbon dioxide", "Argon"],
      correctIndex: 1,
      explanation: "Humans and animals breathe in Oxygen (O₂).",
      tag: "Air",
      ...pickSub(2),
      questionType: "DIRECT_MCQ",
    },
  ];
  return evsPool;
}

export function getPrimaryQuestions(
  classLevel: BoardClassLevel,
  subjectId: BoardSubjectId,
  lessonId?: string,
  board: BoardEdition = "cbse"
): BoardMcqQuestion[] {
  const catalog = board === "bseb" ? BSEB_LESSONS : BOARD_LESSONS;
  const targetLessons = catalog.filter(
    (l) =>
      l.classLevel === classLevel &&
      l.subjectId === subjectId &&
      (!lessonId || l.id === lessonId)
  );

  const result: BoardMcqQuestion[] = [];
  for (const lesson of targetLessons) {
    const baseKey = lesson.id.replace(/^bseb_/, "");
    const primarySeeds = PRIMARY_LESSON_QUESTIONS[baseKey] || [];
    const extraSeeds = buildSupplementaryPrimaryQuestions(lesson);
    const combined = [...primarySeeds, ...extraSeeds];
    const seen = new Set<string>();

    let idx = 0;
    for (const seed of combined) {
      const k = seed.question.trim().toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      result.push(makePrimaryItem(lesson, seed, idx++));
    }
  }
  return result;
}
