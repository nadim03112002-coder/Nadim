// @ts-nocheck
import React, { useState, useRef } from "react";
import { jsPDF } from "jspdf";
import { renderHtmlToCanvasSafe } from "../../utils/safePdfCapture";
import {
  X,
  Printer,
  MessageCircle,
} from "lucide-react";
import type { School, SchoolStudent } from "../../school-types";
import {
  getSavedSchoolLogo,
  getVisibleSchoolRegNo,
  numberToIndianWords,
} from "./feeReceiptUtils";
import { printHtmlInIframe } from "./AdmissionFormPrintModal";
import { safeOpenExternalUrl, getDynamicAcademicSessionLabel } from "../../utils/safeBrowserActions";
import { formatCoveredMonthsList, formatMonthNameOnly, formatCompactDayMonth } from "../../utils/familyFeeEngine";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  school: School;
  student: SchoolStudent;
  className?: string;
  sessionName?: string;
  allFees: any[];
  feeSummary: {
    totalBilled: number;
    totalDeposited: number;
    totalRemaining: number;
  };
  isStudentView?: boolean;
}

const escapeHtml = (val: unknown): string =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const sanitizeSessionLabel = (rawSession?: string, schoolSession?: string): string => {
  const isRawId = (v: string) =>
    /^[a-zA-Z0-9_-]{14,}$/.test(v) && !/\d{4}\s*[-–/]\s*\d{2,4}/.test(v);
  const candidates = [rawSession, schoolSession];
  for (const c of candidates) {
    const clean = String(c || "").trim();
    if (clean && !isRawId(clean)) return clean;
  }
  return getDynamicAcademicSessionLabel();
};

export const AnnualBulkFeeStatementModal: React.FC<Props> = ({
  isOpen,
  onClose,
  school,
  student,
  className = "Nursery",
  sessionName = getDynamicAcademicSessionLabel(),
  allFees = [],
  feeSummary,
  isStudentView = false,
}) => {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sharingWhatsApp, setSharingWhatsApp] = useState(false);
  const printSheetRef = useRef<HTMLDivElement | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(() => (isStudentView ? 0.5 : 1));

  if (!isOpen) return null;

  const cleanSessionName = sanitizeSessionLabel(sessionName, (school as any)?.session);
  const schoolLogo = getSavedSchoolLogo(school?.logoUrl, school?.id);
  const resolvedSchoolName = school?.name || "School";
  const resolvedAddress = school?.address || "Campus Address, Educational Zone";
  const resolvedPhone = school?.mobile || school?.phone || "—";
  const resolvedEmail = school?.email || "—";
  const resolvedAffiliation = school?.affiliation || "";
  const resolvedCode = getVisibleSchoolRegNo(school);

  const studentName = student?.name || "Student";
  const admissionNo = student?.admissionNo || "—";
  const rollNo = student?.rollNo || "—";
  const fatherName = student?.fatherName || (student as any)?.parentName || "—";
  const motherName = student?.motherName || "—";
  const studentPhone = student?.phone || (student as any)?.parentPhone || "—";
  const joinDate =
    student?.joinDate ||
    (student as any)?.admissionDate ||
    (student as any)?.createdAt?.slice(0, 10) ||
    "—";

  const computeRowData = (f: any, idx: number) => {
    const isPreAdm = Boolean(f.isPreAdmission || f.status === "pre_admission");
    const isUpcoming = !isPreAdm && Boolean(f.isUpcoming || f.status === "upcoming");
    const isBackDue = f.month === "0000-BACK-DUE" || f.receiptNo === "BACK-DUE";
    const isReAdm =
      !isBackDue &&
      (f.isReAdmission ||
        String(f.receiptNo || "").startsWith("READM-") ||
        f.admissionType === "READMISSION");
    const isAdm =
      !isBackDue &&
      (f.feeType === "admission" ||
        f.receiptCategory === "admission" ||
        String(f.receiptNo || "").startsWith("ADM-") ||
        isReAdm);
    const isCancelled = Boolean(f.cancelled || f.status === "CANCELLED");
    const isPaid =
      !isPreAdm && !isCancelled && (typeof f.paid === "boolean" ? f.paid : f.status === "paid");

    let monthDisplay = f.month || new Date().toISOString().slice(0, 7);
    if (isBackDue) {
      const prevName = (student as any)?.previousSessionName || "";
      monthDisplay = prevName
        ? `पिछला सत्र बकाया (${prevName})`
        : "पिछला सत्र बकाया (Previous Session Due)";
    } else if (isReAdm) {
      const prevName = (student as any)?.previousSessionName || "";
      monthDisplay = prevName
        ? `पुनः प्रवेश व पिछला सत्र बकाया (${prevName})`
        : "पुनः प्रवेश व पिछला सत्र बकाया (Re-Admission & Back Due)";
    } else if (isAdm) {
      monthDisplay = "प्रवेश शुल्क व किट (Admission & Kit)";
    } else if (/^\d{4}-\d{2}$/.test(monthDisplay)) {
      const d = new Date(`${monthDisplay}-01T00:00:00`);
      if (!isNaN(d.getTime())) {
        monthDisplay = d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
      }
    }

    let billed = 0;
    let paid = 0;
    let remaining = 0;

    if (!isPreAdm) {
      if (isReAdm) {
        paid = isCancelled ? 0 : Math.max(0, Number(f.paidAmount || 0));
        const livePrev = (student as any)?.previousSessionDue;
        remaining =
          livePrev !== undefined && livePrev !== null
            ? Math.max(0, Number(livePrev))
            : Math.max(0, Number(f.balanceDue ?? 0));
        billed = paid + remaining;
      } else if (isAdm) {
        const itemsArr = Array.isArray(f.items) ? f.items : [];
        const itemsGross = itemsArr.reduce((s: number, it: any) => s + Math.max(0, Number(it?.due || 0)), 0);
        const itemsDisc = itemsArr.reduce((s: number, it: any) => s + Math.max(0, Number(it?.con || 0)), 0);
        billed = Math.max(
          Number(f.grossTotal ?? f.grossAmount ?? 0),
          itemsGross,
          Number(f.amount ?? f.paidAmount ?? 0)
        );
        const discount = Math.max(Number(f.discount ?? f.concession ?? 0), itemsDisc);
        const netBilled = Math.max(0, billed - discount);
        paid = isCancelled
          ? 0
          : Number(f.paidAmount !== undefined ? f.paidAmount : isPaid ? netBilled : 0);
        const rawRem =
          f.balanceDue !== undefined
            ? Math.max(0, Number(f.balanceDue))
            : isPaid
            ? 0
            : Math.max(0, netBilled - paid);
        remaining =
          isCancelled || (!isPaid && paid === 0 && rawRem < netBilled)
            ? Math.max(0, netBilled - paid)
            : rawRem;
      } else {
        billed = Number(f.monthlyAmount ?? f.amount ?? 0);
        paid = isCancelled ? 0 : Number(f.paidAmount !== undefined ? f.paidAmount : isPaid ? billed : 0);
        remaining = isUpcoming
          ? 0
          : Math.max(
              0,
              Number(f.balanceDue !== undefined ? f.balanceDue : isPaid ? 0 : Math.max(0, billed - paid))
            );
      }
    }

    const rNo = isPreAdm
      ? "—"
      : isPaid || paid > 0
      ? f.receiptNo || `RCP-${String(idx + 1).padStart(4, "0")}`
      : "—";
    const rawDate = f.paidDate || f.paymentDate;
    const dateStr =
      rawDate && !isCancelled
        ? new Date(rawDate).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          })
        : isUpcoming
        ? "आगामी"
        : isPreAdm
        ? "—"
        : "Pending";
    const modeStr =
      f.payModeInfo?.payMode ||
      f.paymentMode ||
      (isPaid ? "Cash" : isPreAdm ? "—" : "Pending");

    return {
      isPreAdm,
      isUpcoming,
      isBackDue,
      isReAdm,
      isAdm,
      isCancelled,
      isPaid: !isCancelled && remaining === 0 && (isPaid || (billed > 0 && paid >= billed)),
      monthDisplay,
      billed,
      paid,
      remaining,
      rNo,
      dateStr,
      modeStr,
    };
  };

  const normalizedRows = allFees.map((f: any, idx: number) => ({
    raw: f,
    idx,
    ...computeRowData(f, idx),
  }));

  const computedTotalDemand = normalizedRows.reduce(
    (sum, r) => sum + (!r.isPreAdm && (!r.isUpcoming || r.paid > 0 || r.isPaid) ? r.billed : 0),
    0
  );
  const computedTotalPaid = normalizedRows.reduce((sum, r) => sum + (!r.isPreAdm ? r.paid : 0), 0);
  const computedNetDue = normalizedRows.reduce((sum, r) => sum + (!r.isPreAdm ? r.remaining : 0), 0);

  const totalDemand = normalizedRows.length > 0 ? computedTotalDemand : feeSummary.totalBilled || 0;
  const totalPaid = normalizedRows.length > 0 ? computedTotalPaid : feeSummary.totalDeposited || 0;
  const netDue = normalizedRows.length > 0 ? computedNetDue : feeSummary.totalRemaining || 0;
  const paidReceiptsCount = normalizedRows.filter((r) => r.isPaid || r.paid > 0).length;
  const netDueWords = numberToIndianWords(netDue > 0 ? netDue : totalPaid);

  const todayDisplay = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  // Self-contained print CSS + HTML so A4 Print & PDF NEVER lose styling in bare iframes
  const PRINT_CSS = `
    @page { size: A4 portrait; margin: 7mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 0; background: #ffffff; font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 8.2pt; line-height: 1.3; }
    .sheet { width: 100%; max-width: 196mm; margin: 0 auto; background: #ffffff; }
    .hdr { display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 2px solid #1e1b4b; padding-bottom: 7px; margin-bottom: 7px; }
    .hdr-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
    .logo-img { width: 48px; height: 48px; object-fit: contain; border-radius: 6px; border: 1px solid #cbd5e1; padding: 2px; background: #ffffff; flex-shrink: 0; }
    .logo-fallback { width: 48px; height: 48px; border-radius: 6px; background: #1e1b4b; color: #ffffff; font-size: 16pt; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .sch-name { margin: 0; font-size: 13pt; font-weight: 900; color: #1e1b4b; text-transform: uppercase; letter-spacing: 0.4px; line-height: 1.15; }
    .sch-addr { margin: 2px 0 0; font-size: 7.8pt; color: #475569; font-weight: 600; }
    .sch-meta { margin: 2px 0 0; font-size: 7.2pt; color: #64748b; font-family: Consolas, monospace; }
    .hdr-right { text-align: right; flex-shrink: 0; }
    .copy-badge { display: inline-block; padding: 2px 8px; border-radius: 4px; background: #1e1b4b; color: #ffffff; font-size: 7pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
    .hdr-date { margin: 4px 0 0; font-size: 7.5pt; color: #334155; font-weight: 700; }
    .hdr-sess { margin: 2px 0 0; font-size: 8pt; color: #1e1b4b; font-weight: 900; font-family: Consolas, monospace; }
    .ribbon { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #eef2ff; border-top: 1px solid #c7d2fe; border-bottom: 1px solid #c7d2fe; padding: 5px 8px; margin-bottom: 7px; }
    .ribbon-title { margin: 0; font-size: 8.8pt; font-weight: 900; color: #1e1b4b; text-transform: uppercase; }
    .ribbon-sub { margin: 1px 0 0; font-size: 7pt; color: #3730a3; font-weight: 600; }
    .ribbon-ref { font-family: Consolas, monospace; font-size: 7.4pt; font-weight: 800; color: #1e1b4b; background: #ffffff; border: 1px solid #a5b4fc; padding: 2px 6px; border-radius: 4px; white-space: nowrap; }
    .bio-grid { width: 100%; border-collapse: collapse; margin-bottom: 7px; background: #f8fafc; border: 1px solid #cbd5e1; }
    .bio-grid td { border: 1px solid #e2e8f0; padding: 4px 6px; vertical-align: top; width: 25%; }
    .bio-lbl { display: block; font-size: 6.5pt; font-weight: 800; text-transform: uppercase; color: #64748b; }
    .bio-val { display: block; font-size: 8pt; font-weight: 800; color: #0f172a; margin-top: 1px; }
    .bio-val-mono { font-family: Consolas, monospace; }
    .bio-val-sess { color: #065f46; }
    .ledger { width: 100%; border-collapse: collapse; margin-bottom: 7px; font-size: 7.6pt; }
    .ledger th { background: #f1f5f9; color: #1e1b4b; font-size: 7pt; font-weight: 900; text-transform: uppercase; border: 1px solid #cbd5e1; padding: 4px 5px; text-align: left; }
    .ledger td { border: 1px solid #cbd5e1; padding: 3.5px 5px; vertical-align: middle; }
    .ledger tr.row-adm td { background: #fffbeb; }
    .ledger tr.row-alt td { background: #f8fafc; }
    .ledger tr.row-total td { background: #eef2ff; color: #1e1b4b; font-weight: 900; border-top: 2px solid #1e1b4b; padding: 5px; font-size: 8pt; }
    .ta-c { text-align: center !important; }
    .ta-r { text-align: right !important; }
    .mono { font-family: Consolas, monospace; }
    .sub-note { display: block; font-size: 6.5pt; color: #64748b; font-weight: 500; margin-top: 1px; }
    .sub-adv { display: block; font-size: 6.5pt; color: #047857; font-weight: 700; margin-top: 1px; }
    .sub-part { display: block; font-size: 6.5pt; color: #b45309; font-weight: 700; margin-top: 1px; }
    .badge { display: inline-block; padding: 1.5px 5px; border-radius: 3px; font-size: 6.5pt; font-weight: 800; text-transform: uppercase; white-space: nowrap; }
    .b-paid { background: #d1fae5; color: #065f46; border: 1px solid #6ee7b7; }
    .b-part { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .b-due { background: #ffe4e6; color: #9f1239; border: 1px solid #fda4af; }
    .b-muted { background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1; }
    .summary-box { display: flex; align-items: stretch; justify-content: space-between; gap: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 9px; margin-bottom: 10px; page-break-inside: avoid; break-inside: avoid; }
    .words-col { flex: 1; }
    .words-lbl { font-size: 7pt; font-weight: 800; color: #475569; text-transform: uppercase; margin: 0; }
    .words-val { font-size: 9pt; font-weight: 900; color: #1e1b4b; font-family: Georgia, serif; text-transform: capitalize; margin: 2px 0 0; }
    .words-note { font-size: 6.6pt; color: #64748b; font-style: italic; margin: 3px 0 0; }
    .net-box { min-width: 155px; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 5px; padding: 5px 9px; text-align: right; display: flex; flex-direction: column; justify-content: center; }
    .net-lbl { font-size: 6.8pt; font-weight: 800; text-transform: uppercase; color: #64748b; }
    .net-amt { font-size: 13pt; font-weight: 900; font-family: Consolas, monospace; margin-top: 1px; }
    .net-sub { font-size: 6.8pt; font-weight: 700; color: #475569; }
    .sig-wrap { border-top: 1px solid #cbd5e1; padding-top: 8px; page-break-inside: avoid; break-inside: avoid; }
    .sig-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; text-align: center; }
    .sig-col { width: 32%; }
    .sig-space { height: 28px; display: flex; align-items: flex-end; justify-content: center; font-size: 8pt; font-weight: 700; color: #1e293b; }
    .sig-img { max-height: 26px; max-width: 110px; object-fit: contain; }
    .sig-line { border-top: 1px solid #1e293b; padding-top: 3px; font-size: 7.6pt; font-weight: 800; color: #0f172a; }
    .sig-role { font-size: 6.6pt; color: #64748b; }
    .seal-col { width: 22%; display: flex; flex-direction: column; align-items: center; }
    .seal-circle { width: 46px; height: 46px; border-radius: 50%; border: 1.5px dashed #312e81; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 6.2pt; font-weight: 900; color: #1e1b4b; text-transform: uppercase; padding: 3px; line-height: 1.15; }
    .foot-bar { margin-top: 8px; border-top: 1px solid #e2e8f0; padding-top: 4px; display: flex; align-items: center; justify-content: space-between; font-size: 6.5pt; color: #64748b; font-family: Consolas, monospace; }
  `;

  const buildPrintableBodyHtml = (): string => {
    const logoHtml = schoolLogo
      ? `<img src="${escapeHtml(schoolLogo)}" alt="${escapeHtml(resolvedSchoolName)}" class="logo-img" />`
      : `<div class="logo-fallback">${escapeHtml(resolvedSchoolName.slice(0, 2).toUpperCase())}</div>`;

    const rowsHtml = normalizedRows
      .map((r) => {
        const f = r.raw;
        const rowClass = r.isAdm || r.isBackDue ? "row-adm" : r.idx % 2 === 1 ? "row-alt" : "";
        const subLines: string[] = [];
        if (r.isPreAdm) {
          subLines.push(`<span class="sub-note">सत्र पूर्व / Pre-Admission (लागू नहीं)</span>`);
        }
        if (Array.isArray(f.advanceCoveredMonths) && f.advanceCoveredMonths.length > 0) {
          subLines.push(
            `<span class="sub-adv">✓ ${escapeHtml(formatCoveredMonthsList(f.advanceCoveredMonths))} Paid${
              f.advancePaidAt ? ` at ${escapeHtml(formatCompactDayMonth(f.advancePaidAt))}` : ""
            }${f.nextFeeSlipMonth ? ` · Next Slip: ${escapeHtml(formatMonthNameOnly(f.nextFeeSlipMonth))}` : ""}</span>`
          );
        }
        if (!r.isPreAdm && !r.isPaid && r.paid > 0 && r.remaining > 0) {
          subLines.push(
            `<span class="sub-part">आंशिक बकाया ₹${r.remaining.toLocaleString("en-IN")} → अगले माह जुड़ेगा</span>`
          );
        }

        const statusBadge = r.isPreAdm
          ? `<span class="badge b-muted">सत्र पूर्व</span>`
          : r.isPaid
          ? `<span class="badge b-paid">✓ पूर्ण जमा</span>`
          : r.paid > 0 && r.remaining > 0
          ? `<span class="badge b-part">⚠ आंशिक</span>`
          : r.isUpcoming
          ? `<span class="badge b-muted">आगामी</span>`
          : `<span class="badge b-due">देय मांग</span>`;

        const dateMode =
          r.modeStr && r.modeStr !== "Pending" && r.modeStr !== "—" && !r.isUpcoming
            ? `${escapeHtml(r.dateStr)} • ${escapeHtml(r.modeStr)}`
            : escapeHtml(r.dateStr);

        return `
          <tr class="${rowClass}">
            <td class="ta-c mono" style="font-weight:700;color:#64748b;">${r.idx + 1}</td>
            <td style="font-weight:700;color:#0f172a;">${escapeHtml(r.monthDisplay)}${subLines.join("")}</td>
            <td class="ta-r mono" style="font-weight:700;color:#1e293b;">${r.isPreAdm ? "—" : `₹${r.billed.toLocaleString("en-IN")}`}</td>
            <td class="ta-r mono" style="font-weight:900;color:#047857;">${r.isPreAdm ? "—" : `₹${r.paid.toLocaleString("en-IN")}`}</td>
            <td class="mono" style="font-weight:700;color:#334155;">${escapeHtml(r.rNo)}</td>
            <td class="mono" style="font-size:6.8pt;color:#475569;">${dateMode}</td>
            <td class="ta-r mono" style="font-weight:900;color:${r.remaining > 0 ? "#92400e" : "#94a3b8"};">${
              r.isPreAdm || r.isUpcoming ? "—" : r.remaining > 0 ? `₹${r.remaining.toLocaleString("en-IN")}` : "₹0"
            }</td>
            <td class="ta-c">${statusBadge}</td>
          </tr>
        `;
      })
      .join("");

    const totalRowHtml = `
      <tr class="row-total">
        <td colspan="2" class="ta-r" style="text-transform:uppercase;font-size:7.2pt;">सत्र कुल योग (Consolidated Totals):</td>
        <td class="ta-r mono">₹${totalDemand.toLocaleString("en-IN")}</td>
        <td class="ta-r mono" style="color:#065f46;">₹${totalPaid.toLocaleString("en-IN")}</td>
        <td colspan="2" class="ta-c" style="font-weight:600;color:#475569;font-size:7pt;">कुल ${paidReceiptsCount} रसीदें जारी</td>
        <td class="ta-r mono" style="color:#92400e;">₹${netDue.toLocaleString("en-IN")}</td>
        <td class="ta-c">
          <span class="badge ${netDue === 0 ? "b-paid" : "b-part"}">${netDue === 0 ? "CLEARED" : "DUE PENDING"}</span>
        </td>
      </tr>
    `;

    const principalSignHtml = school?.principalSignatureUrl
      ? `<img src="${escapeHtml(school.principalSignatureUrl)}" alt="Signature" class="sig-img" />`
      : `<span style="font-family:Georgia,serif;font-style:italic;font-weight:700;">${escapeHtml(school?.principalName || "Principal")}</span>`;

    return `
      <div class="sheet">
        <div class="hdr">
          <div class="hdr-left">
            ${logoHtml}
            <div>
              <h1 class="sch-name">${escapeHtml(resolvedSchoolName)}</h1>
              <p class="sch-addr">${escapeHtml(resolvedAddress)}</p>
              <p class="sch-meta">
                Helpline: ${escapeHtml(resolvedPhone)} • Email: ${escapeHtml(resolvedEmail)}${
                  resolvedCode ? ` • Reg No: ${escapeHtml(resolvedCode)}` : ""
                }${resolvedAffiliation ? ` • ${escapeHtml(resolvedAffiliation)}` : ""}
              </p>
            </div>
          </div>
          <div class="hdr-right">
            <span class="copy-badge">Official Accounts Copy</span>
            <p class="hdr-date">Date: <span class="mono">${escapeHtml(todayDisplay)}</span></p>
            <p class="hdr-sess">Session: ${escapeHtml(cleanSessionName)}</p>
          </div>
        </div>

        <div class="ribbon">
          <div>
            <p class="ribbon-title">ANNUAL SESSION FEE DEMAND &amp; RECEIPT PASSBOOK • वार्षिक सत्र शुल्क मांग व भुगतान विवरण</p>
            <p class="ribbon-sub">Consolidated Academic Ledger showing billed fee demands and official payment receipts.</p>
          </div>
          <span class="ribbon-ref">REF: LEDGER-${escapeHtml(admissionNo)}</span>
        </div>

        <table class="bio-grid">
          <tbody>
            <tr>
              <td><span class="bio-lbl">Student Name (छात्र का नाम)</span><span class="bio-val">${escapeHtml(studentName)}</span></td>
              <td><span class="bio-lbl">Class &amp; Roll No (कक्षा व रोल)</span><span class="bio-val">${escapeHtml(className)} (Roll: ${escapeHtml(rollNo)})</span></td>
              <td><span class="bio-lbl">Admission No (नामांकन सं.)</span><span class="bio-val bio-val-mono" style="color:#1e1b4b;">${escapeHtml(admissionNo)}</span></td>
              <td><span class="bio-lbl">Admission Date (दाखिला तिथि)</span><span class="bio-val bio-val-mono">${escapeHtml(joinDate)}</span></td>
            </tr>
            <tr>
              <td><span class="bio-lbl">Father's Name (पिता का नाम)</span><span class="bio-val">${escapeHtml(fatherName)}</span></td>
              <td><span class="bio-lbl">Mother's Name (माता का नाम)</span><span class="bio-val">${escapeHtml(motherName)}</span></td>
              <td><span class="bio-lbl">Parent Mobile (मोबाइल)</span><span class="bio-val bio-val-mono">${escapeHtml(studentPhone)}</span></td>
              <td><span class="bio-lbl">Academic Session (शैक्षणिक सत्र)</span><span class="bio-val bio-val-sess">${escapeHtml(cleanSessionName)}</span></td>
            </tr>
          </tbody>
        </table>

        <table class="ledger">
          <thead>
            <tr>
              <th class="ta-c" style="width:26px;">क्र.</th>
              <th>सत्र माह / विवरण (Particulars)</th>
              <th class="ta-r" style="width:66px;">शुल्क मांग</th>
              <th class="ta-r" style="width:62px;">जमा राशि</th>
              <th style="width:84px;">रसीद सं.</th>
              <th style="width:94px;">जमा तिथि व माध्यम</th>
              <th class="ta-r" style="width:62px;">शेष देय</th>
              <th class="ta-c" style="width:68px;">स्थिति</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            ${totalRowHtml}
          </tbody>
        </table>

        <div class="summary-box">
          <div class="words-col">
            <p class="words-lbl">Amount in Words (भारतीय शब्दों में):</p>
            <p class="words-val">Rupees ${escapeHtml(netDueWords)} Only</p>
            <p class="words-note">* Note: This consolidated statement reflects billed fee demands generated by the school and authenticated payment receipts recorded in official accounts.</p>
          </div>
          <div class="net-box">
            <span class="net-lbl">नेट शेष देय (Net Due Balance)</span>
            <span class="net-amt" style="color:${netDue === 0 ? "#047857" : "#92400e"};">₹${netDue.toLocaleString("en-IN")}</span>
            <span class="net-sub">${netDue === 0 ? "कोई बकाया शुल्क नहीं है" : "शीघ्र देय"}</span>
          </div>
        </div>

        <div class="sig-wrap">
          <div class="sig-row">
            <div class="sig-col">
              <div class="sig-space">Accounts Office</div>
              <div class="sig-line">Cashier / Accounts Clerk</div>
              <div class="sig-role">Verified &amp; Recorded</div>
            </div>
            <div class="seal-col">
              <div class="seal-circle">SCHOOL<br/>SEAL</div>
              <div class="sig-role" style="margin-top:3px;">Official Seal</div>
            </div>
            <div class="sig-col">
              <div class="sig-space">${principalSignHtml}</div>
              <div class="sig-line">Principal (Sign &amp; Seal)</div>
              <div class="sig-role">${escapeHtml(school?.principalName || "Institutional Head")}</div>
            </div>
          </div>
          <div class="foot-bar">
            <span>Computer generated official annual fee statement • Valid without physical seal for digital records</span>
            <span>Session ${escapeHtml(cleanSessionName)} • Generated on ${escapeHtml(todayDisplay)}</span>
          </div>
        </div>
      </div>
    `;
  };

  const handlePrint = () => {
    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Annual_Fee_Ledger_${escapeHtml(studentName.replace(/\s+/g, "_"))}</title>
          <style>${PRINT_CSS}</style>
        </head>
        <body>
          ${buildPrintableBodyHtml()}
        </body>
      </html>
    `;
    printHtmlInIframe(fullHtml, `Annual_Fee_Ledger_${studentName}`);
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const contentHtml = buildPrintableBodyHtml();
      const canvas = await renderHtmlToCanvasSafe(contentHtml, PRINT_CSS, {
        widthPx: 794,
        scale: 2,
        backgroundColor: "#ffffff",
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.95);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const margin = 6;
      const printWidth = pdfWidth - margin * 2;
      const printHeight = (canvas.height * printWidth) / canvas.width;

      if (printHeight <= pdfHeight - margin * 2) {
        pdf.addImage(imgData, "JPEG", margin, margin, printWidth, printHeight);
      } else {
        let yOffset = 0;
        let page = 0;
        const pageCanvasHeight = (canvas.width * (pdfHeight - margin * 2)) / printWidth;

        while (yOffset < canvas.height) {
          if (page > 0) pdf.addPage();
          const pageCanvas = document.createElement("canvas");
          pageCanvas.width = canvas.width;
          pageCanvas.height = Math.min(pageCanvasHeight, canvas.height - yOffset);

          const ctx = pageCanvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
            ctx.drawImage(
              canvas,
              0,
              yOffset,
              canvas.width,
              pageCanvas.height,
              0,
              0,
              canvas.width,
              pageCanvas.height
            );
            const pageData = pageCanvas.toDataURL("image/jpeg", 0.95);
            const renderedH = (pageCanvas.height * printWidth) / canvas.width;
            pdf.addImage(pageData, "JPEG", margin, margin, printWidth, renderedH);
          }
          yOffset += pageCanvasHeight;
          page++;
        }
      }

      const safeName = studentName.replace(/[^a-z0-9_-]/gi, "_");
      pdf.save(`Bulk_Fee_Statement_A4_${safeName}_${admissionNo}.pdf`);
    } catch (err) {
      console.error("PDF generation error:", err);
      handlePrint();
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleShareWhatsApp = () => {
    setSharingWhatsApp(true);
    try {
      const cleanPhone = (studentPhone || "").replace(/\D/g, "").slice(-10);

      const text =
        `*${resolvedSchoolName}*\n` +
        `*वार्षिक सत्र शुल्क मांग व भुगतान विवरण (Session ${cleanSessionName})*\n` +
        `───────────────────────\n` +
        `👤 *छात्र:* ${studentName}\n` +
        `🏫 *कक्षा:* ${className} | *रोल सं:* ${rollNo}\n` +
        `🆔 *नामांकन सं:* ${admissionNo}\n` +
        `👨‍👧 *अभिभावक:* ${fatherName}\n` +
        `───────────────────────\n` +
        `📊 *सत्र सारांश (Fee Summary):*\n` +
        `• कुल सत्र शुल्क मांग: ₹${totalDemand.toLocaleString("en-IN")}\n` +
        `• कुल जमा शुल्क: ₹${totalPaid.toLocaleString("en-IN")}\n` +
        `• कुल शेष देय बकाया: *₹${netDue.toLocaleString("en-IN")}* ${netDue === 0 ? "✅ (कोई बकाया नहीं)" : "⚠️"}\n` +
        `───────────────────────\n` +
        `📑 *मदवार रसीद व मांग विवरण:*\n` +
        normalizedRows
          .filter((r) => !r.isPreAdm)
          .map((r) => {
            if (r.isPaid) {
              return `✓ ${r.monthDisplay}: ₹${r.paid.toLocaleString("en-IN")} (जमा, रसीद #${r.rNo})`;
            } else if (r.isUpcoming) {
              return `• ${r.monthDisplay}: ₹${r.billed.toLocaleString("en-IN")} (आगामी)`;
            } else {
              return `⚠ ${r.monthDisplay}: ₹${r.remaining.toLocaleString("en-IN")} (बकाया मांग)`;
            }
          })
          .join("\n") +
        `\n───────────────────────\n` +
        `_यह विद्यालय लेखा विभाग द्वारा आधिकारिक रूप से सत्यापित विवरण है।_`;

      const targetUrl = cleanPhone
        ? `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(text)}`
        : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
      safeOpenExternalUrl(targetUrl);
    } finally {
      setSharingWhatsApp(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[96vh]">
        {/* Top Header Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-blue-50 via-indigo-50 to-sky-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950 text-slate-900 dark:text-white flex items-center justify-between shrink-0 border-b-2 border-indigo-700 dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 border-2 border-emerald-700/50 dark:border-emerald-500/40 flex items-center justify-center text-emerald-700 dark:text-emerald-300 font-bold text-lg shrink-0">
              📊
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight truncate">
                  Annual Session Fee Demand + Receipt Ledger (Bulk A4 Dossier)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300 border border-emerald-700/50 dark:border-emerald-500/30">
                  Session {cleanSessionName}
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 truncate mt-0.5 font-medium">
                छात्र: <strong>{studentName}</strong> • {className} • Roll #{rollNo} • कुल सत्र मांग + रसीदें
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar flex-nowrap py-0.5">
            {/* Interactive Zoom Controls */}
            <div className="flex items-center gap-0.5 bg-slate-800 px-1.5 py-0.5 rounded-lg border border-slate-700 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
                className="w-5 h-5 rounded bg-slate-700 hover:bg-slate-600 text-white font-bold flex items-center justify-center cursor-pointer text-xs"
                title="Zoom Out"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(0.5)}
                className={`px-1.5 h-5 rounded text-[10px] font-mono font-bold flex items-center justify-center cursor-pointer ${
                  Math.abs(zoomLevel - 0.5) < 0.03 ? "bg-indigo-600 text-white" : "bg-slate-700/80 text-slate-300 hover:bg-slate-700"
                }`}
                title="Fit Phone Screen (105mm × 148.5mm)"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(2.0, Number((z + 0.1).toFixed(2))))}
                className="w-5 h-5 rounded bg-slate-700 hover:bg-slate-600 text-white font-bold flex items-center justify-center cursor-pointer text-xs"
                title="Zoom In"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold rounded-lg shadow-xs transition cursor-pointer shrink-0"
              title="A4 Paper Print"
            >
              <Printer className="w-3.5 h-3.5 text-white" />
              <span>A4 Print</span>
            </button>

            {!isStudentView && (
              <button
                type="button"
                onClick={handleShareWhatsApp}
                disabled={sharingWhatsApp}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 hover:text-white border border-slate-700 text-[11px] font-bold rounded-lg transition cursor-pointer shrink-0"
                title="WhatsApp Parent"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer shrink-0 ml-0.5"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body: A4 Paper Preview Container */}
        <div className="flex-1 overflow-y-auto p-2 sm:p-5 bg-slate-100 dark:bg-slate-950/70 flex flex-col items-center justify-start">
          {/* ── THE CONSOLIDATED A4 SHEET ────────────────────────────────────── */}
          <div
            style={{
              width: `${210 * zoomLevel}mm`,
              height: `${297 * zoomLevel}mm`,
              maxWidth: "100%",
              boxSizing: "border-box",
              position: "relative",
            }}
            className="shadow-2xl rounded-xl overflow-hidden bg-white shrink-0 my-auto border border-slate-300 dark:border-slate-800"
          >
            <div
              ref={printSheetRef}
              style={{
                width: "210mm",
                minHeight: "297mm",
                transform: `scale(${zoomLevel})`,
                transformOrigin: "top left",
                boxSizing: "border-box",
                fontFamily: "'Segoe UI', Arial, sans-serif",
              }}
              className="bg-white text-slate-900 p-5 sm:p-6 relative flex flex-col justify-between"
            >
              <div>
                {/* Institutional Header */}
                <div className="flex items-center justify-between border-b-2 border-indigo-900 pb-2.5 mb-2.5">
                  <div className="flex items-center gap-3">
                    {schoolLogo ? (
                      <img
                        src={schoolLogo}
                        alt={resolvedSchoolName}
                        className="w-12 h-12 object-contain rounded-lg border border-slate-200 p-0.5 bg-white shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-indigo-900 text-white flex items-center justify-center text-lg font-black shrink-0">
                        {resolvedSchoolName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h1 className="text-lg font-black text-indigo-950 tracking-wide uppercase leading-tight">
                        {resolvedSchoolName}
                      </h1>
                      <p className="text-[11px] text-slate-600 font-medium leading-tight mt-0.5">
                        {resolvedAddress}
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                        Helpline: {resolvedPhone} • Email: {resolvedEmail}{" "}
                        {resolvedCode ? `• Reg No: ${resolvedCode}` : ""}{" "}
                        {resolvedAffiliation ? `• ${resolvedAffiliation}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-900 text-white text-[10px] font-black uppercase tracking-wider">
                      Official Accounts Copy
                    </span>
                    <p className="text-[10px] text-slate-600 font-bold mt-1">
                      Date: <span className="font-mono">{todayDisplay}</span>
                    </p>
                    <p className="text-[10px] text-indigo-900 font-bold font-mono">
                      Session: {cleanSessionName}
                    </p>
                  </div>
                </div>

                {/* Title Ribbon */}
                <div className="bg-indigo-50 border-y border-indigo-200 py-1.5 px-3 mb-2.5 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-black text-indigo-950 uppercase tracking-wide">
                      ANNUAL SESSION FEE DEMAND &amp; RECEIPT PASSBOOK • वार्षिक सत्र शुल्क मांग व भुगतान विवरण
                    </h3>
                    <p className="text-[10px] text-indigo-800 font-medium">
                      Consolidated Academic Ledger showing billed fee demands and official payment receipts.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-indigo-900 bg-white px-2 py-0.5 rounded border border-indigo-300 shrink-0">
                    REF: LEDGER-{admissionNo}
                  </span>
                </div>

                {/* Student Identification Grid */}
                <div className="grid grid-cols-4 gap-2 bg-slate-50 border border-slate-300 rounded-lg p-2.5 mb-2.5 text-[11px]">
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Student Name (छात्र का नाम)</span>
                    <span className="font-black text-slate-900">{studentName}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Class &amp; Roll No (कक्षा व रोल)</span>
                    <span className="font-bold text-slate-900">{className} (Roll: {rollNo})</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Admission No (नामांकन सं.)</span>
                    <span className="font-mono font-bold text-indigo-900">{admissionNo}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Admission Date (दाखिला तिथि)</span>
                    <span className="font-mono font-bold text-slate-900">{joinDate}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Father's Name (पिता का नाम)</span>
                    <span className="font-bold text-slate-900">{fatherName}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Mother's Name (माता का नाम)</span>
                    <span className="font-bold text-slate-900">{motherName}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Parent Mobile (मोबाइल)</span>
                    <span className="font-mono font-bold text-slate-900">{studentPhone}</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">Academic Session (शैक्षणिक सत्र)</span>
                    <span className="font-bold text-emerald-800">{cleanSessionName}</span>
                  </div>
                </div>

                {/* Comprehensive Session Fee Table */}
                <div className="overflow-x-auto mb-2.5">
                  <table className="w-full text-[10px] text-left border border-slate-300 border-collapse">
                    <thead className="bg-slate-100 text-indigo-950 font-black uppercase text-[9px] border-b border-slate-300">
                      <tr>
                        <th className="p-1.5 text-center w-8 border border-slate-300">क्र.</th>
                        <th className="p-1.5 border border-slate-300">सत्र माह / विवरण (Particulars)</th>
                        <th className="p-1.5 text-right border border-slate-300">शुल्क मांग</th>
                        <th className="p-1.5 text-right border border-slate-300">जमा राशि</th>
                        <th className="p-1.5 border border-slate-300">रसीद सं.</th>
                        <th className="p-1.5 border border-slate-300">जमा तिथि व माध्यम</th>
                        <th className="p-1.5 text-right border border-slate-300">शेष देय</th>
                        <th className="p-1.5 text-center border border-slate-300">स्थिति</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {normalizedRows.map((r) => {
                        const f = r.raw;
                        return (
                          <tr
                            key={f.id || `bulk_${r.idx}`}
                            className={
                              r.isAdm || r.isBackDue
                                ? "bg-amber-50/50 font-medium"
                                : r.idx % 2 === 0
                                ? "bg-white"
                                : "bg-slate-50/40"
                            }
                          >
                            <td className="p-1.5 text-center font-mono font-bold text-slate-500 border border-slate-200">
                              {r.idx + 1}
                            </td>
                            <td className="p-1.5 font-bold text-slate-900 border border-slate-200">
                              {r.monthDisplay}
                              {r.isPreAdm && (
                                <span className="text-[8px] text-slate-400 block font-normal">
                                  सत्र पूर्व / Pre-Admission (लागू नहीं)
                                </span>
                              )}
                              {Array.isArray(f.advanceCoveredMonths) && f.advanceCoveredMonths.length > 0 && (
                                <span className="text-[8px] text-emerald-700 block font-bold">
                                  ✓ {formatCoveredMonthsList(f.advanceCoveredMonths)} Paid
                                  {f.advancePaidAt ? ` at ${formatCompactDayMonth(f.advancePaidAt)}` : ""}
                                  {f.nextFeeSlipMonth ? ` · Next Slip: ${formatMonthNameOnly(f.nextFeeSlipMonth)}` : ""}
                                </span>
                              )}
                              {!r.isPreAdm && !r.isPaid && r.paid > 0 && r.remaining > 0 && (
                                <span className="text-[8px] text-amber-800 block font-bold">
                                  आंशिक बकाया ₹{r.remaining.toLocaleString("en-IN")} → अगले माह जुड़ेगा
                                </span>
                              )}
                            </td>
                            <td className="p-1.5 text-right font-mono font-bold text-slate-800 border border-slate-200">
                              {r.isPreAdm ? "—" : `₹${r.billed.toLocaleString("en-IN")}`}
                            </td>
                            <td className="p-1.5 text-right font-mono font-black text-emerald-700 border border-slate-200">
                              {r.isPreAdm ? "—" : `₹${r.paid.toLocaleString("en-IN")}`}
                            </td>
                            <td className="p-1.5 font-mono text-slate-700 font-bold border border-slate-200">
                              {r.rNo}
                            </td>
                            <td className="p-1.5 font-mono text-[9px] text-slate-600 border border-slate-200">
                              {r.dateStr}{" "}
                              {r.modeStr !== "Pending" && r.modeStr !== "—" && !r.isUpcoming && `• ${r.modeStr}`}
                            </td>
                            <td className="p-1.5 text-right font-mono font-bold border border-slate-200">
                              <span className={r.remaining > 0 ? "text-amber-800 font-black" : "text-slate-400"}>
                                {r.isPreAdm || r.isUpcoming
                                  ? "—"
                                  : r.remaining > 0
                                  ? `₹${r.remaining.toLocaleString("en-IN")}`
                                  : "₹0"}
                              </span>
                            </td>
                            <td className="p-1.5 text-center border border-slate-200">
                              {r.isPreAdm ? (
                                <span className="px-1.5 py-0.5 rounded text-[8px] font-bold uppercase bg-slate-100 text-slate-500 border border-slate-200">
                                  सत्र पूर्व
                                </span>
                              ) : r.isPaid ? (
                                <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  ✓ पूर्ण जमा
                                </span>
                              ) : r.paid > 0 && r.remaining > 0 ? (
                                <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-amber-100 text-amber-800 border border-amber-200">
                                  ⚠ आंशिक
                                </span>
                              ) : r.isUpcoming ? (
                                <span className="px-1.5 py-0.5 rounded text-[8px] font-bold uppercase bg-slate-100 text-slate-500 border border-slate-200">
                                  आगामी
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-rose-100 text-rose-800 border border-rose-200">
                                  देय मांग
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {/* Consolidated Totals row inside tbody so print never repeats it on page splits */}
                      <tr className="bg-indigo-50/90 font-black text-indigo-950 border-t-2 border-indigo-900">
                        <td colSpan={2} className="p-2 text-right uppercase text-[9px] border border-slate-300">
                          सत्र कुल योग (Consolidated Totals):
                        </td>
                        <td className="p-2 text-right font-mono text-xs border border-slate-300">
                          ₹{totalDemand.toLocaleString("en-IN")}
                        </td>
                        <td className="p-2 text-right font-mono text-xs text-emerald-800 border border-slate-300">
                          ₹{totalPaid.toLocaleString("en-IN")}
                        </td>
                        <td colSpan={2} className="p-2 text-center text-[9px] text-slate-600 font-normal border border-slate-300">
                          कुल {paidReceiptsCount} रसीदें जारी
                        </td>
                        <td className="p-2 text-right font-mono text-xs text-amber-900 border border-slate-300">
                          ₹{netDue.toLocaleString("en-IN")}
                        </td>
                        <td className="p-2 text-center border border-slate-300">
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                              netDue === 0 ? "bg-emerald-200 text-emerald-950" : "bg-amber-200 text-amber-950"
                            }`}
                          >
                            {netDue === 0 ? "CLEARED" : "DUE PENDING"}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Financial Statement & Reconciled Words Box */}
                <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-300 rounded-lg p-2.5 mb-2.5 text-[11px]">
                  <div className="col-span-2">
                    <p className="text-[10px] text-slate-600 font-bold uppercase">
                      Amount in Words (भारतीय शब्दों में):
                    </p>
                    <p className="text-xs font-serif font-black text-indigo-950 capitalize mt-0.5">
                      Rupees {netDueWords} Only
                    </p>
                    <p className="text-[9px] text-slate-500 mt-1 italic">
                      * Note: This consolidated statement reflects billed fee demands generated by the school and authenticated payment receipts recorded in official accounts.
                    </p>
                  </div>

                  <div className="bg-white p-2 rounded border border-slate-200 text-right">
                    <span className="text-[9px] text-slate-500 uppercase font-bold block">
                      नेट शेष देय (Net Due Balance)
                    </span>
                    <span
                      className={`text-base font-black font-mono block ${
                        netDue === 0 ? "text-emerald-700" : "text-amber-800"
                      }`}
                    >
                      ₹{netDue.toLocaleString("en-IN")}
                    </span>
                    <span className="text-[9px] font-bold text-slate-500">
                      {netDue === 0 ? "कोई बकाया शुल्क नहीं है" : "शीघ्र देय"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Official Signatories & Legal Seal Footer */}
              <div className="border-t border-slate-300 pt-3 mt-2">
                <div className="flex items-end justify-between text-center text-[10px] text-slate-700">
                  <div className="w-44">
                    <div className="h-8 flex items-end justify-center font-script text-slate-800 text-xs font-bold">
                      Accounts Office
                    </div>
                    <div className="border-t border-slate-800 pt-1 font-bold text-slate-900">
                      Cashier / Accounts Clerk
                    </div>
                    <span className="text-[8px] text-slate-500 block">Verified &amp; Recorded</span>
                  </div>

                  <div className="w-28 text-center flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full border-2 border-dashed border-indigo-900/50 flex items-center justify-center text-[8px] font-black uppercase text-indigo-950 p-1 leading-tight">
                      SCHOOL SEAL
                    </div>
                    <span className="text-[8px] text-slate-500 mt-1">Official Seal</span>
                  </div>

                  <div className="w-44">
                    <div className="h-8 flex items-end justify-center font-script text-slate-800 text-xs font-bold">
                      {school?.principalSignatureUrl ? (
                        <img src={school.principalSignatureUrl} alt="Signature" className="h-7 object-contain" />
                      ) : (
                        <span className="font-serif italic font-bold">{school?.principalName || "Principal"}</span>
                      )}
                    </div>
                    <div className="border-t border-slate-800 pt-1 font-bold text-slate-900">
                      Principal (Sign &amp; Seal)
                    </div>
                    <span className="text-[8px] text-slate-500 block">
                      {school?.principalName || "Institutional Head"}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 text-center text-[8px] text-slate-400 font-mono border-t border-slate-200 pt-1.5 flex items-center justify-between">
                  <span>Computer generated official annual fee statement • Valid without physical seal for digital records</span>
                  <span>Session {cleanSessionName} • Generated on {todayDisplay}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Session {cleanSessionName} Passbook
            </span>
            <span className="text-xs text-slate-400 font-mono">
              • {allFees.length} Total Records
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white transition flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>A4 Paper Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition cursor-pointer"
            >
              बंद करें (Close)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
