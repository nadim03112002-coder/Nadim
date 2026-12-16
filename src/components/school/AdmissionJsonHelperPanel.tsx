import React, { useMemo, useRef, useState } from "react";
import {
  FileJson,
  Upload,
  Copy,
  Check,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  X,
  ClipboardPaste,
  Sparkles,
  PanelRightOpen,
  PanelRightClose,
} from "lucide-react";
import { toast } from "sonner";
import type { SchoolClass } from "../../school-types";
import {
  copyTextSafely,
  mapAdmissionRecord,
  parseAdmissionJsonText,
  SAMPLE_ADMISSION_JSON_TEXT,
  type JsonHelperFieldEntry,
  type MappedAdmissionValues,
} from "../../utils/admissionJsonHelper";

export interface AdmissionJsonSessionState {
  fileName: string;
  records: Record<string, unknown>[];
  selectedIndex: number;
  mapped: MappedAdmissionValues;
  entries: JsonHelperFieldEntry[];
  autoFilledCount: number;
}

interface UploadBarProps {
  classes?: SchoolClass[];
  session: AdmissionJsonSessionState | null;
  helperOpen: boolean;
  onToggleHelper: () => void;
  onJsonLoaded: (next: AdmissionJsonSessionState) => void;
  onSelectRecordIndex: (idx: number) => void;
  onReapplyAutoFill: () => void;
  onClear: () => void;
  compact?: boolean;
}

export const AdmissionJsonUploadBar: React.FC<UploadBarProps> = ({
  classes = [],
  session,
  helperOpen,
  onToggleHelper,
  onJsonLoaded,
  onSelectRecordIndex,
  onReapplyAutoFill,
  onClear,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteDraft, setPasteDraft] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);

  const processRawJson = (rawText: string, fileName: string) => {
    try {
      const { records } = parseAdmissionJsonText(rawText);
      const { mapped, entries, autoFilledFields } = mapAdmissionRecord(records[0], classes);
      setParseError(null);
      setShowPasteBox(false);
      onJsonLoaded({
        fileName,
        records,
        selectedIndex: 0,
        mapped,
        entries,
        autoFilledCount: autoFilledFields.length,
      });
    } catch (err: any) {
      const msg = err?.message || "JSON पढ़ने में त्रुटि हुई।";
      setParseError(msg);
      toast.error(msg);
    }
  };

  // NOTE: Parent wrapper passes onJsonLoaded which re-maps with real school classes;
  // here we parse records cleanly and let parent apply mapping with its classes prop.
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      processRawJson(text, file.name);
    } catch {
      toast.error("JSON फ़ाइल पढ़ी नहीं जा सकी।");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/70 p-3 sm:p-3.5 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <FileJson className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                JSON Admission Auto-Fill &amp; Live Helper
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Admin / Authorized Staff Only
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
              {session
                ? `${session.fileName} · ${session.entries.length} fields · ${session.autoFilledCount} auto-filled`
                : "JSON अपलोड करें — जितना डेटा समझ आएगा फॉर्म में भर जाएगा और बाकी सारा डेटा Copy बटन के साथ Live Helper पर रहेगा।"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>{session ? "Change JSON" : "Upload JSON"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setParseError(null);
              setShowPasteBox((v) => !v);
            }}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
            <span>Paste JSON</span>
          </button>

          {session && (
            <>
              <button
                type="button"
                onClick={onReapplyAutoFill}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                title="फॉर्म में दोबारा Auto-Fill करें"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Re-Fill</span>
              </button>
              <button
                type="button"
                onClick={onToggleHelper}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                  helperOpen
                    ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600"
                }`}
              >
                {helperOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{helperOpen ? "Hide Helper" : `Show Helper (${session.entries.length})`}</span>
              </button>
              <button
                type="button"
                onClick={onClear}
                className="p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 transition cursor-pointer shrink-0"
                title="JSON साफ़ करें"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Multi-Record Switcher if JSON has 2+ students */}
      {session && session.records.length > 1 && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              JSON Students ({session.selectedIndex + 1} / {session.records.length}):
            </span>
            <select
              value={session.selectedIndex}
              onChange={(e) => onSelectRecordIndex(Number(e.target.value))}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold max-w-[220px]"
            >
              {session.records.map((rec, idx) => {
                const candidateName =
                  String(
                    rec.studentName ||
                      rec.name ||
                      rec.fullName ||
                      rec.childName ||
                      `Student #${idx + 1}`
                  ).trim() || `Student #${idx + 1}`;
                const candidateFather = String(rec.fatherName || rec.father || "").trim();
                return (
                  <option key={idx} value={idx}>
                    {idx + 1}. {candidateName}
                    {candidateFather ? ` (S/o ${candidateFather})` : ""}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={session.selectedIndex <= 0}
              onClick={() => onSelectRecordIndex(session.selectedIndex - 1)}
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer flex items-center gap-0.5 text-xs font-semibold"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={session.selectedIndex >= session.records.length - 1}
              onClick={() => onSelectRecordIndex(session.selectedIndex + 1)}
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer flex items-center gap-0.5 text-xs font-semibold"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Paste JSON Drawer */}
      {showPasteBox && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              नीचे JSON पेस्ट करें (एक छात्र या अनेक छात्रों की सूची):
            </span>
            <button
              type="button"
              onClick={() => setPasteDraft(SAMPLE_ADMISSION_JSON_TEXT)}
              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Sample JSON भरें
            </button>
          </div>
          <textarea
            value={pasteDraft}
            onChange={(e) => setPasteDraft(e.target.value)}
            rows={compact ? 4 : 5}
            placeholder='{ "studentName": "Aarav Kumar", "fatherName": "Rajesh Kumar", "aadhaarNo": "452189632145", "mobile": "9876543210" }'
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {parseError && (
            <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{parseError}</p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => processRawJson(pasteDraft, "Pasted JSON")}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              Load &amp; Auto-Fill
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface SupporterPanelProps {
  session: AdmissionJsonSessionState;
  onSelectRecordIndex: (idx: number) => void;
  onReapplyAutoFill: () => void;
  onClose?: () => void;
  className?: string;
}

export const AdmissionJsonLiveSupporter: React.FC<SupporterPanelProps> = ({
  session,
  onSelectRecordIndex,
  onReapplyAutoFill,
  onClose,
  className = "",
}) => {
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "key" | "unmapped">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [collapsedMobile, setCollapsedMobile] = useState(false);

  const sortedEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = session.entries.filter((item) => {
      if (filterMode === "key" && !item.isImportant) return false;
      if (filterMode === "unmapped" && item.autoMappedTo) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        item.value.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (a.isImportant !== b.isImportant) return a.isImportant ? -1 : 1;
      return 0;
    });
  }, [session.entries, search, filterMode]);

  const handleCopyValue = async (entry: JsonHelperFieldEntry) => {
    const ok = await copyTextSafely(entry.value);
    if (ok) {
      setCopiedId(entry.id);
      toast.success(`${entry.label} कॉपी हो गया — अब कहीं भी Paste करें`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === entry.id ? null : prev));
      }, 1500);
    } else {
      toast.error("कॉपी करने में समस्या आई — कृपया टेक्स्ट सेलेक्ट करके कॉपी करें।");
    }
  };

  return (
    <aside
      className={`rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-col overflow-hidden ${className}`}
      aria-label="Live JSON Admission Helper"
    >
      {/* Header */}
      <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <FileJson className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
              Live JSON Supporter
            </h4>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
            {session.entries.length} fields · {session.autoFilledCount} auto-filled · 1-Click Copy
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsedMobile((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            title={collapsedMobile ? "खोलें" : "समेटें"}
          >
            {collapsedMobile ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onReapplyAutoFill}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
            title="दोबारा Auto-Fill चलाएं"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title="Helper छुपाएं"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {!collapsedMobile && (
        <>
          {/* Multi-record quick bar inside supporter */}
          {session.records.length > 1 && (
            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-indigo-50/50 dark:bg-indigo-950/20 flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={session.selectedIndex <= 0}
                onClick={() => onSelectRecordIndex(session.selectedIndex - 1)}
                className="p-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-semibold text-slate-700 dark:text-slate-200 truncate tabular-nums">
                Student {session.selectedIndex + 1} of {session.records.length}
              </span>
              <button
                type="button"
                disabled={session.selectedIndex >= session.records.length - 1}
                onClick={() => onSelectRecordIndex(session.selectedIndex + 1)}
                className="p-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Search & Filter */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="खोजें: father, aadhar, mobile, pin..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`py-1 rounded-md transition cursor-pointer whitespace-nowrap truncate ${
                  filterMode === "all"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                All ({session.entries.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("key")}
                className={`py-1 rounded-md transition cursor-pointer whitespace-nowrap truncate ${
                  filterMode === "key"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                Key Info
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("unmapped")}
                className={`py-1 rounded-md transition cursor-pointer whitespace-nowrap truncate ${
                  filterMode === "unmapped"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                Copy Only
              </button>
            </div>
          </div>

          {/* Field Rows with 1-Click Copy */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 max-h-[340px] lg:max-h-[calc(82vh-180px)]">
            {sortedEntries.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                इस फ़िल्टर में कोई फ़ील्ड नहीं मिला।
              </div>
            ) : (
              sortedEntries.map((entry) => {
                const isCopied = copiedId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                          {entry.label}
                        </span>
                        {entry.autoMappedTo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Auto ✓
                            </span>
                          </>
                        )}
                      </div>
                      <p
                        className={`mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white break-words select-all ${
                          entry.isNumericId ? "font-mono tabular-nums tracking-tight" : ""
                        }`}
                      >
                        {entry.value}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyValue(entry)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer shrink-0 whitespace-nowrap ${
                        isCopied
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3 h-3 shrink-0" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 shrink-0" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </aside>
  );
};

export function buildAdmissionJsonSession(
  records: Record<string, unknown>[],
  fileName: string,
  selectedIndex: number,
  classes: SchoolClass[]
): AdmissionJsonSessionState {
  const safeIndex = Math.max(0, Math.min(selectedIndex, records.length - 1));
  const { mapped, entries, autoFilledFields } = mapAdmissionRecord(records[safeIndex], classes);
  return {
    fileName,
    records,
    selectedIndex: safeIndex,
    mapped,
    entries,
    autoFilledCount: autoFilledFields.length,
  };
}
