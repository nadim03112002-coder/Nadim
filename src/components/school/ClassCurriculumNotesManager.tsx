// @ts-nocheck
import React, { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, Save, Trash2, Edit3, Video, FileText, Music,
  CheckCircle2, AlertCircle, Sparkles, Plus, Search, Filter,
  BookOpen, Crown, Lock, ChevronDown, ChevronUp, ExternalLink, HelpCircle, Layers, Copy
} from "lucide-react";
import { SchoolMcqEditor } from "./SchoolMcqEditor";
import { DirectUploadButton } from "../DirectUploadButton";
import { AdminLucentMediaModal } from "../AdminLucentMediaModal";
import type { LucentNoteEntry, LucentNotePage } from "../../types";
import {
  saveSchoolCurriculumNote,
  deleteSchoolCurriculumNote,
  subscribeToSchoolCurriculumNotes,
  getLocalSchoolCurriculumNotes
} from "../../school-firebase";
import { saveLucentEntryDirect, deleteLucentEntry, saveMcqLesson, fetchMcqLesson } from "../../firebase";
import { ADMIN_WHATSAPP_NUMBER } from "../../constants";
import {
  addCustomSubjectForClass,
  getCustomSubjectsForClass,
  removeCustomSubjectForClass,
  getDefaultCurriculumStubsForClass,
  loadDefaultCurriculumNotesForClass,
  buildDefaultSubjectLessonPlansForSubject,
  normalizeSchoolClassNumber,
  SCHOOL_CUSTOM_SUBJECTS_EVENT,
} from "../../data/schoolDefaultCurriculum";
import {
  getClasses,
  getSubjects,
  saveSubject,
  deleteSubject,
  hasCustomizedClassSubjects,
  markClassSubjectsCustomized,
} from "../../school-firebase";
import type { SchoolClass, SchoolSubject } from "../../school-types";
import {
  type SubjectLessonPlan,
  SYLLABUS_LOG_EVENT,
  loadCurriculumLessons,
  saveCurriculumLessons,
  normalizeKeyText,
  buildMergedLessonsForClassSubject,
  upsertLessonInSavedList,
} from "../../utils/schoolSyllabusLogEngine";

const syncClassNotesMcqsToRevisionHub = async (entry: LucentNoteEntry, subjectName?: string) => {
  if (!entry || !entry.lessonTitle || !entry.lessonTitle.trim()) return;
  const entryId = entry.id || Date.now().toString();
  const syncedId = `clsnotes_${entryId}`;
  const cleanClassLevel = String(entry.classLevel || '10');
  const resolvedSubject = subjectName || entry.subject || 'General';

  try {
    const existing = await fetchMcqLesson(syncedId);
    const isTopicMcq = (m: any) => {
      if (!m?.question?.trim()) return false;
      const t = String(m.topic || '').trim().toLowerCase();
      return t !== '' && t !== 'general' && t !== 'सामान्य';
    };

    const pageMcqs = (entry.pages || []).flatMap((p: any) =>
      (p.mcqs || []).filter(isTopicMcq)
    );

    const rawMcqs = (existing && Array.isArray(existing.mcqs) && existing.mcqs.length > 0)
      ? existing.mcqs
      : pageMcqs;

    const currentMcqs = rawMcqs.filter(isTopicMcq);
    const topics = [...new Set(currentMcqs.map((q: any) => q.topic).filter(Boolean))] as string[];

    const lesson = {
      id: syncedId,
      classLevel: cleanClassLevel,
      subject: resolvedSubject,
      board: (entry as any).board || existing?.board || null,
      bookName: entry.bookName || existing?.bookName || null,
      lessonTitle: entry.lessonTitle.trim(),
      mcqs: currentMcqs || [],
      mcqCount: (currentMcqs || []).length,
      topics,
      topicCount: topics.length,
      topicNotes: existing?.topicNotes || [],
      createdAt: existing?.createdAt || entry.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sourceClassNotesId: entry.id,
      schoolId: entry.schoolId || null,
    };
    await saveMcqLesson(lesson);
  } catch (e) {
    console.warn('[syncClassNotesMcqsToRevisionHub] non-fatal sync error:', e);
  }
};

interface Props {
  schoolId?: string;
  schoolName?: string;
  isSuperAdmin?: boolean;
  isElite?: boolean;
  isCoaching?: boolean;
  onBack?: () => void;
  // If passed from Super Admin dashboard:
  localSettings?: any;
  onUpdateSettings?: (s: any) => void;
  saveLucentEntryDirectly?: (updatedNotes: LucentNoteEntry[], msg: string) => Promise<void>;
}

export const formatSamsungNotesToHtml = (raw: string): string => {
  if (!raw) return "";
  const lines = raw.split("\n");
  const htmlParts: string[] = [];
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      if (inList) { htmlParts.push("</ul>"); inList = false; }
      continue;
    }

    if (line.startsWith("# ")) {
      if (inList) { htmlParts.push("</ul>"); inList = false; }
      htmlParts.push(`<h2 class="text-lg font-black text-slate-900 dark:text-white mt-4 mb-2 pb-1 border-b border-slate-200 dark:border-slate-700">${line.slice(2)}</h2>`);
      continue;
    }

    if (line.startsWith("## ")) {
      if (inList) { htmlParts.push("</ul>"); inList = false; }
      htmlParts.push(`<h3 class="text-base font-black text-slate-800 dark:text-slate-100 mt-3 mb-1.5">${line.slice(3)}</h3>`);
      continue;
    }

    if (line.startsWith("### ")) {
      if (inList) { htmlParts.push("</ul>"); inList = false; }
      htmlParts.push(`<h4 class="text-sm font-bold text-slate-700 dark:text-slate-200 mt-2.5 mb-1">${line.slice(4)}</h4>`);
      continue;
    }

    if (line.startsWith("> ")) {
      if (inList) { htmlParts.push("</ul>"); inList = false; }
      htmlParts.push(`<div class="my-2 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl text-amber-900 dark:text-amber-200 text-xs font-semibold leading-relaxed">💡 ${line.slice(2)}</div>`);
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) {
        htmlParts.push("<ul class='list-disc pl-5 space-y-1.5 my-2'>");
        inList = true;
      }
      const itemText = line.slice(2).replace(/\*\*(.*?)\*\*/g, "<strong class='font-black text-slate-900 dark:text-white'>$1</strong>");
      htmlParts.push(`<li class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">${itemText}</li>`);
      continue;
    }

    if (/^\d+\.\s/.test(line)) {
      if (inList) { htmlParts.push("</ul>"); inList = false; }
      const itemText = line.replace(/^\d+\.\s/, "").replace(/\*\*(.*?)\*\*/g, "<strong class='font-black text-slate-900 dark:text-white'>$1</strong>");
      htmlParts.push(`<p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed my-1"><span class="font-bold text-indigo-600 dark:text-indigo-400 mr-1.5">${line.match(/^\d+\./)?.[0]}</span>${itemText}</p>`);
      continue;
    }

    if (inList) { htmlParts.push("</ul>"); inList = false; }
    const pText = line.replace(/\*\*(.*?)\*\*/g, "<strong class='font-black text-slate-900 dark:text-white'>$1</strong>");
    htmlParts.push(`<p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed my-1.5">${pText}</p>`);
  }

  if (inList) {
    htmlParts.push("</ul>");
  }

  return htmlParts.join("\n");
};

const CLASS_OPTIONS = [
  { id: "Nursery", label: "Nursery" },
  { id: "LKG", label: "LKG" },
  { id: "UKG", label: "UKG" },
  { id: "1", label: "Class 1" },
  { id: "2", label: "Class 2" },
  { id: "3", label: "Class 3" },
  { id: "4", label: "Class 4" },
  { id: "5", label: "Class 5" },
  { id: "6", label: "Class 6" },
  { id: "7", label: "Class 7" },
  { id: "8", label: "Class 8" },
  { id: "9", label: "Class 9" },
  { id: "10", label: "Class 10" },
  { id: "11", label: "Class 11" },
  { id: "12", label: "Class 12" },
];

export const DEFAULT_SUBJECTS_BY_CLASS: Record<string, { id: string; name: string }[]> = {
  "Nursery": [
    { id: "english_phonics", name: "English Alphabet & Phonics" },
    { id: "hindi_varnamala", name: "Hindi Varnamala (अ से अः)" },
    { id: "numbers_counting", name: "Numbers & Counting (1–20)" },
    { id: "rhymes_ga", name: "Rhymes & General Awareness" },
    { id: "drawing_art", name: "Drawing & Colouring" },
  ],
  "LKG": [
    { id: "english_phonics", name: "English Reading & Phonics" },
    { id: "hindi_varnamala", name: "Hindi Varnamala (अ से ज्ञ)" },
    { id: "numbers_counting", name: "Numbers & Maths (1–100)" },
    { id: "rhymes_ga", name: "EVS, Rhymes & Good Habits" },
    { id: "drawing_art", name: "Drawing & Craft" },
  ],
  "UKG": [
    { id: "english", name: "English (Words & Sentences)" },
    { id: "hindi", name: "Hindi (मात्रा व शब्द)" },
    { id: "mathematics", name: "Mathematics (Addition & Subtraction)" },
    { id: "evs", name: "EVS & Picture Book (पर्यावरण)" },
    { id: "gk_rhymes", name: "GK, Rhymes & Conversation" },
    { id: "drawing_art", name: "Drawing & Colouring" },
  ],
  "1": [
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "evs", name: "EVS / आस-पास" },
    { id: "art", name: "Art & Drawing" },
  ],
  "2": [
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "evs", name: "EVS (पर्यावरण अध्ययन)" },
    { id: "gk", name: "General Knowledge (GK)" },
  ],
  "3": [
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "evs", name: "EVS (पर्यावरण अध्ययन)" },
    { id: "science", name: "General Science" },
  ],
  "4": [
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "evs", name: "EVS / Social Studies" },
    { id: "science", name: "General Science" },
  ],
  "5": [
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "evs", name: "EVS (पर्यावरण अध्ययन)" },
    { id: "sanskrit", name: "Sanskrit / Urdu" },
  ],
  "6": [
    { id: "physics", name: "Physics (भौतिकी)" },
    { id: "chemistry", name: "Chemistry (रसायन)" },
    { id: "biology", name: "Biology (जीवविज्ञान)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "history", name: "History (इतिहास)" },
    { id: "geography", name: "Geography (भूगोल)" },
    { id: "polity", name: "Civics / Polity (नागरिक शास्त्र)" },
    { id: "economics", name: "Economics (अर्थशास्त्र)" },
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "sanskrit", name: "Sanskrit (संस्कृत)" },
    { id: "computer", name: "Computer / IT" },
  ],
  "7": [
    { id: "physics", name: "Physics (भौतिकी)" },
    { id: "chemistry", name: "Chemistry (रसायन)" },
    { id: "biology", name: "Biology (जीवविज्ञान)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "history", name: "History (इतिहास)" },
    { id: "geography", name: "Geography (भूगोल)" },
    { id: "polity", name: "Civics / Polity (नागरिक शास्त्र)" },
    { id: "economics", name: "Economics (अर्थशास्त्र)" },
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "sanskrit", name: "Sanskrit (संस्कृत)" },
    { id: "computer", name: "Computer / IT" },
  ],
  "8": [
    { id: "physics", name: "Physics (भौतिकी)" },
    { id: "chemistry", name: "Chemistry (रसायन)" },
    { id: "biology", name: "Biology (जीवविज्ञान)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "history", name: "History (इतिहास)" },
    { id: "geography", name: "Geography (भूगोल)" },
    { id: "polity", name: "Civics / Polity (नागरिक शास्त्र)" },
    { id: "economics", name: "Economics (अर्थशास्त्र)" },
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "sanskrit", name: "Sanskrit (संस्कृत)" },
    { id: "computer", name: "Computer / IT" },
  ],
  "9": [
    { id: "physics", name: "Physics (भौतिकी)" },
    { id: "chemistry", name: "Chemistry (रसायन)" },
    { id: "biology", name: "Biology (जीवविज्ञान)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "history", name: "History (इतिहास)" },
    { id: "geography", name: "Geography (भूगोल)" },
    { id: "polity", name: "Civics / Polity (नागरिक शास्त्र)" },
    { id: "economics", name: "Economics (अर्थशास्त्र)" },
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "sanskrit", name: "Sanskrit (संस्कृत)" },
    { id: "information_technology", name: "Computer / IT" },
  ],
  "10": [
    { id: "physics", name: "Physics (भौतिकी)" },
    { id: "chemistry", name: "Chemistry (रसायन)" },
    { id: "biology", name: "Biology (जीवविज्ञान)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "history", name: "History (इतिहास)" },
    { id: "geography", name: "Geography (भूगोल)" },
    { id: "polity", name: "Civics / Polity (नागरिक शास्त्र)" },
    { id: "economics", name: "Economics (अर्थशास्त्र)" },
    { id: "hindi", name: "Hindi (हिंदी)" },
    { id: "english", name: "English (अंग्रेजी)" },
    { id: "sanskrit", name: "Sanskrit (संस्कृत)" },
    { id: "information_technology", name: "Computer / IT" },
  ],
  "11": [
    { id: "physics", name: "Physics (भौतिक विज्ञान)" },
    { id: "chemistry", name: "Chemistry (रसायन विज्ञान)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "biology", name: "Biology (जीव विज्ञान)" },
    { id: "english", name: "English Core / Elective" },
    { id: "hindi", name: "Hindi Core / Elective" },
    { id: "accountancy", name: "Accountancy (लेखाशास्त्र)" },
    { id: "business_studies", name: "Business Studies (व्यवसाय अध्ययन)" },
    { id: "economics", name: "Economics (अर्थशास्त्र)" },
    { id: "history", name: "History (इतिहास)" },
    { id: "political_science", name: "Political Science (राजनीति शास्त्र)" },
    { id: "geography", name: "Geography (भूगोल)" },
  ],
  "12": [
    { id: "physics", name: "Physics (भौतिक विज्ञान)" },
    { id: "chemistry", name: "Chemistry (रसायन विज्ञान)" },
    { id: "mathematics", name: "Mathematics (गणित)" },
    { id: "biology", name: "Biology (जीव विज्ञान)" },
    { id: "english", name: "English Core / Elective" },
    { id: "hindi", name: "Hindi Core / Elective" },
    { id: "accountancy", name: "Accountancy (लेखाशास्त्र)" },
    { id: "business_studies", name: "Business Studies (व्यवसाय अध्ययन)" },
    { id: "economics", name: "Economics (अर्थशास्त्र)" },
    { id: "history", name: "History (इतिहास)" },
    { id: "political_science", name: "Political Science (राजनीति शास्त्र)" },
    { id: "geography", name: "Geography (भूगोल)" },
  ],
};

export const ClassCurriculumNotesManager: React.FC<Props> = ({
  schoolId,
  schoolName,
  isSuperAdmin = false,
  isElite = true,
  isCoaching = false,
  onBack,
  localSettings,
  onUpdateSettings,
  saveLucentEntryDirectly,
}) => {
  const isSchoolMode = Boolean(schoolId && !isSuperAdmin);

  // Notes state
  const [notesList, setNotesList] = useState<LucentNoteEntry[]>(() => {
    if (isSchoolMode && schoolId) {
      return getLocalSchoolCurriculumNotes(schoolId);
    }
    return localSettings?.lucentNotes || [];
  });

  // Active form state
  const [selectedClass, setSelectedClass] = useState<string>("6");
  const [customSubjects, setCustomSubjects] = useState<string[]>(() =>
    getCustomSubjectsForClass(schoolId, "6")
  );
  const [showAddSubjectBox, setShowAddSubjectBox] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState("");

  // Default Class 1-10 NCERT/SCERT Catalog Browser state
  const [showDefaultCatalog, setShowDefaultCatalog] = useState(false);
  const [catalogBoard, setCatalogBoard] = useState<"cbse" | "bseb">("cbse");
  const [catalogSubjectFilter, setCatalogSubjectFilter] = useState<string>("ALL");
  const [catalogSearch, setCatalogSearch] = useState<string>("");
  const [loadingDefaultLessonId, setLoadingDefaultLessonId] = useState<string | null>(null);

  // Master School Curriculum Sync (Subjects & Lessons -> Lesson -> Topic -> Subtopics[])
  const [schoolClasses, setSchoolClasses] = useState<SchoolClass[]>([]);
  const [schoolSubjects, setSchoolSubjects] = useState<SchoolSubject[]>([]);
  const [masterLessons, setMasterLessons] = useState<SubjectLessonPlan[]>([]);
  const [selectedMasterLessonId, setSelectedMasterLessonId] = useState<string>("");
  const [selectedMasterTopicId, setSelectedMasterTopicId] = useState<string>("");
  const [activeSubtopicPageIdx, setActiveSubtopicPageIdx] = useState<number>(0);
  const [quickMasterSubtopicText, setQuickMasterSubtopicText] = useState<string>("");
  const [quickMasterTopicText, setQuickMasterTopicText] = useState<string>("");
  const [quickMasterLessonText, setQuickMasterLessonText] = useState<string>("");
  const [showQuickAddLessonBox, setShowQuickAddLessonBox] = useState<boolean>(false);
  const [showQuickAddTopicBox, setShowQuickAddTopicBox] = useState<boolean>(false);
  const [seedingMasterLessons, setSeedingMasterLessons] = useState<boolean>(false);

  const loadMasterTree = async () => {
    if (!isSchoolMode || !schoolId) return;
    try {
      const [clsList, subList, lesList] = await Promise.all([
        getClasses(schoolId).catch(() => []),
        getSubjects(schoolId).catch(() => []),
        loadCurriculumLessons(schoolId).catch(() => []),
      ]);
      setSchoolClasses(Array.isArray(clsList) ? clsList : []);
      setSchoolSubjects(Array.isArray(subList) ? subList : []);
      setMasterLessons(Array.isArray(lesList) ? lesList : []);
    } catch {}
  };

  useEffect(() => {
    void loadMasterTree();
    const onSyllabusUpdate = () => {
      void loadMasterTree();
    };
    const onSubjectsUpdate = (e: any) => {
      const targetSchool = e?.detail?.schoolId;
      if (!targetSchool || targetSchool === schoolId) {
        void loadMasterTree();
      }
    };
    window.addEventListener(SYLLABUS_LOG_EVENT, onSyllabusUpdate);
    window.addEventListener("subjects-updated", onSubjectsUpdate as EventListener);
    return () => {
      window.removeEventListener(SYLLABUS_LOG_EVENT, onSyllabusUpdate);
      window.removeEventListener("subjects-updated", onSubjectsUpdate as EventListener);
    };
  }, [schoolId, isSchoolMode]);

  const classSelectOptions = useMemo(() => {
    if (isCoaching) {
      if (schoolClasses.length > 0) {
        return schoolClasses.map((c) => ({ id: c.id, label: c.name }));
      }
      return [{ id: "6", label: "General Batch" }];
    }
    const merged: { id: string; label: string }[] = [...CLASS_OPTIONS];
    const seenNorm = new Set(CLASS_OPTIONS.map((c) => normalizeSchoolClassNumber(c.id).toLowerCase()));
    schoolClasses.forEach((c) => {
      const norm = normalizeSchoolClassNumber(c.name).toLowerCase();
      if (!seenNorm.has(norm) && !merged.some((m) => m.id === c.id || m.label.toLowerCase() === c.name.toLowerCase())) {
        seenNorm.add(norm);
        merged.push({ id: c.id, label: c.name });
      }
    });
    return merged;
  }, [isCoaching, schoolClasses]);

  useEffect(() => {
    if (isCoaching && schoolClasses.length > 0) {
      const valid = schoolClasses.some(
        (c) =>
          c.id === selectedClass ||
          normalizeKeyText(c.name) === normalizeKeyText(selectedClass)
      );
      if (!valid) {
        setSelectedClass(schoolClasses[0].id);
      }
    }
  }, [isCoaching, schoolClasses, selectedClass]);

  const matchedSchoolClass = useMemo(() => {
    const normSel = normalizeSchoolClassNumber(selectedClass).toLowerCase();
    return (
      schoolClasses.find(
        (c) =>
          c.id === selectedClass ||
          normalizeKeyText(c.name) === normalizeKeyText(selectedClass) ||
          normalizeSchoolClassNumber(c.name).toLowerCase() === normSel
      ) || null
    );
  }, [schoolClasses, selectedClass]);

  const subjectOptions = useMemo(() => {
    const base = !isCoaching ? (DEFAULT_SUBJECTS_BY_CLASS[selectedClass] || DEFAULT_SUBJECTS_BY_CLASS["6"] || []) : [];
    const seenIds = new Set<string>();
    const seenNames = new Set<string>();
    const out: { id: string; name: string; isCustom?: boolean; fromMaster?: boolean; masterSubjectId?: string }[] = [];

    const cleanBaseWord = (s: string) =>
      String(s || "")
        .replace(/\(.*?\)/g, "")
        .trim()
        .toLowerCase();

    // 1. Prioritize subjects added in Subjects & Lessons for this class/batch
    const classMasterSubjects = schoolSubjects.filter((s) => {
      if (matchedSchoolClass) return s.classId === matchedSchoolClass.id;
      return (
        normalizeSchoolClassNumber(s.className).toLowerCase() ===
        normalizeSchoolClassNumber(selectedClass).toLowerCase()
      );
    });

    for (const ms of classMasterSubjects) {
      const nm = String(ms.name || "").trim();
      if (!nm) continue;
      const key = nm.toLowerCase();
      if (!seenIds.has(key) && !seenNames.has(cleanBaseWord(nm))) {
        const baseMatch = !isCoaching
          ? base.find((b) => b.id.toLowerCase() === key || cleanBaseWord(b.name) === cleanBaseWord(nm))
          : undefined;
        const id = baseMatch ? baseMatch.id : nm;
        seenIds.add(id.toLowerCase());
        seenNames.add(cleanBaseWord(nm));
        out.push({ id, name: nm, fromMaster: true, masterSubjectId: ms.id });
      }
    }

    // 2. Class standard defaults ONLY for uncustomized School classes (never for Coaching or classes that already added/deleted subjects)
    const classHasCustomSubjects = Boolean(
      (matchedSchoolClass && hasCustomizedClassSubjects(schoolId, matchedSchoolClass.id, matchedSchoolClass.name)) ||
      hasCustomizedClassSubjects(schoolId, selectedClass, matchedSchoolClass?.name)
    );
    const shouldInjectSchoolDefaults =
      !isCoaching && (!isSchoolMode || (classMasterSubjects.length === 0 && !classHasCustomSubjects));

    if (shouldInjectSchoolDefaults) {
      for (const b of base) {
        const bw = cleanBaseWord(b.name);
        if (!seenIds.has(b.id.toLowerCase()) && !seenNames.has(bw)) {
          seenIds.add(b.id.toLowerCase());
          seenNames.add(bw);
          out.push(b);
        }
      }
    }

    // 3. Custom subjects added locally
    for (const cSub of customSubjects) {
      const clean = cSub.trim();
      if (!clean) continue;
      const bw = cleanBaseWord(clean);
      if (!seenIds.has(clean.toLowerCase()) && !seenNames.has(bw)) {
        seenIds.add(clean.toLowerCase());
        seenNames.add(bw);
        out.push({ id: clean, name: isCoaching ? clean : `${clean} (Custom)`, isCustom: true });
      }
    }

    // 4. Historical subjects already saved on notesList
    for (const note of notesList) {
      if (
        String(note.classLevel || "") !== String(selectedClass) &&
        (!matchedSchoolClass || String(note.classLevel || "") !== String(matchedSchoolClass.name))
      ) {
        continue;
      }
      const subj = String(note.subject || "").trim();
      if (!subj) continue;
      const bw = cleanBaseWord(subj);
      if (!seenIds.has(subj.toLowerCase()) && !seenNames.has(bw)) {
        seenIds.add(subj.toLowerCase());
        seenNames.add(bw);
        out.push({ id: subj, name: subj, isCustom: true });
      }
    }

    return out;
  }, [selectedClass, customSubjects, notesList, schoolSubjects, matchedSchoolClass, isCoaching, isSchoolMode, schoolId]);

  const [selectedSubject, setSelectedSubject] = useState<string>(subjectOptions[0]?.id || "physics");
  const [board, setBoard] = useState<string>(""); // Only for Super Admin
  const [bookName, setBookName] = useState<string>("");
  const [lessonTitle, setLessonTitle] = useState<string>("");
  const [pages, setPages] = useState<LucentNotePage[]>([
    { id: Date.now().toString(), pageNo: "1", subtopic: "", topicName: "", content: "", chunkNotes: "", htmlNotes: "", mcqs: [] }
  ]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [previewModeByPage, setPreviewModeByPage] = useState<Record<string, boolean>>({});
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);

  // Filters for history
  const [filterClass, setFilterClass] = useState<string>("ALL");
  const [filterSubject, setFilterSubject] = useState<string>("ALL");
  const [filterBook, setFilterBook] = useState<string>("ALL");

  // Media preview modal
  const [mediaModalEntry, setMediaModalEntry] = useState<LucentNoteEntry | null>(null);

  // Sync custom subjects when class changes or storage event fires
  useEffect(() => {
    setCustomSubjects(getCustomSubjectsForClass(schoolId, selectedClass));
    const onCustomSubjUpdate = () => {
      setCustomSubjects(getCustomSubjectsForClass(schoolId, selectedClass));
    };
    window.addEventListener(SCHOOL_CUSTOM_SUBJECTS_EVENT, onCustomSubjUpdate);
    return () => window.removeEventListener(SCHOOL_CUSTOM_SUBJECTS_EVENT, onCustomSubjUpdate);
  }, [schoolId, selectedClass]);

  // Keep subject in sync when class changes
  useEffect(() => {
    const valid = subjectOptions;
    if (valid.length > 0 && !valid.some((s) => s.id === selectedSubject)) {
      setSelectedSubject(valid[0].id);
    } else if (valid.length === 0 && selectedSubject !== "") {
      setSelectedSubject("");
    }
  }, [selectedClass, subjectOptions, selectedSubject]);

  // Matching Master Lessons (Live merged: NCERT/SCERT defaults + School Custom from Classes & Sections / Notes Manager)
  const matchingMasterLessons = useMemo(() => {
    const selOpt = subjectOptions.find((o) => o.id === selectedSubject);
    const subjLabel = String(selOpt?.name || selectedSubject || "").trim();
    const matchedSubjRecord = schoolSubjects.find(
      (s) =>
        (!matchedSchoolClass || s.classId === matchedSchoolClass.id) &&
        normalizeKeyText(s.name) === normalizeKeyText(subjLabel.replace(/\(.*?\)/g, ""))
    );

    return buildMergedLessonsForClassSubject({
      schoolId: schoolId || "default",
      classId: matchedSchoolClass?.id || selectedClass,
      className: matchedSchoolClass?.name || (/^(Nursery|LKG|UKG)$/i.test(selectedClass) ? selectedClass : `Class ${selectedClass}`),
      subjectId: matchedSubjRecord?.id,
      subjectName: subjLabel || selectedSubject,
      savedLessons: masterLessons,
      board: catalogBoard,
    });
  }, [masterLessons, matchedSchoolClass, selectedClass, selectedSubject, subjectOptions, schoolSubjects, schoolId, catalogBoard]);

  const activeMasterLesson = useMemo(
    () => matchingMasterLessons.find((l) => l.id === selectedMasterLessonId) || null,
    [matchingMasterLessons, selectedMasterLessonId]
  );

  const activeMasterTopics = useMemo(
    () => (activeMasterLesson ? activeMasterLesson.topics || [] : []),
    [activeMasterLesson]
  );

  const activeMasterTopic = useMemo(
    () => activeMasterTopics.find((t) => t.id === selectedMasterTopicId) || null,
    [activeMasterTopics, selectedMasterTopicId]
  );

  // Sync pages automatically to the selected Master Lesson + Topic's Subtopics!
  const applyMasterTopicToPages = (
    lesson: SubjectLessonPlan,
    topic: SubjectLessonPlan["topics"][number] | null
  ) => {
    setLessonTitle(lesson.title);
    // Check if there's already an existing saved School Note for this Lesson + Topic
    const existingSaved = notesList.find(
      (n) =>
        (!isSchoolMode || n.schoolId === schoolId) &&
        String(n.classLevel || "") === String(selectedClass) &&
        ((n.lessonId && n.lessonId === lesson.id && (!topic || n.topicId === topic.id)) ||
          (normalizeKeyText(n.lessonTitle) === normalizeKeyText(lesson.title) &&
            (!topic || normalizeKeyText((n as any).topicTitle) === normalizeKeyText(topic.title))))
    );

    const masterSubtopics = topic && Array.isArray(topic.subtopics) && topic.subtopics.length > 0
      ? topic.subtopics
      : [];

    if (existingSaved) {
      setEditingId(existingSaved.id);
      setBookName(existingSaved.bookName || "");
      const existingPages = Array.isArray(existingSaved.pages) ? existingSaved.pages : [];
      if (masterSubtopics.length > 0) {
        const mergedPages: LucentNotePage[] = masterSubtopics.map((sub, idx) => {
          const matchedPg = existingPages.find(
            (ep: any) =>
              (ep.subtopicId && ep.subtopicId === sub.id) ||
              normalizeKeyText(ep.subtopic || ep.topicName || ep.title) === normalizeKeyText(sub.title)
          );
          if (matchedPg) {
            return {
              ...matchedPg,
              pageNo: String(idx + 1),
              subtopicId: sub.id,
              subtopic: sub.title,
              topicName: sub.title,
              title: sub.title,
            };
          }
          return {
            id: `pg_${sub.id}`,
            pageNo: String(idx + 1),
            subtopicId: sub.id,
            subtopic: sub.title,
            topicName: sub.title,
            title: sub.title,
            content: "",
            chunkNotes: "",
            htmlNotes: "",
            mcqs: [],
          };
        });
        setPages(mergedPages);
      } else {
        setPages(
          existingPages.length > 0
            ? existingPages
            : [
                {
                  id: `pg_${topic?.id || Date.now()}`,
                  pageNo: "1",
                  subtopic: topic?.title || lesson.title,
                  topicName: topic?.title || lesson.title,
                  title: topic?.title || lesson.title,
                  content: "",
                  chunkNotes: "",
                  htmlNotes: "",
                  mcqs: [],
                },
              ]
        );
      }
      setActiveSubtopicPageIdx(0);
      return;
    }

    // Fresh note for this Master Lesson & Topic
    setEditingId(null);
    if (masterSubtopics.length > 0) {
      const subPages: LucentNotePage[] = masterSubtopics.map((sub, idx) => ({
        id: `pg_${sub.id}_${idx}`,
        pageNo: String(idx + 1),
        subtopicId: sub.id,
        subtopic: sub.title,
        topicName: sub.title,
        title: sub.title,
        content: "",
        chunkNotes: "",
        htmlNotes: "",
        mcqs: [],
      }));
      setPages(subPages);
    } else {
      const fallbackTitle = topic?.title || lesson.title;
      setPages([
        {
          id: `pg_${topic?.id || Date.now()}`,
          pageNo: "1",
          subtopic: fallbackTitle,
          topicName: fallbackTitle,
          title: fallbackTitle,
          content: "",
          chunkNotes: "",
          htmlNotes: "",
          mcqs: [],
        },
      ]);
    }
    setActiveSubtopicPageIdx(0);
  };

  // Auto-pick first matching Master Lesson & Topic when Class or Subject changes, AND live-sync newly added Topics/Subtopics from Classes & Sections!
  useEffect(() => {
    if (!isSchoolMode) return;
    if (matchingMasterLessons.length === 0) {
      setSelectedMasterLessonId("");
      setSelectedMasterTopicId("");
      return;
    }
    const existingLes = matchingMasterLessons.find((l) => l.id === selectedMasterLessonId);
    if (!existingLes) {
      const firstLes = matchingMasterLessons[0];
      setSelectedMasterLessonId(firstLes.id);
      const firstTopic = firstLes.topics?.[0] || null;
      setSelectedMasterTopicId(firstTopic?.id || "");
      if (!editingId) {
        applyMasterTopicToPages(firstLes, firstTopic);
      }
      return;
    }
    // Selected lesson exists: ensure selected topic is valid (e.g. if first topic was just added in Classes & Sections)
    const topics = existingLes.topics || [];
    const matchedTopic = topics.find((t) => t.id === selectedMasterTopicId) || topics[0] || null;
    if (matchedTopic && matchedTopic.id !== selectedMasterTopicId) {
      setSelectedMasterTopicId(matchedTopic.id);
      applyMasterTopicToPages(existingLes, matchedTopic);
      return;
    }
    // Live-merge any newly added subtopics from Classes & Sections into current pages without wiping unsaved edits!
    if (matchedTopic && Array.isArray(matchedTopic.subtopics) && matchedTopic.subtopics.length > 0) {
      setPages((prevPages) => {
        const missingSubs = matchedTopic.subtopics!.filter(
          (sub) =>
            !prevPages.some(
              (p: any) =>
                (p.subtopicId && p.subtopicId === sub.id) ||
                normalizeKeyText(p.subtopic || p.topicName || p.title) === normalizeKeyText(sub.title)
            )
        );
        if (missingSubs.length === 0) return prevPages;
        const appended: LucentNotePage[] = missingSubs.map((sub, idx) => ({
          id: `pg_${sub.id}`,
          pageNo: String(prevPages.length + idx + 1),
          subtopicId: sub.id,
          subtopic: sub.title,
          topicName: sub.title,
          title: sub.title,
          content: "",
          chunkNotes: "",
          htmlNotes: "",
          mcqs: [],
        }));
        return [...prevPages, ...appended];
      });
    }
  }, [isSchoolMode, matchingMasterLessons, selectedClass, selectedSubject, selectedMasterLessonId, selectedMasterTopicId]);

  // Seed Default NCERT/SCERT Lessons + Subtopics directly into Master Subjects & Lessons
  const handleQuickSeedMasterLessons = async () => {
    if (!schoolId) return;
    const selOpt = subjectOptions.find((o) => o.id === selectedSubject);
    const subjLabel = selOpt?.name || selectedSubject;
    const seeds = buildDefaultSubjectLessonPlansForSubject(selectedClass, subjLabel, catalogBoard);
    if (seeds.length === 0) {
      toast.info("Is class/subject ke liye default NCERT chapters uplabdh nahi hain — kripya Subjects & Lessons se manual add karein.");
      return;
    }
    setSeedingMasterLessons(true);
    try {
      const now = new Date().toISOString();
      const existingTitleSet = new Set(matchingMasterLessons.map((l) => normalizeKeyText(l.title)));
      const additions: SubjectLessonPlan[] = [];
      seeds.forEach((seed, idx) => {
        if (existingTitleSet.has(normalizeKeyText(seed.title))) return;
        additions.push({
          id: `les_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          schoolId,
          classId: matchedSchoolClass?.id || selectedClass,
          className: matchedSchoolClass?.name || selectedClass,
          subjectName: subjLabel.replace(/\(.*?\)/g, "").trim(),
          lessonNumber: seed.lessonNumber || idx + 1,
          title: seed.title,
          topics: seed.topics,
          createdAt: now,
          updatedAt: now,
        });
      });
      if (additions.length === 0) {
        toast.info("Default lessons pehle se add hain.");
        return;
      }
      const nextAll = [...masterLessons, ...additions];
      setMasterLessons(nextAll);
      await saveCurriculumLessons(schoolId, nextAll);
      setSelectedMasterLessonId(additions[0].id);
      const firstTop = additions[0].topics?.[0] || null;
      setSelectedMasterTopicId(firstTop?.id || "");
      applyMasterTopicToPages(additions[0], firstTop);
      toast.success(`${additions.length} Lessons aur unke Subtopics Master Syllabus me add ho gaye!`);
    } finally {
      setSeedingMasterLessons(false);
    }
  };

  // Add a Subtopic straight into the Master Topic from Notes Manager (keeps Classes & Sections, Homework & Pacing synced live)
  const handleQuickAddSubtopicToMasterTopic = async () => {
    if (!schoolId || !activeMasterLesson || !activeMasterTopic) return;
    const title = quickMasterSubtopicText.trim();
    if (!title) {
      toast.error("Subtopic ka naam likhein");
      return;
    }
    const newSub = {
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      order: (activeMasterTopic.subtopics?.length || 0) + 1,
    };
    const nextLessons = upsertLessonInSavedList(masterLessons, activeMasterLesson, (les) => ({
      ...les,
      topics: (les.topics || []).map((t) =>
        t.id === activeMasterTopic.id
          ? { ...t, subtopics: [...(t.subtopics || []), newSub] }
          : t
      ),
      updatedAt: new Date().toISOString(),
    }));
    setMasterLessons(nextLessons);
    await saveCurriculumLessons(schoolId, nextLessons);
    setPages((prev) => [
      ...prev,
      {
        id: `pg_${newSub.id}`,
        pageNo: String(prev.length + 1),
        subtopicId: newSub.id,
        subtopic: newSub.title,
        topicName: newSub.title,
        title: newSub.title,
        content: "",
        chunkNotes: "",
        htmlNotes: "",
        mcqs: [],
      },
    ]);
    setActiveSubtopicPageIdx(pages.length);
    setQuickMasterSubtopicText("");
    toast.success(`Subtopic "${title}" Classes & Sections aur Notes Manager dono me live sync ho gaya!`);
  };

  // Add a Topic straight into the active Lesson from Notes Manager (live-synced with Classes & Sections)
  const handleQuickAddTopicToMasterLesson = async () => {
    if (!schoolId || !activeMasterLesson) return;
    const title = quickMasterTopicText.trim();
    if (!title) {
      toast.error("Topic ka naam likhein");
      return;
    }
    const newTopic = {
      id: `top_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      order: (activeMasterLesson.topics?.length || 0) + 1,
      subtopics: [],
    };
    const nextLessons = upsertLessonInSavedList(masterLessons, activeMasterLesson, (les) => ({
      ...les,
      topics: [...(les.topics || []), newTopic],
      updatedAt: new Date().toISOString(),
    }));
    setMasterLessons(nextLessons);
    await saveCurriculumLessons(schoolId, nextLessons);
    setSelectedMasterTopicId(newTopic.id);
    setQuickMasterTopicText("");
    setShowQuickAddTopicBox(false);
    toast.success(`Topic "${title}" live add ho gaya (Classes & Sections me bhi dikhega)!`);
  };

  // Add a Custom School Lesson straight from Notes Manager (live-synced with Classes & Sections, Homework, Pacing & Online Test)
  const handleQuickAddLessonToMaster = async () => {
    if (!schoolId) return;
    const title = quickMasterLessonText.trim();
    if (!title) {
      toast.error("Lesson ka naam likhein");
      return;
    }
    const selOpt = subjectOptions.find((o) => o.id === selectedSubject);
    const subjLabel = String(selOpt?.name || selectedSubject).replace(/\(.*?\)/g, "").trim();
    const now = new Date().toISOString();
    const nextNum =
      matchingMasterLessons.length > 0
        ? Math.max(...matchingMasterLessons.map((l) => l.lessonNumber || 0)) + 1
        : 1;
    const defaultTopicId = `top_${Date.now()}_1`;
    const newLesson: SubjectLessonPlan = {
      id: `les_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      schoolId,
      classId: matchedSchoolClass?.id || selectedClass,
      className: matchedSchoolClass?.name || (/^(Nursery|LKG|UKG)$/i.test(selectedClass) ? selectedClass : `Class ${selectedClass}`),
      subjectName: subjLabel || selectedSubject,
      lessonNumber: nextNum,
      title,
      topics: [
        {
          id: defaultTopicId,
          title: "Core Topics",
          order: 1,
          subtopics: [],
        },
      ],
      source: "school_custom",
      createdAt: now,
      updatedAt: now,
    };
    const nextAll = [...masterLessons, newLesson];
    setMasterLessons(nextAll);
    await saveCurriculumLessons(schoolId, nextAll);
    setSelectedMasterLessonId(newLesson.id);
    setSelectedMasterTopicId(defaultTopicId);
    applyMasterTopicToPages(newLesson, newLesson.topics[0]);
    setQuickMasterLessonText("");
    setShowQuickAddLessonBox(false);
    toast.success(`School Lesson "${title}" Classes & Sections aur Notes Manager dono me live add ho gaya!`);
  };

  const handleAddCustomSubject = async () => {
    const clean = newSubjectName.trim();
    if (!clean) {
      toast.error(isCoaching ? "Naya Subject / Paper name likhein (e.g. Organic Chemistry, Polity)." : "Naya Subject name likhein (e.g. Computer, Moral Science, GK).");
      return;
    }
    const targetCls =
      matchedSchoolClass ||
      schoolClasses.find(
        (c) => c.id === selectedClass || normalizeKeyText(c.name) === normalizeKeyText(selectedClass)
      ) ||
      (isCoaching ? schoolClasses[0] : null);
    const updated = addCustomSubjectForClass(schoolId, targetCls?.name || selectedClass, clean);
    setCustomSubjects(updated);
    if (schoolId) {
      markClassSubjectsCustomized(schoolId, targetCls?.id || selectedClass, targetCls?.name || selectedClass);
    }
    // Also persist to School Master Subjects so Classes & Sections, Routine & Homework see it immediately!
    if (isSchoolMode && schoolId && targetCls) {
      const alreadyInMaster = schoolSubjects.some(
        (s) =>
          s.classId === targetCls.id &&
          normalizeKeyText(s.name) === normalizeKeyText(clean)
      );
      if (!alreadyInMaster) {
        const newSubRec: SchoolSubject = {
          id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          schoolId,
          classId: targetCls.id,
          className: targetCls.name,
          name: clean,
          createdAt: new Date().toISOString(),
        };
        try {
          await saveSubject(newSubRec);
          setSchoolSubjects((prev) => [newSubRec, ...prev.filter((p) => p.id !== newSubRec.id)]);
        } catch {}
      }
    }
    setSelectedSubject(clean);
    setNewSubjectName("");
    setShowAddSubjectBox(false);
    toast.success(`Subject "${clean}" ${targetCls?.name || `Class ${selectedClass}`} me live add ho gaya!`);
  };

  const handleDeleteSelectedSubject = async () => {
    const activeOpt = subjectOptions.find((o) => o.id === selectedSubject);
    if (!activeOpt) return;
    const rawName = String(activeOpt.name || selectedSubject).replace(/\s*\(Custom\)$/i, "").trim();
    const targetCls = matchedSchoolClass || schoolClasses[0] || null;
    if (schoolId) {
      markClassSubjectsCustomized(schoolId, targetCls?.id || selectedClass, targetCls?.name || selectedClass);
    }
    if (activeOpt.masterSubjectId && schoolId) {
      try {
        await deleteSubject(schoolId, activeOpt.masterSubjectId);
        setSchoolSubjects((prev) => prev.filter((s) => s.id !== activeOpt.masterSubjectId));
      } catch {}
    }
    const updated = removeCustomSubjectForClass(schoolId, targetCls?.name || selectedClass, rawName);
    setCustomSubjects(updated);
    toast.success(`Subject "${rawName}" delete ho gaya!`);
  };

  // Default Class 1-10 Catalog stubs for quick browse
  const defaultCatalogLessons = useMemo(() => {
    const num = Number(selectedClass);
    if (!Number.isInteger(num) || num < 1 || num > 10) return [];
    const stubs = getDefaultCurriculumStubsForClass(selectedClass, catalogBoard);
    const q = catalogSearch.trim().toLowerCase();
    return stubs.filter((item) => {
      const subMatch =
        catalogSubjectFilter === "ALL" ||
        String(item.subjectId || "").toLowerCase() === catalogSubjectFilter.toLowerCase() ||
        String(item.subject || "").toLowerCase().includes(catalogSubjectFilter.toLowerCase());
      if (!subMatch) return false;
      if (!q) return true;
      const inTitle = (item.lessonTitle || "").toLowerCase().includes(q);
      const inSub = (item.subtopics || []).some((s: string) => s.toLowerCase().includes(q));
      return inTitle || inSub;
    });
  }, [selectedClass, catalogBoard, catalogSubjectFilter, catalogSearch]);

  const handleCloneDefaultLesson = async (stub: LucentNoteEntry) => {
    setLoadingDefaultLessonId(stub.id);
    try {
      const fullList = await loadDefaultCurriculumNotesForClass(selectedClass, catalogBoard, {
        genuineOnly: false,
      });
      const fullEntry =
        fullList.find(
          (item) =>
            item.id === stub.id ||
            (stub.defaultLessonId && item.defaultLessonId === stub.defaultLessonId)
        ) || stub;

      const targetSubjId = String(fullEntry.subjectId || "").trim();
      if (targetSubjId && subjectOptions.some((o) => o.id === targetSubjId)) {
        setSelectedSubject(targetSubjId);
      } else if (fullEntry.subject) {
        const matched = subjectOptions.find(
          (o) => o.name.toLowerCase().includes(fullEntry.subject.toLowerCase().split(" ")[0])
        );
        if (matched) setSelectedSubject(matched.id);
      }

      setEditingId(null);
      setBookName(fullEntry.bookName || (catalogBoard === "bseb" ? "SCERT Bihar Board" : "NCERT"));
      setLessonTitle(fullEntry.lessonTitle || "");
      const clonedPages: LucentNotePage[] = (fullEntry.pages || []).map((pg: any, idx: number) => {
        const subTitle = pg.subtopic || pg.topicName || pg.title || `Subtopic ${idx + 1}`;
        return {
          id: `clone_pg_${Date.now()}_${idx}`,
          pageNo: String(pg.pageNo || idx + 1),
          subtopic: subTitle,
          topicName: subTitle,
          title: subTitle,
          content: pg.chunkNotes || pg.content || "",
          chunkNotes: pg.chunkNotes || pg.content || "",
          htmlNotes: pg.htmlNotes || formatSamsungNotesToHtml(pg.chunkNotes || ""),
          mcqs: Array.isArray(pg.mcqs) ? pg.mcqs : [],
        };
      });
      setPages(
        clonedPages.length > 0
          ? clonedPages
          : [{ id: Date.now().toString(), pageNo: "1", subtopic: "", topicName: "", content: "", chunkNotes: "", htmlNotes: "", mcqs: [] }]
      );
      setActiveSubtopicPageIdx(0);
      setShowDefaultCatalog(false);
      toast.success(`"${fullEntry.lessonTitle}" (${clonedPages.length} subtopics) editor me load ho gaya! Edit karke Save karein.`);
    } catch (err: any) {
      toast.error(err?.message || "Default chapter load karne me samasya aayi.");
    } finally {
      setLoadingDefaultLessonId(null);
    }
  };

  // Subscribe to real-time school notes when in school mode
  useEffect(() => {
    if (isSchoolMode && schoolId) {
      const unsub = subscribeToSchoolCurriculumNotes(schoolId, (notes) => {
        setNotesList(notes);
      });
      return () => unsub();
    } else if (localSettings?.lucentNotes) {
      setNotesList(localSettings.lucentNotes);
    }
  }, [schoolId, isSchoolMode, localSettings?.lucentNotes]);

  // Reset form helper
  const handleResetForm = () => {
    setEditingId(null);
    setBookName("");
    setBoard("");
    setActiveSubtopicPageIdx(0);
    if (activeMasterLesson) {
      applyMasterTopicToPages(activeMasterLesson, activeMasterTopic);
    } else {
      setLessonTitle("");
      setPages([{ id: Date.now().toString(), pageNo: "1", subtopic: "", topicName: "", content: "", chunkNotes: "", htmlNotes: "", mcqs: [] }]);
    }
  };

  // Save handler
  const handleSave = async () => {
    const effectiveLessonTitle = (activeMasterLesson?.title || lessonTitle || "").trim();
    if (!effectiveLessonTitle) {
      toast.error("Pehle Subjects & Lessons se Lesson chunein ya Chapter title daalein.");
      return;
    }

    const processedPages = pages.map((p, idx) => {
      const subName = String((p as any).subtopic || (p as any).topicName || (p as any).title || "").trim();
      const normalizedMcqs = (p.mcqs || []).map((m: any) => ({
        ...m,
        subtopic: subName || `Subtopic ${idx + 1}`,
        topic:
          m.topic && String(m.topic).trim().toLowerCase() !== "general"
            ? String(m.topic).trim()
            : subName || activeMasterTopic?.title || `Subtopic ${idx + 1}`,
        topicTitle: activeMasterTopic?.title || undefined,
        lessonTitle: effectiveLessonTitle,
      }));
      if (isSchoolMode) {
        const plain = (p.chunkNotes || p.content || "").trim();
        const html = p.htmlNotes?.trim() || formatSamsungNotesToHtml(plain);
        return {
          ...p,
          subtopic: subName || undefined,
          topicName: subName || undefined,
          title: subName || undefined,
          topicTitle: activeMasterTopic?.title || undefined,
          mcqs: normalizedMcqs,
          chunkNotes: plain,
          content: plain,
          htmlNotes: html,
        };
      }
      return {
        ...p,
        subtopic: subName || undefined,
        topicName: subName || undefined,
        title: subName || undefined,
        mcqs: normalizedMcqs,
      };
    });

    const validPages = processedPages.filter(p =>
      String(p.pageNo || "").trim() &&
      (p.chunkNotes?.trim() || p.htmlNotes?.trim() || (p.mcqs && p.mcqs.length > 0) ||
       (p as any).videoUrl?.trim() || (p as any).pdfUrl?.trim() || (p as any).audioUrl?.trim() || (p as any).subtopic?.trim())
    );
    if (validPages.length === 0) {
      toast.error("Kam se kam ek subtopic/page ke notes, media ya MCQ add karein.");
      return;
    }

    setIsSaving(true);
    const titleTrimmed = effectiveLessonTitle;
    const classLabel =
      matchedSchoolClass?.name ||
      classSelectOptions.find((t) => t.id === selectedClass)?.label ||
      (/^(Nursery|LKG|UKG)/i.test(selectedClass) ? selectedClass : `Class ${selectedClass}`);
    const subjLabel = subjectOptions.find(o => o.id === selectedSubject)?.name || selectedSubject;
    const derivedSubtopics = validPages
      .map((p: any, idx: number) => p.subtopic || p.topicName || p.title || `Subtopic ${idx + 1}`)
      .filter(Boolean);

    try {
      const entryId = editingId || (isSchoolMode ? `sch_${schoolId}_${Date.now()}` : Date.now().toString());
      const nowIso = new Date().toISOString();

      const newEntry: LucentNoteEntry = {
        id: entryId,
        subject: selectedSubject,
        subjectName: subjLabel,
        bookName: bookName.trim() || undefined,
        classLevel: selectedClass,
        // Board is ONLY saved if Super Admin set it; School entries have no board lock
        board: isSuperAdmin ? (board || undefined) : undefined,
        lessonId: activeMasterLesson?.id || undefined,
        lessonTitle: titleTrimmed,
        topicId: activeMasterTopic?.id || undefined,
        topicTitle: activeMasterTopic?.title || undefined,
        subtopics: derivedSubtopics,
        pages: validPages,
        schoolId: isSchoolMode ? schoolId : undefined,
        schoolName: isSchoolMode ? (schoolName || "School") : undefined,
        createdRole: isSchoolMode ? "SCHOOL_ADMIN" : "SUPERADMIN",
        isSchoolCustom: isSchoolMode,
        updatedAt: nowIso,
        createdAt: editingId ? (notesList.find(n => n.id === editingId)?.createdAt || nowIso) : nowIso,
      };

      if (isSchoolMode && schoolId) {
        // Save in school isolated database
        await saveSchoolCurriculumNote(schoolId, newEntry);
        // Also sync MCQs to revision hub
        syncClassNotesMcqsToRevisionHub(newEntry, subjLabel).catch(console.error);

        // Update local list
        setNotesList(prev => {
          const idx = prev.findIndex(n => n.id === entryId);
          return idx >= 0 ? prev.map(n => n.id === entryId ? newEntry : n) : [newEntry, ...prev];
        });
      } else {
        // Super admin mode
        let updated: LucentNoteEntry[];
        if (editingId) {
          updated = (localSettings?.lucentNotes || []).map((n: LucentNoteEntry) => n.id === editingId ? newEntry : n);
        } else {
          updated = [...(localSettings?.lucentNotes || []), newEntry];
        }
        if (saveLucentEntryDirectly) {
          await saveLucentEntryDirectly(updated, `✅ Saved → ${classLabel} — ${titleTrimmed}!`);
        } else {
          await saveLucentEntryDirect(newEntry);
        }
        syncClassNotesMcqsToRevisionHub(newEntry, subjLabel).catch(console.error);
        setNotesList(updated);
      }

      const msg = editingId ? `✏️ Updated: ${classLabel} — ${titleTrimmed}` : `✅ Saved: ${classLabel} — ${titleTrimmed}`;
      setSuccessToast(msg);
      setTimeout(() => setSuccessToast(null), 4000);
      setEditingId(entryId);
    } catch (err: any) {
      toast.error(`Save error: ${err?.message || "Failed to save"}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete handler
  const handleDelete = async (entry: LucentNoteEntry) => {
    if (confirmDeleteNoteId !== entry.id) {
      setConfirmDeleteNoteId(entry.id);
      return;
    }
    setConfirmDeleteNoteId(null);
    if (editingId === entry.id) setEditingId(null);

    try {
      if (isSchoolMode && schoolId) {
        await deleteSchoolCurriculumNote(schoolId, entry.id);
        setNotesList(prev => prev.filter(n => n.id !== entry.id));
      } else {
        const updated = (localSettings?.lucentNotes || []).filter((n: LucentNoteEntry) => n.id !== entry.id);
        await deleteLucentEntry(entry.id);
        if (saveLucentEntryDirectly) {
          await saveLucentEntryDirectly(updated, `🗑️ "${entry.lessonTitle}" deleted!`);
        }
        setNotesList(updated);
      }
      setSuccessToast(`🗑️ "${entry.lessonTitle}" deleted!`);
      toast.success(`"${entry.lessonTitle}" deleted!`);
      setTimeout(() => setSuccessToast(null), 3000);
    } catch (err: any) {
      toast.error(`Delete error: ${err?.message || "Failed"}`);
    }
  };

  // Filter notes list: In school mode, only show school notes
  const displayedNotes = notesList
    .filter(n => !isSchoolMode || n.schoolId === schoolId)
    .filter(n => filterClass === "ALL" || n.classLevel === filterClass)
    .filter(n => filterSubject === "ALL" || n.subject === filterSubject)
    .filter(n => filterBook === "ALL" || n.bookName === filterBook);

  const uniqueClasses = Array.from(new Set(notesList.filter(n => !isSchoolMode || n.schoolId === schoolId).map(n => n.classLevel).filter(Boolean))).sort();
  const uniqueSubjects = Array.from(new Set(notesList.filter(n => !isSchoolMode || n.schoolId === schoolId).map(n => n.subject).filter(Boolean))).sort();
  const uniqueBooks = Array.from(new Set(notesList.filter(n => !isSchoolMode || n.schoolId === schoolId).map(n => n.bookName).filter(Boolean))).sort();

  // If in school mode and school does NOT have Elite plan, show upgrade wall
  if (isSchoolMode && !isElite) {
    return (
      <div className="w-full min-w-0 max-w-4xl mx-auto bg-white p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 animate-in slide-in-from-right overflow-x-hidden">
        <div className="flex items-center gap-2.5 sm:gap-3 mb-5 pb-3.5 sm:pb-4 border-b border-slate-100 min-w-0">
          {onBack && (
            <button onClick={onBack} className="bg-slate-100 p-2 rounded-full hover:bg-slate-200 shrink-0 cursor-pointer">
              <ArrowLeft size={20} />
            </button>
          )}
          <div className="flex-1 min-w-0">
            <h3 className="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2 flex-wrap leading-tight">
              <Crown className="text-amber-500 shrink-0" size={22} />
              <span>Class 1-12 Notes Manager</span>
            </h3>
            <p className="text-xs text-slate-500 font-medium break-words">{schoolName || "School"} Curriculum & Content Desk</p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/10 via-amber-50 to-orange-500/10 border-2 border-amber-300 rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-amber-500/30">
            <Crown size={32} />
          </div>
          <div className="space-y-1">
            <span className="px-3 py-1 bg-amber-200/80 text-amber-900 rounded-full text-[11px] font-black uppercase tracking-wider">
              👑 Elite School Plan Required
            </span>
            <h4 className="text-xl sm:text-2xl font-black text-slate-900 mt-2">
              Custom School Curriculum &amp; Notes Manager
            </h4>
            <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
              Apne school ke students ke liye Class 1 se 12 tak ka subject-wise custom notes, Video lectures, Audio studio, PDF books aur MCQs add karne ke liye <strong>School Elite Subscription (2× Price)</strong> activate karein.
            </p>
          </div>

          {/* Pricing Highlight */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto text-left pt-2">
            <div className="bg-white border border-amber-200 rounded-2xl p-3.5 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Basic Elite</p>
              <p className="text-lg font-black text-slate-800">₹1,999<span className="text-xs font-normal text-slate-500">/mo</span></p>
              <p className="text-[10px] text-emerald-600 font-bold mt-1">200 Students + Custom Notes</p>
            </div>
            <div className="bg-white border-2 border-amber-400 rounded-2xl p-3.5 shadow-sm relative">
              <span className="absolute -top-2 right-2 bg-amber-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full">POPULAR</span>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Standard Elite</p>
              <p className="text-lg font-black text-slate-800">₹3,999<span className="text-xs font-normal text-slate-500">/mo</span></p>
              <p className="text-[10px] text-emerald-600 font-bold mt-1">500 Students + Custom Notes</p>
            </div>
            <div className="bg-white border border-amber-200 rounded-2xl p-3.5 shadow-sm">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Pro Elite</p>
              <p className="text-lg font-black text-slate-800">₹7,999<span className="text-xs font-normal text-slate-500">/mo</span></p>
              <p className="text-[10px] text-emerald-600 font-bold mt-1">2000 Students + Full Elite</p>
            </div>
          </div>

          <div className="bg-white/80 border border-amber-200 rounded-2xl p-4 text-xs text-slate-700 max-w-xl mx-auto text-left space-y-1.5">
            <p className="font-bold text-amber-900">✨ Elite Plan Features:</p>
            <p>• Har school ka apna isolated curriculum data — koi doosra school nahi dekh payega.</p>
            <p>• School students ko direct custom reader milega bina kisi board confusion ke.</p>
            <p>• School teachers aur principal direct live study rooms bana sakenge.</p>
            <p>• <strong>Default Fallback:</strong> Agar school custom notes nahi daalta, to students NSTA Super Admin ka default content padh sakenge.</p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hello Super Admin, I want to upgrade school "${schoolName || 'My School'}" (ID: ${schoolId}) to the Elite Plan (2x Price) to unlock Class 1-12 Custom Notes, MCQ, PDF & Video Manager.`)}`}
              target="_blank"
              rel="noreferrer"
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-sm shadow-lg shadow-emerald-600/30 flex items-center gap-2 cursor-pointer"
            >
              👑 Contact Super Admin for Elite Upgrade
            </a>
            {onBack && (
              <button
                onClick={onBack}
                className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-sm cursor-pointer"
              >
                Back to Dashboard
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 max-w-5xl mx-auto bg-white p-3 sm:p-5 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 animate-in slide-in-from-right overflow-x-hidden">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed top-4 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-md z-50 bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-xl font-bold text-xs sm:text-sm flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 size={18} className="shrink-0" />
          <span className="min-w-0 break-words">{successToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 sm:pb-4 border-b border-green-100 min-w-0 flex-wrap sm:flex-nowrap">
        {onBack && (
          <button onClick={onBack} className="bg-slate-100 p-2 rounded-full hover:bg-slate-200 cursor-pointer shrink-0">
            <ArrowLeft size={20} />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <h3 className="text-lg sm:text-xl font-black text-green-800 leading-tight">Class 1-12 Notes Manager</h3>
            {isSchoolMode && (
              <span className="inline-flex items-center max-w-full px-2.5 py-0.5 bg-green-100 text-green-800 border border-green-300 rounded-full text-[10px] font-black uppercase truncate">
                🏫 {schoolName || "School"} Custom Curriculum
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5 break-words">
            {isSchoolMode
              ? `${schoolName || 'School'} curriculum notes — Class 1 se 12 tak ka custom content add karein`
              : "School curriculum notes — Class 1 se 12 tak ka content add karein"}
          </p>
        </div>
        {editingId && (
          <button
            onClick={handleResetForm}
            className="flex items-center gap-1 bg-amber-100 text-amber-700 border border-amber-300 px-3 py-1.5 rounded-lg text-xs font-black hover:bg-amber-200 cursor-pointer shrink-0"
          >
            ✕ Cancel Edit
          </button>
        )}
      </div>

      {editingId && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-3 py-2 text-xs font-bold text-amber-800 flex items-center gap-2 mb-3">
          <span className="text-base shrink-0">✏️</span>
          <span className="min-w-0 break-words">Edit Mode — changes save karne par purana entry replace ho jayega</span>
        </div>
      )}

      <div className="space-y-4 min-w-0 w-full">
        {/* Banner */}
        <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-xs text-green-800 leading-relaxed break-words">
          <strong>{isCoaching ? "Coaching Module Notes Mode:" : "Class Notes Mode:"}</strong>{" "}
          {isCoaching
            ? "Apne coaching batches aur custom subjects ke chapter-wise notes, PDFs aur MCQs yahan add karein."
            : "Class 1 se 12 tak subject-wise, chapter-wise notes yahan add karein. Students ko direct Samsung Notes style clean reader aur calm voiceover milega."}
        </div>

        {/* Class/Batch + Subject Row + Custom Subject Add */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
          <div className="min-w-0">
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
              {isCoaching ? "🎯 Batch / Course" : "🎓 Class"}
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full min-w-0 max-w-full p-2 border border-green-300 rounded-lg text-sm outline-none focus:border-green-500 bg-white font-bold"
            >
              {classSelectOptions.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">📗 Subject</label>
              <div className="flex items-center gap-2 shrink-0">
                {subjectOptions.length > 0 && (
                  <button
                    type="button"
                    onClick={handleDeleteSelectedSubject}
                    title="Delete selected subject"
                    className="text-[10px] font-black text-rose-600 hover:text-rose-800 flex items-center gap-0.5 cursor-pointer"
                  >
                    <Trash2 size={11} /> Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAddSubjectBox((v) => !v)}
                  className="text-[10px] font-black text-emerald-700 hover:text-emerald-900 flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus size={11} /> {showAddSubjectBox ? "Band Karein" : "Naya Subject"}
                </button>
              </div>
            </div>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full min-w-0 max-w-full p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-green-500 bg-white"
            >
              {subjectOptions.length === 0 ? (
                <option value="">Koi subject nahi — "Naya Subject" se add karein</option>
              ) : (
                subjectOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.name}</option>
                ))
              )}
            </select>
            {showAddSubjectBox && (
              <div className="mt-2 flex items-center gap-1.5 min-w-0">
                <input
                  type="text"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomSubject();
                    }
                  }}
                  placeholder={isCoaching ? "e.g. Organic Chemistry, Polity, Reasoning..." : "e.g. Computer, GK, Moral Science..."}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-emerald-300 rounded-lg outline-none focus:border-emerald-500 bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSubject}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-lg cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Default Class 1-10 NCERT / SCERT Catalog Browser (School Mode only) */}
        {!isCoaching && Number(selectedClass) >= 1 && Number(selectedClass) <= 10 && (
          <div className="border border-indigo-200 rounded-2xl bg-indigo-50/50 overflow-hidden min-w-0 w-full">
            <button
              type="button"
              onClick={() => setShowDefaultCatalog((v) => !v)}
              className="w-full min-w-0 px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-indigo-50 transition cursor-pointer"
            >
              <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1 overflow-hidden">
                <BookOpen size={15} className="text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-indigo-950 leading-snug break-words sm:truncate">
                    Default Class {selectedClass} NCERT / SCERT Syllabus ({defaultCatalogLessons.length} Lessons)
                  </p>
                  <p className="text-[10px] text-indigo-700 leading-snug line-clamp-2 sm:truncate">
                    Pahle se bhare Lessons, Subtopics aur 8-format MCQs dekhein ya &quot;Customize&quot; karke apne school ka version banayein
                  </p>
                </div>
              </div>
              {showDefaultCatalog ? (
                <ChevronUp size={16} className="text-indigo-600 shrink-0" />
              ) : (
                <ChevronDown size={16} className="text-indigo-600 shrink-0" />
              )}
            </button>

            {showDefaultCatalog && (
              <div className="px-3 sm:px-3.5 pb-3.5 pt-2 border-t border-indigo-200/70 space-y-2.5 bg-white/80 min-w-0">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <div className="flex items-center rounded-lg border border-indigo-200 bg-white p-0.5 text-[11px] font-bold shrink-0">
                    <button
                      type="button"
                      onClick={() => setCatalogBoard("cbse")}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        catalogBoard === "cbse" ? "bg-indigo-600 text-white" : "text-slate-600"
                      }`}
                    >
                      CBSE / NCERT
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatalogBoard("bseb")}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        catalogBoard === "bseb" ? "bg-amber-600 text-white" : "text-slate-600"
                      }`}
                    >
                      BSEB / SCERT
                    </button>
                  </div>

                  <select
                    value={catalogSubjectFilter}
                    onChange={(e) => setCatalogSubjectFilter(e.target.value)}
                    className="w-full sm:w-auto min-w-0 max-w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 bg-white outline-none"
                  >
                    <option value="ALL">Sab Subjects</option>
                    {subjectOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.name}</option>
                    ))}
                  </select>

                  <div className="relative flex-1 min-w-0 w-full sm:min-w-[140px]">
                    <Search size={12} className="absolute left-2.5 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Lesson ya Subtopic khojein..."
                      className="w-full min-w-0 pl-7 pr-2.5 py-1.5 border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-400 bg-white"
                    />
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 min-w-0">
                  {defaultCatalogLessons.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Is filter ke liye koi default lesson nahi mila.
                    </p>
                  ) : (
                    defaultCatalogLessons.map((stub) => (
                      <div
                        key={stub.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition min-w-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-slate-800 break-words sm:truncate">
                            {stub.lessonTitle}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 break-words sm:truncate">
                            {stub.subject} · {stub.pages?.length || 0} Subtopics: {(stub.subtopics || []).slice(0, 3).join(", ")}
                            {(stub.subtopics?.length || 0) > 3 ? "…" : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={loadingDefaultLessonId === stub.id}
                          onClick={() => handleCloneDefaultLesson(stub)}
                          className="w-full sm:w-auto justify-center px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[10px] font-black flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Copy size={11} />
                          {loadingDefaultLessonId === stub.id ? "Loading..." : "Customize / Edit"}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Board Selector: ONLY shown for Super Admin, completely omitted for School ERP */}
        {isSuperAdmin && (
          <div>
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">🏫 Board</label>
            <div className="flex gap-2 flex-wrap">
              {([
                ["", "🌐 Sab Boards"],
                ["NCERT_EN", "📘 NCERT English"],
                ["NCERT_HI", "📗 NCERT Hindi"],
                ["BSEB", "🟠 BSEB"]
              ] as const).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setBoard(val)}
                  className={`flex-1 py-2 px-2 rounded-lg border-2 text-[11px] font-black transition-all cursor-pointer ${
                    board === val
                      ? val === ""
                        ? "bg-slate-700 border-slate-700 text-white"
                        : val === "NCERT_EN"
                        ? "bg-blue-600 border-blue-600 text-white"
                        : val === "NCERT_HI"
                        ? "bg-purple-600 border-purple-600 text-white"
                        : "bg-green-600 border-green-600 text-white"
                      : "bg-white border-slate-200 text-slate-500 hover:border-slate-400"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <p className="text-[9px] text-slate-400 font-bold mt-1">
              ⚠️ Board select karne par sirf us board ke students ko dikhai dega. "Sab Boards" choose karne par sab ko dikhai dega.
            </p>
          </div>
        )}

        {/* Book Name */}
        <div className="min-w-0">
          <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">📚 Book Name (Optional)</label>
          <input
            type="text"
            list="class-book-name-list"
            value={bookName}
            onChange={(e) => setBookName(e.target.value)}
            className="w-full min-w-0 p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-green-500"
            placeholder="e.g. NCERT, RD Sharma, Lakhmir Singh, School Syllabus..."
          />
          <datalist id="class-book-name-list">
            <option value="NCERT" />
            <option value="RD Sharma" />
            <option value="RS Aggarwal" />
            <option value="Lakhmir Singh" />
            <option value="HC Verma" />
            <option value="School Syllabus" />
          </datalist>
          <p className="text-[10px] text-green-700 mt-1">Khaali chhodne par default class reader mein jayega.</p>
        </div>

        {/* Connected Lesson & Topic Selectors from Subjects & Lessons (School Mode) */}
        {isSchoolMode ? (
          <div className="p-3 sm:p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3 min-w-0 w-full">
            <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-emerald-900 break-words">
                  🔗 Connected to Subjects &amp; Lessons ({matchingMasterLessons.length} Lessons found)
                </p>
                <p className="text-[10px] text-emerald-700 leading-snug break-words mt-0.5">
                  Class, Subject, Lesson aur Topic chunein — uske sabhi Subtopics alag-alag Page ke roop me neeche khul jayenge!
                </p>
              </div>
              {matchingMasterLessons.length === 0 && (
                <button
                  type="button"
                  disabled={seedingMasterLessons}
                  onClick={handleQuickSeedMasterLessons}
                  className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black cursor-pointer shrink-0 text-center"
                >
                  {seedingMasterLessons ? "Importing..." : "📚 Auto-Load NCERT Lessons & Subtopics"}
                </button>
              )}
            </div>

            {matchingMasterLessons.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[10px] font-bold text-slate-600 uppercase">
                      📖 Lesson (NCERT + School Live) *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickAddLessonBox((v) => !v)}
                      className="text-[10px] font-black text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
                    >
                      {showQuickAddLessonBox ? "Band Karein" : "+ Naya Lesson"}
                    </button>
                  </div>
                  <select
                    value={selectedMasterLessonId}
                    onChange={(e) => {
                      const nextLes = matchingMasterLessons.find((l) => l.id === e.target.value) || null;
                      setSelectedMasterLessonId(e.target.value);
                      const firstTopic = nextLes?.topics?.[0] || null;
                      setSelectedMasterTopicId(firstTopic?.id || "");
                      if (nextLes) applyMasterTopicToPages(nextLes, firstTopic);
                    }}
                    className="w-full min-w-0 max-w-full p-2 border border-emerald-300 rounded-lg text-sm font-bold bg-white text-slate-900 outline-none focus:border-emerald-600"
                  >
                    {matchingMasterLessons.map((les) => (
                      <option key={les.id} value={les.id}>
                        L-{les.lessonNumber}: {les.title} ({les.source === "ncert_default" && les.isVirtualDefault ? "NCERT" : "School"} · {les.topics?.length || 0} Topics)
                      </option>
                    ))}
                  </select>
                  {showQuickAddLessonBox && (
                    <div className="mt-2 flex items-center gap-1.5 min-w-0">
                      <input
                        type="text"
                        value={quickMasterLessonText}
                        onChange={(e) => setQuickMasterLessonText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleQuickAddLessonToMaster();
                          }
                        }}
                        placeholder="School ka naya Lesson naam likhein..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-emerald-300 rounded-lg bg-white text-slate-900 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleQuickAddLessonToMaster()}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-lg cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[10px] font-bold text-slate-600 uppercase">
                      🏷️ Topic Chunein *
                    </label>
                    {activeMasterLesson && (
                      <button
                        type="button"
                        onClick={() => setShowQuickAddTopicBox((v) => !v)}
                        className="text-[10px] font-black text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
                      >
                        {showQuickAddTopicBox ? "Band Karein" : "+ Naya Topic"}
                      </button>
                    )}
                  </div>
                  {activeMasterTopics.length > 0 ? (
                    <select
                      value={selectedMasterTopicId}
                      onChange={(e) => {
                        const nextTop = activeMasterTopics.find((t) => t.id === e.target.value) || null;
                        setSelectedMasterTopicId(e.target.value);
                        if (activeMasterLesson) applyMasterTopicToPages(activeMasterLesson, nextTop);
                      }}
                      className="w-full min-w-0 max-w-full p-2 border border-emerald-300 rounded-lg text-sm font-bold bg-white text-slate-900 outline-none focus:border-emerald-600"
                    >
                      {activeMasterTopics.map((top, tIdx) => (
                        <option key={top.id} value={top.id}>
                          {tIdx + 1}. {top.title} ({top.subtopics?.length || 0} Subtopics)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                      Is Lesson me koi Topic nahi hai — upar &quot;+ Naya Topic&quot; se turant add karein.
                    </div>
                  )}
                  {showQuickAddTopicBox && activeMasterLesson && (
                    <div className="mt-2 flex items-center gap-1.5 min-w-0">
                      <input
                        type="text"
                        value={quickMasterTopicText}
                        onChange={(e) => setQuickMasterTopicText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleQuickAddTopicToMasterLesson();
                          }
                        }}
                        placeholder="Naya Topic naam likhein..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-emerald-300 rounded-lg bg-white text-slate-900 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleQuickAddTopicToMasterLesson()}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-lg cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-bold text-slate-500 uppercase leading-snug break-words">
                    📖 Lesson Title (Naya School Lesson add karein — Classes &amp; Sections me auto-sync hoga)
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    className="flex-1 min-w-0 p-2 border border-slate-200 bg-white rounded-lg text-sm outline-none focus:border-green-500 font-medium"
                    placeholder="e.g. Chapter 1: Reflection of Light"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!lessonTitle.trim()) {
                        toast.error("Pehle Lesson ka naam likhein");
                        return;
                      }
                      setQuickMasterLessonText(lessonTitle.trim());
                      void (async () => {
                        const selOpt = subjectOptions.find((o) => o.id === selectedSubject);
                        const subjLabel = String(selOpt?.name || selectedSubject).replace(/\(.*?\)/g, "").trim();
                        const now = new Date().toISOString();
                        const defaultTopicId = `top_${Date.now()}_1`;
                        const newLesson: SubjectLessonPlan = {
                          id: `les_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                          schoolId: schoolId || "default",
                          classId: matchedSchoolClass?.id || selectedClass,
                          className: matchedSchoolClass?.name || (/^(Nursery|LKG|UKG)$/i.test(selectedClass) ? selectedClass : `Class ${selectedClass}`),
                          subjectName: subjLabel || selectedSubject,
                          lessonNumber: 1,
                          title: lessonTitle.trim(),
                          topics: [{ id: defaultTopicId, title: "Core Topics", order: 1, subtopics: [] }],
                          source: "school_custom",
                          createdAt: now,
                          updatedAt: now,
                        };
                        const nextAll = [...masterLessons, newLesson];
                        setMasterLessons(nextAll);
                        if (schoolId) await saveCurriculumLessons(schoolId, nextAll);
                        setSelectedMasterLessonId(newLesson.id);
                        setSelectedMasterTopicId(defaultTopicId);
                        applyMasterTopicToPages(newLesson, newLesson.topics[0]);
                        toast.success(`Lesson "${newLesson.title}" Master Syllabus me add ho gaya!`);
                      })();
                    }}
                    className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shrink-0 cursor-pointer"
                  >
                    + Sync Lesson
                  </button>
                </div>
              </div>
            )}

            {/* Quick sync add Subtopic directly into Master Topic */}
            {activeMasterLesson && activeMasterTopic && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1 min-w-0">
                <input
                  type="text"
                  value={quickMasterSubtopicText}
                  onChange={(e) => setQuickMasterSubtopicText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleQuickAddSubtopicToMasterTopic();
                    }
                  }}
                  placeholder={`"${activeMasterTopic.title}" me naya Subtopic Page jodein...`}
                  className="flex-1 min-w-0 w-full px-2.5 py-1.5 text-xs border border-emerald-200 rounded-lg bg-white text-slate-800 outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => void handleQuickAddSubtopicToMasterTopic()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shrink-0 cursor-pointer w-full sm:w-auto text-center"
                >
                  + Subtopic Page
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="min-w-0">
            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">📖 Chapter / Lesson Title *</label>
            <input
              type="text"
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              className="w-full min-w-0 p-2 border border-slate-200 rounded-lg text-sm outline-none focus:border-green-500 font-medium"
              placeholder="e.g. Chapter 1: Cell Structure, Chapter 5: Gravitation..."
            />
          </div>
        )}

        {/* Subtopics as Dedicated Pages */}
        <div className="space-y-2.5 min-w-0 w-full">
          <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
            <label className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1.5 min-w-0">
              <Layers size={12} className="text-green-700 shrink-0" />
              <span className="break-words">
                Subtopic Pages ({pages.length}) {activeMasterTopic ? `· Topic: ${activeMasterTopic.title}` : ""}
              </span>
            </label>
            {(!isSchoolMode || !activeMasterTopic) && (
              <button
                type="button"
                onClick={() => {
                  setPages(prev => [
                    ...prev,
                    {
                      id: Date.now().toString(),
                      pageNo: String(prev.length + 1),
                      subtopic: `Subtopic ${prev.length + 1}`,
                      topicName: `Subtopic ${prev.length + 1}`,
                      title: `Subtopic ${prev.length + 1}`,
                      content: "",
                      chunkNotes: "",
                      htmlNotes: "",
                      mcqs: []
                    }
                  ]);
                  setActiveSubtopicPageIdx(pages.length);
                }}
                className="text-[10px] font-black text-green-700 bg-green-50 border border-green-200 px-2.5 py-1 rounded-lg hover:bg-green-100 cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Plus size={11} /> + Subtopic / Page Jodein
              </button>
            )}
          </div>

          {/* Dedicated Page Tabs — 1 Page per Subtopic */}
          {pages.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 w-full max-w-full min-w-0">
              {pages.map((p, i) => {
                const isSelected = activeSubtopicPageIdx === i;
                const hasContent = Boolean(
                  p.chunkNotes?.trim() ||
                    p.htmlNotes?.trim() ||
                    (p.mcqs && p.mcqs.length > 0) ||
                    (p as any).pdfUrl ||
                    (p as any).videoUrl ||
                    (p as any).audioUrl
                );
                return (
                  <button
                    key={p.id || i}
                    type="button"
                    onClick={() => setActiveSubtopicPageIdx(i)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap shrink-0 cursor-pointer transition border max-w-[240px] truncate ${
                      isSelected
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : hasContent
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                        : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                    }`}
                  >
                    Page {i + 1}: {(p as any).subtopic || (p as any).topicName || `Subtopic ${i + 1}`}
                    {Array.isArray(p.mcqs) && p.mcqs.length > 0 ? ` (${p.mcqs.length} Q)` : ""}
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-3 min-w-0 w-full">
            {pages.map((pg, pgIdx) => {
              if (pgIdx !== Math.min(activeSubtopicPageIdx, Math.max(0, pages.length - 1))) {
                return null;
              }
              return (
              <div
                key={pg.id}
                id={`curr-pg-${pg.id || pgIdx}`}
                className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 sm:p-3 space-y-2.5 relative min-w-0 w-full"
              >
                {pages.length > 1 && (!isSchoolMode || !activeMasterTopic) && (
                  <button
                    type="button"
                    onClick={() => {
                      const u = [...pages];
                      u.splice(pgIdx, 1);
                      setPages(u);
                      setActiveSubtopicPageIdx(Math.max(0, pgIdx - 1));
                    }}
                    className="absolute top-2 right-2 p-1 text-red-400 hover:text-red-600 rounded cursor-pointer"
                    title="Delete Subtopic / Page"
                  >
                    <Trash2 size={13} />
                  </button>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 pr-6 min-w-0">
                  <div className="col-span-2 sm:col-span-6 min-w-0">
                    <label className="text-[9px] font-bold text-emerald-700 uppercase block mb-1">
                      Subtopic Title (Topic Name)
                    </label>
                    <input
                      type="text"
                      value={(pg as any).subtopic || (pg as any).topicName || (pg as any).title || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const u = [...pages];
                        u[pgIdx] = {
                          ...u[pgIdx],
                          subtopic: val,
                          topicName: val,
                          title: val,
                        };
                        setPages(u);
                      }}
                      className="w-full p-1.5 border border-emerald-200 bg-white rounded text-xs font-bold text-slate-800 outline-none focus:border-green-500"
                      placeholder={`e.g. Introduction / Key Formula (Subtopic ${pgIdx + 1})`}
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-3 min-w-0">
                    <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Page No.</label>
                    <input
                      type="text"
                      value={pg.pageNo}
                      onChange={(e) => {
                        const u = [...pages];
                        u[pgIdx] = { ...u[pgIdx], pageNo: e.target.value };
                        setPages(u);
                      }}
                      className="w-full min-w-0 p-1.5 border border-slate-200 rounded text-sm outline-none focus:border-green-500 bg-white"
                      placeholder="1"
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-3 min-w-0">
                    <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Date</label>
                    <input
                      type="date"
                      value={pg.date || ""}
                      onChange={(e) => {
                        const u = [...pages];
                        u[pgIdx] = { ...u[pgIdx], date: e.target.value };
                        setPages(u);
                      }}
                      className="w-full min-w-0 p-1.5 border border-slate-200 rounded text-xs outline-none focus:border-green-500 bg-white"
                    />
                  </div>
                </div>

                {isSchoolMode ? (
                  /* Professional Notebook Editor (Samsung Notes / Gemini Format) - NO RAW HTML */
                  <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-2.5 sm:p-3 space-y-2 min-w-0 w-full overflow-hidden">
                    <div className="flex items-center justify-between flex-wrap gap-2 min-w-0">
                      <label className="text-[10px] font-black text-emerald-800 uppercase flex items-center gap-1.5 min-w-0">
                        <Sparkles size={13} className="text-emerald-600 shrink-0" />
                        <span className="break-words">Professional Notebook Notes (Samsung Notes / Gemini Format)</span>
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewModeByPage(prev => ({ ...prev, [pg.id]: !prev[pg.id] }))}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition cursor-pointer"
                        >
                          {previewModeByPage[pg.id] ? "✏️ Edit Mode" : "👁️ Live Notebook Preview"}
                        </button>
                      </div>
                    </div>

                    {!previewModeByPage[pg.id] ? (
                      <>
                        {/* Formatting Quick Insert Toolbar */}
                        <div className="flex items-center gap-1.5 flex-wrap pb-1">
                          <span className="text-[9px] font-bold text-slate-400">Quick Insert:</span>
                          <button
                            type="button"
                            onClick={() => {
                              const curr = pg.chunkNotes || "";
                              const u = [...pages];
                              const newText = curr + (curr ? "\n\n" : "") + "# Chapter Title\n";
                              u[pgIdx] = { ...u[pgIdx], chunkNotes: newText, content: newText, htmlNotes: formatSamsungNotesToHtml(newText) };
                              setPages(u);
                            }}
                            className="text-[10px] font-black bg-white border border-slate-200 px-2 py-0.5 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            + # Title
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const curr = pg.chunkNotes || "";
                              const u = [...pages];
                              const newText = curr + (curr ? "\n\n" : "") + "## Sub Heading\n";
                              u[pgIdx] = { ...u[pgIdx], chunkNotes: newText, content: newText, htmlNotes: formatSamsungNotesToHtml(newText) };
                              setPages(u);
                            }}
                            className="text-[10px] font-black bg-white border border-slate-200 px-2 py-0.5 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            + ## Subtitle
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const curr = pg.chunkNotes || "";
                              const u = [...pages];
                              const newText = curr + " **Important Word** ";
                              u[pgIdx] = { ...u[pgIdx], chunkNotes: newText, content: newText, htmlNotes: formatSamsungNotesToHtml(newText) };
                              setPages(u);
                            }}
                            className="text-[10px] font-black bg-white border border-slate-200 px-2 py-0.5 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            **Bold**
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const curr = pg.chunkNotes || "";
                              const u = [...pages];
                              const newText = curr + (curr ? "\n" : "") + "- Key Point 1\n- Key Point 2\n";
                              u[pgIdx] = { ...u[pgIdx], chunkNotes: newText, content: newText, htmlNotes: formatSamsungNotesToHtml(newText) };
                              setPages(u);
                            }}
                            className="text-[10px] font-black bg-white border border-slate-200 px-2 py-0.5 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            • Bullets
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const curr = pg.chunkNotes || "";
                              const u = [...pages];
                              const newText = curr + (curr ? "\n\n" : "") + "> Important Note: Exam ke liye yeh zaroori hai.\n";
                              u[pgIdx] = { ...u[pgIdx], chunkNotes: newText, content: newText, htmlNotes: formatSamsungNotesToHtml(newText) };
                              setPages(u);
                            }}
                            className="text-[10px] font-black bg-white border border-slate-200 px-2 py-0.5 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            💡 Note Box
                          </button>
                        </div>

                        <textarea
                          value={pg.chunkNotes || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            const u = [...pages];
                            u[pgIdx] = {
                              ...u[pgIdx],
                              chunkNotes: val,
                              content: val,
                              htmlNotes: formatSamsungNotesToHtml(val),
                            };
                            setPages(u);
                          }}
                          className="w-full p-3 border border-emerald-300 rounded-xl text-sm outline-none min-h-[140px] resize-y focus:border-emerald-500 bg-white leading-relaxed text-slate-800 placeholder:text-slate-400 font-sans shadow-inner"
                          placeholder={"Yahan notes likhein ya Gemini / Samsung Notes se copy karke paste karein.\n\n# Cell Structure\nCell sabhi living beings ki basic structural aur functional unit hai.\n\n## Important Types\n* **Prokaryotic Cell**: Bina nucleus ke.\n* **Eukaryotic Cell**: Well-defined nucleus ke saath.\n\n> Note: Mitochondria ko 'Powerhouse of the Cell' kaha jata hai."}
                        />
                        <p className="text-[10px] text-emerald-800 font-medium">
                          ✨ Koi HTML tag likhne ki zaroorat nahi hai. Yeh notes Samsung Notes jaisa clean notebook paper par dikhenge aur calm Text-to-Speech se sunaye jayenge.
                        </p>
                      </>
                    ) : (
                      /* Live Notebook Preview */
                      <div className="bg-white border border-slate-200 rounded-xl p-4 min-h-[120px] shadow-sm">
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2 border-b pb-1">
                          Notebook Preview (Student View)
                        </p>
                        {pg.chunkNotes?.trim() ? (
                          <div
                            className="prose prose-sm max-w-none text-slate-800 leading-relaxed font-sans"
                            dangerouslySetInnerHTML={{ __html: formatSamsungNotesToHtml(pg.chunkNotes) }}
                          />
                        ) : (
                          <p className="text-xs text-slate-400 italic">Abhi koi text nahi likha gaya hai.</p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Read Mode (TTS) */}
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                      <label className="text-[9px] font-black text-amber-700 uppercase block mb-1">
                        📖 Read Mode Notes (TTS ke liye)
                      </label>
                      <textarea
                        value={pg.chunkNotes || ""}
                        onChange={(e) => {
                          const u = [...pages];
                          u[pgIdx] = { ...u[pgIdx], chunkNotes: e.target.value };
                          setPages(u);
                        }}
                        className="w-full p-2 border border-amber-200 rounded text-sm outline-none min-h-[90px] resize-y focus:border-amber-500 bg-white leading-relaxed"
                        placeholder="Plain text notes — students yahan sunenge."
                      />
                    </div>

                    {/* Write Mode (HTML formatted) */}
                    <div className="bg-teal-50 border border-teal-200 rounded-lg p-2.5">
                      <label className="text-[9px] font-black text-teal-700 uppercase block mb-1">
                        🎨 Write Mode Notes (HTML formatted)
                      </label>
                      <textarea
                        value={pg.htmlNotes || ""}
                        onChange={(e) => {
                          const u = [...pages];
                          u[pgIdx] = { ...u[pgIdx], htmlNotes: e.target.value };
                          setPages(u);
                        }}
                        className="w-full p-2 border border-teal-200 rounded text-sm outline-none min-h-[110px] resize-y focus:border-teal-500 bg-white font-mono text-xs"
                        placeholder="<h2>Topic</h2><p>HTML formatted notes — bold, tables, colors sab supported hai.</p>"
                      />
                    </div>
                  </>
                )}

                {/* Media Links */}
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5 space-y-2 min-w-0 w-full">
                  <p className="text-[9px] font-black text-rose-700 uppercase">
                    🎬 Media (Direct App se Upload karein ya Link daalein)
                  </p>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                      <label className="text-[9px] font-bold text-slate-600 uppercase block">
                        ▶ Video (App Upload ya Link)
                      </label>
                      <DirectUploadButton
                        kind="video"
                        compact
                        currentUrl={(pg as any).videoUrl}
                        onUploaded={(url) => {
                          const u = [...pages];
                          u[pgIdx] = { ...u[pgIdx], videoUrl: url } as any;
                          setPages(u);
                        }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                      <label className="text-[9px] font-bold text-slate-600 uppercase block">
                        🎵 Audio (App Upload ya Link)
                      </label>
                      <DirectUploadButton
                        kind="audio"
                        compact
                        currentUrl={(pg as any).audioUrl}
                        onUploaded={(url) => {
                          const u = [...pages];
                          u[pgIdx] = { ...u[pgIdx], audioUrl: url } as any;
                          setPages(u);
                        }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                      <label className="text-[9px] font-bold text-slate-600 uppercase block">
                        📄 PDF (App Upload ya Link)
                      </label>
                      <DirectUploadButton
                        kind="pdf"
                        compact
                        currentUrl={(pg as any).pdfUrl}
                        onUploaded={(url) => {
                          const u = [...pages];
                          u[pgIdx] = { ...u[pgIdx], pdfUrl: url } as any;
                          setPages(u);
                        }}
                      />
                    </div>
                  </div>
                  <p className="text-[8px] text-rose-600">
                    💡 Direct App se Video, Audio ya PDF upload kar sakte hain — ya Google Drive / YouTube link bhi daal sakte hain.
                  </p>
                </div>

                {/* MCQs per subtopic / page */}
                <div className="border-t border-slate-200 pt-2 min-w-0">
                  <SchoolMcqEditor
                    value={(pg.mcqs || []) as any[]}
                    onChange={(mcqs) => {
                      const updated = [...pages];
                      updated[pgIdx] = { ...updated[pgIdx], mcqs };
                      setPages(updated);
                    }}
                    defaultTopic={(pg as any).subtopic || (pg as any).topicName || lessonTitle || "General"}
                    accent="green"
                  />
                </div>
              </div>
              );
            })}
          </div>
        </div>

        {/* Save / Update Button */}
        <button
          onClick={handleSave}
          disabled={isSaving}
          className={`w-full text-white py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shadow-md ${
            editingId ? "bg-amber-600 hover:bg-amber-700" : "bg-green-600 hover:bg-green-700"
          }`}
        >
          <Save size={16} />
          {isSaving ? "Saving…" : editingId ? "✏️ Update Class Notes" : "Save Class Notes"}
        </button>

        {/* History of recently added class notes */}
        <div className="mt-4 pt-4 border-t border-slate-200 min-w-0">
          {/* Filters Row */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mb-3 items-end min-w-0">
            <div className="min-w-0 sm:flex-1 sm:min-w-[100px]">
              <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">
                {isCoaching ? "Batch / Course" : "Class"}
              </label>
              <select
                value={filterClass}
                onChange={(e) => {
                  setFilterClass(e.target.value);
                  setFilterSubject("ALL");
                }}
                className="w-full min-w-0 max-w-full p-1.5 border border-green-200 rounded-lg text-xs outline-none focus:border-green-500 bg-white font-bold"
              >
                <option value="ALL">{isCoaching ? "All Batches" : "All Classes"}</option>
                {classSelectOptions.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            {uniqueSubjects.length > 0 && (
              <div className="min-w-0 sm:flex-1 sm:min-w-[100px]">
                <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">Subject</label>
                <select
                  value={filterSubject}
                  onChange={(e) => setFilterSubject(e.target.value)}
                  className="w-full min-w-0 max-w-full p-1.5 border border-green-200 rounded-lg text-xs outline-none focus:border-green-500 bg-white font-bold"
                >
                  <option value="ALL">All Subjects</option>
                  {uniqueSubjects.map((sub: string) => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
            )}
            {uniqueBooks.length > 0 && (
              <div className="min-w-0 sm:flex-1 sm:min-w-[100px]">
                <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">📚 Book</label>
                <select
                  value={filterBook}
                  onChange={(e) => setFilterBook(e.target.value)}
                  className="w-full min-w-0 max-w-full p-1.5 border border-green-200 rounded-lg text-xs outline-none focus:border-green-500 bg-white"
                >
                  <option value="ALL">All Books</option>
                  {uniqueBooks.map((bk: string) => (
                    <option key={bk} value={bk}>{bk}</option>
                  ))}
                </select>
              </div>
            )}
            {(filterClass !== "ALL" || filterSubject !== "ALL" || filterBook !== "ALL") && (
              <button
                onClick={() => {
                  setFilterClass("ALL");
                  setFilterSubject("ALL");
                  setFilterBook("ALL");
                }}
                className="px-2.5 py-1.5 text-[10px] font-bold text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 shrink-0 cursor-pointer w-fit"
              >
                ✕ Clear
              </button>
            )}
          </div>

          <p className="text-[10px] font-black text-slate-500 uppercase mb-2 break-words">
            {isSchoolMode ? `${schoolName || 'School'} Notes History` : "Class Notes History"} ({displayedNotes.length})
          </p>

          <div className="space-y-2 max-h-[350px] overflow-y-auto min-w-0">
            {displayedNotes.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6 bg-slate-50 rounded-xl border border-slate-100">
                Koi notes nahi mili is filter se.
              </p>
            ) : (
              displayedNotes.map((entry: LucentNoteEntry) => (
                <div
                  key={entry.id}
                  className={`border rounded-xl p-2.5 sm:p-3 flex items-start justify-between gap-2 sm:gap-3 min-w-0 ${
                    editingId === entry.id
                      ? "bg-amber-50 border-amber-300"
                      : "bg-green-50 border-green-100"
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <p className="text-xs font-black text-slate-800 break-words sm:truncate">{entry.lessonTitle}</p>
                      {editingId === entry.id && (
                        <span className="text-[9px] font-black bg-amber-400 text-white px-1.5 py-0.5 rounded-full shrink-0">
                          ✏️ Editing
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Class {entry.classLevel} · {entry.subject} {entry.bookName ? `· ${entry.bookName}` : ""} · {entry.pages?.length || 0} subtopic/page(s)
                      {entry.schoolName ? ` · 🏫 ${entry.schoolName}` : ""}
                    </p>
                    {Array.isArray((entry as any).subtopics) && (entry as any).subtopics.length > 0 && (
                      <p className="text-[10px] text-emerald-700 mt-0.5 truncate">
                        Subtopics: {(entry as any).subtopics.join(" · ")}
                      </p>
                    )}
                    <p className="text-[9px] text-slate-400">
                      {(entry as any).updatedAt
                        ? `Updated: ${new Date((entry as any).updatedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}`
                        : entry.createdAt
                        ? new Date(entry.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                        : ""}
                    </p>
                  </div>

                  <div className="flex gap-1 shrink-0">
                    <button
                      onClick={() => setMediaModalEntry(entry)}
                      className="p-1.5 text-purple-600 hover:text-purple-800 hover:bg-purple-50 rounded-lg cursor-pointer"
                      title="Media (Video/PDF/Audio)"
                    >
                      <Video size={14} />
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(entry.id);
                        setSelectedClass(entry.classLevel || "6");
                        setSelectedSubject(entry.subject || "physics");
                        setBoard((entry as any).board || "");
                        setBookName(entry.bookName || "");
                        setLessonTitle(entry.lessonTitle || "");
                        if ((entry as any).lessonId) {
                          setSelectedMasterLessonId((entry as any).lessonId);
                        }
                        if ((entry as any).topicId) {
                          setSelectedMasterTopicId((entry as any).topicId);
                        }
                        setPages(
                          entry.pages && entry.pages.length > 0
                            ? entry.pages
                            : [{ id: Date.now().toString(), pageNo: "1", content: "", chunkNotes: "", htmlNotes: "", mcqs: [] }]
                        );
                        setActiveSubtopicPageIdx(0);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="p-1.5 text-amber-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer"
                      title="Edit"
                    >
                      <Edit3 size={14} />
                    </button>
                    {confirmDeleteNoteId === entry.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(entry)}
                          className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteNoteId(null)}
                          className="px-1.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                        >
                          रद्द
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleDelete(entry)}
                        className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Media Modal */}
      {mediaModalEntry && (
        <AdminLucentMediaModal
          entry={mediaModalEntry}
          initialPageIndex={-1}
          onClose={() => setMediaModalEntry(null)}
          onSaved={(updated) => {
            setNotesList(prev => prev.map(n => n.id === updated.id ? updated : n));
            setMediaModalEntry(null);
          }}
        />
      )}
    </div>
  );
};
