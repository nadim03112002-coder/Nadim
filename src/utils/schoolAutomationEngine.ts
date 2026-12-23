import {
  getAllSchoolAdmitSchedules,
  getAllSchoolAttendance,
  getAllSchoolFeeReceiptsRaw,
  getClasses,
  getHomework,
  getLocalFeeCallFollowUps,
  getLocalUpiProofs,
  getSchool,
  getSchoolNotificationRules,
  getStudents,
  markExamCyclePublished,
  saveNstaMessage,
  saveSchoolNotificationRules,
  shouldUseDemoForSchool,
} from "../school-firebase";
import {
  resolveSchoolNotificationRules,
  type AdmitCardPaperItem,
  type SchoolNotificationRuleKey,
  type SchoolNotificationRulesMap,
} from "../school-types";
import { authFetch } from "./authFetch";
import { sendSchoolPushNotification } from "./schoolPushClient";

export function getIstDateParts(baseMs = Date.now()) {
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

export function formatSittingExamNotice(paper: AdmitCardPaperItem): {
  headline: string;
  speakText: string;
  detailText: string;
} {
  const sitting = paper.sitting || "1st";
  const room = String(paper.room || "Exam Hall").trim();
  const r1 = paper.reportingTime ? ` (Reporting ${paper.reportingTime})` : "";

  if (sitting === "both") {
    const sub2 = String(paper.secondSubject || "Paper 2").trim();
    const t2 = String(paper.secondTime || "01:30 PM - 04:30 PM").trim();
    const r2 = paper.secondReportingTime ? ` (Reporting ${paper.secondReportingTime})` : "";
    return {
      headline: "कल Both Sittings (1st + 2nd) परीक्षा",
      speakText: `Kal dono sitting me pariksha hai. 1st Sitting: ${paper.subject} (${paper.time}). 2nd Sitting: ${sub2} (${t2}). Room: ${room}.`,
      detailText:
        `📝 **Sitting**: Both Sittings (1st + 2nd)\n` +
        `1️⃣ **1st Sitting**: ${paper.subject} — ${paper.time}${r1}\n` +
        `2️⃣ **2nd Sitting**: ${sub2} — ${t2}${r2}\n` +
        `🏫 **Room**: ${room}`,
    };
  }

  if (sitting === "2nd") {
    return {
      headline: `कल 2nd Sitting परीक्षा: ${paper.subject}`,
      speakText: `Kal 2nd Sitting me ${paper.subject} ki pariksha hai. Samay: ${paper.time}. Room: ${room}.`,
      detailText:
        `📝 **Sitting**: 2nd Sitting\n` +
        `📖 **Subject**: ${paper.subject}\n` +
        `⏰ **Timing**: ${paper.time}${r1}\n` +
        `🏫 **Room**: ${room}`,
    };
  }

  return {
    headline: `कल 1st Sitting परीक्षा: ${paper.subject}`,
    speakText: `Kal 1st Sitting me ${paper.subject} ki pariksha hai. Samay: ${paper.time}. Room: ${room}.`,
    detailText:
      `📝 **Sitting**: 1st Sitting\n` +
      `📖 **Subject**: ${paper.subject}\n` +
      `⏰ **Timing**: ${paper.time}${r1}\n` +
      `🏫 **Room**: ${room}`,
  };
}

const LOCAL_RULE_RUN_KEY = (schoolId: string, ymd: string, ruleKey: string) =>
  `nst_auto_rule_done_${schoolId}_${ymd}_${ruleKey}`;

function hasLocalRuleRunToday(schoolId: string, ymd: string, ruleKey: string): boolean {
  try {
    return typeof window !== "undefined" && Boolean(localStorage.getItem(LOCAL_RULE_RUN_KEY(schoolId, ymd, ruleKey)));
  } catch {
    return false;
  }
}

function markLocalRuleRunToday(schoolId: string, ymd: string, ruleKey: string, summary: string) {
  try {
    if (typeof window !== "undefined") {
      localStorage.setItem(LOCAL_RULE_RUN_KEY(schoolId, ymd, ruleKey), JSON.stringify({ at: new Date().toISOString(), summary }));
    }
  } catch {}
}

export interface ClientAutomationRunOutcome {
  ok: boolean;
  ruleKey: SchoolNotificationRuleKey;
  executed: boolean;
  sentCount: number;
  summary: string;
}

export async function runSchoolAutomationRuleClient(params: {
  schoolId: string;
  ruleKey: SchoolNotificationRuleKey;
  force?: boolean;
  rulesOverride?: SchoolNotificationRulesMap;
}): Promise<ClientAutomationRunOutcome> {
  const { schoolId, ruleKey, force = false, rulesOverride } = params;
  if (!schoolId || shouldUseDemoForSchool(schoolId)) {
    return { ok: false, ruleKey, executed: false, sentCount: 0, summary: "Demo mode or invalid school" };
  }

  const ist = getIstDateParts();
  const [school, loadedRules] = await Promise.all([
    getSchool(schoolId).catch(() => null),
    rulesOverride ? Promise.resolve(rulesOverride) : getSchoolNotificationRules(schoolId),
  ]);
  const rules = resolveSchoolNotificationRules(loadedRules);
  const cfg = rules[ruleKey];
  if (!force && !cfg?.enabled) {
    return { ok: true, ruleKey, executed: false, sentCount: 0, summary: "Rule is OFF" };
  }
  if (!force && cfg?.time && ist.currentHm < cfg.time) {
    return { ok: true, ruleKey, executed: false, sentCount: 0, summary: `Scheduled for ${cfg.time} IST` };
  }
  if (!force && hasLocalRuleRunToday(schoolId, ist.todayYmd, ruleKey)) {
    return { ok: true, ruleKey, executed: false, sentCount: 0, summary: "Already ran today" };
  }

  const schoolName = String(school?.name || "School").trim();
  const students = (await getStudents(schoolId).catch(() => [])).filter((s) => s && s.active !== false);

  let sentCount = 0;
  let summary = "No matching records";

  if (ruleKey === "admitExamReminder") {
    const schedules = await getAllSchoolAdmitSchedules(schoolId);
    for (const sched of schedules) {
      const tomorrowPapers = (sched.timetable || []).filter((p) => String(p?.date || "").trim() === ist.tomorrowYmd);
      if (tomorrowPapers.length === 0) continue;
      const clsStudents = students.filter((st) => st.classId === sched.classId);
      if (clsStudents.length === 0) continue;
      const studentIds = clsStudents.map((st) => st.id);

      for (const paper of tomorrowPapers) {
        const sit = formatSittingExamNotice(paper);
        await sendSchoolPushNotification({
          schoolId,
          studentIds,
          classId: sched.classId,
          className: sched.className,
          senderId: "STAFF_ADMIN",
          title: `📝 ${schoolName} • ${sit.headline}`,
          body: `${sched.examName} (${sched.className}): ${sit.speakText}`,
          type: "SCHOOL_NOTICE",
          voiceSpeak: true,
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&schoolTab=exams`,
          urgent: true,
        }).catch(() => {});

        for (const st of clsStudents) {
          await saveNstaMessage({
            id: `admit_rem_${Date.now()}_${st.id}_${Math.random().toString(36).slice(2, 5)}`,
            schoolId,
            threadType: "SCHOOL_DESK",
            studentId: st.id,
            studentName: st.name,
            classId: sched.classId,
            className: sched.className,
            senderId: "admin",
            senderName: `${schoolName} Exam Cell`,
            senderRole: "ADMIN",
            text:
              `📣 **[${schoolName}] — कल की परीक्षा रिमाइंडर (${ist.tomorrowYmd})**\n\n` +
              `🎓 **छात्र**: ${st.name} (${sched.className})\n` +
              `📋 **परीक्षा**: ${sched.examName}\n` +
              `${sit.detailText}\n\n` +
              `कृपया समय से 30 मिनट पहले Admit Card लेकर परीक्षा केंद्र पहुँचें।`,
            createdAt: new Date().toISOString(),
            status: "delivered",
          }).catch(() => {});
          sentCount++;
        }
      }
    }
    summary = sentCount > 0 ? `${sentCount} exam sitting reminder(s) sent` : "No exam scheduled tomorrow";
  } else if (ruleKey === "absent3Day") {
    const allAtt = await getAllSchoolAttendance(schoolId).catch(() => []);
    const byClass = new Map<string, typeof allAtt>();
    allAtt.forEach((rec) => {
      if (rec && rec.date && rec.date <= ist.todayYmd && rec.classId) {
        const arr = byClass.get(rec.classId) || [];
        arr.push(rec);
        byClass.set(rec.classId, arr);
      }
    });

    const streaks: Array<{ student: (typeof students)[number]; dates: string[] }> = [];
    for (const [clsId, recs] of byClass.entries()) {
      recs.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      if (recs.length < 3) continue;
      const last3 = recs.slice(0, 3);
      const clsStudents = students.filter((st) => st.classId === clsId);
      for (const st of clsStudents) {
        if (last3.every((r) => r.students?.[st.id] && r.students[st.id].present === false)) {
          streaks.push({ student: st, dates: last3.map((r) => r.date) });
        }
      }
    }

    if (streaks.length > 0) {
      if (cfg.notifyParents !== false) {
        for (const item of streaks) {
          const st = item.student;
          await sendSchoolPushNotification({
            schoolId,
            studentIds: [st.id],
            senderId: "STAFF_ADMIN",
            title: `⚠️ ${schoolName} • लगातार 3 दिन अनुपस्थिति सूचना`,
            body: `प्रिय अभिभावक, ${st.name} (${st.className || ""}) लगातार 3 कार्यदिवस से विद्यालय नहीं आ रहे हैं। कृपया कारण बताएं।`,
            type: "SCHOOL_NOTICE",
            voiceSpeak: true,
            url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&studentId=${encodeURIComponent(st.id)}&schoolTab=notices`,
            urgent: true,
          }).catch(() => {});

          await saveNstaMessage({
            id: `abs3_${Date.now()}_${st.id}_${Math.random().toString(36).slice(2, 5)}`,
            schoolId,
            threadType: "SCHOOL_DESK",
            studentId: st.id,
            studentName: st.name,
            classId: st.classId,
            className: st.className,
            senderId: "admin",
            senderName: `${schoolName} Principal Desk`,
            senderRole: "ADMIN",
            text:
              `⚠️ **लगातार 3 दिन अनुपस्थिति चेतावनी**\n\n` +
              `प्रिय अभिभावक, **${st.name}** (Roll #${st.rollNo || "-"}, ${st.className || ""}) लगातार 3 दिन (${item.dates.slice().reverse().join(", ")}) से विद्यालय में अनुपस्थित हैं।\n` +
              `कृपया तुरंत स्कूल ऑफिस या क्लास टीचर से संपर्क करें।`,
            createdAt: new Date().toISOString(),
            status: "delivered",
          }).catch(() => {});
          sentCount++;
        }
      }
      if (cfg.notifyPrincipal !== false) {
        const listLines = streaks
          .slice(0, 12)
          .map((x, idx) => `${idx + 1}. ${x.student.name} (${x.student.className || ""}, Roll ${x.student.rollNo || "-"})`)
          .join("\n");
        await sendSchoolPushNotification({
          schoolId,
          targetUserIds: [String(school?.adminUid || ""), "SCHOOL_ADMIN", "STAFF_ADMIN"].filter(Boolean),
          senderId: "SYSTEM_AUTO",
          allowSelf: true,
          title: `🚨 ${streaks.length} छात्र लगातार 3 दिन से अनुपस्थित`,
          body: streaks.slice(0, 3).map((x) => `${x.student.name} (${x.student.className || ""})`).join(", "),
          type: "SCHOOL_NOTICE",
          urgent: true,
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}`,
        }).catch(() => {});

        await saveNstaMessage({
          id: `abs3_adm_${Date.now()}`,
          schoolId,
          threadType: "SCHOOL_DESK",
          senderId: "admin",
          senderName: `${schoolName} Auto Attendance Guard`,
          senderRole: "ADMIN",
          text: `🚨 **3-Day Consecutive Absent Report (${ist.todayYmd})**\n\nकुल **${streaks.length}** छात्र लगातार 3 दिन से अनुपस्थित हैं:\n${listLines}`,
          createdAt: new Date().toISOString(),
          status: "delivered",
        }).catch(() => {});
      }
    }
    summary = streaks.length > 0 ? `${streaks.length} student(s) absent 3+ days alerted` : "No 3-day consecutive absentees";
  } else if (ruleKey === "discountLastDay") {
    const slabs = Array.isArray(school?.feeDiscountSlabs) ? school.feeDiscountSlabs : [];
    const matched =
      slabs.find((s) => Number(s.uptoDay) === ist.dayOfMonth) ||
      (cfg.includeDayBeforeDiscount ? slabs.find((s) => Number(s.uptoDay) - 1 === ist.dayOfMonth) : undefined);

    if (matched) {
      const isLastDay = Number(matched.uptoDay) === ist.dayOfMonth;
      const discountLabel =
        matched.discountType === "percent" ? `${matched.discountValue}% छूट` : `₹${matched.discountValue} छूट`;
      const allFees = await getAllSchoolFeeReceiptsRaw(schoolId).catch(() => []);
      const currentMonthPaidMap = new Map<string, boolean>();
      const pendingPartialMap = new Map<string, boolean>();
      allFees.forEach((f) => {
        if (!f || f.cancelled || !f.studentId) return;
        const rem = Number(
          f.balanceDue !== undefined ? f.balanceDue : f.paid ? 0 : Math.max(0, Number(f.amount || 0) - Number(f.paidAmount || 0))
        );
        const coversCurrentMonth =
          f.month === ist.monthCode ||
          (Array.isArray(f.arrearsMonths) && f.arrearsMonths.includes(ist.monthCode));
        if (f.paid && rem <= 0 && coversCurrentMonth) {
          currentMonthPaidMap.set(f.studentId, true);
        } else if (!f.paid && rem > 0) {
          pendingPartialMap.set(f.studentId, true);
        }
      });
      const unpaid = students.filter((st) => {
        const hasPendingPartial = Boolean(pendingPartialMap.get(st.id));
        if (currentMonthPaidMap.get(st.id) && !hasPendingPartial) return false;
        const billable = Number(st.monthlyFee || 0) > 0 || Number(st.previousDue || 0) > 0 || hasPendingPartial;
        return billable;
      });
      if (unpaid.length > 0) {
        const phrase = isLastDay
          ? `आज ${matched.uptoDay} तारीख फीस छूट का आखिरी दिन है`
          : `कल ${matched.uptoDay} तारीख फीस छूट का आखिरी दिन है`;
        await sendSchoolPushNotification({
          schoolId,
          studentIds: unpaid.map((u) => u.id),
          senderId: "STAFF_ADMIN",
          title: `🏷️ ${schoolName} • फीस छूट रिमाइंडर (${discountLabel})`,
          body: `${phrase}! समय पर फीस जमा करके ${discountLabel} का लाभ उठाएं।`,
          type: "MONTHLY_FEE",
          voiceSpeak: true,
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&schoolTab=fees`,
          urgent: true,
          extraData: { dueDate: `${matched.uptoDay} तारीख तक`, slipType: "A6_DEMAND_SLIP" },
        }).catch(() => {});
        sentCount = unpaid.length;
      }
      summary = `${sentCount} unpaid student(s) reminded (${discountLabel})`;
    } else {
      summary = "No fee discount slab due date matches today";
    }
  } else if (ruleKey === "promisedFeeReminder") {
    const followUps = getLocalFeeCallFollowUps(schoolId);
    const allFees = await getAllSchoolFeeReceiptsRaw(schoolId).catch(() => []);
    const paidTodaySet = new Set<string>();
    allFees.forEach((f) => {
      if (!f.cancelled && String(f.paidDate || "").slice(0, 10) === ist.todayYmd && Number(f.paidAmount || 0) > 0) {
        paidTodaySet.add(f.studentId);
      }
    });
    const duePromises = followUps.filter(
      (f) => f && f.studentId && String(f.promiseDate || "").trim() === ist.todayYmd && !f.settled && !paidTodaySet.has(f.studentId)
    );
    for (const p of duePromises) {
      await sendSchoolPushNotification({
        schoolId,
        studentIds: [p.studentId],
        senderId: "STAFF_ADMIN",
        title: `🗓️ ${schoolName} • फीस वादा तिथि रिमाइंडर`,
        body: `प्रिय अभिभावक, आज (${ist.todayYmd}) ${p.studentName} की फीस जमा करने की वादा तिथि है।`,
        type: "MONTHLY_FEE",
        voiceSpeak: true,
        url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&studentId=${encodeURIComponent(p.studentId)}&schoolTab=fees`,
        urgent: true,
      }).catch(() => {});
      await saveNstaMessage({
        id: `prom_${Date.now()}_${p.studentId}`,
        schoolId,
        threadType: "SCHOOL_DESK",
        studentId: p.studentId,
        studentName: p.studentName,
        classId: p.classId,
        className: p.className,
        senderId: "admin",
        senderName: `${schoolName} Fee Desk`,
        senderRole: "ADMIN",
        text: `🗓️ **फीस जमा वादा रिमाइंडर (${ist.todayYmd})**\n\nप्रिय अभिभावक, आपने आज **${p.studentName}** की फीस जमा करने की तिथि तय की थी। कृपया आज शुल्क जमा कर रसीद प्राप्त करें।`,
        createdAt: new Date().toISOString(),
        status: "delivered",
      }).catch(() => {});
      sentCount++;
    }
    summary = sentCount > 0 ? `${sentCount} promised-date parent(s) reminded` : "No unpaid promise dates today";
  } else if (ruleKey === "homeworkEveningSummary") {
    const hwList = await getHomework(schoolId).catch(() => []);
    const todaysHw = hwList.filter((h) => String(h.date || "").slice(0, 10) === ist.todayYmd);
    if (todaysHw.length > 0) {
      const byClass = new Map<string, typeof todaysHw>();
      todaysHw.forEach((h) => {
        const k = h.classId || h.className || "all";
        const arr = byClass.get(k) || [];
        arr.push(h);
        byClass.set(k, arr);
      });
      for (const [clsId, items] of byClass.entries()) {
        const targetStudents = clsId === "all" ? students : students.filter((st) => st.classId === clsId || st.className === clsId);
        if (targetStudents.length === 0) continue;
        const sumText = items.map((h) => `${h.subjectName}: ${h.title}`).join(" • ");
        await sendSchoolPushNotification({
          schoolId,
          studentIds: targetStudents.map((st) => st.id),
          classId: clsId,
          senderId: "STAFF_ADMIN",
          title: `📚 ${schoolName} • आज का होमवर्क सारांश (${items.length})`,
          body: sumText.slice(0, 180),
          type: "HOMEWORK",
          voiceSpeak: true,
          url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&schoolTab=homework`,
        }).catch(() => {});
        sentCount += targetStudents.length;
      }
    }
    summary = sentCount > 0 ? `Evening homework sent to ${sentCount} student(s)` : "No homework posted today";
  } else if (ruleKey === "principalNightSummary") {
    const [allAtt, allFees, allUpi, classes] = await Promise.all([
      getAllSchoolAttendance(schoolId).catch(() => []),
      getAllSchoolFeeReceiptsRaw(schoolId).catch(() => []),
      Promise.resolve(getLocalUpiProofs(schoolId)),
      getClasses(schoolId).catch(() => []),
    ]);

    let present = 0;
    let marked = 0;
    allAtt.forEach((r) => {
      if (r.date === ist.todayYmd && r.students) {
        (Object.values(r.students) as Array<{ present?: boolean }>).forEach((entry) => {
          marked++;
          if (entry?.present) present++;
        });
      }
    });
    const attPct = marked > 0 ? Math.round((present / marked) * 100) : 0;

    const todayCollection = allFees
      .filter((f) => !f.cancelled && String(f.paidDate || "").slice(0, 10) === ist.todayYmd && Number(f.paidAmount || 0) > 0)
      .reduce((acc, f) => acc + Number(f.paidAmount || 0), 0);

    const pendingUpiCount = allUpi.filter((u) => String(u.status || "").toUpperCase() === "PENDING").length;
    const summaryLine = `Classes: ${classes.length} • Attendance: ${attPct}% (${present}/${marked || students.length}) • Fee Collection: ₹${todayCollection.toLocaleString("en-IN")} • Pending UPI: ${pendingUpiCount}`;

    await sendSchoolPushNotification({
      schoolId,
      targetUserIds: [String(school?.adminUid || ""), "SCHOOL_ADMIN", "STAFF_ADMIN"].filter(Boolean),
      senderId: "SYSTEM_AUTO",
      allowSelf: true,
      title: `🌙 ${schoolName} • आज की रात्रि रिपोर्ट (${ist.todayYmd})`,
      body: summaryLine,
      type: "SCHOOL_NOTICE",
      url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}`,
    }).catch(() => {});

    await saveNstaMessage({
      id: `night_rep_${Date.now()}`,
      schoolId,
      threadType: "SCHOOL_DESK",
      studentId: "__ADMIN_ONLY__",
      adminOnly: true,
      senderId: "admin",
      senderName: `${schoolName} Principal Night Summary`,
      senderRole: "ADMIN",
      text:
        `🌙 **प्रधानाचार्य रात्रि रिपोर्ट (${ist.todayYmd})**\n\n` +
        `✅ **उपस्थिति**: ${attPct}% (${present}/${marked || students.length})\n` +
        `💰 **आज की फीस वसूली**: ₹${todayCollection.toLocaleString("en-IN")}\n` +
        `🧾 **पेंडिंग UPI अप्रूवल**: ${pendingUpiCount}`,
      createdAt: new Date().toISOString(),
      status: "delivered",
    }).catch(() => {});
    sentCount = 1;
    summary = summaryLine;
  } else {
    // Also trigger server endpoint if called directly for another rule
    try {
      const resp = await authFetch("/api/school-automation/run-rule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schoolId, ruleKey, force }),
      });
      if (resp.ok) {
        const j = await resp.json();
        return {
          ok: true,
          ruleKey,
          executed: Boolean(j.executed),
          sentCount: Number(j.sentCount || 0),
          summary: String(j.summary || "Done"),
        };
      }
    } catch {}
  }

  markLocalRuleRunToday(schoolId, ist.todayYmd, ruleKey, summary);
  if (sentCount > 0 || force) {
    const nextRules = {
      ...rules,
      [ruleKey]: {
        ...cfg,
        lastRunAt: new Date().toISOString(),
        lastRunSummary: summary,
      },
    };
    await saveSchoolNotificationRules(schoolId, nextRules).catch(() => {});
  }

  return { ok: true, ruleKey, executed: true, sentCount, summary };
}

export async function publishClassResultNotifications(params: {
  schoolId: string;
  schoolName?: string;
  classId: string;
  className: string;
  examName: string;
  students: Array<{ id: string; name: string; rollNo?: string; admissionNo?: string }>;
  publishedBy?: string;
}): Promise<{ notified: number }> {
  const { schoolId, schoolName = "School", classId, className, examName, students, publishedBy } = params;
  const rules = await getSchoolNotificationRules(schoolId).catch(() => resolveSchoolNotificationRules(null));
  await markExamCyclePublished({ schoolId, examName, classId, publishedBy });

  if (!rules.resultPublished.enabled || students.length === 0) {
    return { notified: 0 };
  }

  const studentIds = students.map((s) => s.id).filter(Boolean);
  await sendSchoolPushNotification({
    schoolId,
    studentIds,
    classId,
    className,
    senderId: "STAFF_ADMIN",
    title: `🏆 ${schoolName} • ${examName} Result Published!`,
    body: `${className} का ${examName} परीक्षा परिणाम जारी कर दिया गया है। अपना Marksheet और अंक देखने के लिए अभी टैप करें।`,
    type: "SCHOOL_NOTICE",
    voiceSpeak: true,
    urgent: true,
    url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&schoolTab=exams`,
  }).catch(() => {});

  for (const st of students) {
    await saveNstaMessage({
      id: `res_pub_${Date.now()}_${st.id}_${Math.random().toString(36).slice(2, 5)}`,
      schoolId,
      threadType: "SCHOOL_DESK",
      studentId: st.id,
      studentName: st.name,
      classId,
      className,
      senderId: "admin",
      senderName: `${schoolName} Examination Cell`,
      senderRole: "ADMIN",
      text:
        `🏆 **[${schoolName}] — परीक्षा परिणाम जारी (${examName})**\n\n` +
        `प्रिय अभिभावक / छात्र **${st.name}** (${className}, Roll #${st.rollNo || "-"}),\n` +
        `**${examName}** का परिणाम घोषित हो चुका है। ऐप में **Exam & Marks** या स्कूल वेबसाइट के **Check Result** सेक्शन में जाकर अपना पूरा अंकपत्र (Marksheet) देखें व डाउनलोड करें।`,
      createdAt: new Date().toISOString(),
      status: "delivered",
    }).catch(() => {});
  }

  return { notified: students.length };
}

let inFlightAutoCheckSchool = "";

export async function checkAndRunDueSchoolAutomations(schoolId: string): Promise<void> {
  if (!schoolId || shouldUseDemoForSchool(schoolId)) return;
  if (inFlightAutoCheckSchool === schoolId) return;
  inFlightAutoCheckSchool = schoolId;
  try {
    const rules = await getSchoolNotificationRules(schoolId);
    const dueRules: SchoolNotificationRuleKey[] = [
      "admitExamReminder",
      "absent3Day",
      "discountLastDay",
      "promisedFeeReminder",
      "homeworkEveningSummary",
      "principalNightSummary",
    ];
    for (const rk of dueRules) {
      if (rules[rk]?.enabled) {
        await runSchoolAutomationRuleClient({ schoolId, ruleKey: rk, force: false, rulesOverride: rules }).catch(() => {});
      }
    }
  } finally {
    inFlightAutoCheckSchool = "";
  }
}
