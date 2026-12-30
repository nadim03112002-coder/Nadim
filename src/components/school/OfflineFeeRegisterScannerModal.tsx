import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  IndianRupee,
  Loader2,
  Pause,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { MonthlyFee, School, SchoolClass, SchoolStudent } from "../../school-types";
import {
  autoSettleFeeCallFollowUp,
  currentMonthStr,
  getLocalFees,
  getMonthlyFees,
  getSchoolFeeHistory,
  saveFee,
  updateStudent,
} from "../../school-firebase";
import { authFetch } from "../../utils/authFetch";
import { useBackHandler } from "../../utils/backNavigation";
import { speakNotification, stopVoiceNotification } from "../../utils/voiceNotifyEngine";
import { computeSingleStudentAdvancePlan, computeSiblingDiscountForDay } from "../../utils/familyFeeEngine";
import { formatMonthLabel, type MonthDueItem } from "../../utils/feeFifoAllocation";
import { logAdminAction } from "../../utils/adminAudit";

export interface OfflineFeeRegisterScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  schoolId: string;
  schoolName?: string;
  school?: School | null;
  sessionId: string;
  adminId: string;
  actorName: string;
  students: SchoolStudent[];
  classes: SchoolClass[];
  existingFees?: MonthlyFee[];
  feeHistory?: MonthlyFee[];
  defaultMonth?: string;
  onCompleted?: () => void;
}

interface ScannedFeeRow {
  rowId: string;
  rowNumber: number;
  rawLineText: string;
  extractedName: string;
  extractedClass: string;
  extractedRollNo: string;
  extractedFatherName: string;
  amount: number;
  extractedDate: string;
  paymentMode: "Cash" | "UPI" | "Bank" | "Cheque";
  note: string;
  matchStatus: "matched" | "ambiguous" | "unmatched";
  selectedStudentId: string;
  candidateStudentIds: string[];
  confidence: number;
  matchReason: string;
  duplicateWarning: string;
  selected: boolean;
  paidStatus?: "saved" | "failed";
}

function getTodayIso(): string {
  try {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

async function compressRegisterImage(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Photo read karne me samasya aayi"));
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => resolve({ dataUrl: rawUrl, mimeType: file.type || "image/jpeg" });
      img.onload = () => {
        const maxSide = 1650;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round((img.width || 1) * scale));
        const targetH = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl: rawUrl, mimeType: file.type || "image/jpeg" });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL("image/jpeg", 0.86);
        resolve({ dataUrl: compressed, mimeType: "image/jpeg" });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const OfflineFeeRegisterScannerModal: React.FC<OfflineFeeRegisterScannerModalProps> = ({
  isOpen,
  onClose,
  schoolId,
  schoolName = "SCHOOL+",
  school,
  sessionId,
  adminId,
  actorName,
  students,
  classes,
  existingFees,
  feeHistory: propFeeHistory,
  defaultMonth,
  onCompleted,
}) => {
  useBackHandler(isOpen, onClose, 82);

  const [targetMonth, setTargetMonth] = useState<string>(defaultMonth || currentMonthStr());
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [imageMime, setImageMime] = useState<string>("image/jpeg");
  const [scanning, setScanning] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [scanError, setScanError] = useState<string>("");
  const [rows, setRows] = useState<ScannedFeeRow[]>([]);
  const [modelUsed, setModelUsed] = useState<string>("");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [loadedHistory, setLoadedHistory] = useState<MonthlyFee[]>(() => propFeeHistory || existingFees || []);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const classMap = useMemo(() => {
    const m: Record<string, string> = {};
    (classes || []).forEach((c) => {
      if (c?.id) m[c.id] = c.name || c.id;
    });
    return m;
  }, [classes]);

  const studentById = useMemo(() => {
    const m = new Map<string, SchoolStudent>();
    (students || []).forEach((s) => {
      if (s?.id) m.set(s.id, s);
    });
    return m;
  }, [students]);

  useEffect(() => {
    if (!isOpen || !schoolId) return;
    if (propFeeHistory && propFeeHistory.length > 0) {
      setLoadedHistory(propFeeHistory);
      return;
    }
    let cancelled = false;
    Promise.all([
      getSchoolFeeHistory(schoolId).catch(() => []),
      getMonthlyFees(schoolId, targetMonth).catch(() => []),
    ]).then(([hist, curFees]) => {
      if (cancelled) return;
      const merged = [...(hist || []), ...(curFees || []), ...(getLocalFees(schoolId) || [])];
      setLoadedHistory(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, schoolId, targetMonth, propFeeHistory]);

  useEffect(() => {
    return () => {
      stopVoiceNotification();
    };
  }, []);

  const checkDuplicateWarning = (studentId: string, amount: number): string => {
    if (!studentId || amount <= 0) return "";
    const todayYmd = getTodayIso();
    const matchedDup = loadedHistory.find((f) => {
      if (!f || f.studentId !== studentId || f.cancelled) return false;
      const paidVal = Number(f.lastReceiptPaidAmount ?? f.paidAmount ?? (f.paid ? f.amount : 0) ?? 0);
      if (paidVal !== amount) return false;
      const fDate = String(f.paidDate || "").slice(0, 10);
      return fDate === todayYmd || f.month === targetMonth;
    });
    if (matchedDup) {
      const fDate = matchedDup.paidDate ? new Date(matchedDup.paidDate).toLocaleDateString("en-IN") : targetMonth;
      return `Aaj / ${fDate} ko ₹${amount} ki entry pehle se hai (Receipt: ${matchedDup.receiptNo || "—"})`;
    }
    return "";
  };

  const buildHindiVoiceScript = (targetRows: ScannedFeeRow[]): string => {
    if (targetRows.length === 0) return "Copy me koi valid fee entry nahi mili.";
    const parts = targetRows.map((r, idx) => {
      const st = r.selectedStudentId ? studentById.get(r.selectedStudentId) : undefined;
      const name = st?.name || r.extractedName || "Agyat Student";
      const cls = st ? classMap[st.classId] || st.className || r.extractedClass : r.extractedClass;
      const ambiguityNote =
        r.duplicateWarning
          ? ", dhyan dein iski duplicate entry ho sakti hai"
          : r.matchStatus === "ambiguous"
          ? ", kripya sahi student verify karein"
          : r.matchStatus === "unmatched"
          ? ", student list me match nahi hua"
          : "";
      return `Number ${idx + 1}: ${name}${cls ? `, ${cls}` : ""}, ${r.amount} rupaye${ambiguityNote}`;
    });
    const total = targetRows.reduce((s, r) => s + Number(r.amount || 0), 0);
    return `Offline copy me kul ${targetRows.length} entries mili hain, kul rashi ${total} rupaye hai. ${parts.join(". ")}. Kripya list check karke Confirm & Pay button dabaye.`;
  };

  const speakRowsList = (targetRows: ScannedFeeRow[]) => {
    const text = buildHindiVoiceScript(targetRows);
    setIsSpeaking(true);
    const ok = speakNotification("Offline Fee Copy", text, {
      force: true,
      playTone: false,
      dedupeKey: `fee_copy_readout_${Date.now()}`,
      onSpeechEnd: () => setIsSpeaking(false),
    });
    if (!ok) setIsSpeaking(false);
  };

  const handleImageSelected = async (file: File | undefined) => {
    if (!file) return;
    setScanError("");
    setRows([]);
    stopVoiceNotification();
    setIsSpeaking(false);
    try {
      const { dataUrl, mimeType } = await compressRegisterImage(file);
      setPreviewUrl(dataUrl);
      setImageMime(mimeType);
      await runGeminiRegisterScan(dataUrl, mimeType);
    } catch (err: any) {
      setScanError(err?.message || "Image load karne me samasya aayi");
    }
  };

  const runGeminiRegisterScan = async (imgDataUrl = previewUrl, mimeType = imageMime) => {
    if (!imgDataUrl) {
      setScanError("Pehle offline fee copy ki photo select karein.");
      return;
    }
    setScanning(true);
    setScanError("");
    stopVoiceNotification();
    setIsSpeaking(false);

    try {
      const compactStudents = (students || [])
        .filter((s) => s && s.id && s.name && s.active !== false && !(s as { isDeleted?: boolean }).isDeleted)
        .slice(0, 1200)
        .map((s) => {
          const curFee = loadedHistory.find((f) => f.studentId === s.id && f.month === targetMonth && !f.cancelled);
          const pendingDues = curFee
            ? Number(curFee.balanceDue ?? (curFee.paid ? 0 : curFee.amount || s.monthlyFee || 0))
            : Number(s.monthlyFee || 0) + Number(s.previousSessionDue || 0);
          return {
            id: s.id,
            name: s.name,
            fatherName: s.fatherName || "",
            className: classMap[s.classId] || s.className || "",
            rollNo: s.rollNo || "",
            admissionNo: s.admissionNo || "",
            pendingDues,
          };
        });

      const resp = await authFetch("/api/admin-ai/fee-register-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolId,
          imageBase64: imgDataUrl,
          mimeType,
          defaultMonth: targetMonth,
          students: compactStudents,
        }),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || `Scan failed (HTTP ${resp.status})`);
      }

      const parsedRows: ScannedFeeRow[] = (Array.isArray(json.rows) ? json.rows : []).map((r: any, idx: number) => {
        const sid = String(r.matchedStudentId || "").trim();
        const amt = Math.max(0, Math.round(Number(r.extractedAmount || 0)));
        const dupWarn = sid ? checkDuplicateWarning(sid, amt) : "";
        const isMatchedClear = r.matchStatus === "matched" && Boolean(sid);
        return {
          rowId: `scan_${Date.now()}_${idx}`,
          rowNumber: Number(r.rowNumber) || idx + 1,
          rawLineText: String(r.rawLineText || ""),
          extractedName: String(r.extractedName || ""),
          extractedClass: String(r.extractedClass || ""),
          extractedRollNo: String(r.extractedRollNo || ""),
          extractedFatherName: String(r.extractedFatherName || ""),
          amount: amt,
          extractedDate: String(r.extractedDate || ""),
          paymentMode: (r.paymentMode as ScannedFeeRow["paymentMode"]) || "Cash",
          note: String(r.note || ""),
          matchStatus: r.matchStatus || "unmatched",
          selectedStudentId: sid,
          candidateStudentIds: Array.isArray(r.candidateStudentIds) ? r.candidateStudentIds : [],
          confidence: Number(r.confidence || 0),
          matchReason: String(r.matchReason || ""),
          duplicateWarning: dupWarn,
          selected: isMatchedClear && amt > 0 && !dupWarn,
        };
      });

      setRows(parsedRows);
      setModelUsed(String(json.model || "gemini"));
      if (parsedRows.length === 0) {
        toast.info("Photo me koi clear fee entry nahi mili. Saaf photo ke saath dobara try karein.");
      } else {
        speakRowsList(parsedRows);
      }
    } catch (err: any) {
      setScanError(err?.message || "Gemini scan fail ho gaya.");
      toast.error(err?.message || "Fee copy scan fail hua");
    } finally {
      setScanning(false);
    }
  };

  const handleStudentChange = (rowId: string, newStudentId: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const dup = newStudentId ? checkDuplicateWarning(newStudentId, r.amount) : "";
        return {
          ...r,
          selectedStudentId: newStudentId,
          matchStatus: newStudentId ? "matched" : "unmatched",
          duplicateWarning: dup,
          selected: Boolean(newStudentId) && r.amount > 0 && !dup,
        };
      })
    );
  };

  const handleAmountChange = (rowId: string, rawVal: string) => {
    const cleanAmt = Math.max(0, Math.round(Number(rawVal || 0)));
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const dup = r.selectedStudentId ? checkDuplicateWarning(r.selectedStudentId, cleanAmt) : "";
        return {
          ...r,
          amount: cleanAmt,
          duplicateWarning: dup,
        };
      })
    );
  };

  const selectedReadyRows = useMemo(
    () => rows.filter((r) => r.selected && r.selectedStudentId && r.amount > 0 && r.paidStatus !== "saved"),
    [rows]
  );

  const selectedTotalAmount = useMemo(
    () => selectedReadyRows.reduce((sum, r) => sum + Number(r.amount || 0), 0),
    [selectedReadyRows]
  );

  const handleConfirmAndPayAll = async () => {
    if (selectedReadyRows.length === 0) {
      toast.error("Jama karne ke liye kam se kam 1 verified student row select karein.");
      return;
    }

    setSavingAll(true);
    stopVoiceNotification();
    setIsSpeaking(false);

    const paidDateIso = new Date().toISOString();
    const paymentDay = Number(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(8, 10)) || new Date().getDate();
    const dateStamp = getTodayIso().replace(/-/g, "").slice(4);
    let successCount = 0;
    let totalSavedAmt = 0;

    const nextRows = [...rows];

    for (let i = 0; i < nextRows.length; i++) {
      const row = nextRows[i];
      if (!row.selected || !row.selectedStudentId || row.amount <= 0 || row.paidStatus === "saved") {
        continue;
      }

      const student = studentById.get(row.selectedStudentId);
      if (!student) {
        nextRows[i] = { ...row, paidStatus: "failed" };
        continue;
      }

      try {
        const localFees = getLocalFees(schoolId);
        const studentFees = loadedHistory.filter(
          (f) => f && f.studentId === student.id && !f.cancelled && f.feeType !== "admission" && f.receiptCategory !== "admission"
        );
        const curRec =
          localFees.find((f) => f.studentId === student.id && f.month === targetMonth) ||
          studentFees.find((f) => f.month === targetMonth);

        const monthlyAmount = Number(curRec?.monthlyAmount ?? student.monthlyFee ?? 1000);
        const busAmount = Number(curRec?.busFeeAmount ?? (student.usesBus ? student.busFee || 0 : 0));
        const curMonthDue = curRec
          ? Math.max(0, Number(curRec.balanceDue ?? (curRec.paid ? 0 : curRec.amount || monthlyAmount)))
          : Math.max(0, monthlyAmount + busAmount);

        const dueItemsMap = new Map<string, MonthDueItem>();
        const backDueVal = Math.max(0, Number(student.previousSessionDue || 0));
        if (backDueVal > 0) {
          dueItemsMap.set("0000-BACK-DUE", {
            month: "0000-BACK-DUE",
            label: "Old Session Due",
            monthlyAmount: backDueVal,
            totalDue: backDueVal,
            alreadyPaid: 0,
            totalBill: backDueVal,
          });
        }

        studentFees
          .filter((f) => f.month && f.month < targetMonth && !f.paid && Number(f.balanceDue ?? f.amount ?? 0) > 0)
          .forEach((f) => {
            const rem = Math.max(0, Number(f.balanceDue ?? f.amount ?? 0));
            dueItemsMap.set(f.month, {
              month: f.month,
              label: formatMonthLabel(f.month),
              monthlyAmount: Number(f.monthlyAmount || monthlyAmount),
              totalDue: rem,
              alreadyPaid: Number(f.paidAmount || 0),
              totalBill: Number(f.amount || rem),
            });
          });

        dueItemsMap.set(targetMonth, {
          month: targetMonth,
          label: formatMonthLabel(targetMonth),
          monthlyAmount,
          totalDue: curMonthDue,
          alreadyPaid: Number(curRec?.paidAmount || 0),
          totalBill: Number(curRec?.amount || curMonthDue || monthlyAmount),
        });

        const dueItems = Array.from(dueItemsMap.values()).sort((a, b) => a.month.localeCompare(b.month));
        const initialArrears = dueItems
          .filter((d) => d.month !== targetMonth)
          .reduce((s, d) => s + Number(d.totalDue || 0), 0);

        const futureSibDisc = computeSiblingDiscountForDay(student, monthlyAmount, paymentDay);
        const plan = computeSingleStudentAdvancePlan({
          studentId: student.id,
          unpaidMonths: dueItems,
          paymentAmount: row.amount,
          upcomingMonthRate: Math.max(0, monthlyAmount + busAmount - futureSibDisc),
          currentMonth: targetMonth,
          paidAtIso: paidDateIso,
          initialArrears,
          feeHistory: loadedHistory,
        });

        const receiptNo = `REG-${dateStamp}-${Math.floor(1000 + Math.random() * 9000)}`;
        const payModeInfo = {
          payMode: row.paymentMode,
          date: paidDateIso,
          bank: row.paymentMode === "Cash" ? "OFFLINE REGISTER COUNTER" : "DIGITAL / COPY",
          number: receiptNo,
        };
        const advCovered = plan.advanceMonths.filter((a) => a.status === "PAID").map((a) => a.month);

        for (const alloc of plan.fifoResult.allocations) {
          if (alloc.month === "0000-BACK-DUE" || alloc.month === "0001-ADM-DUE" || alloc.month === "0002-DEFERRED-TUITION") continue;
          const existingRecord =
            localFees.find((h) => h.studentId === student.id && h.month === alloc.month) ||
            loadedHistory.find((h) => h.studentId === student.id && h.month === alloc.month);
          const isCur = alloc.month === targetMonth;

          const recordToSave: MonthlyFee = {
            ...(existingRecord || {}),
            schoolId,
            sessionId: student.sessionId || sessionId,
            studentId: student.id,
            studentName: student.name,
            rollNo: student.rollNo || "",
            classId: student.classId,
            month: alloc.month,
            monthlyAmount: isCur ? monthlyAmount : (existingRecord?.monthlyAmount ?? monthlyAmount),
            amount: Number(existingRecord?.amount ?? alloc.originalDue ?? monthlyAmount),
            paid: alloc.status === "PAID",
            paidAmount: alloc.totalPaidAfter,
            lastReceiptPaidAmount: alloc.allocatedThisTime > 0 ? alloc.allocatedThisTime : existingRecord?.lastReceiptPaidAmount,
            balanceDue: alloc.balanceDueAfter,
            paidDate: alloc.allocatedThisTime > 0 ? paidDateIso : existingRecord?.paidDate,
            paidBy: alloc.allocatedThisTime > 0 ? adminId : existingRecord?.paidBy,
            collectedBy: actorName,
            collectedByRole: "accountant",
            collectedByName: actorName,
            receiptNo: alloc.allocatedThisTime > 0 ? (isCur ? receiptNo : `FIFO-${alloc.month}-${receiptNo}`) : existingRecord?.receiptNo,
            payModeInfo: alloc.allocatedThisTime > 0 ? payModeInfo : existingRecord?.payModeInfo,
            lastBakayaAmount: plan.lastBakayaAmount,
            advanceCoveredMonths: advCovered,
            advancePaidAt: advCovered.length > 0 ? paidDateIso : existingRecord?.advancePaidAt,
            nextFeeSlipMonth: plan.nextFeeSlipMonth,
            note: `Offline Copy AI (${receiptNo})${row.note ? ` • ${row.note}` : ""}`,
          } as MonthlyFee;

          await saveFee(recordToSave);
        }

        for (const adv of plan.advanceMonths) {
          const existingFuture =
            localFees.find((h) => h.studentId === student.id && h.month === adv.month) ||
            loadedHistory.find((h) => h.studentId === student.id && h.month === adv.month);
          const futureRec: MonthlyFee = {
            ...(existingFuture || {}),
            schoolId,
            sessionId: student.sessionId || sessionId,
            studentId: student.id,
            studentName: student.name,
            rollNo: student.rollNo || "",
            classId: student.classId,
            month: adv.month,
            monthlyAmount: adv.dueBefore,
            amount: adv.dueBefore,
            paid: adv.status === "PAID",
            paidAmount: Number(existingFuture?.paidAmount || 0) + adv.paidNow,
            lastReceiptPaidAmount: adv.paidNow,
            balanceDue: adv.balanceAfter,
            paidDate: paidDateIso,
            paidBy: adminId,
            collectedBy: actorName,
            collectedByRole: "accountant",
            collectedByName: actorName,
            receiptNo: `ADV-${adv.month}-${receiptNo}`,
            payModeInfo,
            note: `Offline Copy Advance (${receiptNo})`,
          } as MonthlyFee;
          await saveFee(futureRec);
        }

        const backAlloc = plan.fifoResult.allocations.find((a) => a.month === "0000-BACK-DUE");
        if (backAlloc) {
          await updateStudent(schoolId, student.id, {
            previousSessionDue: Math.max(0, Number(backAlloc.balanceDueAfter || 0)),
          }).catch(() => {});
        }

        void autoSettleFeeCallFollowUp(schoolId, student.id, {
          receiptNo,
          amountPaid: row.amount,
          remainingDue: Math.max(0, Number(plan.fifoResult.totalOutstandingDueAfter || 0)),
          actorName,
          studentName: student.name,
          fatherName: student.fatherName,
          classId: student.classId,
          className: classMap[student.classId] || student.className || "",
          rollNo: student.rollNo,
          phone: student.phone || student.whatsappNo || "",
        });

        void logAdminAction(
          "FEE_PAYMENT_RECORDED",
          `Offline Copy AI Batch Fee ₹${row.amount} (${receiptNo}) saved for ${student.name}`,
          { id: adminId, name: actorName },
          { targetId: student.id, targetName: student.name }
        );

        nextRows[i] = { ...row, paidStatus: "saved", selected: false };
        successCount++;
        totalSavedAmt += row.amount;
      } catch (err) {
        console.warn("Batch fee save failed for student:", student.id, err);
        nextRows[i] = { ...row, paidStatus: "failed" };
      }
    }

    setRows(nextRows);
    setSavingAll(false);

    if (successCount > 0) {
      const doneSpeech = `${successCount} bachchon ki kul ${totalSavedAmt} rupaye fee safaltapoorvak jama ho gayi hai.`;
      toast.success(`✅ ${successCount} students ki ₹${totalSavedAmt.toLocaleString("en-IN")} fee jama ho gayi!`);
      speakNotification("Fee Saved", doneSpeech, {
        force: true,
        playTone: false,
        dedupeKey: `fee_copy_done_${Date.now()}`,
      });
      onCompleted?.();
    } else {
      toast.error("Fee save karne me samasya aayi. Kripya student details check karein.");
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[135] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={() => {
        stopVoiceNotification();
        onClose();
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                Offline Fee Copy Scanner (Gemini AI)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {schoolName} · Copy ki photo dalein, naam sunein aur confirm par 1-click me fee jama karein
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              type="month"
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="hidden sm:block px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold tabular-nums"
              title="Target Fee Month"
            />
            <button
              type="button"
              onClick={() => {
                stopVoiceNotification();
                onClose();
              }}
              aria-label="Close Fee Register Scanner"
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Upload Controls */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 flex flex-col justify-between gap-3">
              {previewUrl ? (
                <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-black/5 max-h-56 flex items-center justify-center">
                  <img
                    src={previewUrl}
                    alt="Fee copy preview"
                    className="max-h-56 w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-8 px-4 text-center space-y-1.5">
                  <ImageIcon className="w-8 h-8 mx-auto text-slate-400" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Offline Fee Copy / Register Page ki Photo Dalein
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Saaf roshni me sidhi photo lene se handwriting 99% sahi padhi jati hai
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    void handleImageSelected(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleImageSelected(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={scanning || savingAll}
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Camera Photo</span>
                </button>
                <button
                  type="button"
                  disabled={scanning || savingAll}
                  onClick={() => uploadInputRef.current?.click()}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>Gallery / File</span>
                </button>
              </div>
            </div>

            {/* Voice + Summary Status */}
            <div className="md:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-extrabold">
                    AI Verification &amp; Voice Readout
                  </h3>
                  {modelUsed && (
                    <span className="text-[11px] text-slate-500 font-mono">
                      {modelUsed}
                    </span>
                  )}
                </div>

                {scanning ? (
                  <div className="py-6 flex flex-col items-center justify-center gap-2 text-center">
                    <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
                    <p className="text-xs font-bold">
                      Gemini Vision copy ke naam aur rupaye padh raha hai...
                    </p>
                  </div>
                ) : scanError ? (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Scan Error</p>
                      <p>{scanError}</p>
                    </div>
                  </div>
                ) : rows.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-500">Entries Mili</div>
                      <div className="text-lg font-extrabold tabular-nums">{rows.length}</div>
                    </div>
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5">
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Ready Selected</div>
                      <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {selectedReadyRows.length}
                      </div>
                    </div>
                    <div className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-2.5">
                      <div className="text-[11px] text-indigo-700 dark:text-indigo-300">Kul Jama Rashi</div>
                      <div className="text-lg font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        ₹{selectedTotalAmount.toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 leading-relaxed py-2">
                    Photo dalte hi Gemini AI register ke saare bachchon ka naam, class aur jama rupaye nikalega, Hindi voice me bol kar sunayega, aur aapke Confirm dabate hi sabke khate me apne-aap entry chadha dega.
                  </p>
                )}
              </div>

              {rows.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {isSpeaking ? (
                    <button
                      type="button"
                      onClick={() => {
                        stopVoiceNotification();
                        setIsSpeaking(false);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Bolna Rokein</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => speakRowsList(rows)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Dobara Bol Kar Sunayein</span>
                    </button>
                  )}

                  {previewUrl && (
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => void runGeminiRegisterScan()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Re-Scan Photo
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Extracted Table */}
          {rows.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="py-2.5 px-3 w-10">Pay</th>
                      <th className="py-2.5 px-3">Copy Par Likha Hua</th>
                      <th className="py-2.5 px-3 min-w-[230px]">Matched Student (Verify)</th>
                      <th className="py-2.5 px-3 w-28 text-right">Amount (₹)</th>
                      <th className="py-2.5 px-3 w-28">Mode</th>
                      <th className="py-2.5 px-3 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {rows.map((r) => {
                      const st = r.selectedStudentId ? studentById.get(r.selectedStudentId) : undefined;
                      const isSaved = r.paidStatus === "saved";
                      const needsReview = !st || r.matchStatus === "ambiguous" || Boolean(r.duplicateWarning);
                      const candidateStudents = r.candidateStudentIds
                        .map((id) => studentById.get(id))
                        .filter((x): x is SchoolStudent => Boolean(x));

                      return (
                        <tr
                          key={r.rowId}
                          className={
                            isSaved
                              ? "bg-emerald-50/70 dark:bg-emerald-950/25"
                              : r.duplicateWarning
                              ? "bg-rose-50/60 dark:bg-rose-950/20"
                              : needsReview
                              ? "bg-amber-50/60 dark:bg-amber-950/20"
                              : ""
                          }
                        >
                          <td className="py-2.5 px-3 align-top">
                            {isSaved ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            ) : (
                              <input
                                type="checkbox"
                                checked={r.selected}
                                disabled={!r.selectedStudentId || r.amount <= 0}
                                onChange={(e) =>
                                  setRows((prev) =>
                                    prev.map((x) =>
                                      x.rowId === r.rowId ? { ...x, selected: e.target.checked } : x
                                    )
                                  )
                                }
                                className="w-4 h-4 accent-indigo-600 cursor-pointer mt-1"
                              />
                            )}
                          </td>

                          <td className="py-2.5 px-3 align-top">
                            <div className="font-bold text-slate-900 dark:text-slate-100">
                              {r.extractedName || "—"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {[
                                r.extractedClass && `Class: ${r.extractedClass}`,
                                r.extractedRollNo && `Roll: ${r.extractedRollNo}`,
                                r.extractedDate && `Date: ${r.extractedDate}`,
                              ]
                                .filter(Boolean)
                                .join(" · ") || r.rawLineText || `Line #${r.rowNumber}`}
                            </div>
                            {r.duplicateWarning && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                                <span>{r.duplicateWarning}</span>
                              </div>
                            )}
                            {!r.duplicateWarning && r.matchStatus === "ambiguous" && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>Same name doubt · Sahi bachcha chunein</span>
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-3 align-top space-y-1.5">
                            <select
                              value={r.selectedStudentId}
                              disabled={isSaved}
                              onChange={(e) => handleStudentChange(r.rowId, e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                            >
                              <option value="">-- Student Chunein --</option>
                              {students
                                .filter((s) => s.active !== false && !(s as { isDeleted?: boolean }).isDeleted)
                                .map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name} ({classMap[s.classId] || s.className || "-"}
                                    {s.rollNo ? ` #${s.rollNo}` : ""}
                                    {s.fatherName ? ` · F: ${s.fatherName}` : ""})
                                  </option>
                                ))}
                            </select>
                            {candidateStudents.length > 1 && !isSaved && (
                              <div className="flex flex-wrap gap-1">
                                {candidateStudents.slice(0, 3).map((cand) => (
                                  <button
                                    key={cand.id}
                                    type="button"
                                    onClick={() => handleStudentChange(r.rowId, cand.id)}
                                    className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                                      r.selectedStudentId === cand.id
                                        ? "bg-indigo-600 border-indigo-600 text-white"
                                        : "border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    }`}
                                  >
                                    {cand.name} ({classMap[cand.classId] || cand.className || ""})
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-3 align-top text-right">
                            <input
                              type="number"
                              min={0}
                              disabled={isSaved}
                              value={r.amount}
                              onChange={(e) => handleAmountChange(r.rowId, e.target.value)}
                              className="w-24 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-right font-mono font-bold tabular-nums"
                            />
                          </td>

                          <td className="py-2.5 px-3 align-top">
                            <select
                              value={r.paymentMode}
                              disabled={isSaved}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((x) =>
                                    x.rowId === r.rowId
                                      ? { ...x, paymentMode: e.target.value as ScannedFeeRow["paymentMode"] }
                                      : x
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                            >
                              <option value="Cash">Cash</option>
                              <option value="UPI">UPI</option>
                              <option value="Bank">Bank</option>
                              <option value="Cheque">Cheque</option>
                            </select>
                          </td>

                          <td className="py-2.5 px-3 align-top">
                            {!isSaved && (
                              <button
                                type="button"
                                onClick={() => setRows((prev) => prev.filter((x) => x.rowId !== r.rowId))}
                                aria-label="Remove row"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500">
            Target Month: <strong className="font-mono">{targetMonth}</strong> · Verified entries auto-FIFO adjust होंगी
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopVoiceNotification();
                onClose();
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Band Karein
            </button>
            <button
              type="button"
              disabled={savingAll || scanning || selectedReadyRows.length === 0}
              onClick={() => void handleConfirmAndPayAll()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              {savingAll ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Jama Ho Raha Hai...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>
                    Confirm &amp; Pay ({selectedReadyRows.length}) · ₹{selectedTotalAmount.toLocaleString("en-IN")}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OfflineFeeRegisterScannerModal;
