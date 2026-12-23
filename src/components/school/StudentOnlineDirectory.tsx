import React, { useMemo, useState } from "react";
import {
  Search,
  Smartphone,
  Wifi,
  WifiOff,
  PhoneCall,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Users,
} from "lucide-react";
import type { School, SchoolClass, SchoolStudent } from "../../school-types";
import type { StudentPresenceSnapshot } from "../../services/studentPresenceService";

export type StudentDirectoryStatusFilter =
  | "ALL"
  | "ONLINE"
  | "APP_ACTIVE"
  | "NOT_ACTIVE"
  | "OFFLINE";

interface Props {
  school: School;
  students: SchoolStudent[];
  classes: SchoolClass[];
  presenceMap: Record<string, StudentPresenceSnapshot>;
  onStartAgentCall?: (student: SchoolStudent) => void;
  onStartDirectNstaCall?: (student: SchoolStudent) => void;
  theme?: "current" | "white" | "black";
}

function formatLastSeenLabel(ts: number | null): string {
  if (!ts) return "Never logged in";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days <= 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function cleanIndianPhone10(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

function formatPlatformLabel(p?: StudentPresenceSnapshot["platform"]): string {
  if (p === "android_native") return "Android App";
  if (p === "pwa") return "Installed PWA";
  if (p === "web") return "Web Portal";
  return "Not Active";
}

export const StudentOnlineDirectory: React.FC<Props> = ({
  school,
  students,
  classes,
  presenceMap,
  onStartAgentCall,
  onStartDirectNstaCall,
  theme = "current",
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StudentDirectoryStatusFilter>("ALL");
  const [classFilter, setClassFilter] = useState<string>("ALL");

  const isLight = theme === "white";

  const activeStudents = useMemo(
    () =>
      students.filter(
        (s) => s && s.active !== false && String((s as any).status || "").toLowerCase() !== "deleted"
      ),
    [students]
  );

  const classMap = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      if (c.id) map.set(c.id, `${c.name}${c.section ? ` (${c.section})` : ""}`);
    });
    return map;
  }, [classes]);

  const enrichedRows = useMemo(() => {
    return activeStudents.map((student) => {
      const snap = presenceMap[String(student.id)];
      const isOnline = Boolean(snap?.isOnline);
      const appInstalled = Boolean(snap?.appInstalled);
      const platform = snap?.platform || "unknown";
      const lastSeen = snap?.lastSeen || null;
      const phone10 = cleanIndianPhone10((student as any).parentPhone || student.phone);
      const classLabel =
        student.className || classMap.get(String(student.classId || "")) || "General";

      return {
        student,
        snap,
        isOnline,
        appInstalled,
        platform,
        lastSeen,
        phone10,
        classLabel,
      };
    });
  }, [activeStudents, presenceMap, classMap]);

  const summary = useMemo(() => {
    let onlineCount = 0;
    let appActiveCount = 0;
    let notActiveCount = 0;
    let offlineCount = 0;

    for (const row of enrichedRows) {
      if (row.isOnline) onlineCount += 1;
      else offlineCount += 1;
      if (row.appInstalled) appActiveCount += 1;
      else notActiveCount += 1;
    }

    return {
      total: enrichedRows.length,
      onlineCount,
      appActiveCount,
      notActiveCount,
      offlineCount,
    };
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows
      .filter((row) => {
        if (classFilter !== "ALL" && String(row.student.classId || "") !== classFilter) {
          return false;
        }
        if (statusFilter === "ONLINE" && !row.isOnline) return false;
        if (statusFilter === "OFFLINE" && row.isOnline) return false;
        if (statusFilter === "APP_ACTIVE" && !row.appInstalled) return false;
        if (statusFilter === "NOT_ACTIVE" && row.appInstalled) return false;

        if (!q) return true;
        const haystack = [
          row.student.name,
          row.student.fatherName,
          row.student.admissionNo,
          row.student.rollNo,
          row.classLabel,
          row.phone10,
          row.student.phone,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        if (a.appInstalled !== b.appInstalled) return a.appInstalled ? -1 : 1;
        return Number(b.lastSeen || 0) - Number(a.lastSeen || 0);
      });
  }, [enrichedRows, classFilter, statusFilter, searchQuery]);

  const portalUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?schoolPortal=1&schoolId=${encodeURIComponent(school.id)}`
      : "";

  const surfaceCls = isLight
    ? "bg-white border-slate-200 text-slate-900"
    : "bg-slate-950 border-slate-800 text-slate-100";
  const subSurfaceCls = isLight
    ? "bg-slate-50 border-slate-200 text-slate-800"
    : "bg-slate-900 border-slate-800 text-slate-100";
  const mutedCls = isLight ? "text-slate-500" : "text-slate-400";

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-4 sm:p-5 space-y-4 ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight">
              Student App & Live Online Directory
            </h2>
            <p className={`text-xs mt-0.5 ${mutedCls}`}>
              Kaun online hai, kiske mobile me school app active hai aur kiska abhi login baaki hai
            </p>
          </div>
          <div className={`text-xs font-mono tabular-nums ${mutedCls}`}>
            {filteredRows.length} / {summary.total} Students
          </div>
        </div>

        {/* 4-column KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
            <p className={`text-xs font-medium ${mutedCls}`}>Total Students</p>
            <p className="text-2xl font-bold tabular-nums mt-1">{summary.total}</p>
          </div>
          <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
            <p className={`text-xs font-medium ${mutedCls}`}>Online Now</p>
            <p className="text-2xl font-bold text-emerald-500 tabular-nums mt-1">
              {summary.onlineCount}
            </p>
          </div>
          <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
            <p className={`text-xs font-medium ${mutedCls}`}>App Active</p>
            <p className="text-2xl font-bold text-sky-500 tabular-nums mt-1">
              {summary.appActiveCount}
            </p>
          </div>
          <div className={`rounded-lg border p-3 ${subSurfaceCls}`}>
            <p className={`text-xs font-medium ${mutedCls}`}>App Not Active</p>
            <p className="text-2xl font-bold text-amber-500 tabular-nums mt-1">
              {summary.notActiveCount}
            </p>
          </div>
        </div>

        {/* Search, Class & Filter Controls */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${mutedCls}`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student name, admission no, class, phone..."
              className={`w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg border text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${subSurfaceCls}`}
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${subSurfaceCls}`}
          >
            <option value="ALL">All Classes ({classes.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.section ? ` (${c.section})` : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: "ALL", label: `All (${summary.total})` },
              { id: "ONLINE", label: `Online Now (${summary.onlineCount})` },
              { id: "APP_ACTIVE", label: `App Active (${summary.appActiveCount})` },
              { id: "NOT_ACTIVE", label: `Not Active (${summary.notActiveCount})` },
              { id: "OFFLINE", label: `Offline (${summary.offlineCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                statusFilter === tab.id
                  ? "bg-emerald-600 text-white"
                  : `${subSurfaceCls} hover:border-emerald-500/50`
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Directory Rows */}
      <div className={`rounded-xl border overflow-hidden ${surfaceCls}`}>
        {filteredRows.length === 0 ? (
          <div className={`py-14 px-4 text-center space-y-2 ${mutedCls}`}>
            <Users className="w-8 h-8 mx-auto opacity-40" />
            <p className="text-sm font-semibold">Koi student is filter se match nahi hua</p>
            <p className="text-xs">Search ya filter reset karke saare students dekhein.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/15 max-h-[580px] overflow-y-auto">
            {filteredRows.map(
              ({ student, isOnline, appInstalled, platform, lastSeen, phone10, classLabel }) => {
                const inviteText = encodeURIComponent(
                  `Namaste, ${school.name || "School"} ka NSTA App apne phone me install/login karein taaki fee, attendance aur school call alerts turant milein: ${portalUrl}`
                );
                const whatsappHref = phone10
                  ? `https://wa.me/91${phone10}?text=${inviteText}`
                  : "";

                return (
                  <div
                    key={student.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-500/5 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold truncate">{student.name}</p>
                        {isOnline ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
                            <Wifi className="w-3.5 h-3.5" />
                            <span>Online</span>
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${mutedCls}`}>
                            <WifiOff className="w-3.5 h-3.5" />
                            <span>Offline</span>
                          </span>
                        )}
                      </div>

                      <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${mutedCls}`}>
                        <span>{classLabel}</span>
                        {student.rollNo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">Roll {student.rollNo}</span>
                          </>
                        )}
                        {phone10 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{phone10}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          {appInstalled ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-sky-500" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                          )}
                          <span>{formatPlatformLabel(platform)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {isOnline ? "Active now" : formatLastSeenLabel(lastSeen)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {onStartAgentCall && (
                        <button
                          type="button"
                          onClick={() => onStartAgentCall(student)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>Agent Call</span>
                        </button>
                      )}

                      {onStartDirectNstaCall && (
                        <button
                          type="button"
                          onClick={() => onStartDirectNstaCall(student)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition ${subSurfaceCls}`}
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>NSTA Call</span>
                        </button>
                      )}

                      {!appInstalled && whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-amber-500/40 text-amber-500 hover:bg-amber-500/10 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>WhatsApp App Link</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              }
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentOnlineDirectory;
