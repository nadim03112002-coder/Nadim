import React, { useEffect, useRef, useState } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  ClipboardCheck,
  Globe,
} from "lucide-react";
import { pickLang, useAppLang } from "../../utils/appLang";

interface Props {
  onOpenEntranceExam?: () => void;
  onOpenBoardTest?: () => void;
  onVisitWebsite?: () => void;
  tone?: "white" | "black" | "current" | "auto";
  compact?: boolean;
  className?: string;
}

export const QuickExamLauncherButton: React.FC<Props> = ({
  onOpenEntranceExam,
  onOpenBoardTest,
  onVisitWebsite,
  tone = "auto",
  compact = false,
  className = "",
}) => {
  const [lang] = useAppLang();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown, { passive: true });
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!onOpenEntranceExam && !onOpenBoardTest) {
    return null;
  }

  const isWhite = tone === "white";
  const isBlack = tone === "black";
  const isCurrent = tone === "current";

  const triggerToneClass = isWhite
    ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
    : isBlack
    ? "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/35"
    : isCurrent
    ? "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/35"
    : "bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";

  const menuToneClass = isWhite
    ? "bg-white border-slate-200 text-slate-900"
    : isBlack
    ? "bg-[#0a0a0a] border-neutral-800 text-white"
    : isCurrent
    ? "bg-[#0d1f3f] border-[#213e75] text-white"
    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white";

  const itemHoverClass = isWhite
    ? "hover:bg-slate-100"
    : isBlack
    ? "hover:bg-neutral-900"
    : isCurrent
    ? "hover:bg-white/10"
    : "hover:bg-slate-100 dark:hover:bg-slate-800";

  const subTextClass = isWhite
    ? "text-slate-500"
    : isBlack || isCurrent
    ? "text-slate-400"
    : "text-slate-500 dark:text-slate-400";

  return (
    <div ref={rootRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center justify-center gap-0.5 sm:gap-1 min-h-[32px] sm:min-h-[36px] ${
          compact ? "px-1.5 sm:px-2 py-1 sm:py-1.5" : "px-2.5 py-1.5"
        } rounded-xl border text-xs font-semibold transition-colors cursor-pointer active:scale-95 whitespace-nowrap shrink-0 ${triggerToneClass}`}
        title={pickLang(
          lang,
          "एंट्रेंस एग्जाम और 1वीं–12वीं बोर्ड टेस्ट खोलें",
          "Open Entrance Exam & 1st–12th Board Test"
        )}
        aria-label="Open Entrance Exam and Board Test"
        aria-expanded={open}
      >
        <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">
          {pickLang(lang, "टेस्ट / एग्जाम", "Tests")}
        </span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute right-0 top-full mt-2 w-64 rounded-2xl border shadow-xl z-[140] p-1.5 ${menuToneClass}`}
          role="menu"
        >
          {onOpenEntranceExam && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenEntranceExam();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${itemHoverClass}`}
            >
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">
                  {pickLang(lang, "एंट्रेंस एग्जाम", "Entrance Exam")}
                </div>
                <div className={`text-[11px] truncate ${subTextClass}`}>
                  {pickLang(lang, "कक्षा 1–8 प्रवेश परीक्षा", "Class 1–8 Admission Test")}
                </div>
              </div>
            </button>
          )}

          {onOpenBoardTest && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenBoardTest();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${itemHoverClass}`}
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">
                  {pickLang(lang, "1वीं–12वीं बोर्ड टेस्ट", "1st–12th Board Test")}
                </div>
                <div className={`text-[11px] truncate ${subTextClass}`}>
                  {pickLang(lang, "CBSE & BSEB ऑब्जेक्टिव क्विज़", "CBSE & BSEB Objective Quiz")}
                </div>
              </div>
            </button>
          )}

          {onVisitWebsite && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onVisitWebsite();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer border-t mt-1 pt-2.5 ${
                isWhite
                  ? "border-slate-100"
                  : isBlack
                  ? "border-neutral-800"
                  : isCurrent
                  ? "border-white/10"
                  : "border-slate-100 dark:border-slate-800"
              } ${itemHoverClass}`}
            >
              <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">
                  {pickLang(lang, "स्कूल वेबसाइट", "School Website")}
                </div>
                <div className={`text-[11px] truncate ${subTextClass}`}>
                  {pickLang(lang, "कैंपस व एडमिशन पोर्टल", "Campus & Admission Portal")}
                </div>
              </div>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default QuickExamLauncherButton;
