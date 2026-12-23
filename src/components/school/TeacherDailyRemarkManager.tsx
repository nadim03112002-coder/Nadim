import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Eye,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { School, SchoolClass, SchoolStudent } from "../../school-types";
import { loadSchoolSubcollection, syncSchoolSubcollection } from "../../utils/schoolCloudSync";
import { isStudentInClass, shouldUseDemoForSchool } from "../../school-firebase";
import { sendSchoolPushNotification } from "../../utils/schoolPushClient";

export interface TeacherDailyRemark {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  classId?: string;
  className: string;
  rollNo?: string;
  date: string; // YYYY-MM-DD
  homeworkRating: number; // 1-5
  uniformRating: number; // 1-5
  disciplineRating: number; // 1-5
  tags: string[];
  mood: "EXCELLENT" | "GOOD" | "NEEDS_ATTENTION";
  remarkText: string;
  teacherName: string;
  createdAt: string;
  parentAcknowledged?: boolean;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
}

const PRESET_TAGS = [
  "Homework Complete ✓",
  "Uniform Neat 👔",
  "Good Behaviour ⭐",
  "Active in Class 🙋",
  "Notebook Clean 📘",
  "Homework Incomplete ⚠️",
  "Uniform Issue ⚠️",
  "Needs Attention 👁️",
];

interface Props {
  school: School | null;
  mode: "TEACHER_ADMIN" | "PARENT_STUDENT";
  currentStudent?: SchoolStudent | null;
  classes?: SchoolClass[];
  students?: SchoolStudent[];
  actorName?: string;
  onUpdated?: () => void;
}

const StarRatingRow: React.FC<{
  label: string;
  value: number;
  onChange?: (val: number) => void;
  readOnly?: boolean;
}> = ({ label, value, onChange, readOnly = false }) => (
  <div className="flex items-center justify-between gap-2 py-1">
    <span className="text-xs font-bold text-slate-300">{label}</span>
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= value;
        return (
          <button
            key={star}
            type="button"
            disabled={readOnly}
            onClick={() => onChange?.(star)}
            className={`p-0.5 transition ${readOnly ? "cursor-default" : "cursor-pointer hover:scale-110"}`}
            aria-label={`${label} ${star} stars`}
          >
            <Star
              className={`w-4 h-4 ${
                active ? "fill-amber-400 text-amber-400" : "text-slate-600"
              }`}
            />
          </button>
        );
      })}
    </div>
  </div>
);

export const TeacherDailyRemarkManager: React.FC<Props> = ({
  school,
  mode = "TEACHER_ADMIN",
  currentStudent,
  classes = [],
  students = [],
  actorName = "Class Teacher",
  onUpdated,
}) => {
  const schoolId = school?.id || "SCH-001";
  const isDemo = shouldUseDemoForSchool(schoolId);
  const storageKey = `school_teacher_remarks_${schoolId}`;

  const [remarks, setRemarks] = useState<TeacherDailyRemark[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    if (!isDemo) return [];
    const today = new Date().toISOString().slice(0, 10);
    return [
      {
        id: "rem_demo_1",
        schoolId,
        studentId: currentStudent?.id || "STU-101",
        studentName: currentStudent?.name || "Rohan Kumar",
        classId: currentStudent?.classId || "",
        className: currentStudent?.className || "Class 8-A",
        rollNo: currentStudent?.rollNo || "12",
        date: today,
        homeworkRating: 5,
        uniformRating: 5,
        disciplineRating: 4,
        tags: ["Homework Complete ✓", "Uniform Neat 👔", "Active in Class 🙋"],
        mood: "EXCELLENT",
        remarkText: "आज कक्षा में गणित के सभी प्रश्न बहुत सुंदर तरीके से हल किए और समय पर कॉपी जमा की।",
        teacherName: "Class Teacher",
        createdAt: new Date().toISOString(),
        parentAcknowledged: false,
      },
    ];
  });

  // Teacher Compose State
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || "");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [remarkDate, setRemarkDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [homeworkRating, setHomeworkRating] = useState<number>(5);
  const [uniformRating, setUniformRating] = useState<number>(5);
  const [disciplineRating, setDisciplineRating] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<string[]>(["Homework Complete ✓", "Uniform Neat 👔"]);
  const [mood, setMood] = useState<TeacherDailyRemark["mood"]>("EXCELLENT");
  const [remarkText, setRemarkText] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showComposeForm, setShowComposeForm] = useState<boolean>(mode === "TEACHER_ADMIN");

  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  const classStudents = useMemo(() => {
    const cls = classes.find((c) => c.id === selectedClassId);
    const list = students.filter((s) => !selectedClassId || isStudentInClass(s, selectedClassId, cls?.name));
    return list;
  }, [students, classes, selectedClassId]);

  useEffect(() => {
    if (classStudents.length > 0 && !classStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(classStudents[0].id);
    }
  }, [classStudents, selectedStudentId]);

  useEffect(() => {
    if (!school?.id) return;
    let active = true;
    loadSchoolSubcollection<TeacherDailyRemark>(school.id, "teacher_remarks", storageKey)
      .then((cloud) => {
        if (active && Array.isArray(cloud) && cloud.length > 0) {
          setRemarks(cloud);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [school?.id, storageKey]);

  const saveRemarks = (updated: TeacherDailyRemark[]) => {
    setRemarks(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {}
    void syncSchoolSubcollection(school?.id, "teacher_remarks", updated);
    try {
      window.dispatchEvent(new CustomEvent("school-teacher-remarks-updated", { detail: { schoolId } }));
    } catch {}
    onUpdated?.();
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSaveRemark = (e: React.FormEvent) => {
    e.preventDefault();
    const studentObj =
      students.find((s) => s.id === selectedStudentId) ||
      classStudents.find((s) => s.id === selectedStudentId);

    if (!studentObj) {
      toast.error("कृपया पहले छात्र चुनें!");
      return;
    }

    const clsObj = classes.find((c) => c.id === (studentObj.classId || selectedClassId));
    const finalNote =
      remarkText.trim() ||
      (selectedTags.length > 0 ? selectedTags.join(" · ") : "दैनिक व्यवहार व कार्य समीक्षा दर्ज।");

    const newRemark: TeacherDailyRemark = {
      id: `rem_${Date.now()}`,
      schoolId,
      studentId: studentObj.id,
      studentName: studentObj.name,
      classId: studentObj.classId || selectedClassId,
      className: studentObj.className || clsObj?.name || "Class",
      rollNo: studentObj.rollNo || "",
      date: remarkDate,
      homeworkRating,
      uniformRating,
      disciplineRating,
      tags: selectedTags,
      mood,
      remarkText: finalNote,
      teacherName: actorName,
      createdAt: new Date().toISOString(),
      parentAcknowledged: false,
    };

    saveRemarks([newRemark, ...remarks]);
    setRemarkText("");
    toast.success(`${studentObj.name} की आज की Teacher Remark अभिभावक पोर्टल पर भेज दी गई!`);

    if (school?.id) {
      void sendSchoolPushNotification({
        schoolId: school.id,
        studentIds: [studentObj.id],
        title: `⭐ Daily Teacher Remark: ${studentObj.name}`,
        body: `HW ${homeworkRating}/5 · Uniform ${uniformRating}/5 · Discipline ${disciplineRating}/5 — ${finalNote.slice(0, 80)}`,
        type: "SCHOOL_NOTICE",
        extraData: { schoolTab: "teacher_remarks" },
      }).catch(() => {});
    }
  };

  const handleParentAcknowledge = (remarkId: string) => {
    const updated = remarks.map((r) =>
      r.id === remarkId
        ? {
            ...r,
            parentAcknowledged: true,
            acknowledgedAt: new Date().toISOString(),
            acknowledgedBy: currentStudent?.fatherName || currentStudent?.motherName || "Parent",
          }
        : r
    );
    saveRemarks(updated);
    toast.success("✓ धन्यवाद! शिक्षक को सूचना मिल गई कि आपने टिप्पणी देख ली है।");
  };

  const displayedRemarks = useMemo(() => {
    return remarks
      .filter((r) => {
        if (mode === "PARENT_STUDENT" && currentStudent?.id && r.studentId !== currentStudent.id) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            r.studentName.toLowerCase().includes(q) ||
            r.className.toLowerCase().includes(q) ||
            r.remarkText.toLowerCase().includes(q) ||
            r.tags.some((t) => t.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
  }, [remarks, mode, currentStudent?.id, searchQuery]);

  const unseenCount = displayedRemarks.filter((r) => !r.parentAcknowledged).length;

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-2 flex-wrap">
              <span>दैनिक शिक्षक टिप्पणी व व्यवहार डायरी (Daily Teacher Remark)</span>
              {mode === "PARENT_STUDENT" && unseenCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {unseenCount} New
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {mode === "PARENT_STUDENT"
                ? "रोज़ाना का होमवर्क, यूनिफॉर्म और व्यवहार स्टार रेटिंग देखें और Seen ✓ करें"
                : "1-टैप में छात्र को Homework, Uniform और Discipline स्टार रेटिंग व टिप्पणी भेजें"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="खोजें..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none"
            />
          </div>
          {mode === "TEACHER_ADMIN" && (
            <button
              type="button"
              onClick={() => setShowComposeForm((v) => !v)}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showComposeForm ? "फॉर्म छुपाएं" : "नई टिप्पणी"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Teacher / Admin Quick 1-Tap Rating Composer */}
      {mode === "TEACHER_ADMIN" && showComposeForm && (
        <form
          onSubmit={handleSaveRemark}
          className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-300 mb-1">कक्षा चुनें</label>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
              >
                <option value="">सभी कक्षाएं</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">छात्र चुनें *</label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
              >
                {classStudents.length === 0 ? (
                  <option value="">कोई छात्र नहीं मिला</option>
                ) : (
                  classStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.rollNo ? `(Roll #${s.rollNo})` : ""}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-300 mb-1">तारीख</label>
              <input
                type="date"
                value={remarkDate}
                onChange={(e) => setRemarkDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-indigo-300 mb-1">
                1-टैप स्टार रेटिंग (1-5 Stars)
              </p>
              <StarRatingRow label="📚 होमवर्क (Homework)" value={homeworkRating} onChange={setHomeworkRating} />
              <StarRatingRow label="👔 ड्रेस व साफ-सफाई (Uniform)" value={uniformRating} onChange={setUniformRating} />
              <StarRatingRow label="⭐ अनुशासन व व्यवहार (Discipline)" value={disciplineRating} onChange={setDisciplineRating} />
            </div>

            <div className="space-y-2.5">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  त्वरित टैग्स चुनें (Quick Tags)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white border-indigo-400"
                            : "bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {(
                  [
                    { id: "EXCELLENT", label: "🌟 बहुत बढ़िया", cls: "bg-emerald-600/25 border-emerald-500/40 text-emerald-300" },
                    { id: "GOOD", label: "👍 ठीक है", cls: "bg-sky-600/25 border-sky-500/40 text-sky-300" },
                    { id: "NEEDS_ATTENTION", label: "⚠️ ध्यान दें", cls: "bg-amber-600/25 border-amber-500/40 text-amber-300" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMood(m.id)}
                    className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                      mood === m.id ? m.cls : "bg-slate-950 border-slate-800 text-slate-400"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={remarkText}
              onChange={(e) => setRemarkText(e.target.value)}
              placeholder="अभिभावक के लिए आज का विशेष संदेश / टिप्पणी लिखें (वैकल्पिक)..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-lg cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>अभिभावक को भेजें</span>
            </button>
          </div>
        </form>
      )}

      {/* Remarks Feed */}
      <div className="space-y-3">
        {displayedRemarks.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-slate-900/60 border border-slate-800 text-slate-400 text-xs space-y-1">
            <Sparkles className="w-7 h-7 mx-auto text-slate-500 mb-1" />
            <p className="font-bold text-slate-300">अभी कोई दैनिक शिक्षक टिप्पणी उपलब्ध नहीं है।</p>
            <p className="text-[11px] text-slate-500">
              {mode === "PARENT_STUDENT"
                ? "जैसे ही क्लास टीचर आज का व्यवहार व होमवर्क रेटिंग अपडेट करेंगे, यहाँ दिखेगा।"
                : "ऊपर दिए फॉर्म से किसी भी छात्र की आज की रेटिंग व टिप्पणी भेजें।"}
            </p>
          </div>
        ) : (
          displayedRemarks.map((rem) => {
            const avg = ((rem.homeworkRating + rem.uniformRating + rem.disciplineRating) / 3).toFixed(1);
            return (
              <div
                key={rem.id}
                className={`p-4 rounded-2xl border space-y-3 transition ${
                  rem.mood === "NEEDS_ATTENTION"
                    ? "bg-amber-950/20 border-amber-500/40"
                    : rem.parentAcknowledged
                    ? "bg-slate-900/90 border-slate-800"
                    : "bg-indigo-950/25 border-indigo-500/40"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-sm text-white">{rem.studentName}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {rem.className} {rem.rollNo ? `• Roll #${rem.rollNo}` : ""}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                      ★ {avg} / 5
                    </span>
                    <span className="text-[11px] text-slate-400">📅 {rem.date}</span>
                  </div>

                  {rem.parentAcknowledged ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Parent Seen ✓</span>
                    </span>
                  ) : mode === "PARENT_STUDENT" ? (
                    <button
                      type="button"
                      onClick={() => handleParentAcknowledge(rem.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow cursor-pointer shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Seen / Acknowledge ✓</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 shrink-0">
                      Pending Parent View
                    </span>
                  )}
                </div>

                {/* 3 Ratings Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <StarRatingRow label="📚 होमवर्क" value={rem.homeworkRating} readOnly />
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <StarRatingRow label="👔 यूनिफॉर्म" value={rem.uniformRating} readOnly />
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <StarRatingRow label="⭐ अनुशासन" value={rem.disciplineRating} readOnly />
                  </div>
                </div>

                {rem.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {rem.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 text-[10px] font-semibold"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-xs text-slate-200 leading-relaxed bg-slate-950/50 p-3 rounded-xl border border-slate-800/80">
                  "{rem.remarkText}"
                </p>

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-indigo-400" />
                    शिक्षक: <strong className="text-slate-300">{rem.teacherName}</strong>
                  </span>
                  {rem.acknowledgedAt && (
                    <span className="text-emerald-400/90">
                      Seen {new Date(rem.acknowledgedAt).toLocaleDateString("en-IN")}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
