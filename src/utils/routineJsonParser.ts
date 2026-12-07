import type {
  SchoolClass,
  SchoolSubject,
  SchoolTeacher,
  TimetablePeriod,
} from "../school-types";
import { extractYouTubeVideoId } from "../school-firebase";

export interface RoutinePeriodSlotConfig {
  periodNumber: number;
  label?: string;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
}

export interface ParsedClassRoutineEntry {
  classId: string;
  className: string;
  section: string;
  scheduleKey: string;
  days: Record<string, TimetablePeriod[]>;
  dayCount: number;
  periodCount: number;
  matchedTeachersCount: number;
  isNewSection: boolean;
}

export interface RoutineJsonParseResult {
  ok: boolean;
  error?: string;
  warnings: string[];
  entries: ParsedClassRoutineEntry[];
  importedPeriodSlots?: RoutinePeriodSlotConfig[];
  maxPeriodNumber: number;
  totalClasses: number;
  totalDays: number;
  totalPeriods: number;
}

export const ROUTINE_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const DAY_ALIAS_MAP: Record<string, string[]> = {
  mon: ["Monday"],
  monday: ["Monday"],
  somwar: ["Monday"],
  somvaar: ["Monday"],
  tue: ["Tuesday"],
  tues: ["Tuesday"],
  tuesday: ["Tuesday"],
  mangalwar: ["Tuesday"],
  mangalvaar: ["Tuesday"],
  wed: ["Wednesday"],
  weds: ["Wednesday"],
  wednesday: ["Wednesday"],
  budhwar: ["Wednesday"],
  budhvaar: ["Wednesday"],
  thu: ["Thursday"],
  thur: ["Thursday"],
  thurs: ["Thursday"],
  thursday: ["Thursday"],
  guruwar: ["Thursday"],
  guruvaar: ["Thursday"],
  brihaspatiwar: ["Thursday"],
  fri: ["Friday"],
  friday: ["Friday"],
  shukrawar: ["Friday"],
  shukravaar: ["Friday"],
  sat: ["Saturday"],
  saturday: ["Saturday"],
  shaniwar: ["Saturday"],
  shanivaar: ["Saturday"],
  all: [...ROUTINE_DAYS],
  "all days": [...ROUTINE_DAYS],
  alldays: [...ROUTINE_DAYS],
  daily: [...ROUTINE_DAYS],
  everyday: [...ROUTINE_DAYS],
  "mon-sat": [...ROUTINE_DAYS],
  "monday-saturday": [...ROUTINE_DAYS],
  "monday to saturday": [...ROUTINE_DAYS],
};

const ROMAN_TO_NUM: Record<string, string> = {
  i: "1",
  ii: "2",
  iii: "3",
  iv: "4",
  v: "5",
  vi: "6",
  vii: "7",
  viii: "8",
  ix: "9",
  x: "10",
  xi: "11",
  xii: "12",
};

const BREAK_SUBJECT_RE = /^(lunch|break|recess|tiffin|interval|short\s*break|lunch\s*break|tea\s*break)$/i;

const cleanJsonInput = (raw: string): string => {
  let text = String(raw || "").replace(/^\uFEFF/, "").trim();
  // Strip ```json ... ``` or ``` ... ``` markdown fences
  const fenceMatch = text.match(/^```(?:json|jsonc)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }
  // Replace curly quotes if pasted from WhatsApp/Docs
  text = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  return text;
};

const resolveDayNames = (rawDay: string): string[] => {
  const key = String(rawDay || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (!key) return [];
  if (DAY_ALIAS_MAP[key]) return DAY_ALIAS_MAP[key];
  // Handle comma/slash lists like "Mon, Wed, Fri"
  if (key.includes(",") || key.includes("/")) {
    const parts = key.split(/[,/]+/).map((p) => p.trim()).filter(Boolean);
    const out: string[] = [];
    for (const p of parts) {
      const matched = DAY_ALIAS_MAP[p];
      if (matched) {
        matched.forEach((d) => {
          if (!out.includes(d)) out.push(d);
        });
      }
    }
    return out;
  }
  return [];
};

const normalizeTimeToken = (raw?: string): string => {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = s.match(/^(\d{1,2})\s*[:.]\s*(\d{2})(?:\s*(am|pm))?$/i);
  if (!m) return s;
  let hh = parseInt(m[1], 10);
  const mm = m[2];
  const meridiem = (m[3] || "").toLowerCase();
  if (meridiem === "pm" && hh < 12) hh += 12;
  if (meridiem === "am" && hh === 12) hh = 0;
  return `${String(hh).padStart(2, "0")}:${mm}`;
};

const splitCombinedTimeRange = (raw?: string): { startTime: string; endTime: string } => {
  const s = String(raw || "").trim();
  if (!s) return { startTime: "", endTime: "" };
  const parts = s.split(/\s*(?:-|–|—|\bto\b)\s*/i).filter(Boolean);
  if (parts.length >= 2) {
    return {
      startTime: normalizeTimeToken(parts[0]),
      endTime: normalizeTimeToken(parts[1]),
    };
  }
  return { startTime: normalizeTimeToken(s), endTime: "" };
};

const normalizeClassToken = (raw: string): string => {
  const s = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s*[-–—(]\s*(?:sec(?:tion)?\s*)?[a-z]\s*\)?$/i, "")
    .replace(/^(?:class|std|standard|grade|kaksha)\s*/i, "")
    .replace(/(?:st|nd|rd|th)\b/gi, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!s) return "";
  if (ROMAN_TO_NUM[s]) return ROMAN_TO_NUM[s];
  if (s === "nur" || s === "nursery") return "nursery";
  if (s === "lkg" || s === "kg1" || s === "kg 1" || s === "jr kg") return "lkg";
  if (s === "ukg" || s === "kg2" || s === "kg 2" || s === "sr kg") return "ukg";
  if (s === "kg" || s === "prep") return "kg";
  return s;
};

const extractSectionFromClassLabel = (raw: string): { cleanLabel: string; section?: string } => {
  const str = String(raw || "").trim();
  // Match "Class 10 - Section B", "Class 10 - B", "Class 10 (B)", "Class 10 Sec B"
  const m = str.match(/^(.*?)(?:\s*[-–—]\s*(?:sec(?:tion)?\s*)?|\s*\(\s*(?:sec(?:tion)?\s*)?|\s+sec(?:tion)?\s+)([a-z])\)?$/i);
  if (m && m[1].trim()) {
    return { cleanLabel: m[1].trim(), section: m[2].toUpperCase() };
  }
  return { cleanLabel: str };
};

const matchSchoolClass = (
  rawClassIdentifier: string | undefined,
  rawSection: string | undefined,
  classes: SchoolClass[]
): { matchedClass: SchoolClass | null; section: string } => {
  const { cleanLabel, section: extractedSec } = extractSectionFromClassLabel(rawClassIdentifier || "");
  const desiredSection = String(rawSection || extractedSec || "A")
    .trim()
    .replace(/^sec(?:tion)?\s*/i, "")
    .toUpperCase() || "A";

  if (!cleanLabel) return { matchedClass: null, section: desiredSection };

  const rawLower = cleanLabel.toLowerCase();
  const targetNorm = normalizeClassToken(cleanLabel);

  // 1. Exact ID match
  const byId = classes.find((c) => c.id === cleanLabel || c.id?.toLowerCase() === rawLower);
  if (byId) {
    return {
      matchedClass: byId,
      section: rawSection || extractedSec ? desiredSection : (byId.section?.toUpperCase() || desiredSection),
    };
  }

  // 2. Exact name + section match (for schools storing separate class rows per section)
  const exactWithSec = classes.find(
    (c) =>
      c.name?.trim().toLowerCase() === rawLower &&
      (c.section || "A").trim().toUpperCase() === desiredSection
  );
  if (exactWithSec) return { matchedClass: exactWithSec, section: desiredSection };

  // 3. Exact name match
  const byName = classes.find((c) => c.name?.trim().toLowerCase() === rawLower);
  if (byName) return { matchedClass: byName, section: desiredSection };

  // 4. Normalized class match with section preference
  if (targetNorm) {
    const normCandidates = classes.filter((c) => normalizeClassToken(c.name || "") === targetNorm);
    if (normCandidates.length > 0) {
      const secMatch = normCandidates.find(
        (c) => (c.section || "A").trim().toUpperCase() === desiredSection
      );
      return { matchedClass: secMatch || normCandidates[0], section: desiredSection };
    }
  }

  return { matchedClass: null, section: desiredSection };
};

const stripHonorifics = (name: string): string =>
  String(name || "")
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|miss|dr|prof|sir|madam|ma'am|maam|ji|teacher)\b\.?/gi, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const resolveTeacher = (
  rawName: string,
  rawTeacherId: string | undefined,
  teachers: SchoolTeacher[]
): { teacherName: string; teacherId?: string; matched: boolean } => {
  const cleanName = String(rawName || "").trim();
  if (rawTeacherId) {
    const byId = teachers.find((t) => t.id === rawTeacherId);
    if (byId) return { teacherName: cleanName || byId.name, teacherId: byId.id, matched: true };
  }
  if (!cleanName) return { teacherName: "", matched: false };

  const lower = cleanName.toLowerCase();
  const exact = teachers.find((t) => t.name?.trim().toLowerCase() === lower);
  if (exact) return { teacherName: exact.name, teacherId: exact.id, matched: true };

  const cleanStripped = stripHonorifics(cleanName);
  if (cleanStripped) {
    const strippedMatch = teachers.find((t) => {
      const tStripped = stripHonorifics(t.name || "");
      return tStripped && (tStripped === cleanStripped || tStripped.includes(cleanStripped) || cleanStripped.includes(tStripped));
    });
    if (strippedMatch) {
      return { teacherName: strippedMatch.name, teacherId: strippedMatch.id, matched: true };
    }
  }

  return { teacherName: cleanName, matched: false };
};

const parsePeriodSlotsArray = (rawSlots: unknown): RoutinePeriodSlotConfig[] | undefined => {
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) return undefined;
  const parsed: RoutinePeriodSlotConfig[] = [];
  rawSlots.forEach((item, idx) => {
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    const rawNum = Number(obj.periodNumber ?? obj.period ?? obj.p ?? obj.slot ?? idx + 1);
    const periodNumber = Number.isFinite(rawNum) && rawNum > 0 ? Math.floor(rawNum) : idx + 1;
    const combined = splitCombinedTimeRange(String(obj.time || ""));
    const startTime = normalizeTimeToken(String(obj.startTime ?? obj.start ?? obj.from ?? "")) || combined.startTime || "08:30";
    const endTime = normalizeTimeToken(String(obj.endTime ?? obj.end ?? obj.to ?? "")) || combined.endTime || "09:15";
    const label = String(obj.label ?? obj.name ?? `Period ${periodNumber}`).trim() || `Period ${periodNumber}`;
    const isBreak = Boolean(obj.isBreak ?? obj.break ?? obj.isLunch ?? BREAK_SUBJECT_RE.test(label));
    parsed.push({ periodNumber, label, startTime, endTime, isBreak });
  });
  if (parsed.length === 0) return undefined;
  parsed.sort((a, b) => a.periodNumber - b.periodNumber);
  return parsed;
};

const isDayKeyedObject = (obj: Record<string, unknown>): boolean => {
  const keys = Object.keys(obj);
  return keys.some((k) => resolveDayNames(k).length > 0);
};

interface ParseRoutineJsonOptions {
  rawJson: string;
  classes: SchoolClass[];
  teachers: SchoolTeacher[];
  periodSlots: RoutinePeriodSlotConfig[];
  selectedClass?: SchoolClass | null;
  selectedSection?: string;
  selectedDay?: string;
  existingCustomSections?: Record<string, string[]>;
}

export const parseRoutineJson = (opts: ParseRoutineJsonOptions): RoutineJsonParseResult => {
  const {
    rawJson,
    classes,
    teachers,
    periodSlots,
    selectedClass,
    selectedSection = "A",
    selectedDay = "Monday",
    existingCustomSections = {},
  } = opts;

  const fail = (error: string): RoutineJsonParseResult => ({
    ok: false,
    error,
    warnings: [],
    entries: [],
    maxPeriodNumber: periodSlots.length,
    totalClasses: 0,
    totalDays: 0,
    totalPeriods: 0,
  });

  const cleaned = cleanJsonInput(rawJson);
  if (!cleaned) {
    return fail("JSON input khali hai. Kripya JSON paste karein ya .json file upload karein.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid JSON syntax";
    return fail(`JSON format galat hai: ${msg}`);
  }

  if (!parsed || typeof parsed !== "object") {
    return fail("JSON root ek object {...} ya array [...] hona chahiye.");
  }

  const warnings: string[] = [];
  let importedPeriodSlots: RoutinePeriodSlotConfig[] | undefined;

  // Map: scheduleKey -> accumulated entry builder
  interface EntryAccumulator {
    classObj: SchoolClass;
    section: string;
    scheduleKey: string;
    days: Record<string, Map<number, TimetablePeriod>>;
    matchedTeachersCount: number;
  }
  const entryMap = new Map<string, EntryAccumulator>();

  const activeSlots = (): RoutinePeriodSlotConfig[] => importedPeriodSlots || periodSlots;

  const getOrCreateAccumulator = (classObj: SchoolClass, section: string): EntryAccumulator => {
    const sec = (section || "A").trim().toUpperCase() || "A";
    const scheduleKey = `${classObj.id}__sec_${sec}`;
    const existing = entryMap.get(scheduleKey);
    if (existing) return existing;
    const created: EntryAccumulator = {
      classObj,
      section: sec,
      scheduleKey,
      days: {},
      matchedTeachersCount: 0,
    };
    entryMap.set(scheduleKey, created);
    return created;
  };

  let maxPeriodNumber = periodSlots.length;

  const addPeriodToAccumulator = (
    acc: EntryAccumulator,
    dayNames: string[],
    rawItem: unknown,
    fallbackIndex: number
  ) => {
    let subjectName = "";
    let rawTeacherName = "";
    let rawTeacherId: string | undefined;
    let periodNumber = fallbackIndex + 1;
    let startTime = "";
    let endTime = "";
    let room = "";
    let isBreak = false;
    let topic = "";
    let youtubeUrl = "";

    if (typeof rawItem === "string") {
      subjectName = rawItem.trim();
      isBreak = BREAK_SUBJECT_RE.test(subjectName);
    } else if (rawItem && typeof rawItem === "object") {
      const obj = rawItem as Record<string, unknown>;
      const rawNum = obj.periodNumber ?? obj.period ?? obj.periodNo ?? obj.p ?? obj.slot;
      if (rawNum !== undefined && rawNum !== null && String(rawNum).trim() !== "") {
        const n = Number(String(rawNum).replace(/[^\d]/g, ""));
        if (Number.isFinite(n) && n > 0) periodNumber = Math.floor(n);
      }

      subjectName = String(
        obj.subjectName ?? obj.subject ?? obj.sub ?? obj.title ?? obj.name ?? ""
      ).trim();
      rawTeacherName = String(
        obj.teacherName ?? obj.teacher ?? obj.faculty ?? obj.instructor ?? ""
      ).trim();
      if (typeof obj.teacherId === "string" && obj.teacherId.trim()) {
        rawTeacherId = obj.teacherId.trim();
      }

      const combined = splitCombinedTimeRange(String(obj.time || ""));
      startTime = normalizeTimeToken(String(obj.startTime ?? obj.start ?? obj.from ?? "")) || combined.startTime;
      endTime = normalizeTimeToken(String(obj.endTime ?? obj.end ?? obj.to ?? "")) || combined.endTime;
      room = String(obj.room ?? obj.roomNo ?? obj.classroom ?? "").trim();
      topic = String(obj.topic ?? obj.chapter ?? "").trim();
      youtubeUrl = String(obj.youtubeUrl ?? obj.videoUrl ?? "").trim();
      isBreak = Boolean(
        obj.isBreak ?? obj.break ?? obj.isLunch ?? BREAK_SUBJECT_RE.test(subjectName)
      );
      if (isBreak && !subjectName) subjectName = "Lunch Break";
    } else {
      return;
    }

    if (!subjectName) return;

    const slotMeta = activeSlots().find((s) => s.periodNumber === periodNumber);
    if (!startTime) startTime = slotMeta?.startTime || "08:30";
    if (!endTime) endTime = slotMeta?.endTime || "09:15";
    if (slotMeta?.isBreak) isBreak = true;

    const teacherRes = isBreak
      ? { teacherName: "", teacherId: undefined, matched: false }
      : resolveTeacher(rawTeacherName, rawTeacherId, teachers);

    if (teacherRes.matched) acc.matchedTeachersCount += 1;
    if (periodNumber > maxPeriodNumber) maxPeriodNumber = periodNumber;

    const ytId = youtubeUrl ? extractYouTubeVideoId(youtubeUrl) : null;

    dayNames.forEach((day) => {
      if (!acc.days[day]) acc.days[day] = new Map<number, TimetablePeriod>();
      acc.days[day].set(periodNumber, {
        id: `p-${day}-${periodNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        periodNumber,
        startTime,
        endTime,
        subjectName,
        teacherName: teacherRes.teacherName,
        ...(teacherRes.teacherId ? { teacherId: teacherRes.teacherId } : {}),
        ...(room ? { room } : {}),
        isBreak,
        ...(topic ? { topic } : {}),
        ...(youtubeUrl ? { youtubeUrl } : {}),
        ...(ytId ? { youtubeVideoId: ytId } : {}),
      });
    });
  };

  const ingestDayMapForClass = (
    classObj: SchoolClass,
    section: string,
    dayMap: Record<string, unknown>
  ) => {
    const acc = getOrCreateAccumulator(classObj, section);
    Object.entries(dayMap).forEach(([rawDayKey, periodsVal]) => {
      const resolvedDays = resolveDayNames(rawDayKey);
      if (resolvedDays.length === 0) return;

      if (Array.isArray(periodsVal)) {
        periodsVal.forEach((item, idx) => addPeriodToAccumulator(acc, resolvedDays, item, idx));
      } else if (periodsVal && typeof periodsVal === "object") {
        // Support object keyed by period number: { "1": { subject: "Maths" }, "2": ... }
        Object.entries(periodsVal as Record<string, unknown>).forEach(([pKey, pVal], idx) => {
          const pNum = Number(String(pKey).replace(/[^\d]/g, ""));
          if (pVal && typeof pVal === "object") {
            addPeriodToAccumulator(
              acc,
              resolvedDays,
              { periodNumber: Number.isFinite(pNum) && pNum > 0 ? pNum : idx + 1, ...(pVal as Record<string, unknown>) },
              idx
            );
          } else if (typeof pVal === "string") {
            addPeriodToAccumulator(
              acc,
              resolvedDays,
              { periodNumber: Number.isFinite(pNum) && pNum > 0 ? pNum : idx + 1, subjectName: pVal },
              idx
            );
          }
        });
      }
    });
  };

  const ingestRoutineBlock = (block: Record<string, unknown>, fallbackLabel?: string) => {
    const rawClass = String(
      block.classId ?? block.className ?? block.class ?? block.grade ?? fallbackLabel ?? ""
    ).trim();
    const rawSec = block.section ?? block.sec;
    const secStr = rawSec !== undefined && rawSec !== null ? String(rawSec).trim() : undefined;

    let targetClass: SchoolClass | null = null;
    let targetSec = secStr ? secStr.toUpperCase() : selectedSection || "A";

    if (rawClass) {
      const m = matchSchoolClass(rawClass, secStr, classes);
      targetClass = m.matchedClass;
      targetSec = m.section;
      if (!targetClass) {
        warnings.push(`"${rawClass}" aapke school ki Classes list me nahi mili — is entry ko skip kiya gaya.`);
        return;
      }
    } else if (selectedClass) {
      targetClass = selectedClass;
      targetSec = secStr ? secStr.toUpperCase() : selectedSection || "A";
    } else {
      warnings.push("Class name missing tha aur koi active class selected nahi hai.");
      return;
    }

    const daysSource =
      (block.days && typeof block.days === "object" && !Array.isArray(block.days)
        ? (block.days as Record<string, unknown>)
        : null) ||
      (block.schedule && typeof block.schedule === "object" && !Array.isArray(block.schedule)
        ? (block.schedule as Record<string, unknown>)
        : null) ||
      (block.timetable && typeof block.timetable === "object" && !Array.isArray(block.timetable)
        ? (block.timetable as Record<string, unknown>)
        : null) ||
      (isDayKeyedObject(block) ? block : null);

    if (daysSource) {
      ingestDayMapForClass(targetClass, targetSec, daysSource);
      return;
    }

    // Or flat periods array inside class block: { className: "Class 10", periods: [{ day, period, subject, ... }] }
    const periodsArr = block.periods ?? block.rows ?? block.slots;
    if (Array.isArray(periodsArr)) {
      const acc = getOrCreateAccumulator(targetClass, targetSec);
      periodsArr.forEach((row, idx) => {
        if (!row || typeof row !== "object") return;
        const r = row as Record<string, unknown>;
        const dayNames = r.day ? resolveDayNames(String(r.day)) : [selectedDay];
        if (dayNames.length > 0) {
          addPeriodToAccumulator(acc, dayNames, r, idx);
        }
      });
    }
  };

  // ── Route across all 4 supported top-level JSON shapes ──
  if (Array.isArray(parsed)) {
    // Check if array of class routine blocks vs flat period rows
    const hasBlockShape = parsed.some(
      (item) =>
        item &&
        typeof item === "object" &&
        ("days" in item ||
          "schedule" in item ||
          "timetable" in item ||
          "periods" in item ||
          isDayKeyedObject(item as Record<string, unknown>))
    );

    if (hasBlockShape) {
      parsed.forEach((item) => {
        if (item && typeof item === "object") {
          ingestRoutineBlock(item as Record<string, unknown>);
        }
      });
    } else {
      // Flat array of period rows
      let defaultedDayWarning = false;
      parsed.forEach((item, idx) => {
        if (!item || typeof item !== "object") return;
        const row = item as Record<string, unknown>;
        const rawClass = String(row.classId ?? row.className ?? row.class ?? row.grade ?? "").trim();
        const rawSec = row.section ?? row.sec;
        const secStr = rawSec !== undefined && rawSec !== null ? String(rawSec).trim() : undefined;

        let targetClass: SchoolClass | null = selectedClass || null;
        let targetSec = secStr ? secStr.toUpperCase() : selectedSection || "A";

        if (rawClass) {
          const m = matchSchoolClass(rawClass, secStr, classes);
          if (!m.matchedClass) {
            const msg = `"${rawClass}" school classes me nahi mili — skip ki gayi.`;
            if (!warnings.includes(msg)) warnings.push(msg);
            return;
          }
          targetClass = m.matchedClass;
          targetSec = m.section;
        }

        if (!targetClass) return;

        let dayNames = row.day ? resolveDayNames(String(row.day)) : [];
        if (dayNames.length === 0) {
          dayNames = [selectedDay];
          if (!defaultedDayWarning) {
            warnings.push(`Kuch rows me "day" missing tha — unhe active day (${selectedDay}) me add kiya gaya hai.`);
            defaultedDayWarning = true;
          }
        }
        const acc = getOrCreateAccumulator(targetClass, targetSec);
        addPeriodToAccumulator(acc, dayNames, row, idx);
      });
    }
  } else {
    const root = parsed as Record<string, unknown>;

    // Extract optional periodSlots
    const rawSlots = root.periodSlots ?? root.periodsConfig ?? root.timeSlots ?? root.slots;
    if (Array.isArray(rawSlots) && rawSlots.length > 0 && typeof rawSlots[0] === "object" && !("subject" in (rawSlots[0] as object)) && !("subjectName" in (rawSlots[0] as object))) {
      importedPeriodSlots = parsePeriodSlotsArray(rawSlots);
      if (importedPeriodSlots) {
        maxPeriodNumber = Math.max(maxPeriodNumber, ...importedPeriodSlots.map((s) => s.periodNumber));
      }
    }

    const listKey = ["routines", "timetables", "classes", "schedules"].find((k) => Array.isArray(root[k]));
    if (listKey) {
      const list = root[listKey] as unknown[];
      list.forEach((item) => {
        if (item && typeof item === "object") {
          ingestRoutineBlock(item as Record<string, unknown>);
        }
      });
    } else if (isDayKeyedObject(root) || (root.days && typeof root.days === "object")) {
      // Single-class routine object (optional className/section, defaults to selectedClass)
      ingestRoutineBlock(root);
    } else {
      // Class-keyed dictionary: { "Class 10": { "Monday": [...] }, "Class 9 - B": { ... } }
      const metaKeys = new Set(["periodSlots", "periodsConfig", "timeSlots", "slots", "school", "schoolName", "version", "exportedAt", "meta"]);
      Object.entries(root).forEach(([key, val]) => {
        if (metaKeys.has(key) || !val || typeof val !== "object" || Array.isArray(val)) return;
        ingestRoutineBlock(val as Record<string, unknown>, key);
      });
    }
  }

  // Finalize entries
  const entries: ParsedClassRoutineEntry[] = [];
  let totalDays = 0;
  let totalPeriods = 0;

  entryMap.forEach((acc) => {
    const daysOut: Record<string, TimetablePeriod[]> = {};
    let dayCount = 0;
    let periodCount = 0;

    ROUTINE_DAYS.forEach((day) => {
      const pMap = acc.days[day];
      if (!pMap || pMap.size === 0) return;
      const list = Array.from(pMap.values()).sort((a, b) => a.periodNumber - b.periodNumber);
      daysOut[day] = list;
      dayCount += 1;
      periodCount += list.length;
    });

    if (periodCount === 0) return;

    const existingSecsForClass = new Set<string>([
      "A",
      ...(acc.classObj.section ? [acc.classObj.section.toUpperCase()] : []),
      ...(existingCustomSections[acc.classObj.name] || []).map((s) => s.toUpperCase()),
    ]);

    entries.push({
      classId: acc.classObj.id,
      className: acc.classObj.name,
      section: acc.section,
      scheduleKey: acc.scheduleKey,
      days: daysOut,
      dayCount,
      periodCount,
      matchedTeachersCount: acc.matchedTeachersCount,
      isNewSection: !existingSecsForClass.has(acc.section),
    });

    totalDays += dayCount;
    totalPeriods += periodCount;
  });

  if (entries.length === 0) {
    return {
      ok: false,
      error:
        warnings.length > 0
          ? warnings[0]
          : 'JSON me koi valid routine periods nahi mile. "Load Sample JSON" click karke sahi structure dekhein.',
      warnings,
      entries: [],
      importedPeriodSlots,
      maxPeriodNumber,
      totalClasses: 0,
      totalDays: 0,
      totalPeriods: 0,
    };
  }

  return {
    ok: true,
    warnings,
    entries,
    importedPeriodSlots,
    maxPeriodNumber,
    totalClasses: entries.length,
    totalDays,
    totalPeriods,
  };
};

export const buildSampleRoutineJson = (params: {
  selectedClass?: SchoolClass | null;
  selectedSection?: string;
  classSubjects: SchoolSubject[];
  teachers: SchoolTeacher[];
  periodSlots: RoutinePeriodSlotConfig[];
}): string => {
  const { selectedClass, selectedSection = "A", classSubjects, teachers, periodSlots } = params;
  const clsName = selectedClass?.name || "Class 10";
  const sec = (selectedSection || "A").toUpperCase();

  const subjectNames =
    classSubjects.length > 0
      ? classSubjects.map((s) => s.name).filter(Boolean)
      : ["Mathematics", "Science", "English", "Hindi", "Social Science", "Computer"];

  const teacherNames =
    teachers.length > 0
      ? teachers.map((t) => t.name).filter(Boolean)
      : ["Ramesh Sir", "Sunita Ma'am", "Anil Sir", "Priya Ma'am"];

  const activeSlots = periodSlots.slice(0, Math.min(6, periodSlots.length));
  const buildDayPeriods = (offset: number) =>
    activeSlots.map((slot, idx) => {
      if (slot.isBreak) {
        return {
          period: slot.periodNumber,
          subject: "Lunch Break",
          isBreak: true,
        };
      }
      const sub = subjectNames[(idx + offset) % subjectNames.length];
      const tch = teacherNames[(idx + offset) % teacherNames.length];
      return {
        period: slot.periodNumber,
        subject: sub,
        teacher: tch,
        room: `Room 101-${sec}`,
      };
    });

  const sample = {
    periodSlots: periodSlots.map((s) => ({
      periodNumber: s.periodNumber,
      label: s.label || `Period ${s.periodNumber}`,
      startTime: s.startTime,
      endTime: s.endTime,
      ...(s.isBreak ? { isBreak: true } : {}),
    })),
    routines: [
      {
        className: clsName,
        section: sec,
        days: {
          Monday: buildDayPeriods(0),
          Tuesday: buildDayPeriods(1),
          Wednesday: buildDayPeriods(2),
          Thursday: buildDayPeriods(0),
          Friday: buildDayPeriods(1),
          Saturday: buildDayPeriods(2).slice(0, 4),
        },
      },
    ],
  };

  return JSON.stringify(sample, null, 2);
};

export const buildExportRoutineJson = (params: {
  scope: "current" | "all";
  classes: SchoolClass[];
  selectedClass?: SchoolClass | null;
  selectedSection?: string;
  allTimetables: Record<string, Record<string, TimetablePeriod[]>>;
  periodSlots: RoutinePeriodSlotConfig[];
}): string => {
  const { scope, classes, selectedClass, selectedSection = "A", allTimetables, periodSlots } = params;

  const routines: Array<{
    className: string;
    section: string;
    days: Record<string, Array<Record<string, unknown>>>;
  }> = [];

  const formatDayMap = (dayMap: Record<string, TimetablePeriod[]>) => {
    const out: Record<string, Array<Record<string, unknown>>> = {};
    ROUTINE_DAYS.forEach((day) => {
      const list = dayMap?.[day];
      if (!Array.isArray(list) || list.length === 0) return;
      out[day] = [...list]
        .sort((a, b) => a.periodNumber - b.periodNumber)
        .map((p) => ({
          period: p.periodNumber,
          subject: p.subjectName,
          ...(p.isBreak ? { isBreak: true } : { teacher: p.teacherName || "" }),
          startTime: p.startTime,
          endTime: p.endTime,
          ...(p.room ? { room: p.room } : {}),
          ...(p.topic ? { topic: p.topic } : {}),
        }));
    });
    return out;
  };

  if (scope === "current" && selectedClass) {
    const sec = (selectedSection || "A").toUpperCase();
    const key = `${selectedClass.id}__sec_${sec}`;
    const rawSched = allTimetables[key] || (sec === "A" ? allTimetables[selectedClass.id] : undefined) || {};
    routines.push({
      className: selectedClass.name,
      section: sec,
      days: formatDayMap(rawSched),
    });
  } else {
    const seen = new Set<string>();
    Object.entries(allTimetables || {}).forEach(([key, dayMap]) => {
      if (!dayMap || typeof dayMap !== "object" || Object.keys(dayMap).length === 0) return;
      const secMatch = key.match(/^(.*)__sec_([A-Z0-9]+)$/i);
      const baseId = secMatch ? secMatch[1] : key;
      const section = secMatch ? secMatch[2].toUpperCase() : "A";
      const cls = classes.find((c) => c.id === baseId || c.name === baseId);
      if (!cls) return;
      const dedupKey = `${cls.id}__sec_${section}`;
      if (seen.has(dedupKey)) return;
      // If bare classId exists AND __sec_A also exists, prefer __sec_A
      if (!secMatch && allTimetables[`${cls.id}__sec_A`]) return;
      seen.add(dedupKey);
      const formattedDays = formatDayMap(dayMap);
      if (Object.keys(formattedDays).length > 0) {
        routines.push({
          className: cls.name,
          section,
          days: formattedDays,
        });
      }
    });
  }

  return JSON.stringify(
    {
      periodSlots: periodSlots.map((s) => ({
        periodNumber: s.periodNumber,
        label: s.label || `Period ${s.periodNumber}`,
        startTime: s.startTime,
        endTime: s.endTime,
        ...(s.isBreak ? { isBreak: true } : {}),
      })),
      routines,
    },
    null,
    2
  );
};
