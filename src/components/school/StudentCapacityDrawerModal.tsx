// @ts-nocheck
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Users,
  ChevronRight,
  X,
  Check,
  AlertCircle,
  SlidersHorizontal,
} from "lucide-react";
import {
  YEARLY_STUDENT_SLABS,
  formatStudentSlabLabel,
  getElitePricingForSlab,
  getLitePriceForSlab,
} from "../../school-types";

interface Props {
  selectedSlab: number;
  onSelectSlab: (slab: number) => void;
  title?: string;
  hasTakenSubscription?: boolean;
}

const fmtINR = (amt: number) => `₹${Math.round(amt || 0).toLocaleString("en-IN")}`;

export const StudentCapacityDrawerModal: React.FC<Props> = ({
  selectedSlab,
  onSelectSlab,
  title = "Student Capacity",
  hasTakenSubscription = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const selectedLabel = formatStudentSlabLabel(selectedSlab);
  const availableTierHint =
    selectedSlab >= 5000
      ? "Elite & ULTRA Available"
      : selectedSlab === 2000
      ? "Lite, Elite & ULTRA Available"
      : "Lite & Elite Available";

  const drawerNode =
    isOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-end sm:items-stretch sm:justify-end bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
            aria-label="Select Student Capacity Pack"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="w-full sm:max-w-md bg-white dark:bg-slate-900 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-none shadow-2xl flex flex-col max-h-[86dvh] sm:max-h-full sm:h-full overflow-hidden animate-in slide-in-from-bottom-6 sm:slide-in-from-right-6 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Mobile drag bar */}
              <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>

              {/* Drawer Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight">
                        Student Capacity Pack Chunein
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Tap karke pack select karein — plans turant update honge
                      </p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer shrink-0"
                  aria-label="Close drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Combined Multi-Branch Rule */}
              <div className="px-4 sm:px-5 pt-3 shrink-0">
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/25 px-3 py-2.5 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                    <strong>3 Branches Combined Rule:</strong> Elite mein milne wali 3 branches ke{" "}
                    <strong>sabhi students mila kar</strong> selected pack limit count hogi.{" "}
                    <strong className="tabular-nums">2,000+</strong> ke liye{" "}
                    <strong>Unlimited</strong> chunein.
                  </p>
                </div>
              </div>

              {/* 5 Capacity Options List */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                {YEARLY_STUDENT_SLABS.map((slab) => {
                  const active = selectedSlab === slab;
                  const label = formatStudentSlabLabel(slab);
                  const liteAvailable = slab <= 2000;
                  const ultraAvailable = slab >= 2000;
                  const eliteInfo = getElitePricingForSlab(slab);
                  const liteAmt = liteAvailable ? getLitePriceForSlab(slab) : null;

                  const tiersText =
                    slab >= 5000
                      ? "Elite (3 Branches Unlimited) · ULTRA (Unlimited)"
                      : slab === 2000
                      ? "Teeno Tiers: Lite · Elite (3 Branches) · ULTRA"
                      : "Lite (1 Branch) · Elite (3 Branches Combined)";

                  return (
                    <button
                      key={slab}
                      type="button"
                      onClick={() => {
                        onSelectSlab(slab);
                        setIsOpen(false);
                      }}
                      className={`w-full text-left rounded-2xl border p-3.5 transition cursor-pointer flex items-center justify-between gap-3 ${
                        active
                          ? "border-slate-900 dark:border-amber-400 bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-white"
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-base sm:text-lg font-black tabular-nums leading-none">
                            {slab >= 5000 ? "Unlimited" : `${label} Students`}
                          </span>
                          {slab >= 5000 && (
                            <span
                              className={`text-[10px] font-bold ${
                                active ? "text-slate-300 dark:text-slate-900" : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              (2,000+ Total)
                            </span>
                          )}
                        </div>

                        <p
                          className={`text-[11px] font-semibold ${
                            active ? "text-slate-200 dark:text-slate-900" : "text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {tiersText}
                        </p>

                        <p
                          className={`text-[11px] font-bold tabular-nums ${
                            active ? "text-amber-300 dark:text-slate-950" : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {liteAmt !== null ? `Lite ${fmtINR(liteAmt)} · ` : ""}
                          Elite {fmtINR(hasTakenSubscription ? eliteInfo.renewal : eliteInfo.firstYear)}/yr
                          {ultraAvailable ? ` · ULTRA ${hasTakenSubscription ? "₹2L/yr" : "₹3L/yr"}` : ""}
                        </p>
                      </div>

                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                          active
                            ? "bg-amber-500 dark:bg-slate-950 text-slate-950 dark:text-amber-400 border-amber-400 dark:border-slate-900"
                            : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-transparent"
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2.5 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Users className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-none truncate">
              <span>{title}</span>
              <span>·</span>
              <span className="truncate">3 Branches Combined</span>
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
              <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums leading-tight">
                {selectedSlab >= 5000 ? "Unlimited (2,000+)" : `${selectedLabel} Students`}
              </span>
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 leading-tight">
                · {availableTierHint}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-black inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3 h-3 shrink-0" />
          <span>Change</span>
          <ChevronRight className="w-3 h-3 shrink-0" />
        </button>
      </div>

      {drawerNode}
    </>
  );
};

export default StudentCapacityDrawerModal;
