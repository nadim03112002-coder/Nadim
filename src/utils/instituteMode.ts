import type { School, CoachingInstituteConfig, InstituteType } from "../school-types";

export interface InstituteTerminology {
  instituteLabel: string;
  instituteShort: string;
  headTitle: string;
  classLabel: string;
  classPlural: string;
  classAddLabel: string;
  classListTitle: string;
  teacherLabel: string;
  teacherPlural: string;
  studentLabel: string;
  studentPlural: string;
  admissionLabel: string;
  marksTitle: string;
  notesManagerLabel: string;
  visitLabel: string;
}

export interface CoachingBatchPreset {
  name: string;
  targetExam: string;
  batchTiming: string;
  courseDuration: string;
  defaultSubjects: string[];
}

export const COACHING_TARGET_EXAMS = [
  "JEE Main & Adv",
  "NEET UG",
  "CUET",
  "SSC / Banking / Railway",
  "UPSC / State PSC",
  "NDA / Defence",
  "Class 10 Board Foundation",
  "Class 12 Board Foundation",
  "Olympiad / NTSE",
  "Spoken English / Computer",
  "Other Competitive Exam",
];

export const COACHING_BATCH_PRESETS: CoachingBatchPreset[] = [
  {
    name: "NEET Target Morning",
    targetExam: "NEET UG",
    batchTiming: "07:00 AM - 10:30 AM",
    courseDuration: "1 Year",
    defaultSubjects: ["Physics", "Chemistry", "Botany", "Zoology"],
  },
  {
    name: "JEE Main & Adv Batch",
    targetExam: "JEE Main & Adv",
    batchTiming: "08:00 AM - 11:30 AM",
    courseDuration: "1 Year",
    defaultSubjects: ["Physics", "Chemistry", "Mathematics"],
  },
  {
    name: "Foundation Class 9-10",
    targetExam: "Class 10 Board Foundation",
    batchTiming: "04:00 PM - 06:30 PM",
    courseDuration: "10 Months",
    defaultSubjects: ["Mathematics", "Science", "English", "Mental Ability"],
  },
  {
    name: "SSC / Banking / Railway",
    targetExam: "SSC / Banking / Railway",
    batchTiming: "09:00 AM - 12:00 PM",
    courseDuration: "6 Months",
    defaultSubjects: ["Quantitative Aptitude", "Reasoning", "English", "General Awareness"],
  },
  {
    name: "CUET & Board Crash Course",
    targetExam: "CUET",
    batchTiming: "03:00 PM - 06:00 PM",
    courseDuration: "4 Months",
    defaultSubjects: ["Domain Subjects", "General Test", "English"],
  },
  {
    name: "Spoken English & Computer",
    targetExam: "Spoken English / Computer",
    batchTiming: "05:00 PM - 06:30 PM",
    courseDuration: "3 Months",
    defaultSubjects: ["Spoken English", "Grammar", "Computer Basics"],
  },
];

export interface CoachingTestTemplate {
  label: string;
  totalQuestions: number;
  marksPerQuestion: number;
  negativeMarksPerWrong: number;
  durationMinutes: number;
  subjectPattern: string;
}

export const COACHING_TEST_TEMPLATES: CoachingTestTemplate[] = [
  {
    label: "JEE / NEET (+4 / -1 · 180 Qs)",
    totalQuestions: 180,
    marksPerQuestion: 4,
    negativeMarksPerWrong: 1,
    durationMinutes: 180,
    subjectPattern: "Physics, Chemistry, Biology / Maths",
  },
  {
    label: "Weekly Minor Test (+4 / -1 · 50 Qs)",
    totalQuestions: 50,
    marksPerQuestion: 4,
    negativeMarksPerWrong: 1,
    durationMinutes: 60,
    subjectPattern: "Weekly Syllabus Test",
  },
  {
    label: "SSC / Competitive (+2 / -0.5 · 100 Qs)",
    totalQuestions: 100,
    marksPerQuestion: 2,
    negativeMarksPerWrong: 0.5,
    durationMinutes: 60,
    subjectPattern: "Quant, Reasoning, GK, English",
  },
  {
    label: "Board / Foundation (No Negative · 50 Qs)",
    totalQuestions: 50,
    marksPerQuestion: 1,
    negativeMarksPerWrong: 0,
    durationMinutes: 60,
    subjectPattern: "NCERT / Board Pattern",
  },
];

export function getInstituteType(school?: Pick<School, "instituteType"> | null): InstituteType {
  return school?.instituteType === "coaching" ? "coaching" : "school";
}

export function isCoachingInstitute(school?: Pick<School, "instituteType"> | null): boolean {
  return getInstituteType(school) === "coaching";
}

export function getDefaultCoachingConfig(existing?: CoachingInstituteConfig): CoachingInstituteConfig {
  return {
    showTransportAndHostel: existing?.showTransportAndHostel ?? false,
    defaultNegativeMarking: existing?.defaultNegativeMarking ?? 1,
    defaultMarksPerQuestion: existing?.defaultMarksPerQuestion ?? 4,
    enableDemoClassTracking: existing?.enableDemoClassTracking ?? true,
    feeCollectionStyle: existing?.feeCollectionStyle ?? "batch_installment",
  };
}

export function getInstituteTerms(school?: Pick<School, "instituteType"> | null): InstituteTerminology {
  if (isCoachingInstitute(school)) {
    return {
      instituteLabel: "Coaching Institute",
      instituteShort: "Coaching",
      headTitle: "Director / Academic Head",
      classLabel: "Batch",
      classPlural: "Batches",
      classAddLabel: "+ Add New Batch",
      classListTitle: "Batch Management",
      teacherLabel: "Faculty",
      teacherPlural: "Faculty & Mentors",
      studentLabel: "Student / Aspirant",
      studentPlural: "Students",
      admissionLabel: "Batch Enrolment",
      marksTitle: "Test Series & Marks",
      notesManagerLabel: "Batch Study Material & Notes",
      visitLabel: "Free Demo Class",
    };
  }

  return {
    instituteLabel: "School",
    instituteShort: "School",
    headTitle: "Principal / Academic Head",
    classLabel: "Class",
    classPlural: "Classes",
    classAddLabel: "+ Add New Class",
    classListTitle: "Class Management",
    teacherLabel: "Teacher",
    teacherPlural: "Teachers",
    studentLabel: "Student",
    studentPlural: "Students",
    admissionLabel: "Admission",
    marksTitle: "Marks & Exam Entry",
    notesManagerLabel: "Class 1-12 Notes Manager",
    visitLabel: "Campus Visit",
  };
}

export function calculateCoachingNetScore(params: {
  correctCount?: number;
  wrongCount?: number;
  marksPerQuestion: number;
  negativeMarksPerWrong: number;
  directMarks?: number;
}): number {
  const { correctCount, wrongCount, marksPerQuestion, negativeMarksPerWrong, directMarks } = params;
  if (typeof directMarks === "number" && !Number.isNaN(directMarks) && correctCount === undefined && wrongCount === undefined) {
    return Number(directMarks.toFixed(2));
  }
  const c = Math.max(0, Number(correctCount) || 0);
  const w = Math.max(0, Number(wrongCount) || 0);
  const net = c * marksPerQuestion - w * negativeMarksPerWrong;
  return Number(net.toFixed(2));
}
