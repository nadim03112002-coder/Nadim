import crypto from "crypto";
import {
  AuthenticatedCaller,
  isAuthorizedSchoolAdmin,
  isAuthorizedSchoolStaff,
  rtdbAdminFetch,
  rtdbAdminPut,
} from "./_firebaseAdminAuth.js";
import { decryptSchoolCollectionMapServer, encryptSchoolRecordServer } from "./_schoolCrypto.js";

export type SchoolNotificationRuleKey =
  | "admitExamReminder"
  | "resultPublished"
  | "absent3Day"
  | "discountLastDay"
  | "promisedFeeReminder"
  | "homeworkEveningSummary"
  | "principalNightSummary"
  | "birthdayWish"
  | "morningEventAlert"
  | "attendanceInstant"
  | "feeReceiptInstant"
  | "monthlyUnpaidFee";

export interface SchoolNotificationRuleConfig {
  enabled: boolean;
  time?: string;
  notifyParents?: boolean;
  notifyPrincipal?: boolean;
  skipIfCompleted?: boolean;
  includeDayBeforeDiscount?: boolean;
  blockResultIfFeeDue?: boolean;
  lastRunAt?: string;
  lastRunSummary?: string;
}

export const DEFAULT_RULES: Record<SchoolNotificationRuleKey, SchoolNotificationRuleConfig> = {
  admitExamReminder: { enabled: true, time: "18:00", notifyParents: true },
  resultPublished: { enabled: true, notifyParents: true, blockResultIfFeeDue: false },
  absent3Day: { enabled: true, time: "11:00", notifyParents: true, notifyPrincipal: true },
  discountLastDay: { enabled: true, time: "08:30", notifyParents: true, includeDayBeforeDiscount: true },
  promisedFeeReminder: { enabled: true, time: "09:00", notifyParents: true },
  homeworkEveningSummary: { enabled: true, time: "18:00", notifyParents: true, skipIfCompleted: false },
  principalNightSummary: { enabled: true, time: "20:00", notifyPrincipal: true },
  birthdayWish: { enabled: true, time: "07:30", notifyParents: true },
  morningEventAlert: { enabled: true, time: "06:00", notifyPrincipal: true },
  attendanceInstant: { enabled: true, notifyParents: true, notifyPrincipal: true },
  feeReceiptInstant: { enabled: true, notifyParents: true, notifyPrincipal: true },
  monthlyUnpaidFee: { enabled: true, time: "09:30", notifyParents: true },
};

export function resolveRules(raw?: any): Record<SchoolNotificationRuleKey, SchoolNotificationRuleConfig> {
  const out = {} as Record<SchoolNotificationRuleKey, SchoolNotificationRuleConfig>;
  (Object.keys(DEFAULT_RULES) as SchoolNotificationRuleKey[]).forEach((k) => {
    out[k] = { ...DEFAULT_RULES[k], ...(raw?.[k] || {}) };
  });
  return out;
}

export interface ServerPushDispatchInput {
  schoolId: string;
  studentIds?: string[];
  targetUserIds?: string[];
  classId?: string;
  className?: string;
  schoolBroadcast?: boolean;
  title: string;
  body: string;
  type: string;
  url: string;
  voiceSpeak?: boolean;
  urgent?: boolean;
  extraData?: Record<string, any>;
}

export type ServerPushDispatcher = (input: ServerPushDispatchInput) => Promise<number>;

function getIstDateParts(baseMs = Date.now()) {
  const istMs = baseMs + 330 * 60 * 1000;
  const d = new Date(istMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");

  const tomorrow = new Date(istMs + 24 * 60 * 60 * 1000);
  const tomorrowYmd = `${tomorrow.getUTCFullYear()}-${String(tomorrow.getUTCMonth() + 1).padStart(2, "0")}-${String(tomorrow.getUTCDate()).padStart(2, "0")}`;

  return {
    todayYmd: `${y}-${m}-${day}`,
    tomorrowYmd,
    monthCode: `${y}-${m}`,
    dayOfMonth: d.getUTCDate(),
    currentHm: `${hh}:${mm}`,
  };
}

function sha256Equal(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function isValidCronRequest(req: any): boolean {
  const configured = String(process.env.CRON_SECRET || "").trim();
  if (!configured) return false;
  const auth = String(req?.headers?.authorization || req?.headers?.Authorization || "").trim();
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const headerSecret = String(req?.headers?.["x-cron-secret"] || "").trim();
  const candidate = bearer || headerSecret;
  if (!candidate) return false;
  return sha256Equal(candidate, configured);
}

async function saveServerNstaMessage(params: {
  schoolId: string;
  studentId?: string;
  studentName?: string;
  classId?: string;
  className?: string;
  threadType?: "SCHOOL_DESK" | "STAFF_NOTICE";
  adminOnly?: boolean;
  senderName: string;
  text: string;
}) {
  const cleanSid = String(params.schoolId || "").trim();
  if (!cleanSid || !params.text) return;
  const msgId = `auto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload = {
    id: msgId,
    schoolId: cleanSid,
    threadType: params.threadType || "SCHOOL_DESK",
    ...(params.studentId ? { studentId: params.studentId } : {}),
    ...(params.studentName ? { studentName: params.studentName } : {}),
    ...(params.classId ? { classId: params.classId } : {}),
    ...(params.className ? { className: params.className } : {}),
    ...(params.adminOnly ? { adminOnly: true } : {}),
    senderId: "admin",
    senderName: params.senderName,
    senderRole: "ADMIN",
    text: params.text,
    createdAt: new Date().toISOString(),
    status: "delivered",
  };
  const encryptedPayload = await encryptSchoolRecordServer(cleanSid, payload);
  await rtdbAdminPut(`schools/${cleanSid}/nsta_messages/${msgId}`, encryptedPayload).catch(() => false);
}

function formatSittingLabel(paper: any): { headline: string; speakText: string; detail: string } {
  const sitting = String(paper?.sitting || "1st").toLowerCase();
  const room = String(paper?.room || "Exam Hall").trim();
  const r1 = paper?.reportingTime ? ` • Reporting: ${paper.reportingTime}` : "";
  if (sitting === "both") {
    const sub2 = String(paper?.secondSubject || "Paper 2").trim();
    const t2 = String(paper?.secondTime || "01:30 PM - 04:30 PM").trim();
    const r2 = paper?.secondReportingTime ? ` • Reporting: ${paper.secondReportingTime}` : "";
    return {
      headline: "Kal Both Sittings (1st + 2nd) Exam",
      speakText: `Kal dono sitting me pariksha hai. 1st Sitting: ${paper.subject} (${paper.time}). 2nd Sitting: ${sub2} (${t2}). Room: ${room}.`,
      detail:
        `📝 **Sitting**: Both Sittings (1st & 2nd)\n` +
        `1️⃣ **1st Sitting**: ${paper.subject} (${paper.time}${r1})\n` +
        `2️⃣ **2nd Sitting**: ${sub2} (${t2}${r2})\n` +
        `🏫 **Room**: ${room}`,
    };
  }
  if (sitting === "2nd") {
    return {
      headline: `Kal 2nd Sitting Exam: ${paper.subject}`,
      speakText: `Kal 2nd Sitting me ${paper.subject} ki pariksha hai. Samay: ${paper.time}. Room: ${room}.`,
      detail:
        `📝 **Sitting**: 2nd Sitting\n` +
        `📖 **Subject**: ${paper.subject}\n` +
        `⏰ **Timing**: ${paper.time}${r1}\n` +
        `🏫 **Room**: ${room}`,
    };
  }
  return {
    headline: `Kal 1st Sitting Exam: ${paper.subject}`,
    speakText: `Kal 1st Sitting me ${paper.subject} ki pariksha hai. Samay: ${paper.time}. Room: ${room}.`,
    detail:
      `📝 **Sitting**: 1st Sitting\n` +
      `📖 **Subject**: ${paper.subject}\n` +
      `⏰ **Timing**: ${paper.time}${r1}\n` +
      `🏫 **Room**: ${room}`,
  };
}

export interface AutomationExecutionResult {
  rule: SchoolNotificationRuleKey;
  schoolId: string;
  executed: boolean;
  skippedReason?: string;
  sentCount: number;
  summary: string;
}

export async function executeRuleForSchool(params: {
  schoolId: string;
  ruleKey: SchoolNotificationRuleKey;
  dispatchPush: ServerPushDispatcher;
  force?: boolean;
}): Promise<AutomationExecutionResult> {
  const { schoolId, ruleKey, dispatchPush, force = false } = params;
  const cleanSchoolId = String(schoolId || "").trim();
  if (!cleanSchoolId) {
    return { rule: ruleKey, schoolId: "", executed: false, skippedReason: "Missing schoolId", sentCount: 0, summary: "Skipped" };
  }

  const [schoolDoc, rulesDoc] = await Promise.all([
    rtdbAdminFetch<any>(`schools_profiles/${cleanSchoolId}`),
    rtdbAdminFetch<any>(`school_automation_rules/${cleanSchoolId}/rules`),
  ]);

  const rules = resolveRules(rulesDoc || schoolDoc?.notificationRules);
  const cfg = rules[ruleKey];
  if (!force && !cfg?.enabled) {
    return { rule: ruleKey, schoolId: cleanSchoolId, executed: false, skippedReason: "Disabled", sentCount: 0, summary: "Rule OFF" };
  }

  const ist = getIstDateParts();
  if (!force && cfg?.time && ist.currentHm < cfg.time) {
    return {
      rule: ruleKey,
      schoolId: cleanSchoolId,
      executed: false,
      skippedReason: `Scheduled for ${cfg.time} IST`,
      sentCount: 0,
      summary: `Waiting for ${cfg.time}`,
    };
  }

  const runMarkerPath = `school_automation_runs/${cleanSchoolId}/${ist.todayYmd}/${ruleKey}`;
  if (!force) {
    const alreadyRan = await rtdbAdminFetch<any>(runMarkerPath);
    if (alreadyRan?.doneAt) {
      return {
        rule: ruleKey,
        schoolId: cleanSchoolId,
        executed: false,
        skippedReason: "Already executed today",
        sentCount: 0,
        summary: alreadyRan.summary || "Already sent today",
      };
    }
  }

  const schoolName = String(schoolDoc?.name || "School").trim();
  const studentsObj = await decryptSchoolCollectionMapServer(
    cleanSchoolId,
    (await rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/students`)) || {}
  );
  const students = Object.values(studentsObj).filter((s: any) => s && s.id && s.active !== false && !s.deletedAt);

  let sentCount = 0;
  let summary = "No matching records";

  if (ruleKey === "admitExamReminder") {
    const schedulesObj =
      (await rtdbAdminFetch<Record<string, any>>(`school_admit_schedules/${cleanSchoolId}`)) ||
      (await decryptSchoolCollectionMapServer(
        cleanSchoolId,
        (await rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/admitSchedules`)) || {}
      )) ||
      {};
    const schedules = Object.values(schedulesObj).filter((s: any) => s && Array.isArray(s.timetable));
    for (const sched of schedules) {
      const tomorrowPapers = sched.timetable.filter((row: any) => String(row?.date || "").trim() === ist.tomorrowYmd);
      if (tomorrowPapers.length === 0) continue;
      const clsStudents = students.filter((st: any) => st.classId === sched.classId);
      if (clsStudents.length === 0) continue;
      const studentIds = clsStudents.map((st: any) => String(st.id));

      for (const paper of tomorrowPapers) {
        const sit = formatSittingLabel(paper);
        const title = `📝 ${schoolName} • ${sit.headline}`;
        const body = `${sched.examName || "Pariksha"} (${sched.className || ""}): ${sit.speakText}`;
        await dispatchPush({
          schoolId: cleanSchoolId,
          studentIds,
          classId: sched.classId,
          className: sched.className,
          title,
          body,
          type: "SCHOOL_NOTICE",
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(cleanSchoolId)}&schoolTab=exams`,
          voiceSpeak: true,
          urgent: true,
        });
        for (const st of clsStudents) {
          await saveServerNstaMessage({
            schoolId: cleanSchoolId,
            studentId: String(st.id),
            studentName: st.name,
            classId: sched.classId,
            className: sched.className,
            senderName: `${schoolName} Exam Cell`,
            text:
              `📣 **[${schoolName}] — कल की परीक्षा रिमाइंडर (${ist.tomorrowYmd})**\n\n` +
              `🎓 **छात्र**: ${st.name} (${sched.className})\n` +
              `📋 **परीक्षा**: ${sched.examName || "Examination"}\n` +
              `${sit.detail}\n\n` +
              `कृपया समय से 30 मिनट पहले Admit Card के साथ परीक्षा केंद्र पहुँचें।`,
          });
          sentCount++;
        }
      }
    }
    summary = sentCount > 0 ? `${sentCount} exam sitting reminder(s) sent` : "No exam scheduled tomorrow";
  } else if (ruleKey === "absent3Day") {
    const attObj = await decryptSchoolCollectionMapServer(
      cleanSchoolId,
      (await rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/attendance`)) || {}
    );
    const allAtt = Object.values(attObj).filter((r: any) => r && r.date && r.classId && r.students);
    const byClass = new Map<string, any[]>();
    for (const r of allAtt) {
      if (String(r.date) > ist.todayYmd) continue;
      const arr = byClass.get(r.classId) || [];
      arr.push(r);
      byClass.set(r.classId, arr);
    }

    const consecutive3Students: Array<{ student: any; dates: string[] }> = [];
    for (const [clsId, recs] of byClass.entries()) {
      recs.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      if (recs.length < 3) continue;
      const last3 = recs.slice(0, 3);
      const clsStudents = students.filter((st: any) => st.classId === clsId);
      for (const st of clsStudents) {
        const all3Absent = last3.every((r) => r.students?.[st.id] && r.students[st.id].present === false);
        if (all3Absent) {
          consecutive3Students.push({ student: st, dates: last3.map((r) => r.date) });
        }
      }
    }

    if (consecutive3Students.length > 0) {
      if (cfg.notifyParents !== false) {
        for (const item of consecutive3Students) {
          const st = item.student;
          await dispatchPush({
            schoolId: cleanSchoolId,
            studentIds: [String(st.id)],
            title: `⚠️ ${schoolName} • लगातार 3 दिन अनुपस्थिति सूचना`,
            body: `प्रिय अभिभावक, ${st.name} (${st.className || ""}) लगातार 3 कार्यदिवस से विद्यालय नहीं आ रहे हैं। कृपया कारण बताएं।`,
            type: "ATTENDANCE_ALERT",
            url: `/?schoolPortal=1&schoolId=${encodeURIComponent(cleanSchoolId)}&studentId=${encodeURIComponent(st.id)}&schoolTab=notices`,
            voiceSpeak: true,
            urgent: true,
          });
          await saveServerNstaMessage({
            schoolId: cleanSchoolId,
            studentId: String(st.id),
            studentName: st.name,
            classId: st.classId,
            className: st.className,
            senderName: `${schoolName} Principal Desk`,
            text:
              `⚠️ **लगातार 3 दिन अनुपस्थिति चेतावनी**\n\n` +
              `प्रिय अभिभावक, **${st.name}** (Roll #${st.rollNo || "-"}, ${st.className || ""}) लगातार 3 दिन (${item.dates.slice().reverse().join(", ")}) से विद्यालय में अनुपस्थित हैं।\n` +
              `कृपया तुरंत क्लास टीचर या ऑफिस से संपर्क करें।`,
          });
          sentCount++;
        }
      }

      if (cfg.notifyPrincipal !== false) {
        const adminTargets = Array.from(
          new Set([String(schoolDoc?.adminUid || "").trim(), "SCHOOL_ADMIN", "STAFF_ADMIN"].filter(Boolean))
        );
        const listLines = consecutive3Students
          .slice(0, 12)
          .map((x, idx) => `${idx + 1}. ${x.student.name} (${x.student.className || ""}, Roll ${x.student.rollNo || "-"})`)
          .join("\n");
        await dispatchPush({
          schoolId: cleanSchoolId,
          targetUserIds: adminTargets,
          title: `🚨 ${consecutive3Students.length} छात्र लगातार 3 दिन से अनुपस्थित`,
          body: consecutive3Students.slice(0, 3).map((x) => `${x.student.name} (${x.student.className || ""})`).join(", "),
          type: "ATTENDANCE_ALERT",
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(cleanSchoolId)}`,
          urgent: true,
        });
        await saveServerNstaMessage({
          schoolId: cleanSchoolId,
          threadType: "STAFF_NOTICE",
          senderName: `${schoolName} Auto Attendance Guard`,
          text:
            `🚨 **3-Day Consecutive Absent Report (${ist.todayYmd})**\n\n` +
            `कुल **${consecutive3Students.length}** छात्र लगातार 3 दिन से अनुपस्थित हैं:\n${listLines}`,
        });
      }
    }
    summary =
      consecutive3Students.length > 0
        ? `${consecutive3Students.length} consecutive 3-day absent student(s) alerted`
        : "No 3-day consecutive absentees";
  } else if (ruleKey === "discountLastDay") {
    const slabs: any[] = Array.isArray(schoolDoc?.feeDiscountSlabs) ? schoolDoc.feeDiscountSlabs : [];
    const matchingSlab =
      slabs.find((s) => Number(s?.uptoDay) === ist.dayOfMonth) ||
      (cfg.includeDayBeforeDiscount ? slabs.find((s) => Number(s?.uptoDay) - 1 === ist.dayOfMonth) : undefined);

    if (matchingSlab) {
      const isLastDay = Number(matchingSlab.uptoDay) === ist.dayOfMonth;
      const discountTxt =
        matchingSlab.discountType === "percent"
          ? `${matchingSlab.discountValue}% छूट`
          : `₹${matchingSlab.discountValue} छूट`;
      const [duesObjRaw, feesObjRawEnc] = await Promise.all([
        rtdbAdminFetch<Record<string, any>>("school_webpush_dues"),
        rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/fees`),
      ]);
      const feesObjRaw = await decryptSchoolCollectionMapServer(cleanSchoolId, feesObjRawEnc || {});
      const duesObj = duesObjRaw || {};
      const feesList = Object.values(feesObjRaw || {});
      const paidThisMonthSet = new Set<string>();
      const unpaidBalanceByStudent = new Map<string, number>();
      for (const f of feesList) {
        if (!f || f.cancelled || !f.studentId) continue;
        const sid = String(f.studentId);
        const rem = Number(
          f.balanceDue !== undefined
            ? f.balanceDue
            : f.paid
              ? 0
              : Math.max(0, Number(f.amount || 0) - Number(f.paidAmount || 0))
        );
        const coversThisMonth =
          f.month === ist.monthCode ||
          (Array.isArray(f.arrearsMonths) && f.arrearsMonths.includes(ist.monthCode));
        if (f.paid && rem <= 0 && coversThisMonth) {
          paidThisMonthSet.add(sid);
        } else if (!f.paid && rem > 0) {
          unpaidBalanceByStudent.set(sid, (unpaidBalanceByStudent.get(sid) || 0) + rem);
        }
      }

      const unpaidStudents: any[] = [];
      for (const st of students) {
        const sid = String(st.id);
        const snap = duesObj[`${cleanSchoolId}__${sid}`];
        if (snap !== undefined && Number(snap.pendingDues || 0) <= 0) continue;
        const hasPendingPartial = (unpaidBalanceByStudent.get(sid) || 0) > 0;
        if (paidThisMonthSet.has(sid) && !hasPendingPartial) continue;
        const dueAmt =
          snap !== undefined
            ? Number(snap.pendingDues || 0)
            : hasPendingPartial
              ? Number(unpaidBalanceByStudent.get(sid) || 0)
              : Number(st.previousDue || st.monthlyFee || 0);
        if (dueAmt > 0) unpaidStudents.push({ st, dueAmt });
      }
      if (unpaidStudents.length > 0) {
        const studentIds = unpaidStudents.map((u) => String(u.st.id));
        const dayPhrase = isLastDay ? `आज ${matchingSlab.uptoDay} तारीख फीस छूट का आखिरी दिन है` : `कल ${matchingSlab.uptoDay} तारीख फीस छूट का आखिरी दिन है`;
        await dispatchPush({
          schoolId: cleanSchoolId,
          studentIds,
          title: `🏷️ ${schoolName} • फीस छूट रिमाइंडर (${discountTxt})`,
          body: `${dayPhrase}! समय पर फीस जमा करके ${discountTxt} का लाभ प्राप्त करें।`,
          type: "MONTHLY_FEE",
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(cleanSchoolId)}&schoolTab=fees`,
          voiceSpeak: true,
          urgent: true,
          extraData: { dueDate: `${matchingSlab.uptoDay} तारीख तक`, slipType: "A6_DEMAND_SLIP" },
        });
        for (const u of unpaidStudents.slice(0, 120)) {
          await saveServerNstaMessage({
            schoolId: cleanSchoolId,
            studentId: String(u.st.id),
            studentName: u.st.name,
            classId: u.st.classId,
            className: u.st.className,
            senderName: `${schoolName} Accounts`,
            text:
              `🏷️ **फीस छूट अंतिम सूचना (${discountTxt})**\n\n` +
              `प्रिय अभिभावक, **${dayPhrase}**। **${u.st.name}** की बकाया फीस **₹${u.dueAmt.toLocaleString("en-IN")}** समय पर जमा करके ${discountTxt} का लाभ लें।`,
          });
        }
        sentCount = unpaidStudents.length;
      }
      summary = `${sentCount} unpaid parent(s) notified (${discountTxt})`;
    } else {
      summary = "Today does not match any fee discount slab due date";
    }
  } else if (ruleKey === "promisedFeeReminder") {
    const [followUpsObjEnc, duesObjRaw, feesObjEnc] = await Promise.all([
      rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/fee_call_followups`),
      rtdbAdminFetch<Record<string, any>>("school_webpush_dues"),
      rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/fees`),
    ]);
    const [followUpsObj, feesObjRaw] = await Promise.all([
      decryptSchoolCollectionMapServer(cleanSchoolId, followUpsObjEnc || {}),
      decryptSchoolCollectionMapServer(cleanSchoolId, feesObjEnc || {}),
    ]);
    const duesObj = duesObjRaw || {};
    const paidTodaySet = new Set<string>();
    for (const f of Object.values(feesObjRaw || {})) {
      if (!f || f.cancelled || !f.studentId) continue;
      if (String(f.paidDate || "").slice(0, 10) === ist.todayYmd && Number(f.paidAmount || 0) > 0) {
        paidTodaySet.add(String(f.studentId));
      }
    }
    const promised = Object.values(followUpsObj).filter(
      (f: any) => f && f.studentId && String(f.promiseDate || "").trim() === ist.todayYmd && !f.settled && !paidTodaySet.has(String(f.studentId))
    );
    for (const item of promised) {
      const snap = duesObj[`${cleanSchoolId}__${item.studentId}`];
      const remaining = snap !== undefined ? Number(snap.pendingDues || 0) : Number(item.promisedAmount || 1);
      if (remaining <= 0) continue;
      await dispatchPush({
        schoolId: cleanSchoolId,
        studentIds: [String(item.studentId)],
        title: `🗓️ ${schoolName} • फीस वादा तिथि रिमाइंडर`,
        body: `प्रिय अभिभावक, आज (${ist.todayYmd}) ${item.studentName || "छात्र"} की बकाया फीस ₹${remaining.toLocaleString("en-IN")} जमा करने की वादा तिथि है।`,
        type: "MONTHLY_FEE",
        url: `/?schoolPortal=1&schoolId=${encodeURIComponent(cleanSchoolId)}&studentId=${encodeURIComponent(item.studentId)}&schoolTab=fees`,
        voiceSpeak: true,
        urgent: true,
      });
      await saveServerNstaMessage({
        schoolId: cleanSchoolId,
        studentId: String(item.studentId),
        studentName: item.studentName,
        classId: item.classId,
        className: item.className,
        senderName: `${schoolName} Fee Desk`,
        text:
          `🗓️ **फीस जमा वादा रिमाइंडर (${ist.todayYmd})**\n\n` +
          `प्रिय अभिभावक, आपने आज **${item.studentName || "छात्र"}** की फीस जमा करने की तिथि तय की थी। कृपया आज शुल्क जमा कर रसीद प्राप्त करें।`,
      });
      sentCount++;
    }
    summary = sentCount > 0 ? `${sentCount} promised-date parent(s) reminded` : "No unpaid promises due today";
  } else if (ruleKey === "homeworkEveningSummary") {
    const hwObj = await decryptSchoolCollectionMapServer(
      cleanSchoolId,
      (await rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/homework`)) || {}
    );
    const todaysHw = Object.values(hwObj).filter((h: any) => h && String(h.date || "").slice(0, 10) === ist.todayYmd);
    if (todaysHw.length > 0) {
      const byClass = new Map<string, any[]>();
      for (const h of todaysHw) {
        const key = String(h.classId || h.className || "all");
        const arr = byClass.get(key) || [];
        arr.push(h);
        byClass.set(key, arr);
      }
      for (const [clsId, items] of byClass.entries()) {
        const targetStudents = clsId === "all" ? students : students.filter((st: any) => st.classId === clsId || st.className === clsId);
        if (targetStudents.length === 0) continue;
        const subjectsSummary = items.map((h: any) => `${h.subjectName || "Subject"}: ${h.title || "Homework"}`).join(" • ");
        const studentIds = targetStudents.map((st: any) => String(st.id));
        await dispatchPush({
          schoolId: cleanSchoolId,
          studentIds,
          classId: clsId,
          title: `📚 ${schoolName} • आज का होमवर्क सारांश (${items.length})`,
          body: subjectsSummary.slice(0, 180),
          type: "HOMEWORK",
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(cleanSchoolId)}&schoolTab=homework`,
          voiceSpeak: true,
        });
        for (const st of targetStudents) {
          await saveServerNstaMessage({
            schoolId: cleanSchoolId,
            studentId: String(st.id),
            studentName: st.name,
            classId: st.classId,
            className: st.className,
            senderName: `${schoolName} Homework Desk`,
            text:
              `📚 **शाम का होमवर्क सारांश (${ist.todayYmd})**\n\n` +
              items.map((h: any, idx: number) => `${idx + 1}. **${h.subjectName || "Subject"}** — ${h.title || h.description || "Check Homework Tab"}`).join("\n"),
          });
          sentCount++;
        }
      }
    }
    summary = sentCount > 0 ? `Evening homework summary sent to ${sentCount} student(s)` : "No homework posted today";
  } else if (ruleKey === "principalNightSummary") {
    const [attObjEnc, feesObjEnc, upiObjEnc] = await Promise.all([
      rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/attendance`),
      rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/fees`),
      rtdbAdminFetch<Record<string, any>>(`schools/${cleanSchoolId}/upi_proofs`),
    ]);
    const [attObj, feesObj, upiObj] = await Promise.all([
      decryptSchoolCollectionMapServer(cleanSchoolId, attObjEnc || {}),
      decryptSchoolCollectionMapServer(cleanSchoolId, feesObjEnc || {}),
      decryptSchoolCollectionMapServer(cleanSchoolId, upiObjEnc || {}),
    ]);

    let presentToday = 0;
    let totalMarkedToday = 0;
    Object.values(attObj || {}).forEach((rec: any) => {
      if (rec && String(rec.date || "") === ist.todayYmd && rec.students) {
        Object.values(rec.students).forEach((entry: any) => {
          totalMarkedToday++;
          if (entry?.present) presentToday++;
        });
      }
    });
    const attPct = totalMarkedToday > 0 ? Math.round((presentToday / totalMarkedToday) * 100) : 0;

    let todayCollection = 0;
    Object.values(feesObj || {}).forEach((f: any) => {
      if (!f || f.cancelled) return;
      const pDate = String(f.paidDate || f.updatedAt || "").slice(0, 10);
      if (pDate === ist.todayYmd && Number(f.paidAmount || 0) > 0) {
        todayCollection += Number(f.paidAmount || 0);
      }
    });

    let pendingUpi = 0;
    Object.values(upiObj || {}).forEach((u: any) => {
      if (u && String(u.status || "").toUpperCase() === "PENDING") pendingUpi++;
    });

    const adminTargets = Array.from(
      new Set([String(schoolDoc?.adminUid || "").trim(), "SCHOOL_ADMIN", "STAFF_ADMIN"].filter(Boolean))
    );
    const bodyText = `Attendance: ${attPct}% (${presentToday}/${totalMarkedToday || students.length}) • Fee Collection: ₹${todayCollection.toLocaleString("en-IN")} • Pending UPI: ${pendingUpi}`;
    await dispatchPush({
      schoolId: cleanSchoolId,
      targetUserIds: adminTargets,
      title: `🌙 ${schoolName} • आज की रात्रि रिपोर्ट (${ist.todayYmd})`,
      body: bodyText,
      type: "SCHOOL_NOTICE",
      url: `/?schoolPortal=1&schoolId=${encodeURIComponent(cleanSchoolId)}`,
      urgent: false,
    });
    await saveServerNstaMessage({
      schoolId: cleanSchoolId,
      threadType: "SCHOOL_DESK",
      studentId: "__ADMIN_ONLY__",
      adminOnly: true,
      senderName: `${schoolName} Principal Night Summary`,
      text:
        `🌙 **प्रधानाचार्य रात्रि रिपोर्ट (${ist.todayYmd})**\n\n` +
        `✅ **कुल उपस्थिति**: ${attPct}% (${presentToday} / ${totalMarkedToday || students.length} छात्र)\n` +
        `💰 **आज की फीस वसूली**: ₹${todayCollection.toLocaleString("en-IN")}\n` +
        `🧾 **पेंडिंग UPI अप्रूवल**: ${pendingUpi}`,
    });
    sentCount = 1;
    summary = bodyText;
  }

  const nowIso = new Date().toISOString();
  await Promise.allSettled([
    rtdbAdminPut(runMarkerPath, { doneAt: nowIso, sentCount, summary }),
    rtdbAdminPut(`school_automation_rules/${cleanSchoolId}/rules/${ruleKey}`, {
      ...cfg,
      lastRunAt: nowIso,
      lastRunSummary: summary,
    }),
  ]);

  return { rule: ruleKey, schoolId: cleanSchoolId, executed: true, sentCount, summary };
}

export async function runAllSchoolsCron(dispatchPush: ServerPushDispatcher): Promise<{
  ok: boolean;
  istDate: string;
  istTime: string;
  schoolsScanned: number;
  executedCount: number;
  results: AutomationExecutionResult[];
}> {
  const ist = getIstDateParts();
  const [rulesRoot, profilesRoot] = await Promise.all([
    rtdbAdminFetch<Record<string, any>>("school_automation_rules"),
    rtdbAdminFetch<Record<string, any>>("schools_profiles"),
  ]);
  const schoolIds = Array.from(
    new Set([...Object.keys(rulesRoot || {}), ...Object.keys(profilesRoot || {})].filter(Boolean))
  );

  const scheduledRules: SchoolNotificationRuleKey[] = [
    "admitExamReminder",
    "absent3Day",
    "discountLastDay",
    "promisedFeeReminder",
    "homeworkEveningSummary",
    "principalNightSummary",
  ];

  const results: AutomationExecutionResult[] = [];
  for (const sid of schoolIds) {
    for (const rk of scheduledRules) {
      const r = await executeRuleForSchool({
        schoolId: sid,
        ruleKey: rk,
        dispatchPush,
        force: false,
      }).catch((err: any) => ({
        rule: rk,
        schoolId: sid,
        executed: false,
        skippedReason: err?.message || "Error",
        sentCount: 0,
        summary: "Failed",
      }));
      if (r.executed) results.push(r);
    }
  }

  return {
    ok: true,
    istDate: ist.todayYmd,
    istTime: ist.currentHm,
    schoolsScanned: schoolIds.length,
    executedCount: results.length,
    results,
  };
}

export async function authorizeRuleStaffOrAdmin(
  caller: AuthenticatedCaller | null,
  schoolId: string,
  requireAdmin: boolean
): Promise<{ status: number; error?: string }> {
  if (!caller || caller.isAnonymous) {
    return { status: 401, error: "Authenticated staff session required" };
  }
  const cleanSid = String(schoolId || "").trim();
  if (!cleanSid) return { status: 400, error: "schoolId is required" };
  const ok = requireAdmin
    ? await isAuthorizedSchoolAdmin(caller, cleanSid)
    : await isAuthorizedSchoolStaff(caller, cleanSid);
  if (!ok) {
    return { status: 403, error: "Not authorized for this school's notification settings" };
  }
  return { status: 200 };
}
