import type {
  FeeCallFollowUpRecord,
  MonthlyFee,
  SchoolStudent,
} from "../school-types";

export const ACTIVE_TAGADA_CALL_STORAGE_KEY = "nsta_active_tagada_call_v1";
const ACTIVE_CALL_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export interface PendingTagadaCallSession {
  schoolId: string;
  trackingId: string;
  familyKey: string;
  primaryStudentId: string;
  memberIds: string[];
  phone: string;
  startedAtMs: number;
  callMode: "NATIVE_SIM" | "WEB_DIALER";
}

export function getPendingActiveTagadaCall(schoolId?: string): PendingTagadaCallSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_TAGADA_CALL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingTagadaCallSession;
    if (!parsed || !parsed.primaryStudentId || !parsed.startedAtMs) {
      localStorage.removeItem(ACTIVE_TAGADA_CALL_STORAGE_KEY);
      return null;
    }
    if (Date.now() - Number(parsed.startedAtMs) > ACTIVE_CALL_MAX_AGE_MS) {
      localStorage.removeItem(ACTIVE_TAGADA_CALL_STORAGE_KEY);
      return null;
    }
    if (schoolId && parsed.schoolId && parsed.schoolId !== schoolId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setPendingActiveTagadaCall(session: PendingTagadaCallSession): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ACTIVE_TAGADA_CALL_STORAGE_KEY, JSON.stringify(session));
  } catch {}
}

export function clearPendingActiveTagadaCall(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(ACTIVE_TAGADA_CALL_STORAGE_KEY);
  } catch {}
}

export interface TagadaStudentFeeRow {
  student: SchoolStudent;
  fee: MonthlyFee | null;
  className: string;
  phone: string;
  dueAmount: number;
  unpaidMonthsCount: number;
}

export interface TagadaFamilyGroup {
  familyKey: string;
  members: TagadaStudentFeeRow[];
  unpaidMembers: TagadaStudentFeeRow[];
  primaryRow: TagadaStudentFeeRow;
  combinedDue: number;
  maxUnpaidMonths: number;
  phone: string;
  fatherName: string;
  displayTitle: string;
  record: FeeCallFollowUpRecord | null;
  bucket: TagadaQueueBucket;
}

export type TagadaQueueBucket =
  | "BROKEN_PROMISE"
  | "CALL_TODAY"
  | "NEVER_CALLED"
  | "SCHEDULED_WAIT"
  | "PAID_SETTLED";

export function getLocalTodayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysYmd(ymd: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return getLocalTodayYmd();
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function getNextOccurrenceOfDayOfMonth(dayOfMonth: number, fromYmd = getLocalTodayYmd()): string {
  const [y, m, d] = fromYmd.split("-").map(Number);
  const targetMonth = d >= dayOfMonth ? m + 1 : m;
  const targetYear = targetMonth > 12 ? y + 1 : y;
  const normMonth = targetMonth > 12 ? 1 : targetMonth;
  const maxDaysInMonth = new Date(targetYear, normMonth, 0).getDate();
  const safeDay = Math.min(dayOfMonth, maxDaysInMonth);
  return `${targetYear}-${String(normMonth).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

export function formatShortDate(ymdOrIso?: string): string {
  if (!ymdOrIso) return "—";
  try {
    const dt = /^\d{4}-\d{2}-\d{2}$/.test(ymdOrIso)
      ? new Date(`${ymdOrIso}T00:00:00`)
      : new Date(ymdOrIso);
    if (Number.isNaN(dt.getTime())) return ymdOrIso;
    return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  } catch {
    return ymdOrIso;
  }
}

export function formatDateTimeShort(iso?: string): string {
  if (!iso) return "—";
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    const today = getLocalTodayYmd();
    const ymd = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
    const t = dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    if (ymd === today) return `Today, ${t}`;
    return `${dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${t}`;
  } catch {
    return iso;
  }
}

export function diffDaysYmd(laterYmd: string, earlierYmd: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(laterYmd) || !/^\d{4}-\d{2}-\d{2}$/.test(earlierYmd)) return 0;
  const a = new Date(`${laterYmd}T00:00:00`).getTime();
  const b = new Date(`${earlierYmd}T00:00:00`).getTime();
  return Math.round((a - b) / (24 * 60 * 60 * 1000));
}

function normalizePhone10(raw?: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 10) return "";
  const last10 = digits.slice(-10);
  if (/^(\d)\1{9}$/.test(last10) || last10 === "1234567890" || last10 === "9876543210") {
    return "";
  }
  return last10;
}

function normalizeFatherName(raw?: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\b(mr|shri|sri|late|md|mohd|mohammad)\.?\s+/g, "")
    .replace(/\s+/g, " ");
}

export function classifyFeeTagadaStatus(
  dueAmount: number,
  record?: FeeCallFollowUpRecord | null,
  todayYmd = getLocalTodayYmd()
): TagadaQueueBucket {
  if (dueAmount <= 0) {
    return "PAID_SETTLED";
  }
  if (!record || (!record.lastCallAt && !record.promiseDate && !record.nextCallDate)) {
    return "NEVER_CALLED";
  }
  if (record.nextCallDate) {
    if (todayYmd >= record.nextCallDate) {
      if (record.promiseDate && todayYmd > record.promiseDate) {
        return "BROKEN_PROMISE";
      }
      return "CALL_TODAY";
    }
    return "SCHEDULED_WAIT";
  }
  if (record.promiseDate) {
    if (todayYmd > record.promiseDate) return "BROKEN_PROMISE";
    return "SCHEDULED_WAIT";
  }
  return "CALL_TODAY";
}

export function buildFamilyTagadaGroups(
  rows: TagadaStudentFeeRow[],
  followUpMap: Map<string, FeeCallFollowUpRecord>,
  todayYmd = getLocalTodayYmd()
): TagadaFamilyGroup[] {
  const n = rows.length;
  if (n === 0) return [];

  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    let cur = x;
    while (cur !== root) {
      const nxt = parent[cur];
      parent[cur] = root;
      cur = nxt;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const indexByStudentId = new Map<string, number>();
  const indexByFamilyGroupId = new Map<string, number>();
  const indexByPhoneFather = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const row = rows[i];
    indexByStudentId.set(row.student.id, i);

    const famId = String(row.student.familyGroupId || "").trim();
    if (famId) {
      const prev = indexByFamilyGroupId.get(famId);
      if (prev !== undefined) union(prev, i);
      else indexByFamilyGroupId.set(famId, i);
    }

    const p10 = normalizePhone10(row.phone || row.student.phone || row.student.whatsappNo);
    const fName = normalizeFatherName(row.student.fatherName);
    if (p10 && fName.length >= 2) {
      const key = `${p10}__${fName}`;
      const prev = indexByPhoneFather.get(key);
      if (prev !== undefined) union(prev, i);
      else indexByPhoneFather.set(key, i);
    }
  }

  for (let i = 0; i < n; i++) {
    const sibIds = Array.isArray(rows[i].student.siblingStudentIds)
      ? rows[i].student.siblingStudentIds!
      : [];
    for (const sibId of sibIds) {
      const j = indexByStudentId.get(sibId);
      if (j !== undefined) union(i, j);
    }
  }

  const buckets = new Map<number, TagadaStudentFeeRow[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = buckets.get(root) || [];
    list.push(rows[i]);
    buckets.set(root, list);
  }

  const groups: TagadaFamilyGroup[] = [];
  for (const members of buckets.values()) {
    const sortedMembers = [...members].sort((a, b) => {
      if (b.dueAmount !== a.dueAmount) return b.dueAmount - a.dueAmount;
      return (a.student.name || "").localeCompare(b.student.name || "");
    });
    const unpaidMembers = sortedMembers.filter((m) => m.dueAmount > 0);
    const primaryRow = unpaidMembers[0] || sortedMembers[0];
    const combinedDue = sortedMembers.reduce((sum, m) => sum + Math.max(0, m.dueAmount), 0);
    const maxUnpaidMonths = sortedMembers.reduce((mx, m) => Math.max(mx, m.unpaidMonthsCount || 0), 0);

    const phone =
      sortedMembers.map((m) => followUpMap.get(m.student.id)?.phone || m.phone).find((p) => p && p.trim().length >= 5) ||
      "";
    const fatherName =
      sortedMembers.map((m) => m.student.fatherName).find((f) => Boolean(f && f.trim())) || "";

    const memberRecords = sortedMembers
      .map((m) => followUpMap.get(m.student.id))
      .filter((r): r is FeeCallFollowUpRecord => Boolean(r));
    memberRecords.sort((a, b) => (b.lastCallAt || b.updatedAt || "").localeCompare(a.lastCallAt || a.updatedAt || ""));
    const latestRecord = memberRecords[0] || null;

    const explicitFamId = sortedMembers.find((m) => m.student.familyGroupId)?.student.familyGroupId;
    const familyKey = explicitFamId
      ? `fam_${explicitFamId}`
      : sortedMembers.length > 1
        ? `fam_${sortedMembers.map((m) => m.student.id).sort().join("_")}`
        : `stu_${primaryRow.student.id}`;

    const displayTitle = sortedMembers
      .map((m) => `${m.student.name} (${m.className})`)
      .join(" + ");

    const bucket = classifyFeeTagadaStatus(combinedDue, latestRecord, todayYmd);

    groups.push({
      familyKey,
      members: sortedMembers,
      unpaidMembers,
      primaryRow,
      combinedDue,
      maxUnpaidMonths,
      phone,
      fatherName,
      displayTitle,
      record: latestRecord,
      bucket,
    });
  }

  return groups;
}
