import crypto from "crypto";
import {
  authenticateRequest,
  isAuthorizedSchoolStaff,
  resolveVerifiedStudentIdsForCaller,
  rtdbAdminFetch,
  rtdbAdminPut,
} from "./_firebaseAdminAuth.js";
import {
  fetchFcmTokensFromSupabase,
  getKvDocFromSupabase,
  getSchoolFromSupabase,
  queryKvCollectionFromSupabase,
  upsertKvDocInSupabase,
} from "./_supabaseServer.js";
import { decryptSchoolRecordServer } from "./_schoolCrypto.js";

const DEFAULT_SUPABASE_URL = "https://mcdwtjpiekqpusnfjnco.supabase.co";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_n5m3wcMptKipbj1uOI4jSg_YmhdwnXB";

export interface GatePassPushBridge {
  dispatchFcmToUsers: (
    recipientIds: string[],
    broadcast: boolean,
    payload: {
      id?: string;
      title: string;
      body: string;
      type?: string;
      threadType?: string;
      voiceSpeak?: boolean | string;
      url?: string;
      icon?: string;
      senderId?: string;
      senderDeviceId?: string;
      extraData?: Record<string, string>;
    },
    filter?: { schoolId?: string; classId?: string; className?: string }
  ) => Promise<number>;
  dispatchWebPush: (
    record: any,
    payload: {
      id?: string;
      title: string;
      body: string;
      type?: string;
      threadType?: string;
      voiceSpeak?: boolean | string;
      url?: string;
      studentId?: string;
      schoolId?: string;
      urgent?: boolean;
      icon?: string;
      senderPhoto?: string;
      extraData?: Record<string, string>;
    }
  ) => Promise<boolean>;
  getAllWebpushSubs: () => Promise<Record<string, any>>;
  getOrigin: (req: any) => string;
}

function isSafeId(val?: unknown): boolean {
  const s = String(val || "").trim();
  return Boolean(s && s.length <= 120 && !/[.#$[\]/\\]/.test(s));
}

function sanitizeText(val: unknown, maxLen = 160): string {
  return String(val || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function normalizePersonName(val?: unknown): string {
  return String(val || "")
    .toLowerCase()
    .replace(/^(mr\.?|mrs\.?|ms\.?|smt\.?|shri|late|dr\.?|md\.?|mohd\.?)\s+/i, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeClassToken(val?: unknown): string {
  return String(val || "")
    .trim()
    .toLowerCase()
    .replace(/^(cls|class|std|grade)[\s._-]*/i, "")
    .replace(/[^a-z0-9]/g, "");
}

function doClassesMatch(inputClass: string, candidateA?: string, candidateB?: string): boolean {
  const target = normalizeClassToken(inputClass);
  if (!target) return false;
  const cands = [normalizeClassToken(candidateA), normalizeClassToken(candidateB)].filter(Boolean);
  for (const c of cands) {
    if (c === target) return true;
    // Allow matching "3" against "3a" if target has no section letter
    const cBase = c.replace(/[a-z]$/i, "");
    const tBase = target.replace(/[a-z]$/i, "");
    if (/^\d+$/.test(target) && cBase === target) return true;
    if (/^\d+$/.test(c) && tBase === c) return true;
  }
  return false;
}

function parseSafeBase64Image(raw?: unknown): { dataUrl: string; mime: string; buffer: Buffer } | null {
  const s = String(raw || "").trim();
  const match = s.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const cleanB64 = match[2].replace(/\s+/g, "");
  if (cleanB64.length > 420_000) return null; // ~300KB cap
  const buffer = Buffer.from(cleanB64, "base64");
  if (!buffer || buffer.length < 100 || buffer.length > 310_000) return null;
  return {
    dataUrl: `data:${mime};base64,${cleanB64}`,
    mime,
    buffer,
  };
}

function sanitizeKey(raw: string): string {
  return String(raw || "").trim().replace(/[.#$[\]/]/g, "_");
}

function pickStudentParentPhone(student: any): string {
  const candidates = [
    student?.phone,
    student?.parentPhone,
    student?.fatherPhone,
    student?.motherPhone,
    student?.mobile,
    student?.whatsappNo,
    student?.guardianPhone,
  ];
  for (const c of candidates) {
    const clean = String(c || "").replace(/[^0-9+]/g, "").trim();
    if (clean.length >= 8) return clean;
  }
  return "";
}

async function broadcastSupabaseRealtime(topic: string, event: string, payload: Record<string, any>) {
  try {
    const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL)
      .trim()
      .replace(/\/+$/, "");
    const apiKey = (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      DEFAULT_SUPABASE_PUBLISHABLE_KEY
    ).trim();
    if (!sbUrl || !apiKey) return;
    await fetch(`${sbUrl}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `realtime:${topic}`,
            event,
            payload,
          },
        ],
      }),
    }).catch(() => {});
  } catch {}
}

async function loadSchoolSubdocs<T = any>(schoolId: string, subcol: string): Promise<Array<{ id: string; data: T }>> {
  const shouldDecrypt = subcol === "students" || subcol === "teachers" || subcol === "staff" || subcol === "accountants";
  const sbRows = await queryKvCollectionFromSupabase<T>(`schools/${schoolId}/${subcol}`, { schoolId });
  if (Array.isArray(sbRows) && sbRows.length > 0) {
    const valid = sbRows.filter((r) => r && r.data);
    if (!shouldDecrypt) return valid;
    return Promise.all(
      valid.map(async (r) => ({
        id: r.id,
        data: (await decryptSchoolRecordServer(schoolId, r.data)) as T,
      }))
    );
  }
  const rtdbObj = await rtdbAdminFetch<Record<string, T>>(`schools/${schoolId}/${subcol}`);
  if (rtdbObj && typeof rtdbObj === "object") {
    const entries = Object.entries(rtdbObj)
      .filter(([, v]) => Boolean(v && typeof v === "object"))
      .map(([k, v]) => ({ id: k, data: v }));
    if (!shouldDecrypt) return entries;
    return Promise.all(
      entries.map(async (r) => ({
        id: r.id,
        data: (await decryptSchoolRecordServer(schoolId, r.data)) as T,
      }))
    );
  }
  return [];
}

async function resolveParentTargets(schoolId: string, studentId: string, subsObj: Record<string, any>) {
  const targetIds = new Set<string>([studentId]);

  const idCardLink =
    (await getKvDocFromSupabase<any>(`schools/${schoolId}/id_card_links/${studentId}`)) ||
    (await rtdbAdminFetch<any>(`schools/${schoolId}/id_card_links/${studentId}`));

  if (idCardLink?.holderUid) {
    targetIds.add(String(idCardLink.holderUid).trim());
  }
  const holdersList: any[] = Array.isArray(idCardLink?.holders)
    ? idCardLink.holders
    : idCardLink?.holders && typeof idCardLink.holders === "object"
    ? Object.values(idCardLink.holders)
    : [];
  for (const h of holdersList) {
    if (h?.uid) targetIds.add(String(h.uid).trim());
  }
  if (idCardLink?.linkedUsers && typeof idCardLink.linkedUsers === "object") {
    for (const [uid, meta] of Object.entries<any>(idCardLink.linkedUsers)) {
      if (uid && meta?.blocked !== true) {
        targetIds.add(String(uid).trim());
      }
    }
  }

  let hasPushSubscription = false;
  const fcmTokens = await fetchFcmTokensFromSupabase();
  if (fcmTokens && typeof fcmTokens === "object") {
    for (const entry of Object.values<any>(fcmTokens)) {
      if (!entry?.token) continue;
      const entrySid = String(entry.studentId || "").trim();
      const entrySids = Array.isArray(entry.studentIds) ? entry.studentIds.map((x: any) => String(x || "").trim()) : [];
      const entryUid = String(entry.userId || "").trim();
      const matchesStudent =
        entrySid === studentId ||
        entrySids.includes(studentId) ||
        (entryUid && targetIds.has(entryUid));
      if (matchesStudent) {
        hasPushSubscription = true;
        if (entryUid) targetIds.add(entryUid);
      }
    }
  }

  for (const sub of Object.values<any>(subsObj || {})) {
    if (!sub?.subscription?.endpoint) continue;
    const matchedStudent = (sub.students || []).some((s: any) => String(s?.id || "").trim() === studentId);
    const subUid = String(sub.userId || "").trim();
    if (matchedStudent || (subUid && targetIds.has(subUid))) {
      hasPushSubscription = true;
      if (subUid) targetIds.add(subUid);
    }
  }

  const presenceDoc = await getKvDocFromSupabase<any>(
    `schools/${schoolId}/student_presence/${sanitizeKey(studentId)}`
  );
  const lastSeenMs = Number(presenceDoc?.lastSeenAt || 0);
  const isRecentlyActive =
    Boolean(presenceDoc?.isOnline) || (Number.isFinite(lastSeenMs) && Date.now() - lastSeenMs < 5 * 60 * 1000);

  return {
    parentTargetIds: Array.from(targetIds),
    parentReachable: hasPushSubscription || isRecentlyActive,
  };
}

async function resolveEscalationTargets(schoolId: string, subsObj: Record<string, any>) {
  const staffAliases = new Set<string>(["STAFF_ADMIN", "school_admin", "accountant_admin"]);

  const [teachers, accountants] = await Promise.all([
    loadSchoolSubdocs<any>(schoolId, "teachers"),
    loadSchoolSubdocs<any>(schoolId, "accountants"),
  ]);

  const selectedTeachers = teachers.filter((t) => {
    const d = t.data || {};
    return d.active !== false && d.permissions?.canApproveGatePass === true;
  });
  for (const t of selectedTeachers) {
    const tid = String(t.data?.id || t.id || "").trim();
    if (tid) staffAliases.add(tid);
  }

  const activeAccountants = accountants.filter((a) => (a.data || {}).active !== false);
  for (const a of activeAccountants) {
    const aid = String(a.data?.id || a.id || "").trim();
    if (aid) staffAliases.add(aid);
    if (a.data?.teacherRef) staffAliases.add(String(a.data.teacherRef).trim());
  }

  // Also resolve any registered user accounts linked to those teachers/accountants or school admin
  const schoolObj = await getSchoolFromSupabase<any>(schoolId);
  const adminEmails = new Set<string>();
  if (schoolObj?.adminEmail) adminEmails.add(String(schoolObj.adminEmail).trim().toLowerCase());
  for (const t of selectedTeachers) {
    if (t.data?.email) adminEmails.add(String(t.data.email).trim().toLowerCase());
  }
  for (const a of activeAccountants) {
    if (a.data?.email) adminEmails.add(String(a.data.email).trim().toLowerCase());
  }

  const rtdbUsers = await rtdbAdminFetch<Record<string, any>>("users");
  if (rtdbUsers && typeof rtdbUsers === "object") {
    for (const [uid, u] of Object.entries<any>(rtdbUsers)) {
      if (!u || typeof u !== "object") continue;
      const uEmail = String(u.email || "").trim().toLowerCase();
      const uSchool = String(u.schoolId || "").trim();
      const uRole = String(u.role || u.schoolRole || "").toUpperCase();
      const uTeacherId = String(u.teacherId || "").trim();
      if (uSchool && uSchool !== schoolId && !u.isSuperAdmin) continue;
      if (
        (uEmail && adminEmails.has(uEmail)) ||
        (uSchool === schoolId && ["ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT"].includes(uRole)) ||
        (uTeacherId && staffAliases.has(uTeacherId))
      ) {
        staffAliases.add(uid);
        if (u.id) staffAliases.add(String(u.id).trim());
      }
    }
  }

  // Match any WebPush subscription whose userId matches our resolved target list
  const matchingSubs: any[] = [];
  for (const sub of Object.values<any>(subsObj || {})) {
    if (!sub?.subscription?.endpoint) continue;
    if (sub.schoolId && String(sub.schoolId).trim() !== schoolId) continue;
    const subUid = String(sub.userId || "").trim();
    if (subUid && staffAliases.has(subUid)) {
      matchingSubs.push(sub);
    }
  }

  return {
    targetStaffIds: Array.from(staffAliases),
    matchingSubs,
    selectedTeacherCount: selectedTeachers.length,
    accountantCount: activeAccountants.length,
  };
}

async function performEscalation(
  req: any,
  schoolId: string,
  pass: any,
  bridge: GatePassPushBridge
): Promise<{ ok: boolean; escalated: boolean; alreadyEscalated?: boolean; notifiedTargets: number }> {
  if (pass.status !== "PENDING") {
    return { ok: true, escalated: false, notifiedTargets: 0 };
  }
  if (pass.parentCallStatus === "ESCALATED") {
    return { ok: true, escalated: true, alreadyEscalated: true, notifiedTargets: 0 };
  }

  const origin = bridge.getOrigin(req);
  const photoApiUrl = pass.photoToken
    ? `${origin}/api/gate-pass/photo?schoolId=${encodeURIComponent(schoolId)}&passId=${encodeURIComponent(pass.id)}&pt=${encodeURIComponent(pass.photoToken)}`
    : "/icons/icon-512.png?v=4";

  const subsObj = await bridge.getAllWebpushSubs();
  const { targetStaffIds, matchingSubs } = await resolveEscalationTargets(schoolId, subsObj);

  const notifId = `gp_esc_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const parentPhoneText = pass.parentMobile || "App Record Missing";
  const title = `🚨 Gate Pass Alert: ${pass.studentName} (${pass.className})`;
  const body = `NSTA Gate Pass Alert! ${pass.pickupPersonName} (${pass.pickupRelation}) school gate par ${pass.studentName} (${pass.className}) ko lene aaye hain. Parents ke paas call nahi laga. Parent number ${parentPhoneText} par call karke confirm karein.`;
  const extraData: Record<string, string> = {
    fullScreen: "1",
    gatePassId: String(pass.id),
    passNumber: String(pass.passNumber || ""),
    schoolId,
    schoolTab: "gate_pass_desk",
    parentPhone: String(pass.parentMobile || ""),
    studentName: String(pass.studentName || ""),
    className: String(pass.className || ""),
    visitorName: String(pass.pickupPersonName || ""),
    visitorRelation: String(pass.pickupRelation || ""),
    visitorPhotoUrl: photoApiUrl,
  };
  const targetUrl = `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&schoolTab=gate_pass_desk&fullScreen=1`;

  let delivered = 0;

  // 1. RTDB user_notifications for instant in-app speech & fullscreen overlay for Admins, Accountants, Selected Teachers
  const rtdbPayload = {
    id: notifId,
    type: "GATE_PASS_ESCALATION",
    voiceSpeak: true,
    urgent: true,
    title,
    body,
    url: targetUrl,
    icon: photoApiUrl,
    senderPhoto: photoApiUrl,
    senderId: "nsta_gate_kiosk",
    timestamp: Date.now(),
    status: "UNREAD",
    schoolId,
    extraData,
  };

  await Promise.allSettled(
    targetStaffIds.map((tid) =>
      rtdbAdminPut(`user_notifications/${sanitizeKey(tid)}/${notifId}`, rtdbPayload).then((ok) => {
        if (ok) delivered++;
      })
    )
  );

  // 2. WebPush
  await Promise.allSettled(
    matchingSubs.map((rec) =>
      bridge
        .dispatchWebPush(rec, {
          id: notifId,
          title,
          body,
          type: "GATE_PASS_ESCALATION",
          voiceSpeak: true,
          url: targetUrl,
          schoolId,
          urgent: true,
          icon: photoApiUrl,
          senderPhoto: photoApiUrl,
          extraData,
        })
        .then((ok) => {
          if (ok) delivered++;
        })
    )
  );

  // 3. FCM Push
  const fcmSent = await bridge.dispatchFcmToUsers(
    targetStaffIds,
    false,
    {
      id: notifId,
      title,
      body,
      type: "GATE_PASS_ESCALATION",
      voiceSpeak: true,
      url: targetUrl,
      icon: photoApiUrl,
      senderId: "nsta_gate_kiosk",
      extraData,
    },
    { schoolId }
  );
  delivered += fcmSent;

  const updatedPass = {
    ...pass,
    parentCallStatus: "ESCALATED",
    escalatedAt: new Date().toISOString(),
  };
  await upsertKvDocInSupabase(`schools/${schoolId}/gate_passes/${pass.id}`, updatedPass, schoolId);
  await rtdbAdminPut(`schools/${schoolId}/gate_passes/${pass.id}`, updatedPass).catch(() => {});

  return { ok: true, escalated: true, notifiedTargets: delivered };
}

export async function handleGatePassSchoolInfo(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  const schoolId = sanitizeText(req.query?.schoolId || "", 80);
  if (!isSafeId(schoolId)) {
    return res.status(400).json({ ok: false, error: "Valid schoolId required" });
  }
  const school = await getSchoolFromSupabase<any>(schoolId);
  if (!school) {
    return res.status(404).json({ ok: false, error: "School not found" });
  }
  const classDocs = await loadSchoolSubdocs<any>(schoolId, "classes");
  const classNames = Array.from(
    new Set(
      classDocs
        .map((c) => sanitizeText(c.data?.name || c.data?.className || c.id, 40))
        .filter(Boolean)
    )
  );
  return res.status(200).json({
    ok: true,
    schoolId,
    schoolName: sanitizeText(school.name || "School", 120),
    logoUrl: typeof school.logoUrl === "string" ? school.logoUrl : "",
    classes: classNames,
  });
}

export async function handleGatePassPhoto(req: any, res: any) {
  const schoolId = sanitizeText(req.query?.schoolId || "", 80);
  const passId = sanitizeText(req.query?.passId || "", 80);
  const pt = sanitizeText(req.query?.pt || "", 80);
  if (!isSafeId(schoolId) || !isSafeId(passId) || !pt) {
    return res.status(400).send("Invalid photo request");
  }
  const pass =
    (await getKvDocFromSupabase<any>(`schools/${schoolId}/gate_passes/${passId}`)) ||
    (await rtdbAdminFetch<any>(`schools/${schoolId}/gate_passes/${passId}`));
  if (!pass || !pass.photoToken || !pass.pickupPhotoUrl) {
    return res.status(404).send("Photo not found");
  }
  const storedBuf = Buffer.from(String(pass.photoToken));
  const providedBuf = Buffer.from(pt);
  if (storedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(storedBuf, providedBuf)) {
    return res.status(403).send("Forbidden");
  }
  const parsed = parseSafeBase64Image(pass.pickupPhotoUrl);
  if (!parsed) {
    return res.status(404).send("Invalid photo");
  }
  res.setHeader("Content-Type", parsed.mime);
  res.setHeader("Cache-Control", "private, max-age=300");
  return res.status(200).send(parsed.buffer);
}

export async function handleGatePassRequest(req: any, res: any, bridge: GatePassPushBridge) {
  res.setHeader("Cache-Control", "no-store");
  const body = req.body || {};
  const schoolId = sanitizeText(body.schoolId, 80);
  const studentName = sanitizeText(body.studentName, 100);
  const className = sanitizeText(body.className, 60);
  const fatherName = sanitizeText(body.fatherName, 100);
  const visitorName = sanitizeText(body.visitorName, 100);
  const visitorPhone = sanitizeText(body.visitorPhone, 24).replace(/[^0-9+\-\s]/g, "");
  const visitorRelation = sanitizeText(body.visitorRelation || "Guardian", 60);
  const visitorReason = sanitizeText(body.visitorReason || "School Gate Visit / Early Pickup", 220);

  if (!isSafeId(schoolId)) {
    return res.status(400).json({ ok: false, error: "Invalid schoolId" });
  }
  if (!studentName || !className || !fatherName || !visitorName || visitorPhone.replace(/[^0-9]/g, "").length < 10) {
    return res.status(400).json({
      ok: false,
      error: "Student Name, Class, Father Name, Visitor Name aur 10-digit Mobile Number zaroori hai.",
    });
  }

  const parsedPhoto = parseSafeBase64Image(body.visitorPhotoUrl);
  if (!parsedPhoto) {
    return res.status(400).json({
      ok: false,
      error: "Valid Gate Visitor live photo/selfie (JPEG/PNG/WEBP, max 300KB) zaroori hai.",
    });
  }

  const school = await getSchoolFromSupabase<any>(schoolId);
  if (!school) {
    return res.status(404).json({ ok: false, error: "School not found" });
  }
  const schoolName = sanitizeText(school.name || "School", 120);

  const [studentDocs, classDocs] = await Promise.all([
    loadSchoolSubdocs<any>(schoolId, "students"),
    loadSchoolSubdocs<any>(schoolId, "classes"),
  ]);

  const classMap = new Map<string, string>();
  for (const c of classDocs) {
    const cid = String(c.data?.id || c.id || "").trim();
    const cname = sanitizeText(c.data?.name || c.data?.className || "", 60);
    if (cid && cname) classMap.set(cid, cname);
  }

  const targetStuName = normalizePersonName(studentName);
  const targetFatherName = normalizePersonName(fatherName);

  const matched = studentDocs.find((doc) => {
    const s = doc.data || {};
    if (s.active === false) return false;
    const sName = normalizePersonName(s.name || s.studentName);
    const sFather = normalizePersonName(s.fatherName);
    const resolvedCName = s.className || classMap.get(String(s.classId || "").trim()) || "";
    return (
      sName === targetStuName &&
      sFather === targetFatherName &&
      doClassesMatch(className, resolvedCName, s.classId)
    );
  });

  if (!matched) {
    return res.status(404).json({
      ok: false,
      error: "Student details match nahi hui. Student Name, Class aur Father Name bilkul admission record ke hisab se daalein.",
    });
  }

  const student = { ...(matched.data || {}), id: String(matched.data?.id || matched.id) };
  const resolvedClassName = sanitizeText(
    student.className || classMap.get(String(student.classId || "").trim()) || className,
    60
  );
  const parentMobile = pickStudentParentPhone(student);

  const passId = `gp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const passNumber = `GP-${crypto.randomInt(1000, 10000)}`;
  const callId = `call_gp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const photoToken = crypto.randomBytes(12).toString("hex");
  const nowIso = new Date().toISOString();

  const subsObj = await bridge.getAllWebpushSubs();
  const { parentTargetIds, parentReachable } = await resolveParentTargets(schoolId, student.id, subsObj);

  const newPass = {
    id: passId,
    passNumber,
    schoolId,
    studentId: student.id,
    studentName: sanitizeText(student.name, 100),
    className: resolvedClassName,
    rollNo: student.rollNo ? String(student.rollNo) : "",
    parentMobile,
    reasonCategory: "FAMILY_URGENT" as const,
    reasonText: visitorReason,
    pickupPersonName: visitorName,
    pickupPersonPhone: visitorPhone,
    pickupRelation: visitorRelation,
    pickupPhotoUrl: parsedPhoto.dataUrl,
    requestedDate: nowIso.slice(0, 10),
    requestedTime: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }),
    status: "PENDING" as const,
    source: "NSTA_GATE_QR" as const,
    parentCallId: callId,
    parentReachable,
    parentCallStatus: parentReachable ? ("RINGING" as const) : ("NO_ANSWER" as const),
    photoToken,
    appliedAt: nowIso,
  };

  await upsertKvDocInSupabase(`schools/${schoolId}/gate_passes/${passId}`, newPass, schoolId);
  await rtdbAdminPut(`schools/${schoolId}/gate_passes/${passId}`, newPass).catch(() => {});

  const hindiScript = `NSTA Gate Pass Call! ${schoolName} ke gate par ${visitorName} (${visitorRelation}) aaye hain aur ${student.name} (${resolvedClassName}) se milna ya lena chahte hain. Kaaran: ${visitorReason}. Kripya photo dekh kar Approve ya Reject karein.`;

  const agentMetadata = {
    agentCall: true as const,
    triggerId: `gp_verify_${passId}`,
    triggerCategory: "GATE_PASS_VERIFY" as const,
    triggerTitle: "School Gate Pass Verification",
    scriptText: hindiScript,
    language: "hi-IN" as const,
    studentId: student.id,
    studentName: student.name,
    className: resolvedClassName,
    parentPhone: parentMobile,
    autoRecord: false,
    sendRecordingToAdmin: false,
    geminiAnalyze: false,
    schoolId,
    gatePassId: passId,
    gatePassNumber: passNumber,
    visitorPhotoUrl: parsedPhoto.dataUrl,
    visitorName,
    visitorPhone,
    visitorRelation,
    visitorReason,
  };

  const callSessionDoc = {
    callId,
    mode: "direct",
    callType: "voice",
    status: "ringing",
    schoolId,
    schoolName,
    callerId: `gate_visitor_${passId}`,
    callerName: visitorName,
    callerRole: "Gate Visitor",
    callerAvatar: "",
    subtitle: `${schoolName} · Gate Pass Verification`,
    targetIds: parentTargetIds,
    agentMetadata,
    createdAt: nowIso,
  };
  await upsertKvDocInSupabase(`call_sessions/${callId}`, callSessionDoc, "_calls");

  const origin = bridge.getOrigin(req);
  const photoApiUrl = `${origin}/api/gate-pass/photo?schoolId=${encodeURIComponent(schoolId)}&passId=${encodeURIComponent(passId)}&pt=${encodeURIComponent(photoToken)}`;
  const callUrl = `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&callId=${encodeURIComponent(callId)}`;

  if (parentReachable) {
    // 1. Live Supabase Realtime broadcast to Parent's open NSTA Messenger app
    await broadcastSupabaseRealtime(`nsta_call_inbox_${schoolId}`, "direct_invite", {
      callId,
      callType: "voice",
      schoolId,
      schoolName,
      callerId: `gate_visitor_${passId}`,
      callerName: visitorName,
      callerRole: "Gate Visitor",
      callerRoleLabel: visitorRelation,
      callerAvatar: photoApiUrl,
      subtitle: `${schoolName} · Gate Pass Verification`,
      targetIds: parentTargetIds,
      agentMetadata,
      createdAt: nowIso,
    });

    // 2. Wake Parent device via FCM & WebPush & RTDB
    const notifId = `call_gp_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const callExtra = {
      callId,
      callType: "voice",
      gatePassId: passId,
      schoolId,
      studentId: student.id,
      visitorName,
      visitorPhotoUrl: photoApiUrl,
    };

    const targetIdSet = new Set(parentTargetIds.map(String));
    const matchingParentSubs = Object.values<any>(subsObj || {}).filter((sub) => {
      if (!sub?.subscription?.endpoint) return false;
      const uidMatch = sub.userId && targetIdSet.has(String(sub.userId).trim());
      const stuMatch = (sub.students || []).some((s: any) => targetIdSet.has(String(s?.id || "").trim()));
      return uidMatch || stuMatch;
    });

    await Promise.allSettled([
      ...parentTargetIds.map((pid) =>
        rtdbAdminPut(`user_notifications/${sanitizeKey(pid)}/${notifId}`, {
          id: notifId,
          type: "CALL_INCOMING",
          callId,
          voiceSpeak: false,
          urgent: true,
          title: `📞 Gate Pass Call: ${visitorName}`,
          body: `${visitorName} (${visitorRelation}) ${student.name} ke liye school gate par aaye hain`,
          url: callUrl,
          icon: photoApiUrl,
          senderId: `gate_visitor_${passId}`,
          timestamp: Date.now(),
          schoolId,
          extraData: callExtra,
        })
      ),
      ...matchingParentSubs.map((sub) =>
        bridge.dispatchWebPush(sub, {
          id: notifId,
          title: `📞 Gate Pass Call: ${visitorName}`,
          body: `${visitorName} (${visitorRelation}) ${student.name} ke liye gate par hain`,
          type: "CALL_INCOMING",
          voiceSpeak: false,
          url: callUrl,
          studentId: student.id,
          schoolId,
          urgent: true,
          icon: photoApiUrl,
          extraData: callExtra,
        })
      ),
      bridge.dispatchFcmToUsers(
        parentTargetIds,
        false,
        {
          id: notifId,
          title: `📞 Gate Pass Call: ${visitorName}`,
          body: `${visitorName} (${visitorRelation}) ${student.name} ke liye school gate par aaye hain`,
          type: "CALL_INCOMING",
          voiceSpeak: false,
          url: callUrl,
          icon: photoApiUrl,
          senderId: `gate_visitor_${passId}`,
          extraData: callExtra,
        },
        { schoolId }
      ),
    ]);

    return res.status(200).json({
      ok: true,
      passId,
      passNumber,
      callId,
      status: "PENDING",
      parentReachable: true,
      studentName: student.name,
      className: resolvedClassName,
    });
  }

  // Parent app/data is OFF or not linked -> immediately escalate to Admin, Accountant, & Selected Teachers!
  const escResult = await performEscalation(req, schoolId, newPass, bridge);
  return res.status(200).json({
    ok: true,
    passId,
    passNumber,
    callId,
    status: "PENDING",
    parentReachable: false,
    escalated: escResult.escalated,
    studentName: student.name,
    className: resolvedClassName,
  });
}

export async function handleGatePassEscalate(req: any, res: any, bridge: GatePassPushBridge) {
  res.setHeader("Cache-Control", "no-store");
  const body = req.body || {};
  const schoolId = sanitizeText(body.schoolId, 80);
  const passId = sanitizeText(body.passId, 80);

  if (!isSafeId(schoolId) || !isSafeId(passId)) {
    return res.status(400).json({ ok: false, error: "Invalid schoolId or passId" });
  }

  const pass =
    (await getKvDocFromSupabase<any>(`schools/${schoolId}/gate_passes/${passId}`)) ||
    (await rtdbAdminFetch<any>(`schools/${schoolId}/gate_passes/${passId}`));

  if (!pass) {
    return res.status(404).json({ ok: false, error: "Gate pass not found" });
  }
  if (pass.status !== "PENDING") {
    return res.status(200).json({ ok: true, alreadyResolved: true, status: pass.status });
  }

  const elapsedMs = Date.now() - Date.parse(String(pass.appliedAt || ""));
  if (pass.parentReachable !== false && Number.isFinite(elapsedMs) && elapsedMs < 15_000) {
    return res.status(429).json({
      ok: false,
      error: "Parent call ring ho rahi hai, kripya thoda wait karein.",
    });
  }

  // Mark underlying call session missed/unanswered
  if (pass.parentCallId) {
    const callDoc = await getKvDocFromSupabase<any>(`call_sessions/${pass.parentCallId}`);
    if (callDoc && callDoc.status === "ringing") {
      await upsertKvDocInSupabase(
        `call_sessions/${pass.parentCallId}`,
        { ...callDoc, status: "missed", endedAt: new Date().toISOString() },
        "_calls"
      );
    }
  }

  const esc = await performEscalation(req, schoolId, pass, bridge);
  return res.status(200).json(esc);
}

export async function handleGatePassStatus(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store");
  const schoolId = sanitizeText(req.query?.schoolId || "", 80);
  const passId = sanitizeText(req.query?.passId || "", 80);
  if (!isSafeId(schoolId) || !isSafeId(passId)) {
    return res.status(400).json({ ok: false, error: "Invalid schoolId or passId" });
  }

  const pass =
    (await getKvDocFromSupabase<any>(`schools/${schoolId}/gate_passes/${passId}`)) ||
    (await rtdbAdminFetch<any>(`schools/${schoolId}/gate_passes/${passId}`));
  if (!pass) {
    return res.status(404).json({ ok: false, error: "Gate pass not found" });
  }

  // Never expose parentMobile or photoToken on unauthenticated polling endpoint
  return res.status(200).json({
    ok: true,
    id: pass.id,
    passNumber: pass.passNumber,
    studentName: pass.studentName,
    className: pass.className,
    status: pass.status,
    parentCallStatus: pass.parentCallStatus || "RINGING",
    approvedBy: pass.approvedBy || "",
    rejectedReason: pass.rejectedReason || "",
    otpCode: pass.status === "APPROVED" ? pass.otpCode : undefined,
  });
}

export async function handleGatePassRespond(req: any, res: any, bridge: GatePassPushBridge) {
  res.setHeader("Cache-Control", "no-store");
  const caller = await authenticateRequest(req);
  if (!caller || caller.scope === "media_upload") {
    return res.status(401).json({ ok: false, error: "Authenticated school or parent session required" });
  }

  const body = req.body || {};
  const schoolId = sanitizeText(body.schoolId || caller.schoolId || "", 80);
  const passId = sanitizeText(body.passId, 80);
  const decision = String(body.decision || "").trim().toUpperCase();
  const rejectedReason = sanitizeText(body.rejectedReason || "", 200);

  if (!isSafeId(schoolId) || !isSafeId(passId) || !["APPROVED", "REJECTED"].includes(decision)) {
    return res.status(400).json({ ok: false, error: "Valid schoolId, passId aur APPROVED/REJECTED decision chahiye" });
  }

  const pass =
    (await getKvDocFromSupabase<any>(`schools/${schoolId}/gate_passes/${passId}`)) ||
    (await rtdbAdminFetch<any>(`schools/${schoolId}/gate_passes/${passId}`));
  if (!pass) {
    return res.status(404).json({ ok: false, error: "Gate pass not found" });
  }

  const [staffAllowed, verifiedStudentIds] = await Promise.all([
    !caller.isAnonymous ? isAuthorizedSchoolStaff(caller, schoolId) : Promise.resolve(false),
    resolveVerifiedStudentIdsForCaller(caller.uid, schoolId, [String(pass.studentId || "")], caller.email),
  ]);
  const parentAllowed = verifiedStudentIds.includes(String(pass.studentId || "").trim());

  if (!staffAllowed && !parentAllowed) {
    return res.status(403).json({ ok: false, error: "You are not authorized to approve/reject this gate pass" });
  }

  const actorLabel = sanitizeText(
    body.actorName ||
      caller.claims?.name ||
      caller.email ||
      (staffAllowed ? "School Staff / Admin" : "Parent"),
    80
  );
  const nowIso = new Date().toISOString();
  const otpCode =
    decision === "APPROVED"
      ? String(pass.otpCode || crypto.randomInt(1000, 10000))
      : pass.otpCode;

  const updatedPass = {
    ...pass,
    status: decision as "APPROVED" | "REJECTED",
    ...(decision === "APPROVED" ? { otpCode } : {}),
    approvedBy: actorLabel,
    approvedAt: nowIso,
    parentCallStatus: decision === "APPROVED" ? "PARENT_APPROVED" : "REJECTED",
    ...(decision === "REJECTED"
      ? { rejectedReason: rejectedReason || `${actorLabel} ne reject kiya` }
      : {}),
  };

  await upsertKvDocInSupabase(`schools/${schoolId}/gate_passes/${passId}`, updatedPass, schoolId);
  await rtdbAdminPut(`schools/${schoolId}/gate_passes/${passId}`, updatedPass).catch(() => {});

  const linkedCallId = String(body.callId || pass.parentCallId || "").trim();
  if (linkedCallId) {
    const callDoc = await getKvDocFromSupabase<any>(`call_sessions/${linkedCallId}`);
    if (callDoc) {
      await upsertKvDocInSupabase(
        `call_sessions/${linkedCallId}`,
        {
          ...callDoc,
          status: decision === "APPROVED" ? "accepted" : "rejected",
          endedAt: nowIso,
        },
        "_calls"
      );
    }
  }

  // Notify staff desk / parent with outcome
  const subsObj = await bridge.getAllWebpushSubs();
  const notifTitle =
    decision === "APPROVED"
      ? `✅ Gate Pass Approved (${pass.studentName})`
      : `❌ Gate Pass Rejected (${pass.studentName})`;
  const notifBody =
    decision === "APPROVED"
      ? `${pass.pickupPersonName} ka gate pass ${actorLabel} ne approve kar diya hai. OTP: ${otpCode}`
      : `${pass.pickupPersonName} ka gate pass ${actorLabel} ne reject kar diya hai.`;
  const notifId = `gp_res_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

  const targets = parentAllowed
    ? (await resolveEscalationTargets(schoolId, subsObj)).targetStaffIds
    : (await resolveParentTargets(schoolId, pass.studentId, subsObj)).parentTargetIds;

  await Promise.allSettled([
    ...targets.map((tid) =>
      rtdbAdminPut(`user_notifications/${sanitizeKey(tid)}/${notifId}`, {
        id: notifId,
        type: "SCHOOL_NOTICE",
        voiceSpeak: false,
        urgent: true,
        title: notifTitle,
        body: notifBody,
        url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}&schoolTab=${parentAllowed ? "gate_pass_desk" : "gate_pass"}`,
        timestamp: Date.now(),
        schoolId,
      })
    ),
    bridge.dispatchFcmToUsers(
      targets,
      false,
      {
        id: notifId,
        title: notifTitle,
        body: notifBody,
        type: "SCHOOL_NOTICE",
        voiceSpeak: false,
        url: `/?schoolPortal=1&schoolId=${encodeURIComponent(schoolId)}`,
        extraData: { gatePassId: passId, status: decision, schoolTab: parentAllowed ? "gate_pass_desk" : "gate_pass" },
      },
      { schoolId }
    ),
  ]);

  return res.status(200).json({
    ok: true,
    passId,
    status: decision,
    otpCode: decision === "APPROVED" ? otpCode : undefined,
    approvedBy: actorLabel,
  });
}
