import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import QRCode from "react-qr-code";
import { jsPDF } from "jspdf";
import type {
  ExamEntry,
  MonthlyFee,
  School,
  SchoolAdmitCardConfig,
  SchoolClass,
  SchoolStudent,
  SchoolTeacher,
} from "../school-types";
import {
  getAdmitCardConfigs,
  getAllSchoolFeeReceiptsRaw,
  getExams,
  getLocalFees,
  getLocalStudents,
  getSchoolFeeHistory,
  getTeachers,
  isDemoSchoolId,
  todayStr,
} from "../school-firebase";
import { supabase } from "../services/supabaseClient";
import { sbGetDocument } from "../services/supabaseDbAdapter";
import { serverSchoolKvQuery } from "../services/supabaseSchoolBridge";
import { saveSchoolSubdoc } from "./schoolCloudSync";
import { getFeeCollectedAmount, isFeePaidRecord } from "./paymentBreakdown";
import { getSavedSchoolLogo } from "./schoolLogoUtils";
import { renderHtmlToCanvasSafe } from "./safePdfCapture";
import { uploadOutboxPdfBlob } from "./whatsappOutbox";
import {
  buildAdmitCardQrUrl,
  buildCertificateQrUrl,
  buildStudentIdCardQrUrl,
  getQrBaseOrigin,
} from "./qrVerifyUrl";

export type WhatsAppBridgeDocType =
  | "admission_receipt"
  | "receipt"
  | "demand_slip"
  | "id_card"
  | "marksheet"
  | "admit_card"
  | "bonafide";

export interface WhatsAppDocTriggerRequest {
  requestId: string;
  studentId: string;
  studentName?: string;
  className?: string;
  admissionNo?: string;
  docType: WhatsAppBridgeDocType;
  phone10?: string;
  status: "PENDING" | "PROCESSING" | "READY" | "SENT" | "FALLBACK" | "ERROR";
  pdfStorageBucket?: string;
  pdfStoragePath?: string;
  fileName?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

interface WhatsAppDocRequestsDoc {
  id: string;
  schoolId: string;
  requests: WhatsAppDocTriggerRequest[];
  updatedAt: string;
}

const REQUEST_TTL_MS = 10 * 60 * 1000;
const PENDING_MAX_AGE_MS = 120 * 1000;

function escHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getAcademicSessionLabel(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

function formatDateIn(raw?: string | null): string {
  try {
    const d = raw ? new Date(raw) : new Date();
    if (Number.isNaN(d.getTime())) return String(raw || todayStr());
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return todayStr();
  }
}

function renderInlineQrSvg(value: string, size = 78): string {
  try {
    if (typeof document === "undefined") return "";
    const host = document.createElement("div");
    const root = createRoot(host);
    flushSync(() => {
      root.render(
        React.createElement(QRCode, {
          value: value || "https://lmps27.vercel.app",
          size,
          level: "M",
          bgColor: "#ffffff",
          fgColor: "#0f172a",
        })
      );
    });
    const svg = host.innerHTML;
    root.unmount();
    return svg;
  } catch {
    return "";
  }
}

async function renderHtmlAsCompressedPdfBlob(
  htmlContent: string,
  cssText: string,
  options: { widthPx: number; orientation?: "portrait" | "landscape"; format?: "a4" | "a6" | [number, number] }
): Promise<Blob> {
  const canvas = await renderHtmlToCanvasSafe(htmlContent, cssText, {
    widthPx: options.widthPx,
    scale: 2,
    backgroundColor: "#ffffff",
  });
  const imgData = canvas.toDataURL("image/jpeg", 0.94);

  const format = options.format || "a4";
  const orientation = options.orientation || "portrait";
  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format,
    compress: true,
  });
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  const aspect = canvas.width / Math.max(1, canvas.height);

  let drawW = pdfWidth - 8;
  let drawH = drawW / aspect;
  if (drawH > pdfHeight - 8) {
    drawH = pdfHeight - 8;
    drawW = drawH * aspect;
  }
  const offsetX = Math.max(2, (pdfWidth - drawW) / 2);
  const offsetY = Math.max(2, (pdfHeight - drawH) / 2);
  pdf.addImage(imgData, "JPEG", offsetX, offsetY, drawW, drawH, undefined, "FAST");
  return pdf.output("blob");
}

function buildOfficialIdCardHtml(
  school: School,
  student: SchoolStudent,
  className: string
): { html: string; widthPx: number; format: [number, number] } {
  const logoUrl = getSavedSchoolLogo(school.logoUrl, school.id);
  const sec = student.section ? ` - ${student.section}` : "";
  const qrUrl = buildStudentIdCardQrUrl({
    schoolId: school.id,
    studentId: student.id,
    studentName: student.name,
    rollNo: student.rollNo,
    classId: student.classId,
    className,
    admissionNo: student.admissionNo,
    fatherName: student.fatherName,
    dob: student.dateOfBirth || (student as any).dob,
    phone: student.phone || (student as any).whatsappNo,
    schoolName: school.name,
  });
  const qrSvg = renderInlineQrSvg(qrUrl, 68);
  const initials = (school.name || "SCH")
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");

  const html = `
  <div style="width:430px;padding:12px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;">
    <div style="border:2.5px solid #1e3a8a;border-radius:14px;overflow:hidden;background:#ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.08);">
      <div style="background:linear-gradient(135deg,#1e3a8a,#1d4ed8);color:#ffffff;padding:12px 14px;display:flex;align-items:center;gap:12px;">
        <div style="width:48px;height:48px;border-radius:10px;background:#ffffff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;border:2px solid #fbbf24;">
          ${
            logoUrl
              ? `<img src="${escHtml(logoUrl)}" style="width:42px;height:42px;object-fit:contain;" />`
              : `<span style="font-weight:900;font-size:15px;color:#1e3a8a;">${escHtml(initials)}</span>`
          }
        </div>
        <div style="flex:1;min-width:0;text-align:center;">
          <div style="font-size:15px;font-weight:900;letter-spacing:0.4px;text-transform:uppercase;line-height:1.2;">${escHtml(
            school.name || "School"
          )}</div>
          <div style="font-size:9.5px;color:#dbeafe;margin-top:3px;">${escHtml(
            [school.address, school.phone ? `Ph: ${school.phone}` : ""].filter(Boolean).join(" | ")
          )}</div>
          <div style="display:inline-block;margin-top:5px;padding:2px 12px;border-radius:999px;background:#fbbf24;color:#0f172a;font-size:9.5px;font-weight:900;letter-spacing:0.5px;">
            OFFICIAL STUDENT IDENTITY CARD • ${escHtml(getAcademicSessionLabel())}
          </div>
        </div>
      </div>

      <div style="padding:14px;display:flex;gap:14px;align-items:flex-start;background:#f8fafc;border-bottom:1.5px solid #e2e8f0;">
        <div style="width:92px;height:110px;border-radius:10px;border:2px solid #1e3a8a;background:#ffffff;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          ${
            student.photoUrl
              ? `<img src="${escHtml(student.photoUrl)}" style="width:100%;height:100%;object-fit:cover;" />`
              : `<span style="font-size:28px;font-weight:900;color:#94a3b8;">${escHtml(
                  (student.name || "S").slice(0, 1).toUpperCase()
                )}</span>`
          }
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:16px;font-weight:900;color:#0f172a;text-transform:uppercase;">${escHtml(
            student.name
          )}</div>
          <div style="display:inline-block;margin-top:4px;margin-bottom:8px;padding:3px 10px;border-radius:6px;background:#dbeafe;color:#1e3a8a;font-size:11px;font-weight:800;">
            Class: ${escHtml(className + sec)} &nbsp;|&nbsp; Roll No: ${escHtml(student.rollNo || "-")}
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:10.5px;color:#1e293b;">
            <tr><td style="padding:2px 0;color:#64748b;font-weight:700;width:88px;">Adm No:</td><td style="font-weight:800;">${escHtml(
              student.admissionNo || "-"
            )}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b;font-weight:700;">Father:</td><td style="font-weight:700;">${escHtml(
              student.fatherName || "-"
            )}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b;font-weight:700;">Mother:</td><td style="font-weight:700;">${escHtml(
              student.motherName || "-"
            )}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b;font-weight:700;">D.O.B.:</td><td style="font-weight:700;">${escHtml(
              student.dateOfBirth || (student as any).dob || "-"
            )}</td></tr>
            <tr><td style="padding:2px 0;color:#64748b;font-weight:700;">Mobile:</td><td style="font-weight:700;">${escHtml(
              student.phone || (student as any).whatsappNo || "-"
            )}</td></tr>
          </table>
        </div>
      </div>

      <div style="padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:#ffffff;">
        <div style="flex:1;font-size:10px;color:#334155;line-height:1.45;">
          <div><strong>Blood Group:</strong> ${escHtml(student.bloodGroup || "-")} &nbsp;|&nbsp; <strong>Bus:</strong> ${escHtml(
            student.busRoute || (student.usesBus ? "School Bus" : "Self")
          )}</div>
          <div style="margin-top:3px;"><strong>Address:</strong> ${escHtml(
            [student.homeAddress || student.address, student.city].filter(Boolean).join(", ") || "-"
          )}</div>
          <div style="margin-top:8px;">
            ${
              school.principalSignatureUrl
                ? `<img src="${escHtml(school.principalSignatureUrl)}" style="height:24px;object-fit:contain;display:block;" />`
                : ""
            }
            <div style="font-size:10px;font-weight:800;color:#0f172a;">${escHtml(
              school.principalName || "Principal"
            )} — Authorized Signatory</div>
          </div>
        </div>
        <div style="text-align:center;flex-shrink:0;padding:4px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;">
          ${qrSvg}
          <div style="font-size:7.5px;font-weight:800;color:#1e3a8a;margin-top:2px;">SCAN TO VERIFY</div>
        </div>
      </div>
    </div>
  </div>`;
  return { html, widthPx: 454, format: [125, 96] };
}

function buildOfficialAdmitCardHtml(
  school: School,
  student: SchoolStudent,
  className: string,
  admitConfig?: SchoolAdmitCardConfig
): { html: string; widthPx: number } {
  const logoUrl = getSavedSchoolLogo(school.logoUrl, school.id);
  const sec = student.section ? ` - ${student.section}` : "";
  const examName = admitConfig?.examName || "Annual / Term Examination";
  const qrUrl = buildAdmitCardQrUrl({
    schoolId: school.id,
    schoolName: school.name,
    studentId: student.id,
    name: student.name,
    admNo: student.admissionNo,
    rollNo: student.rollNo,
    fatherName: student.fatherName,
    className,
    session: getAcademicSessionLabel(),
    examName,
    centerName: admitConfig?.centerName,
    timetable: admitConfig?.timetable,
  });
  const qrSvg = renderInlineQrSvg(qrUrl, 74);
  const rows = Array.isArray(admitConfig?.timetable) && admitConfig.timetable.length > 0
    ? admitConfig.timetable
        .slice(0, 10)
        .map(
          (t, i) => `
          <tr style="background:${i % 2 === 0 ? "#ffffff" : "#f8fafc"};">
            <td style="padding:7px 10px;border:1px solid #cbd5e1;font-weight:700;">${escHtml(t.date || "-")}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;font-weight:800;color:#0f172a;">${escHtml(t.subject)}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">${escHtml(t.time || "School Hours")}</td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="3" style="padding:12px;border:1px solid #cbd5e1;text-align:center;color:#475569;">Exam schedule & reporting instructions as notified by School Office.</td></tr>`;

  const html = `
  <div style="width:720px;padding:18px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;">
    <div style="border:3px solid #0f766e;border-radius:12px;overflow:hidden;padding:18px;background:#ffffff;">
      <div style="background:linear-gradient(135deg,#0f766e,#115e59);color:#ffffff;padding:14px 18px;border-radius:10px;display:flex;align-items:center;gap:14px;">
        ${
          logoUrl
            ? `<div style="width:62px;height:62px;background:#ffffff;border-radius:10px;padding:4px;display:flex;align-items:center;justify-content:center;"><img src="${escHtml(
                logoUrl
              )}" style="max-width:54px;max-height:54px;object-fit:contain;" /></div>`
            : ""
        }
        <div style="flex:1;text-align:center;">
          <div style="font-size:20px;font-weight:900;text-transform:uppercase;">${escHtml(school.name || "School")}</div>
          <div style="font-size:11px;color:#ccfbf1;margin-top:3px;">${escHtml(
            [school.affiliation, school.address, school.phone ? `Ph: ${school.phone}` : ""].filter(Boolean).join(" | ")
          )}</div>
          <div style="display:inline-block;margin-top:6px;padding:4px 16px;border-radius:999px;background:#fef08a;color:#134e4a;font-size:11.5px;font-weight:900;">
            OFFICIAL EXAMINATION ADMIT CARD • ${escHtml(examName.toUpperCase())} (${escHtml(getAcademicSessionLabel())})
          </div>
        </div>
      </div>

      <div style="margin-top:16px;border:1.5px solid #cbd5e1;border-radius:10px;padding:14px;display:flex;gap:16px;align-items:center;background:#f8fafc;">
        <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;font-size:12px;">
          <div><span style="color:#64748b;font-weight:700;">Student Name:</span> <strong style="color:#0f172a;text-transform:uppercase;">${escHtml(student.name)}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Class & Section:</span> <strong>${escHtml(className + sec)}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Roll Number:</span> <strong>${escHtml(student.rollNo || "-")}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Admission No:</span> <strong>${escHtml(student.admissionNo || "-")}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Father's Name:</span> <strong>${escHtml(student.fatherName || "-")}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Date of Birth:</span> <strong>${escHtml(
            student.dateOfBirth || (student as any).dob || "-"
          )}</strong></div>
          ${
            admitConfig?.centerName
              ? `<div style="grid-column:1 / -1;"><span style="color:#64748b;font-weight:700;">Exam Center:</span> <strong>${escHtml(
                  admitConfig.centerName
                )}</strong></div>`
              : ""
          }
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-shrink:0;">
          ${
            student.photoUrl
              ? `<div style="width:82px;height:98px;border:2px solid #0f766e;border-radius:8px;overflow:hidden;background:#ffffff;"><img src="${escHtml(
                  student.photoUrl
                )}" style="width:100%;height:100%;object-fit:cover;" /></div>`
              : ""
          }
          <div style="padding:4px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;text-align:center;">
            ${qrSvg}
            <div style="font-size:8px;font-weight:800;color:#0f766e;">VERIFY</div>
          </div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:12px;">
        <thead>
          <tr style="background:#0f172a;color:#ffffff;">
            <th style="padding:8px 10px;text-align:left;border:1px solid #0f172a;">Exam Date</th>
            <th style="padding:8px 10px;text-align:left;border:1px solid #0f172a;">Subject</th>
            <th style="padding:8px 10px;text-align:left;border:1px solid #0f172a;">Reporting / Timing</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="margin-top:16px;padding:10px 12px;border-radius:8px;background:#f0fdfa;border:1px solid #99f6e4;font-size:11px;color:#115e59;line-height:1.5;">
        <strong>Important Instructions:</strong> 1. Carry this Admit Card and School ID Card to the Examination Hall. 2. Reach exam room 15 minutes before reporting time.
      </div>

      <div style="margin-top:24px;display:flex;justify-content:space-between;align-items:flex-end;font-size:11.5px;color:#334155;">
        <div>Issued: ${escHtml(formatDateIn())}</div>
        <div style="text-align:right;">
          ${
            school.principalSignatureUrl
              ? `<img src="${escHtml(school.principalSignatureUrl)}" style="height:30px;object-fit:contain;margin-left:auto;display:block;" />`
              : ""
          }
          <div style="font-weight:900;color:#0f172a;">${escHtml(school.principalName || "Principal")} / Controller of Examinations</div>
        </div>
      </div>
    </div>
  </div>`;
  return { html, widthPx: 720 };
}

function buildOfficialMarksheetHtml(
  school: School,
  student: SchoolStudent,
  className: string,
  exams: ExamEntry[],
  classTeacherName?: string
): { html: string; widthPx: number } {
  const logoUrl = getSavedSchoolLogo(school.logoUrl, school.id);
  const sec = student.section ? ` - ${student.section}` : "";

  const latestMap = new Map<
    string,
    { examName: string; date: string; subjects: Array<{ subject: string; max: number; got: number; absent?: boolean }> }
  >();
  for (const ex of exams) {
    const m = ex?.studentMarks?.[student.id];
    if (!m || !ex.examName) continue;
    const key = ex.examName.trim();
    const bucket = latestMap.get(key) || { examName: key, date: ex.examDate || "", subjects: [] };
    if (ex.examDate && ex.examDate > bucket.date) bucket.date = ex.examDate;
    bucket.subjects.push({
      subject: ex.subjectName || "Subject",
      max: Number(ex.maxMarks || 100),
      got: m.absent ? 0 : Number(m.marks || 0),
      absent: Boolean(m.absent),
    });
    latestMap.set(key, bucket);
  }
  const examBlocks = Array.from(latestMap.values())
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 2);

  const primaryExam = examBlocks[0];
  const totalMax = primaryExam ? primaryExam.subjects.reduce((s, r) => s + r.max, 0) : 0;
  const totalGot = primaryExam ? primaryExam.subjects.reduce((s, r) => s + r.got, 0) : 0;
  const pct = totalMax > 0 ? Math.round((totalGot / totalMax) * 1000) / 10 : 0;
  const verifiedMarksheetPayload = {
    type: "marksheet",
    officialVerified: true,
    sid: school.id,
    uid: student.id,
    school: String(school.name || "School").slice(0, 52),
    student: String(student.name || "").slice(0, 44),
    roll: String(student.rollNo || "").slice(0, 18),
    regNo: String(student.admissionNo || "").slice(0, 24),
    class: String(className || "").slice(0, 24),
    ex: String(primaryExam?.examName || "Progress Report").slice(0, 42),
    total: `${totalGot}/${totalMax}`,
    pct,
    status: pct >= 33 ? "PASSED" : "NEEDS IMPROVEMENT",
  };
  const qrUrl = `${getQrBaseOrigin()}/?verify=doc&type=marksheet&s=${encodeURIComponent(
    school.id
  )}&u=${encodeURIComponent(student.id)}&data=${encodeURIComponent(JSON.stringify(verifiedMarksheetPayload))}`;
  const qrSvg = renderInlineQrSvg(qrUrl, 74);

  const subjectRows = primaryExam
    ? primaryExam.subjects
        .map((r, i) => {
          const sp = r.max > 0 ? Math.round((r.got / r.max) * 100) : 0;
          const grade = r.absent ? "AB" : sp >= 91 ? "A1" : sp >= 81 ? "A2" : sp >= 71 ? "B1" : sp >= 61 ? "B2" : sp >= 51 ? "C1" : sp >= 40 ? "C2" : "D";
          return `
          <tr style="background:${i % 2 === 0 ? "#ffffff" : "#f8fafc"};">
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:center;">${i + 1}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;font-weight:800;color:#0f172a;">${escHtml(r.subject)}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:center;">${r.max}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:center;font-weight:800;color:${
              r.absent ? "#be123c" : "#1e3a8a"
            };">${r.absent ? "Absent" : r.got}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:center;font-weight:800;">${grade}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="5" style="padding:16px;border:1px solid #cbd5e1;text-align:center;color:#475569;">No published exam marks available yet for this session.</td></tr>`;

  const html = `
  <div style="width:720px;padding:18px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;">
    <div style="border:3px solid #312e81;border-radius:12px;padding:18px;background:#ffffff;">
      <div style="background:linear-gradient(135deg,#312e81,#1e3a8a);color:#ffffff;padding:14px 18px;border-radius:10px;display:flex;align-items:center;gap:14px;">
        ${
          logoUrl
            ? `<div style="width:62px;height:62px;background:#ffffff;border-radius:10px;padding:4px;display:flex;align-items:center;justify-content:center;"><img src="${escHtml(
                logoUrl
              )}" style="max-width:54px;max-height:54px;object-fit:contain;" /></div>`
            : ""
        }
        <div style="flex:1;text-align:center;">
          <div style="font-size:20px;font-weight:900;text-transform:uppercase;">${escHtml(school.name || "School")}</div>
          <div style="font-size:11px;color:#e0e7ff;margin-top:3px;">${escHtml(
            [school.affiliation, school.address, school.phone ? `Ph: ${school.phone}` : ""].filter(Boolean).join(" | ")
          )}</div>
          <div style="display:inline-block;margin-top:6px;padding:4px 16px;border-radius:999px;background:#fde68a;color:#1e1b4b;font-size:11.5px;font-weight:900;">
            OFFICIAL ACADEMIC PROGRESS REPORT / MARKSHEET (${escHtml(getAcademicSessionLabel())})
          </div>
        </div>
      </div>

      <div style="margin-top:14px;border:1.5px solid #cbd5e1;border-radius:10px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:14px;background:#f8fafc;">
        <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:7px 14px;font-size:12px;">
          <div><span style="color:#64748b;font-weight:700;">Student Name:</span> <strong style="color:#0f172a;text-transform:uppercase;">${escHtml(student.name)}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Class & Section:</span> <strong>${escHtml(className + sec)}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Roll No:</span> <strong>${escHtml(student.rollNo || "-")}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Admission No:</span> <strong>${escHtml(student.admissionNo || "-")}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Father's Name:</span> <strong>${escHtml(student.fatherName || "-")}</strong></div>
          <div><span style="color:#64748b;font-weight:700;">Mother's Name:</span> <strong>${escHtml(student.motherName || "-")}</strong></div>
          ${
            primaryExam
              ? `<div style="grid-column:1 / -1;"><span style="color:#64748b;font-weight:700;">Examination:</span> <strong style="color:#312e81;">${escHtml(
                  primaryExam.examName
                )}</strong></div>`
              : ""
          }
        </div>
        <div style="padding:4px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;text-align:center;">
          ${qrSvg}
          <div style="font-size:8px;font-weight:800;color:#312e81;">VERIFY</div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:12px;">
        <thead>
          <tr style="background:#1e293b;color:#ffffff;">
            <th style="padding:8px 10px;border:1px solid #1e293b;width:44px;">Sl.</th>
            <th style="padding:8px 10px;text-align:left;border:1px solid #1e293b;">Subject</th>
            <th style="padding:8px 10px;border:1px solid #1e293b;width:90px;">Max Marks</th>
            <th style="padding:8px 10px;border:1px solid #1e293b;width:110px;">Obtained</th>
            <th style="padding:8px 10px;border:1px solid #1e293b;width:76px;">Grade</th>
          </tr>
        </thead>
        <tbody>${subjectRows}</tbody>
      </table>

      ${
        primaryExam
          ? `<div style="margin-top:12px;padding:10px 14px;border-radius:8px;background:#eef2ff;border:1.5px solid #a5b4fc;display:flex;justify-content:space-between;font-size:13px;font-weight:900;color:#1e1b4b;">
              <span>Grand Total: ${totalGot} / ${totalMax}</span>
              <span>Percentage: ${pct}%</span>
              <span>Result: ${pct >= 33 ? "PASSED / PROMOTED ✓" : "NEEDS IMPROVEMENT"}</span>
            </div>`
          : ""
      }

      <div style="margin-top:26px;display:flex;justify-content:space-between;align-items:flex-end;font-size:11.5px;color:#334155;">
        <div>
          <div style="font-weight:800;color:#0f172a;">${escHtml(classTeacherName || "Class Teacher")}</div>
          <div>Class Teacher</div>
        </div>
        <div style="text-align:right;">
          ${
            school.principalSignatureUrl
              ? `<img src="${escHtml(school.principalSignatureUrl)}" style="height:30px;object-fit:contain;margin-left:auto;display:block;" />`
              : ""
          }
          <div style="font-weight:900;color:#0f172a;">${escHtml(school.principalName || "Principal")}</div>
          <div>Principal (Authorized Signatory)</div>
        </div>
      </div>
    </div>
  </div>`;
  return { html, widthPx: 720 };
}

function buildOfficialBonafideHtml(
  school: School,
  student: SchoolStudent,
  className: string
): { html: string; widthPx: number } {
  const logoUrl = getSavedSchoolLogo(school.logoUrl, school.id);
  const sec = student.section ? ` - ${student.section}` : "";
  const qrUrl = buildCertificateQrUrl({
    schoolId: school.id,
    schoolName: school.name,
    studentId: student.id,
    candidateName: student.name,
    admNo: student.admissionNo,
    rollNo: student.rollNo,
    fatherName: student.fatherName,
    className,
    session: getAcademicSessionLabel(),
    certType: "bonafide",
    certTitle: "Bonafide / Study Certificate",
    dispatchNo: student.admissionNo || student.id.slice(-6).toUpperCase(),
  });
  const qrSvg = renderInlineQrSvg(qrUrl, 74);

  const html = `
  <div style="width:720px;padding:18px;background:#ffffff;font-family:Georgia,'Times New Roman',serif;">
    <div style="border:4px double #1e3a8a;border-radius:10px;padding:24px;background:#ffffff;">
      <div style="display:flex;align-items:center;gap:16px;padding-bottom:14px;border-bottom:2px solid #1e3a8a;">
        ${
          logoUrl
            ? `<div style="width:68px;height:68px;flex-shrink:0;"><img src="${escHtml(logoUrl)}" style="width:68px;height:68px;object-fit:contain;" /></div>`
            : ""
        }
        <div style="flex:1;text-align:center;">
          <div style="font-size:22px;font-weight:900;color:#1e3a8a;text-transform:uppercase;font-family:Arial,sans-serif;">${escHtml(
            school.name || "School"
          )}</div>
          <div style="font-size:11.5px;color:#475569;margin-top:4px;font-family:Arial,sans-serif;">${escHtml(
            [school.affiliation, school.address, school.phone ? `Ph: ${school.phone}` : ""].filter(Boolean).join(" | ")
          )}</div>
        </div>
      </div>

      <div style="text-align:center;margin:18px 0;">
        <span style="display:inline-block;padding:6px 24px;background:#1e3a8a;color:#ffffff;font-family:Arial,sans-serif;font-weight:900;font-size:13px;border-radius:999px;letter-spacing:0.8px;">
          BONAFIDE / STUDY CERTIFICATE
        </span>
      </div>

      <div style="display:flex;justify-content:space-between;font-size:12px;font-family:Arial,sans-serif;font-weight:700;color:#334155;margin-bottom:18px;">
        <span>Ref / Adm No: ${escHtml(student.admissionNo || "-")}</span>
        <span>Date: ${escHtml(formatDateIn())}</span>
      </div>

      <div style="text-align:center;font-size:15px;font-weight:900;text-decoration:underline;margin-bottom:16px;font-family:Arial,sans-serif;">
        TO WHOMSOEVER IT MAY CONCERN
      </div>

      <div style="font-size:14.5px;line-height:1.9;color:#0f172a;text-align:justify;background:#f8fafc;padding:18px;border:1px solid #cbd5e1;border-radius:8px;">
        This is to certify that <strong>${escHtml(student.name)}</strong>, son/daughter of Mr. <strong>${escHtml(
          student.fatherName || "Parent / Guardian"
        )}</strong> and Mrs. <strong>${escHtml(
          student.motherName || "-"
        )}</strong>, bearing Admission No. <strong>${escHtml(student.admissionNo || "-")}</strong>${
          student.rollNo ? ` (Roll No. <strong>${escHtml(student.rollNo)}</strong>)` : ""
        }, is a bonafide regular student of Class <strong>${escHtml(
          className + sec
        )}</strong> for the Academic Session <strong>${escHtml(getAcademicSessionLabel())}</strong> at <strong>${escHtml(
          school.name || "our school"
        )}</strong>.
        <br/><br/>
        As per official school admission records, their Date of Birth is <strong>${escHtml(
          student.dateOfBirth || (student as any).dob || "-"
        )}</strong> and residential address is <strong>${escHtml(
          [student.homeAddress || student.address, student.city].filter(Boolean).join(", ") || "-"
        )}</strong>.
      </div>

      <div style="margin-top:28px;display:flex;justify-content:space-between;align-items:flex-end;font-family:Arial,sans-serif;">
        <div style="text-align:center;padding:4px;border:1px solid #cbd5e1;border-radius:8px;">
          ${qrSvg}
          <div style="font-size:8px;font-weight:800;color:#1e3a8a;">VERIFY RECORD</div>
        </div>
        <div style="text-align:right;font-size:12px;">
          ${
            school.principalSignatureUrl
              ? `<img src="${escHtml(school.principalSignatureUrl)}" style="height:34px;object-fit:contain;margin-left:auto;display:block;" />`
              : ""
          }
          <div style="font-weight:900;color:#0f172a;font-size:13px;">${escHtml(school.principalName || "Principal")}</div>
          <div style="color:#475569;">Principal / Authorized Signatory & Seal</div>
        </div>
      </div>
    </div>
  </div>`;
  return { html, widthPx: 720 };
}

async function generateExactOfficialDocBlob(
  docType: WhatsAppBridgeDocType,
  school: School,
  student: SchoolStudent,
  classes: SchoolClass[]
): Promise<{ blob: Blob; filename: string }> {
  const schoolId = school.id;
  const clsName = student.className || classes.find((c) => c.id === student.classId)?.name || "Class";
  const safeStudentSlug = (student.name || "Student").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 28);

  if (docType === "admission_receipt" || docType === "receipt" || docType === "demand_slip") {
    const [{ generateFeeDocumentPdfBlob }, feesRaw] = await Promise.all([
      import("../components/school/feeDocument"),
      getAllSchoolFeeReceiptsRaw(schoolId).catch(() =>
        getSchoolFeeHistory(schoolId).catch(() => getLocalFees(schoolId) || [])
      ),
    ]);

    const stuFees = ((feesRaw || []) as MonthlyFee[]).filter(
      (f) => f && !f.cancelled && f.studentId === student.id
    );

    let targetFee: MonthlyFee | undefined;
    if (docType === "admission_receipt") {
      targetFee = [...stuFees]
        .filter(
          (f) =>
            (f.feeType === "admission" ||
              f.receiptCategory === "admission" ||
              /adm/i.test(String(f.receiptNo || ""))) &&
            (isFeePaidRecord(f) || getFeeCollectedAmount(f) > 0)
        )
        .sort((a, b) => String(b.paidDate || b.month || "").localeCompare(String(a.paidDate || a.month || "")))[0];
    } else if (docType === "receipt") {
      targetFee = [...stuFees]
        .filter((f) => isFeePaidRecord(f) || getFeeCollectedAmount(f) > 0)
        .sort((a, b) => String(b.paidDate || b.month || "").localeCompare(String(a.paidDate || a.month || "")))[0];
    } else {
      targetFee = [...stuFees]
        .filter((f) => !isFeePaidRecord(f) || Number(f.balanceDue || 0) > 0)
        .sort((a, b) => String(b.month || "").localeCompare(String(a.month || "")))[0];
      if (!targetFee) {
        const monthlyAmt = Number(student.monthlyFee || 0);
        targetFee = {
          schoolId,
          sessionId: student.sessionId || "default",
          studentId: student.id,
          studentName: student.name,
          classId: student.classId || "",
          className: clsName,
          rollNo: student.rollNo || "",
          month: todayStr().slice(0, 7),
          amount: monthlyAmt,
          monthlyAmount: monthlyAmt,
          paid: false,
          paidAmount: 0,
          balanceDue: monthlyAmt,
          feeType: "monthly",
        };
      }
    }

    if (!targetFee) {
      throw new Error(`No matching fee record found for ${docType}`);
    }

    const res = await generateFeeDocumentPdfBlob({
      mode: docType === "demand_slip" ? "a6" : "full",
      fee: targetFee,
      student,
      schoolName: school.name,
      className: clsName,
      feeHistory: stuFees,
      isDueDemand: docType === "demand_slip",
      schoolDetails: {
        schoolId: school.id,
        schoolName: school.name,
        address: school.address,
        phone: school.phone || (school as any).mobile,
        email: school.email,
        affiliation: school.affiliation,
        logoUrl: getSavedSchoolLogo(school.logoUrl, school.id),
        upiId: school.upiId,
        principalName: school.principalName,
        principalSignatureUrl: school.principalSignatureUrl,
        directorName: school.directorName,
        directorSignatureUrl: school.directorSignatureUrl,
        managerName: school.managerName,
        managerSignatureUrl: school.managerSignatureUrl,
        accountantName: school.accountantName,
        accountantSignatureUrl: school.accountantSignatureUrl,
      },
    });
    return { blob: res.blob, filename: res.filename };
  }

  if (docType === "id_card") {
    const { html, widthPx, format } = buildOfficialIdCardHtml(school, student, clsName);
    const blob = await renderHtmlAsCompressedPdfBlob(html, "", {
      widthPx,
      orientation: "landscape",
      format,
    });
    return { blob, filename: `Student_ID_Card_${safeStudentSlug}.pdf` };
  }

  if (docType === "admit_card") {
    const admitConfigs = await getAdmitCardConfigs(schoolId).catch(() => [] as SchoolAdmitCardConfig[]);
    const cfg = admitConfigs.find((c) => c.classId === student.classId) || admitConfigs[0];
    const { html, widthPx } = buildOfficialAdmitCardHtml(school, student, clsName, cfg);
    const blob = await renderHtmlAsCompressedPdfBlob(html, "", { widthPx, format: "a4" });
    return { blob, filename: `Exam_Admit_Card_${safeStudentSlug}.pdf` };
  }

  if (docType === "marksheet") {
    const [exams, teachers] = await Promise.all([
      getExams(schoolId).catch(() => [] as ExamEntry[]),
      getTeachers(schoolId).catch(() => [] as SchoolTeacher[]),
    ]);
    const ct = teachers.find((t) => t.active !== false && t.assignedClassId === student.classId)?.name;
    const { html, widthPx } = buildOfficialMarksheetHtml(school, student, clsName, exams, ct);
    const blob = await renderHtmlAsCompressedPdfBlob(html, "", { widthPx, format: "a4" });
    return { blob, filename: `Marksheet_${safeStudentSlug}.pdf` };
  }

  const { html, widthPx } = buildOfficialBonafideHtml(school, student, clsName);
  const blob = await renderHtmlAsCompressedPdfBlob(html, "", { widthPx, format: "a4" });
  return { blob, filename: `Bonafide_Certificate_${safeStudentSlug}.pdf` };
}

async function fetchRequestsDocLive(schoolId: string): Promise<WhatsAppDocRequestsDoc | null> {
  const path = `schools/${schoolId}/whatsapp_doc_requests/main`;
  try {
    const direct = await sbGetDocument<WhatsAppDocRequestsDoc>(path);
    if (direct && typeof direct === "object") return direct;
  } catch {}
  try {
    const srv = await serverSchoolKvQuery({ kind: "doc", path, schoolId });
    if (srv?.ok && srv.data && typeof srv.data === "object") {
      return srv.data as WhatsAppDocRequestsDoc;
    }
  } catch {}
  return null;
}

export function startWhatsAppDocTriggerBridge(params: {
  school: School;
  students: SchoolStudent[];
  classes: SchoolClass[];
}): () => void {
  const { school, students, classes } = params;
  const schoolId = school?.id;
  if (!schoolId || isDemoSchoolId(schoolId) || typeof window === "undefined") {
    return () => {};
  }

  let disposed = false;
  const processingIds = new Set<string>();
  let checkInFlight = false;

  const processPendingRequests = async () => {
    if (disposed || checkInFlight) return;
    checkInFlight = true;
    try {
      const doc = await fetchRequestsDocLive(schoolId);
      const list = Array.isArray(doc?.requests) ? doc.requests : [];
      if (list.length === 0) return;

      const now = Date.now();
      const pending = list.filter(
        (r) =>
          r &&
          r.requestId &&
          r.status === "PENDING" &&
          !processingIds.has(r.requestId) &&
          now - Date.parse(r.createdAt || "") < PENDING_MAX_AGE_MS
      );
      if (pending.length === 0) return;

      const liveStudents = students.length > 0 ? students : getLocalStudents(schoolId);
      for (const reqItem of pending.slice(0, 3)) {
        if (disposed) break;
        processingIds.add(reqItem.requestId);
        try {
          const stu =
            liveStudents.find((s) => s.id === reqItem.studentId) ||
            (reqItem.admissionNo
              ? liveStudents.find(
                  (s) => String(s.admissionNo || "").trim().toLowerCase() === String(reqItem.admissionNo).trim().toLowerCase()
                )
              : undefined);
          if (!stu) {
            throw new Error(`Student ${reqItem.studentId} not found in App`);
          }

          // Mark PROCESSING so duplicate tabs don't race
          const curDocPre = (await fetchRequestsDocLive(schoolId)) || doc;
          const updatedPre = (curDocPre?.requests || [])
            .filter((r) => now - Date.parse(r.createdAt || "") < REQUEST_TTL_MS)
            .map((r) =>
              r.requestId === reqItem.requestId
                ? { ...r, status: "PROCESSING" as const, updatedAt: new Date().toISOString() }
                : r
            );
          await saveSchoolSubdoc(schoolId, "whatsapp_doc_requests", {
            id: "main",
            schoolId,
            requests: updatedPre,
            updatedAt: new Date().toISOString(),
          });

          const { blob, filename } = await generateExactOfficialDocBlob(
            reqItem.docType,
            school,
            stu,
            classes
          );
          const upRef = await uploadOutboxPdfBlob(
            schoolId,
            `${reqItem.docType}_${reqItem.requestId}`,
            blob,
            "on_demand"
          );
          if (!upRef) {
            throw new Error("Temporary PDF upload failed");
          }

          const latestDoc = await fetchRequestsDocLive(schoolId);
          const finalReqs = (latestDoc?.requests || updatedPre)
            .filter((r) => Date.now() - Date.parse(r.createdAt || "") < REQUEST_TTL_MS)
            .slice(-18)
            .map((r) =>
              r.requestId === reqItem.requestId
                ? {
                    ...r,
                    status: "READY" as const,
                    pdfStorageBucket: upRef.pdfStorageBucket,
                    pdfStoragePath: upRef.pdfStoragePath,
                    fileName: filename,
                    updatedAt: new Date().toISOString(),
                  }
                : r
            );
          await saveSchoolSubdoc(schoolId, "whatsapp_doc_requests", {
            id: "main",
            schoolId,
            requests: finalReqs,
            updatedAt: new Date().toISOString(),
          });
        } catch (err: any) {
          const latestDoc = await fetchRequestsDocLive(schoolId).catch(() => doc);
          const errReqs = (latestDoc?.requests || [])
            .filter((r) => Date.now() - Date.parse(r.createdAt || "") < REQUEST_TTL_MS)
            .slice(-18)
            .map((r) =>
              r.requestId === reqItem.requestId
                ? {
                    ...r,
                    status: "ERROR" as const,
                    error: String(err?.message || "Render failed").slice(0, 120),
                    updatedAt: new Date().toISOString(),
                  }
                : r
            );
          await saveSchoolSubdoc(schoolId, "whatsapp_doc_requests", {
            id: "main",
            schoolId,
            requests: errReqs,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        } finally {
          setTimeout(() => processingIds.delete(reqItem.requestId), 30000);
        }
      }
    } catch {
      // Non-fatal
    } finally {
      checkInFlight = false;
    }
  };

  // Realtime listener (instant <300ms when active) + lightweight 4s poll while tab is visible
  let rtChannel: any = null;
  if (supabase) {
    try {
      const targetPath = `schools/${schoolId}/whatsapp_doc_requests/main`;
      rtChannel = supabase
        .channel(`wa_doc_req_${schoolId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "kv_documents",
            filter: `path=eq.${targetPath}`,
          },
          () => {
            void processPendingRequests();
          }
        )
        .subscribe();
    } catch {}
  }

  const timer = setInterval(() => {
    if (!document.hidden) {
      void processPendingRequests();
    }
  }, 4000);

  const onVisible = () => {
    if (!document.hidden) void processPendingRequests();
  };
  document.addEventListener("visibilitychange", onVisible);
  void processPendingRequests();

  return () => {
    disposed = true;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    if (rtChannel && supabase) {
      try {
        void supabase.removeChannel(rtChannel);
      } catch {}
    }
  };
}
