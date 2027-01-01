import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Type,
} from "lucide-react";
import { toast } from "sonner";
import type { School } from "../../school-types";
import {
  TOTAL_PRE_PRIMARY_SETS,
  evaluatePrePrimaryScore,
  formatPrePrimarySetId,
  generatePrePrimaryPaperSet,
  renderPrePrimaryIconSvg,
  type PrePrimaryIconKey,
  type PrePrimaryQuestion,
} from "../../data/entrance/prePrimaryScreening20Sets";
import {
  getPrePrimaryClassPaper,
  renderPrePrimaryArtSvg,
  renderPrePrimarySectionCornerArtSvg,
  type PrePrimaryArtKey,
  type PrePrimaryClassKey,
  type PrePrimaryPaperBlock,
  type PrePrimaryPaperSection,
} from "../../data/entrance/prePrimaryClassPapers";
import {
  buildPrePrimaryClassPaperHtmlBundle,
  buildPrePrimaryScreeningHtmlBundle,
  downloadPrePrimaryClassPaperPdf,
  downloadPrePrimaryScreeningPdf,
  resolveExamPaperMasthead,
} from "../../utils/entrancePaperPdf";
import { mountAndPrintA4Sync } from "../../utils/a4PrintHelper";
import { A4PrintPreviewOverlay } from "./A4PrintPreviewOverlay";

interface Props {
  school: School;
  initialClass?: PrePrimaryClassKey;
  embeddedMode?: boolean;
  hideCombinedMode?: boolean;
  examTitleOverride?: string;
  schoolNameOverride?: string;
  schoolAddressOverride?: string;
  onClassChange?: (cls: PrePrimaryClassKey) => void;
  onSwitchToTextBank?: () => void;
}

const ArtSvgPreview: React.FC<{
  art: PrePrimaryArtKey;
  size?: number;
  color?: string;
  bw?: boolean;
}> = ({ art, size = 32, color, bw = false }) => {
  const markup = useMemo(
    () => renderPrePrimaryArtSvg(art, { size, color, bw }),
    [art, size, color, bw]
  );
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
};

const SectionCornerArtPreview: React.FC<{
  sectionKey: "english" | "hindi" | "math";
  bw?: boolean;
}> = ({ sectionKey, bw = false }) => {
  const markup = useMemo(
    () => renderPrePrimarySectionCornerArtSvg(sectionKey, { bw }),
    [sectionKey, bw]
  );
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
};

const SvgIconPreview: React.FC<{
  icon: PrePrimaryIconKey;
  size?: number;
  color?: string;
  bw?: boolean;
  hollow?: boolean;
}> = ({ icon, size = 24, color, bw = false, hollow = false }) => {
  const markup = useMemo(
    () => renderPrePrimaryIconSvg(icon, { size, color, bw, hollow }),
    [icon, size, color, bw, hollow]
  );
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
};

export const PrePrimaryScreeningPanel: React.FC<Props> = ({
  school,
  initialClass = "NURSERY",
  embeddedMode = false,
  hideCombinedMode = false,
  examTitleOverride,
  schoolNameOverride,
  schoolAddressOverride,
  onClassChange,
  onSwitchToTextBank,
}) => {
  const [studioMode, setStudioMode] = useState<"class_paper" | "combined">(
    "class_paper"
  );
  const [selectedClassKey, setSelectedClassKey] =
    useState<PrePrimaryClassKey>(initialClass);
  const [classLayoutMode, setClassLayoutMode] = useState<"2page" | "1page">(
    "2page"
  );
  const [classFontPx, setClassFontPx] = useState<number>(10.5);
  const [setNumber, setSetNumber] = useState<number>(1);
  const [bwPrint, setBwPrint] = useState<boolean>(false);
  const [fontSizePx, setFontSizePx] = useState<number>(10.5);
  const [showAnswers, setShowAnswers] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [sheetView, setSheetView] = useState<"all" | "p1" | "p2" | "p3">("all");
  const [printPreviewData, setPrintPreviewData] = useState<{
    title: string;
    pagesHtml: string[];
    fullCss: string;
    docTitle: string;
    mode: "full" | "questions_only";
    kind: "class_paper" | "combined";
  } | null>(null);

  useEffect(() => {
    setSelectedClassKey(initialClass);
  }, [initialClass]);

  const handleSelectClassKey = (cls: PrePrimaryClassKey) => {
    setSelectedClassKey(cls);
    setStudioMode("class_paper");
    onClassChange?.(cls);
  };

  // Placement rule thresholds & interactive marks tester (combined screening mode)
  const [lkgThreshold, setLkgThreshold] = useState<number>(40);
  const [ukgThreshold, setUkgThreshold] = useState<number>(70);
  const [sampleMarks, setSampleMarks] = useState<number>(24);

  const masthead = useMemo(
    () =>
      resolveExamPaperMasthead(school, {
        schoolNameOverride,
        schoolAddressOverride,
      }),
    [school, schoolNameOverride, schoolAddressOverride]
  );

  const classPaper = useMemo(
    () => getPrePrimaryClassPaper(selectedClassKey),
    [selectedClassKey]
  );
  const effectiveExamTitle =
    (examTitleOverride || "").trim() || classPaper.examTitle;

  const paper = useMemo(() => generatePrePrimaryPaperSet(setNumber), [setNumber]);
  const placementPreview = useMemo(
    () =>
      evaluatePrePrimaryScore(
        sampleMarks,
        paper.totalMarks,
        lkgThreshold,
        ukgThreshold
      ),
    [sampleMarks, paper.totalMarks, lkgThreshold, ukgThreshold]
  );

  const handlePrintClassPaperA4 = (mode: "full" | "questions_only") => {
    try {
      const bundle = buildPrePrimaryClassPaperHtmlBundle({
        school,
        paper: classPaper,
        mode,
        layoutMode: classLayoutMode,
        bwPrint,
        fontSizePx: classFontPx,
        examTitleOverride: effectiveExamTitle,
        schoolNameOverride,
        schoolAddressOverride,
      });
      setPrintPreviewData({
        title: `Class ${classPaper.classLabel} Illustrated Question Paper (100 Marks)`,
        pagesHtml: bundle.pagesHtml,
        fullCss: bundle.fullCss,
        docTitle: bundle.docTitle,
        mode,
        kind: "class_paper",
      });
      mountAndPrintA4Sync(bundle.pagesHtml, bundle.fullCss, bundle.docTitle);
    } catch (err: any) {
      toast.error("A4 Print में त्रुटि: " + (err?.message || "पुनः प्रयास करें"));
    }
  };

  const handleDownloadClassPaperPdf = async (mode: "full" | "questions_only") => {
    setDownloadingPdf(true);
    try {
      await downloadPrePrimaryClassPaperPdf({
        school,
        paper: classPaper,
        mode,
        layoutMode: classLayoutMode,
        bwPrint,
        fontSizePx: classFontPx,
        examTitleOverride: effectiveExamTitle,
        schoolNameOverride,
        schoolAddressOverride,
      });
      toast.success(`Class ${classPaper.classLabel} Picture Paper PDF डाउनलोड हो गया!`);
    } catch (err: any) {
      toast.error("PDF डाउनलोड त्रुटि: " + (err?.message || "पुनः प्रयास करें"));
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrintCombinedA4 = (mode: "full" | "questions_only") => {
    try {
      const bundle = buildPrePrimaryScreeningHtmlBundle({
        school,
        paper,
        mode,
        bwPrint,
        fontSizePx,
        lkgThresholdPct: lkgThreshold,
        ukgThresholdPct: ukgThreshold,
      });
      setPrintPreviewData({
        title: `Nursery / LKG / UKG Entrance Screening (${paper.setId})`,
        pagesHtml: bundle.pagesHtml,
        fullCss: bundle.fullCss,
        docTitle: bundle.docTitle,
        mode,
        kind: "combined",
      });
      mountAndPrintA4Sync(bundle.pagesHtml, bundle.fullCss, bundle.docTitle);
    } catch (err: any) {
      toast.error("A4 Print में त्रुटि: " + (err?.message || "पुनः प्रयास करें"));
    }
  };

  // ── Live Preview Renderers for 2-Page / 1-Page Class Picture Paper ─────────
  const renderBlockPreview = (block: PrePrimaryPaperBlock, idx: number) => {
    const spacious = classLayoutMode === "2page";
    const artSize = spacious ? 30 : 24;

    return (
      <div
        key={idx}
        className={`${idx > 0 ? "pt-2.5 mt-2.5 border-t border-dashed border-slate-300" : ""} space-y-2`}
      >
        <div className="flex items-baseline justify-between gap-2 font-extrabold text-slate-950 text-xs sm:text-[13px]">
          <span>{block.title}</span>
          <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0">
            ({block.marks} Marks)
          </span>
        </div>

        {block.kind === "missing_seq" && (
          <div className="flex flex-wrap items-center gap-1.5 font-black text-sm">
            {block.tokens.map((t, ti) => (
              <React.Fragment key={ti}>
                {ti > 0 && <span className="text-slate-400 font-bold">,</span>}
                {t.blank ? (
                  <span className="inline-flex items-center justify-center min-w-[30px] h-6 border-b-2 border-slate-900 bg-slate-50 rounded-t text-emerald-700 text-xs px-1">
                    {showAnswers ? t.answer : ""}
                  </span>
                ) : (
                  <span className="min-w-[20px] text-center text-slate-900">{t.value}</span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {block.kind === "match_pairs" && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600">
                  <th className="py-1 px-2 text-left">{block.leftHeader}</th>
                  <th className="py-1 w-8"></th>
                  <th className="py-1 w-8"></th>
                  <th className="py-1 px-2 text-left">{block.rightHeader}</th>
                </tr>
              </thead>
              <tbody>
                {block.rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-slate-100">
                    <td className="py-1.5 px-2 font-extrabold">
                      <span className="inline-flex items-center gap-1.5">
                        {r.leftArt && (
                          <span className="p-0.5 rounded border border-slate-300 bg-white inline-flex">
                            <ArtSvgPreview
                              art={r.leftArt}
                              size={artSize - 4}
                              color={r.leftColor}
                              bw={bwPrint}
                            />
                          </span>
                        )}
                        <span>{r.leftText}</span>
                      </span>
                    </td>
                    <td className="text-center">
                      <span className="inline-block w-2 h-2 rounded-full bg-slate-900" />
                    </td>
                    <td className="text-center">
                      <span className="inline-block w-2 h-2 rounded-full bg-slate-900" />
                    </td>
                    <td className="py-1.5 px-2 font-extrabold">
                      <span className="inline-flex items-center gap-1.5">
                        {r.rightArt && (
                          <span className="p-0.5 rounded border border-slate-300 bg-white inline-flex">
                            <ArtSvgPreview
                              art={r.rightArt}
                              size={artSize - 4}
                              color={r.rightColor}
                              bw={bwPrint}
                            />
                          </span>
                        )}
                        <span>{r.rightText}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {showAnswers && (
              <div className="mt-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                Answer Key: {block.rows.map((r) => r.answerText).join(" | ")}
              </div>
            )}
          </div>
        )}

        {block.kind === "picture_prompts" && (
          <div
            className={`grid gap-1.5 ${
              block.rows.length >= 4 || block.columns === 2
                ? "grid-cols-1 sm:grid-cols-2"
                : "grid-cols-1"
            }`}
          >
            {block.rows.map((r, ri) => (
              <div
                key={ri}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50"
              >
                <span className="p-1 rounded-md border border-slate-300 bg-white inline-flex shrink-0">
                  <ArtSvgPreview art={r.art} size={24} color={r.color} bw={bwPrint} />
                </span>
                <span className="font-extrabold text-xs whitespace-nowrap">{r.prompt}</span>
                <div className="flex-1 border-b-2 border-slate-800 h-5 flex items-end px-1 font-bold text-xs text-emerald-700">
                  {showAnswers ? r.answer : ""}
                </div>
              </div>
            ))}
          </div>
        )}

        {block.kind === "small_caps_map" && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-sm font-black"
              >
                <span>{it.capital}</span>
                <span>→</span>
                <div className="flex-1 border-b-2 border-slate-800 h-5 flex items-end justify-center text-emerald-700">
                  {showAnswers ? it.answer : ""}
                </div>
              </div>
            ))}
          </div>
        )}

        {block.kind === "circle_vowels" && (
          <div className="flex flex-wrap items-center gap-2">
            {block.letters.map((l, li) => (
              <span
                key={li}
                className={`w-8 h-8 rounded-full border-2 inline-flex items-center justify-center font-black text-sm ${
                  showAnswers && l.isVowel
                    ? "border-emerald-600 bg-emerald-100 text-emerald-900"
                    : "border-dashed border-slate-500 bg-white text-slate-900"
                }`}
              >
                {l.letter}
              </span>
            ))}
          </div>
        )}

        {block.kind === "join_words" && (
          <div
            className={`grid gap-1.5 ${
              block.items.length >= 4 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50"
              >
                {it.art && (
                  <span className="p-1 rounded-md border border-slate-300 bg-white inline-flex shrink-0">
                    <ArtSvgPreview art={it.art} size={24} color={it.color} bw={bwPrint} />
                  </span>
                )}
                <div className="flex items-center gap-1 flex-nowrap">
                  {it.parts.map((p, pi) => (
                    <React.Fragment key={pi}>
                      {pi > 0 && <span className="font-black">+</span>}
                      <span className="px-1.5 py-0.5 rounded border border-slate-800 bg-white font-black text-xs">
                        {p}
                      </span>
                    </React.Fragment>
                  ))}
                  <span className="font-black">=</span>
                </div>
                <div className="flex-1 border-b-2 border-slate-800 h-5 flex items-end px-1 font-black text-xs text-emerald-700">
                  {showAnswers ? it.answer : ""}
                </div>
              </div>
            ))}
          </div>
        )}

        {block.kind === "rhyming_pair" && (
          <div
            className={`grid gap-1.5 ${
              block.items.length >= 3 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
              >
                <span className="p-1 rounded-md border border-slate-300 bg-white inline-flex shrink-0">
                  <ArtSvgPreview art={it.art} size={24} color={it.color} bw={bwPrint} />
                </span>
                <strong className="whitespace-nowrap">{it.baseWord} →</strong>
                <div className="flex-1 border-b-2 border-slate-800 h-5 flex items-end px-1 font-bold text-emerald-700">
                  {showAnswers ? it.answerExamples : ""}
                </div>
              </div>
            ))}
          </div>
        )}

        {block.kind === "opposite_match" && (
          <div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600">
                  <th className="py-1 px-2 text-left">Word</th>
                  <th className="w-8"></th>
                  <th className="w-8"></th>
                  <th className="py-1 px-2 text-left">Opposite</th>
                </tr>
              </thead>
              <tbody>
                {block.rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-slate-100 font-bold">
                    <td className="py-1 px-2">{r.word}</td>
                    <td className="text-center">
                      <span className="inline-block w-2 h-2 rounded-full bg-slate-900" />
                    </td>
                    <td className="text-center">
                      <span className="inline-block w-2 h-2 rounded-full bg-slate-900" />
                    </td>
                    <td className="py-1 px-2">{r.rightWord}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {showAnswers && (
              <div className="mt-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                Answer Key: {block.rows.map((r) => r.answer).join(" | ")}
              </div>
            )}
          </div>
        )}

        {block.kind === "count_objects" && (
          <div className="space-y-1.5">
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from({ length: it.count }).map((_, ci) => (
                    <ArtSvgPreview
                      key={ci}
                      art={it.art}
                      size={spacious ? 28 : 22}
                      color={it.color}
                      bw={bwPrint}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-black text-base">=</span>
                  <div className="w-11 h-8 rounded-md border-2 border-slate-900 bg-white flex items-center justify-center font-black text-sm text-emerald-700">
                    {showAnswers ? it.count : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {block.kind === "visual_add_sub" && (
          <div className="space-y-1.5">
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded border border-slate-800 bg-white font-black text-xs">
                    {it.left}
                  </span>
                  {it.art &&
                    it.left <= 6 &&
                    Array.from({ length: it.left }).map((_, k) => (
                      <ArtSvgPreview key={k} art={it.art!} size={20} color={it.color} bw={bwPrint} />
                    ))}
                  <span className="font-black text-sm">{it.op}</span>
                  <span className="px-2 py-0.5 rounded border border-slate-800 bg-white font-black text-xs">
                    {it.right}
                  </span>
                  {it.art &&
                    it.right <= 6 &&
                    Array.from({ length: it.right }).map((_, k) => (
                      <ArtSvgPreview key={k} art={it.art!} size={20} color={it.color} bw={bwPrint} />
                    ))}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-black text-base">=</span>
                  <div className="w-11 h-8 rounded-md border-2 border-slate-900 bg-white flex items-center justify-center font-black text-sm text-emerald-700">
                    {showAnswers ? it.answer : ""}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {block.kind === "before_after_between" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center justify-center gap-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-black"
              >
                {it.blankPos === "left" ? (
                  <span className="w-10 h-7 rounded border-2 border-slate-900 bg-white inline-flex items-center justify-center text-emerald-700">
                    {showAnswers ? it.answer : ""}
                  </span>
                ) : (
                  it.left && (
                    <span className="px-2 py-0.5 rounded border border-slate-800 bg-white">{it.left}</span>
                  )
                )}
                {it.blankPos === "middle" ? (
                  <span className="w-10 h-7 rounded border-2 border-slate-900 bg-white inline-flex items-center justify-center text-emerald-700">
                    {showAnswers ? it.answer : ""}
                  </span>
                ) : (
                  it.middle && (
                    <span className="px-2 py-0.5 rounded border border-slate-800 bg-white">
                      {it.middle}
                    </span>
                  )
                )}
                {it.blankPos === "right" ? (
                  <span className="w-10 h-7 rounded border-2 border-slate-900 bg-white inline-flex items-center justify-center text-emerald-700">
                    {showAnswers ? it.answer : ""}
                  </span>
                ) : (
                  it.right && (
                    <span className="px-2 py-0.5 rounded border border-slate-800 bg-white">{it.right}</span>
                  )
                )}
              </div>
            ))}
          </div>
        )}

        {block.kind === "compare_sign" && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center justify-center gap-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-black"
              >
                <span>{it.left}</span>
                <span className="w-8 h-7 rounded border-2 border-slate-900 bg-white inline-flex items-center justify-center text-emerald-700">
                  {showAnswers ? it.answer : ""}
                </span>
                <span>{it.right}</span>
              </div>
            ))}
          </div>
        )}

        {block.kind === "matra_words" && (
          <div
            className={`grid gap-1.5 ${
              block.items.length >= 4 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
              >
                {it.art && (
                  <span className="p-1 rounded-md border border-slate-300 bg-white inline-flex shrink-0">
                    <ArtSvgPreview art={it.art} size={24} color={it.color} bw={bwPrint} />
                  </span>
                )}
                <strong className="whitespace-nowrap">{it.matraLabel} →</strong>
                <div className="flex-1 border-b-2 border-slate-800 h-5 flex items-end px-1 font-bold text-emerald-700">
                  {showAnswers ? it.sampleAnswer : ""}
                </div>
              </div>
            ))}
          </div>
        )}

        {block.kind === "write_lines" && (
          <div
            className={`grid gap-1.5 ${
              block.items.length >= 5
                ? "grid-cols-1 sm:grid-cols-3"
                : block.columns === 2 || block.items.length >= 3
                ? "grid-cols-1 sm:grid-cols-2"
                : "grid-cols-1"
            }`}
          >
            {block.items.map((it, ii) => (
              <div
                key={ii}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs"
              >
                {it.art && (
                  <span className="p-1 rounded-md border border-slate-300 bg-white inline-flex shrink-0">
                    <ArtSvgPreview art={it.art} size={24} color={it.color} bw={bwPrint} />
                  </span>
                )}
                <strong className="whitespace-nowrap">{it.prompt}</strong>
                <div className="flex-1 border-b-2 border-slate-800 h-5 flex items-end px-1 font-bold text-emerald-700">
                  {showAnswers ? it.answer : ""}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderSectionPreview = (sec: PrePrimaryPaperSection) => (
    <div
      key={sec.key}
      className="rounded-xl border-2 border-slate-900 overflow-hidden bg-white"
    >
      <div
        className={`px-3 py-1.5 border-b-2 border-slate-900 flex items-center justify-between gap-2 ${
          bwPrint ? "bg-slate-100" : "bg-[#dce7f3]"
        }`}
      >
        <div className="font-black text-slate-950 text-xs sm:text-sm">
          {sec.title} ({sec.marks} Marks)
        </div>
        <SectionCornerArtPreview sectionKey={sec.key} bw={bwPrint} />
      </div>
      <div className="p-3">
        {sec.blocks.map((b, bi) => renderBlockPreview(b, bi))}
      </div>
    </div>
  );

  // Combined Screening Question Preview
  const p1Questions = paper.questions.slice(0, 6);
  const p2Questions = paper.questions.slice(6);
  const renderCombinedQuestionPreview = (q: PrePrimaryQuestion) => (
    <div
      key={q.id}
      className="rounded-lg border border-slate-300 bg-white p-2.5 space-y-2 break-inside-avoid"
    >
      <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-slate-200">
        <div>
          <div className="font-bold text-slate-950" style={{ fontSize: `${fontSizePx}px` }}>
            Q.{q.qNo}. {q.instruction}
          </div>
          {q.instructionHi && (
            <div
              className="text-slate-600 font-medium mt-0.5"
              style={{ fontSize: `${Math.max(8.5, fontSizePx - 1)}px` }}
            >
              {q.instructionHi}
            </div>
          )}
        </div>
        <span className="text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 tabular-nums">
          {q.levelLabel} · {q.marks}M
        </span>
      </div>

      {q.type === "count_write" && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap items-center gap-1.5 border-2 border-slate-900 rounded-md px-2.5 py-1.5 bg-slate-50">
            {Array.from({ length: q.countValue || 4 }).map((_, i) => (
              <SvgIconPreview
                key={i}
                icon={q.countIcon || "apple"}
                size={24}
                color={q.countColorHex}
                bw={bwPrint}
              />
            ))}
          </div>
          <span className="text-lg font-black text-slate-900">=</span>
          <div className="w-12 h-10 border-2 border-slate-900 rounded-md bg-white flex items-center justify-center font-black text-base text-emerald-700">
            {showAnswers ? q.countValue : ""}
          </div>
        </div>
      )}

      {q.type === "box_addition" && (
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex flex-wrap items-center gap-1 border-2 border-slate-900 rounded-md px-2 py-1.5 bg-slate-50">
            {Array.from({ length: q.addLeft || 2 }).map((_, i) => (
              <SvgIconPreview
                key={i}
                icon={q.addIcon || "apple"}
                size={22}
                color={q.addColorHex}
                bw={bwPrint}
              />
            ))}
          </div>
          <span className="text-lg font-black text-slate-900">+</span>
          <div className="inline-flex flex-wrap items-center gap-1 border-2 border-slate-900 rounded-md px-2 py-1.5 bg-slate-50">
            {Array.from({ length: q.addRight || 2 }).map((_, i) => (
              <SvgIconPreview
                key={i}
                icon={q.addIcon || "apple"}
                size={22}
                color={q.addColorHex}
                bw={bwPrint}
              />
            ))}
          </div>
          <span className="text-lg font-black text-slate-900">=</span>
          <div className="w-12 h-10 border-2 border-slate-900 rounded-md bg-white flex items-center justify-center font-black text-base text-emerald-700">
            {showAnswers ? (q.addLeft || 0) + (q.addRight || 0) : ""}
          </div>
        </div>
      )}

      {q.type === "color_match" && (
        <div className="grid grid-cols-2 gap-5 px-2">
          <div className="space-y-1.5">
            {(q.matchColors || []).map((c) => (
              <div
                key={c.colorName}
                className="flex items-center justify-between border border-slate-300 rounded px-2 py-1 bg-slate-50 text-[10px] font-bold"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-slate-900 inline-block shrink-0"
                    style={{ backgroundColor: bwPrint ? "#ffffff" : c.hex }}
                  />
                  <span>
                    {c.colorName} ({c.hindiName})
                  </span>
                </span>
                <span className="w-2 h-2 rounded-full bg-slate-900 inline-block" />
              </div>
            ))}
          </div>
          <div className="space-y-1.5">
            {(q.matchRightOrder || []).map((idx) => {
              const c = (q.matchColors || [])[idx];
              if (!c) return null;
              return (
                <div
                  key={c.objectLabel}
                  className="flex items-center justify-between border border-slate-300 rounded px-2 py-1 bg-slate-50 text-[10px] font-bold"
                >
                  <span className="w-2 h-2 rounded-full bg-slate-900 inline-block" />
                  <span className="inline-flex items-center gap-1.5">
                    <SvgIconPreview icon={c.icon} size={20} color={c.hex} bw={bwPrint} />
                    <span>{c.objectLabel}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {q.type === "color_fill" && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-2.5 border-2 border-slate-900 rounded-md px-3 py-1.5 bg-slate-50">
            {Array.from({ length: q.fillTotalShapes || 6 }).map((_, i) => (
              <SvgIconPreview key={i} icon={q.fillIcon || "star"} size={28} hollow bw />
            ))}
          </div>
          <div className="text-[11px] font-bold text-slate-700">
            Fill <strong>{q.fillTargetCount}</strong> with {q.fillTargetColorName}
          </div>
        </div>
      )}

      {q.type === "circle_correct" && (
        <div className="flex flex-wrap items-center gap-2.5">
          {q.circlePictureHint && (
            <div className="inline-flex items-center gap-1.5 border-2 border-slate-900 rounded-md px-2.5 py-1 bg-slate-50">
              <SvgIconPreview
                icon={q.circlePictureHint.icon}
                size={28}
                color={q.circlePictureHint.colorHex}
                bw={bwPrint}
              />
              {q.circlePictureHint.label && (
                <span className="text-[10px] font-bold">{q.circlePictureHint.label}</span>
              )}
            </div>
          )}
          {(q.circleChoices || []).map((ch, ci) => {
            const isAns = showAnswers && ci === q.circleCorrectIndex;
            return (
              <div
                key={ci}
                className={`min-w-[60px] px-3 py-1.5 rounded-full border-2 inline-flex items-center justify-center gap-1.5 font-extrabold text-sm ${
                  isAns
                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-400"
                    : "border-dashed border-slate-400 bg-white text-slate-900"
                }`}
              >
                {ch.icon && (
                  <SvgIconPreview icon={ch.icon} size={22} color={ch.colorHex} bw={bwPrint} />
                )}
                <span>{ch.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {q.type === "missing_box" && (
        <div className="flex flex-wrap items-center gap-2">
          {(q.missingSequence || []).map((val, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="text-slate-400 font-bold">→</span>}
              <div
                className={`w-10 h-9 rounded-md border-2 flex items-center justify-center font-black text-sm ${
                  val === null
                    ? "border-dashed border-slate-900 bg-white text-emerald-700"
                    : "border-slate-900 bg-slate-50 text-slate-900"
                }`}
              >
                {val !== null
                  ? val
                  : showAnswers
                  ? (q.missingAnswers || [])[idx === 1 ? 0 : 1] || ""
                  : ""}
              </div>
            </React.Fragment>
          ))}
        </div>
      )}

      {q.type === "compare_tick" && (
        <div className="grid grid-cols-2 gap-3">
          {(["LEFT", "RIGHT"] as const).map((side) => {
            const payload = side === "LEFT" ? q.compareLeft : q.compareRight;
            if (!payload) return null;
            const isCorrect = showAnswers && q.compareAnswerSide === side;
            return (
              <div
                key={side}
                className={`border-2 rounded-md px-3 py-2 flex items-center justify-between gap-2 ${
                  isCorrect ? "border-emerald-600 bg-emerald-50" : "border-slate-900 bg-slate-50"
                }`}
              >
                <div className="flex flex-wrap items-center gap-1">
                  {Array.from({ length: payload.count }).map((_, i) => (
                    <SvgIconPreview
                      key={i}
                      icon={payload.icon}
                      size={payload.size === "big" ? 34 : 18}
                      color={payload.colorHex}
                      bw={bwPrint}
                    />
                  ))}
                </div>
                <div className="w-6 h-6 border-2 border-slate-900 rounded bg-white flex items-center justify-center font-black text-emerald-700 shrink-0">
                  {isCorrect ? "✓" : ""}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {q.type === "word_join" && (
        <div className="flex flex-wrap items-center gap-2">
          {q.wordPromptIcon && (
            <div className="border-2 border-slate-900 rounded-md p-1.5 bg-slate-50">
              <SvgIconPreview
                icon={q.wordPromptIcon}
                size={24}
                color={q.wordPromptColor}
                bw={bwPrint}
              />
            </div>
          )}
          {(q.wordParts || []).map((p, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="font-black text-slate-900">+</span>}
              <span className="px-2.5 py-1 border-2 border-slate-900 rounded bg-slate-50 font-black text-sm">
                {p}
              </span>
            </React.Fragment>
          ))}
          <span className="font-black text-slate-900">=</span>
          <div className="min-w-[100px] h-9 border-2 border-slate-900 rounded-md bg-white flex items-center justify-center font-black text-sm text-emerald-700 px-2">
            {showAnswers ? (q.answerSummary.split("=")[1] || "").trim() : ""}
          </div>
        </div>
      )}

      {showAnswers && (
        <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1 font-semibold">
          Key Answer: {q.answerSummary}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Studio Header & Format Switcher */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                Nursery / LKG / UKG Picture Question Paper Studio (100 Marks · Picture Format)
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Kids-friendly rounded frame · Pastel Section Headers · Crisp Vector Pictures · Teacher&apos;s Assessment Box
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!hideCombinedMode && (
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setStudioMode("class_paper")}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                    studioMode === "class_paper"
                      ? "bg-[#070D19] text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Class Papers (100M)
                </button>
                <button
                  type="button"
                  onClick={() => setStudioMode("combined")}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                    studioMode === "combined"
                      ? "bg-[#070D19] text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Combined Screening (20 Sets)
                </button>
              </div>
            )}

            {onSwitchToTextBank && (
              <button
                type="button"
                onClick={onSwitchToTextBank}
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Switch to Text Bank</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setBwPrint((p) => !p)}
              className={`px-3 py-2 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                bwPrint
                  ? "bg-[#070D19] text-white border-[#070D19]"
                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              }`}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{bwPrint ? "Print: B/W Ink-Saver" : "Print: Soft Pastel"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAnswers((p) => !p)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {showAnswers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showAnswers ? "Hide Answers" : "Preview Answers"}</span>
            </button>
          </div>
        </div>

        {studioMode === "class_paper" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 items-end">
            {/* Class Selector Pills */}
            {!embeddedMode ? (
              <div className="lg:col-span-4">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Select Pre-Primary Class (100 Marks Assessment Paper)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["NURSERY", "LKG", "UKG"] as PrePrimaryClassKey[]).map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => handleSelectClassKey(cls)}
                      className={`py-2 px-3 rounded-lg border text-xs font-black cursor-pointer transition-colors ${
                        selectedClassKey === cls
                          ? "bg-[#070D19] text-white border-[#070D19]"
                          : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {cls === "NURSERY" ? "Nursery" : cls}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="lg:col-span-4 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <span className="px-3 py-2 rounded-lg bg-[#070D19] text-white font-black">
                  Class {classPaper.classLabel} · Picture Worksheet ({classPaper.fullMarks} Marks)
                </span>
              </div>
            )}

            {/* Page Layout + Font Size */}
            <div className="lg:col-span-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Pages &amp; Size</span>
                <span className="font-mono text-sky-700 dark:text-sky-400">
                  {classLayoutMode === "2page" ? "2 Pages A4" : "1 Page A4"} · {classFontPx.toFixed(1)}px
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setClassLayoutMode("2page");
                    setClassFontPx(10.5);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    classLayoutMode === "2page"
                      ? "bg-sky-600 text-white border-sky-600"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  2 Pages (Best)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClassLayoutMode("1page");
                    setClassFontPx(8.5);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    classLayoutMode === "1page"
                      ? "bg-sky-600 text-white border-sky-600"
                      : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
                  }`}
                >
                  1 Page
                </button>
                <input
                  type="range"
                  min={7.5}
                  max={13}
                  step={0.5}
                  value={classFontPx}
                  onChange={(e) => setClassFontPx(Number(e.target.value))}
                  className="flex-1 accent-sky-600 cursor-pointer"
                />
              </div>
            </div>

            {/* Print & PDF Action Buttons */}
            <div className="lg:col-span-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePrintClassPaperA4("full")}
                className="flex-1 py-2.5 px-3 rounded-lg bg-[#070D19] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>Print ({classLayoutMode === "2page" ? "2P" : "1P"} + Key)</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintClassPaperA4("questions_only")}
                className="py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                <span>Student Sheet</span>
              </button>
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => void handleDownloadClassPaperPdf("full")}
                className="py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>{downloadingPdf ? "Saving..." : "PDF"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Select Visual Set (PP-Set-01 to PP-Set-20)
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSetNumber((n) => (n <= 1 ? TOTAL_PRE_PRIMARY_SETS : n - 1))}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Previous Set"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  value={setNumber}
                  onChange={(e) => setSetNumber(Number(e.target.value))}
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-bold font-mono tabular-nums"
                >
                  {Array.from({ length: TOTAL_PRE_PRIMARY_SETS }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {formatPrePrimarySetId(n)} (12 Visual Activities · 50 Marks)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSetNumber((n) => (n >= TOTAL_PRE_PRIMARY_SETS ? 1 : n + 1))}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Next Set"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Type className="w-3.5 h-3.5" /> Paper Text Size
                </span>
                <span className="font-mono tabular-nums text-sky-700 dark:text-sky-400">
                  {fontSizePx.toFixed(1)}px
                </span>
              </label>
              <input
                type="range"
                min={9}
                max={12.5}
                step={0.5}
                value={fontSizePx}
                onChange={(e) => setFontSizePx(Number(e.target.value))}
                className="w-full accent-sky-600 cursor-pointer"
              />
            </div>

            <div className="md:col-span-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePrintCombinedA4("full")}
                className="flex-1 py-2.5 px-3 rounded-lg bg-[#070D19] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>Print 2P Paper + P3 Key (A4)</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintCombinedA4("questions_only")}
                className="py-2.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                <span>Print Sheet (2P A4)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mode 1: Illustrated Class-Wise Picture Question Paper Live Preview */}
      {studioMode === "class_paper" ? (
        <div className="space-y-4">
          {classLayoutMode === "2page" ? (
            <>
              {/* PAGE 1: Masthead + Student Strip + Section A (English) + Section B (Hindi) */}
              <div className="rounded-2xl bg-white text-slate-950 border-[2.5px] border-slate-900 p-4 sm:p-6 max-w-4xl mx-auto space-y-3 shadow-sm">
                <div className="text-center space-y-1">
                  <div className="flex items-center justify-between gap-3">
                    {masthead.logoUrl ? (
                      <img
                        src={masthead.logoUrl}
                        alt=""
                        className={`w-12 h-12 object-contain shrink-0 ${
                          bwPrint ? "grayscale contrast-125" : ""
                        }`}
                      />
                    ) : (
                      <div className="w-12 shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-black uppercase text-base sm:text-xl tracking-wide text-slate-950">
                        {masthead.schoolName}
                      </div>
                      {masthead.address && (
                        <div className="text-[11px] font-bold text-slate-700">
                          {masthead.address}
                        </div>
                      )}
                      {masthead.contactLine && (
                        <div className="text-[10.5px] font-bold text-slate-600">
                          {masthead.contactLine}
                        </div>
                      )}
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900 mt-0.5">
                        {effectiveExamTitle}
                      </div>
                    </div>
                    <div className="w-12 shrink-0" />
                  </div>

                  <div
                    className={`rounded-xl border-[1.5px] border-slate-900 px-3 py-2 text-xs space-y-1.5 mt-2 ${
                      bwPrint ? "bg-slate-50" : "bg-[#eaf1f8]"
                    }`}
                  >
                    <div className="flex flex-wrap justify-between gap-2 font-black">
                      <span>Class: {classPaper.classLabel}</span>
                      <span>Time: {classPaper.timeAllowed}</span>
                      <span>Full Marks: {classPaper.fullMarks}</span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-3 pt-1 border-t border-dashed border-slate-400 font-bold">
                      <span>Student&apos;s Name: _____________________________</span>
                      <span>Roll No.: __________</span>
                      <span>Date: ____/____/202___</span>
                    </div>
                  </div>
                </div>

                {classPaper.sections.slice(0, 2).map(renderSectionPreview)}

                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 pt-1">
                  <span>{masthead.schoolName} · Class {classPaper.classLabel}</span>
                  <span>Page 1 of 2 · Turn Over (P.T.O.)</span>
                </div>
              </div>

              {/* PAGE 2: Section C (Math) + Teacher's Assessment Box + Signatures */}
              <div className="rounded-2xl bg-white text-slate-950 border-[2.5px] border-slate-900 p-4 sm:p-6 max-w-4xl mx-auto space-y-3 shadow-sm">
                <div className="flex items-center justify-between border border-slate-900 rounded-lg px-3 py-1.5 bg-slate-50 text-xs font-extrabold">
                  <span className="uppercase">{masthead.schoolName}</span>
                  <span>Class: {classPaper.classLabel} · {effectiveExamTitle}</span>
                  <span>Page 2 of 2</span>
                </div>

                {classPaper.sections.slice(2).map(renderSectionPreview)}

                <div className="rounded-xl border-2 border-slate-900 overflow-hidden">
                  <div
                    className={`px-3 py-1.5 font-black text-xs border-b-2 border-slate-900 ${
                      bwPrint ? "bg-slate-100" : "bg-[#dce7f3]"
                    }`}
                  >
                    Teacher&apos;s Assessment Box
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-left">
                        <th className="border border-slate-300 px-3 py-1.5">Subject</th>
                        <th className="border border-slate-300 px-3 py-1.5 text-center w-28">
                          Max Marks
                        </th>
                        <th className="border border-slate-300 px-3 py-1.5 text-center w-36">
                          Marks Obtained
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {classPaper.sections.map((s) => (
                        <tr key={s.key}>
                          <td className="border border-slate-300 px-3 py-1.5 font-bold">
                            {s.title.replace(/^Section [A-C]:\s*/i, "")}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-center font-bold">
                            {s.marks}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5" />
                        </tr>
                      ))}
                      <tr className="font-black bg-slate-50">
                        <td className="border border-slate-300 px-3 py-1.5">Total</td>
                        <td className="border border-slate-300 px-3 py-1.5 text-center">
                          {classPaper.fullMarks}
                        </td>
                        <td className="border border-slate-300 px-3 py-1.5" />
                      </tr>
                    </tbody>
                  </table>
                  <div className="flex flex-wrap justify-between gap-4 px-4 pt-6 pb-2.5 text-xs font-extrabold">
                    <span>Teacher&apos;s Signature: _____________________</span>
                    <span>Principal&apos;s Signature: _____________________</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-white text-slate-950 border-[2.5px] border-slate-900 p-4 sm:p-5 max-w-4xl mx-auto space-y-3 shadow-sm">
              <div className="text-center space-y-1">
                <div className="font-black uppercase text-base sm:text-lg text-slate-950">
                  {masthead.schoolName}
                </div>
                {masthead.address && (
                  <div className="text-[11px] font-bold text-slate-700">{masthead.address}</div>
                )}
                <div className="text-xs font-extrabold text-slate-900">{effectiveExamTitle}</div>
                <div
                  className={`rounded-xl border-[1.5px] border-slate-900 px-3 py-1.5 text-xs space-y-1 mt-1.5 ${
                    bwPrint ? "bg-slate-50" : "bg-[#eaf1f8]"
                  }`}
                >
                  <div className="flex flex-wrap justify-between gap-2 font-black">
                    <span>Class: {classPaper.classLabel}</span>
                    <span>Time: {classPaper.timeAllowed}</span>
                    <span>Full Marks: {classPaper.fullMarks}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 pt-1 border-t border-dashed border-slate-400 font-bold">
                    <span>Student&apos;s Name: _______________________</span>
                    <span>Roll No.: _______</span>
                    <span>Date: ___/___/202__</span>
                  </div>
                </div>
              </div>
              {classPaper.sections.map(renderSectionPreview)}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Mode 2: Combined Placement Screening (PP-Set-01..20) */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5 space-y-1">
              <div className="text-xs font-bold text-slate-950 dark:text-white">
                Level Placement Rule &amp; Marks-to-Class Check (Out of {paper.totalMarks})
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                <span>0–{lkgThreshold - 1}%: Nursery</span>
                <span aria-hidden="true">·</span>
                <span>
                  {lkgThreshold}–{ukgThreshold - 1}%: LKG (KG-1)
                </span>
                <span aria-hidden="true">·</span>
                <span>{ukgThreshold}–100%: UKG (KG-2)</span>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-wrap items-center gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 font-semibold">LKG Cutoff %</label>
                <input
                  type="number"
                  min={20}
                  max={65}
                  value={lkgThreshold}
                  onChange={(e) => {
                    const v = Math.max(20, Math.min(ukgThreshold - 5, Number(e.target.value || 40)));
                    setLkgThreshold(v);
                  }}
                  className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 font-semibold">UKG Cutoff %</label>
                <input
                  type="number"
                  min={45}
                  max={95}
                  value={ukgThreshold}
                  onChange={(e) => {
                    const v = Math.max(lkgThreshold + 5, Math.min(95, Number(e.target.value || 70)));
                    setUkgThreshold(v);
                  }}
                  className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 font-semibold">
                  Check Child Marks (/ {paper.totalMarks})
                </label>
                <input
                  type="number"
                  min={0}
                  max={paper.totalMarks}
                  value={sampleMarks}
                  onChange={(e) =>
                    setSampleMarks(Math.max(0, Math.min(paper.totalMarks, Number(e.target.value || 0))))
                  }
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2">
              <div className="text-[11px] text-slate-500 font-semibold">Suggested Admission Class</div>
              <div
                className={`text-sm font-black tabular-nums ${
                  placementPreview.level === "UKG"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : placementPreview.level === "LKG"
                    ? "text-sky-700 dark:text-sky-400"
                    : "text-amber-700 dark:text-amber-400"
                }`}
              >
                {placementPreview.classLabel} · {placementPreview.percentage}%
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              Live Print Preview — {paper.setId} · Nursery ({paper.levelMarks.NURSERY}M) + LKG ({paper.levelMarks.LKG}M) + UKG ({paper.levelMarks.UKG}M) = {paper.totalMarks}M
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              {(
                [
                  { id: "all", label: "All 3 Pages" },
                  { id: "p1", label: "Page 1 (Q.1–6)" },
                  { id: "p2", label: "Page 2 (Q.7–12)" },
                  { id: "p3", label: "Page 3 (Key)" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSheetView(t.id)}
                  className={`px-2.5 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                    sheetView === t.id
                      ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {(sheetView === "all" || sheetView === "p1") && (
              <div className="rounded-xl bg-white text-slate-950 border border-slate-300 p-4 space-y-3 max-w-4xl mx-auto">
                <div className="border-2 border-slate-900 rounded-lg p-3 bg-slate-50 space-y-2">
                  <div className="text-center font-black uppercase text-sm sm:text-base">
                    {masthead.schoolName} — {paper.setId}
                  </div>
                </div>
                <div className="space-y-2.5">{p1Questions.map(renderCombinedQuestionPreview)}</div>
              </div>
            )}
            {(sheetView === "all" || sheetView === "p2") && (
              <div className="rounded-xl bg-white text-slate-950 border border-slate-300 p-4 space-y-3 max-w-4xl mx-auto">
                <div className="space-y-2.5">{p2Questions.map(renderCombinedQuestionPreview)}</div>
              </div>
            )}
            {(sheetView === "all" || sheetView === "p3") && (
              <div className="rounded-xl bg-white text-slate-950 border border-slate-300 p-4 space-y-3 max-w-4xl mx-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-left">
                      <th className="border border-slate-300 px-2.5 py-1.5">Q.No</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Level</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Official Answer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paper.questions.map((q) => (
                      <tr key={q.id}>
                        <td className="border border-slate-200 px-2.5 py-1.5 font-bold">Q.{q.qNo}</td>
                        <td className="border border-slate-200 px-2.5 py-1.5">{q.levelLabel}</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 font-bold text-emerald-800">
                          {q.answerSummary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <A4PrintPreviewOverlay
        isOpen={Boolean(printPreviewData)}
        title={printPreviewData?.title || "Pre-Primary A4 Print Sheet"}
        pagesHtml={printPreviewData?.pagesHtml || []}
        scopedCss={printPreviewData?.fullCss || ""}
        docTitle={printPreviewData?.docTitle || "PrePrimary_Paper_A4"}
        onClose={() => setPrintPreviewData(null)}
        onDownloadPdfFallback={
          printPreviewData
            ? () =>
                printPreviewData.kind === "class_paper"
                  ? downloadPrePrimaryClassPaperPdf({
                      school,
                      paper: classPaper,
                      mode: printPreviewData.mode,
                      layoutMode: classLayoutMode,
                      bwPrint,
                      fontSizePx: classFontPx,
                      examTitleOverride: effectiveExamTitle,
                      schoolNameOverride,
                      schoolAddressOverride,
                    })
                  : downloadPrePrimaryScreeningPdf({
                      school,
                      paper,
                      mode: printPreviewData.mode,
                      bwPrint,
                      fontSizePx,
                      lkgThresholdPct: lkgThreshold,
                      ukgThresholdPct: ukgThreshold,
                    })
            : undefined
        }
      />
    </div>
  );
};
