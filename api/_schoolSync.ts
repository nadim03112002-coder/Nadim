import {
  AuthenticatedCaller,
  isAuthorizedSchoolAdmin,
  isAuthorizedSchoolMember,
  isAuthorizedSchoolStaff,
  rtdbAdminDelete,
  rtdbAdminFetch,
  rtdbAdminPatch,
  rtdbAdminPut,
} from "./_firebaseAdminAuth.js";
import {
  deleteKvDocFromSupabase,
  getKvDocFromSupabase,
  getSchoolFromSupabase,
  isSupabaseServiceRoleConfigured,
  patchKvDocInSupabase,
  patchSchoolInSupabase,
  queryKvCollectionFromSupabase,
  upsertKvDocInSupabase,
  upsertSchoolInSupabase,
} from "./_supabaseServer.js";
import { isEncryptedEnvelope } from "./_schoolCrypto.js";

const SAFE_SEGMENT_RE = /^[A-Za-z0-9_.:-]{1,160}$/;

const ALLOWED_SCHOOL_COLLECTIONS = new Set([
  "sessions",
  "classes",
  "subjects",
  "lessons",
  "students",
  "teachers",
  "accountants",
  "staff",
  "fees",
  "fee_receipts",
  "exams",
  "attendance",
  "staff_attendance",
  "admin_attendance",
  "homework",
  "notices",
  "holidays",
  "events",
  "leaves",
  "staff_leaves",
  "student_leaves",
  "admissions",
  "inquiries",
  "gallery",
  "mcq_results",
  "certificates",
  "admit_cards",
  "admit_schedules",
  "admitSchedules",
  "class_seat_configs",
  "bus_routes",
  "bus_fleet",
  "bus_live_locations",
  "bus_live_share",
  "expenses",
  "fee_call_followups",
  "sim_call_logs",
  "absentee_call_logs",
  "qr_verifications",
  "qr_tokens",
  "deleted_teachers",
  "deleted_staff",
  "deleted_students",
  "deleted_classes",
  "deleted_sessions",
  "recycle_bin_teachers",
  "recycle_bin_students",
  "meta",
  "config",
  "info",
  "settings",
  "erp_settings",
  "maps_config",
  "media_vault",
  "subscription",
  "payroll",
  "payroll_policy_adj",
  "referral_payouts",
  "referral_settings",
  "upi_proofs",
  "upi_payment_proofs",
  "messages",
  "nsta_messages",
  "nsta_statuses",
  "community_posts",
  "parent_queries",
  "timetables",
  "annual_activity_plan",
  "curriculum_notes",
  "lectures",
  "daily_lectures",
  "entrance_custom_questions",
  "entrance_test_attempts",
  "public_test_attempts",
  "saved_question_papers",
  "face_descriptors",
  "face_descriptors_v2",
  "student_home_pins",
  "student_link_slots",
  "student_activation_events",
  "id_card_links",
  "teacher_rules_config",
  "teacher_rules_acceptances",
  "store_items",
  "store_sales",
  "store_reservations",
  "transport_drivers",
  "inventory",
  "library",
  "whatsapp_bot_config",
  "whatsapp_bot_directory",
  "whatsapp_bot_outbox",
  "whatsapp_bot_paid",
  "whatsapp_bot_logs",
  "whatsapp_bot_leads",
  "whatsapp_bot_actions",
  "whatsapp_bot_followups",
  "whatsapp_bot_state",
  "whatsapp_bot_scheduler",
  "whatsapp_bot_gemini_stats",
  "whatsapp_bot_auth",
  "device_alerts",
  "error_logs",
]);

const STUDENT_WRITABLE_COLLECTIONS = new Set([
  "nsta_messages",
  "nsta_statuses",
  "parent_queries",
  "mcq_results",
  "public_test_attempts",
  "student_leaves",
  "upi_proofs",
  "upi_payment_proofs",
  "entrance_test_attempts",
  "qr_verifications",
]);

const MEMBER_READABLE_COLLECTIONS = new Set([
  "classes",
  "sessions",
  "notices",
  "holidays",
  "events",
  "teachers",
  "nsta_messages",
  "nsta_statuses",
  "homework",
  "timetables",
  "annual_activity_plan",
  "curriculum_notes",
  "daily_lectures",
  "store_items",
  "bus_routes",
  "bus_fleet",
  "bus_live_locations",
  "bus_live_share",
]);

function normalizeParts(rawPath: string): string[] {
  return String(rawPath || "")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
}

function validateSchoolSubPath(
  rawPath: string,
  expectedSchoolId?: string
): {
  ok: true;
  path: string;
  schoolId: string;
  collectionName: string;
  docId: string;
  isSchoolRoot: boolean;
} | { ok: false; error: string } {
  const parts = normalizeParts(rawPath);
  if (parts.length < 2 || parts[0] !== "schools") {
    return { ok: false, error: "Only schools/* paths are allowed" };
  }
  if (!parts.every((p) => SAFE_SEGMENT_RE.test(p))) {
    return { ok: false, error: "Invalid characters in path" };
  }
  const schoolId = parts[1];
  if (expectedSchoolId && expectedSchoolId !== schoolId) {
    return { ok: false, error: "Mismatched schoolId" };
  }
  if (parts.length === 2) {
    return {
      ok: true,
      path: `schools/${schoolId}`,
      schoolId,
      collectionName: "",
      docId: schoolId,
      isSchoolRoot: true,
    };
  }
  if (parts.length !== 4) {
    return { ok: false, error: "Expected schools/{schoolId}/{collection}/{docId}" };
  }
  const collectionName = parts[2];
  const docId = parts[3];
  if (!ALLOWED_SCHOOL_COLLECTIONS.has(collectionName)) {
    return { ok: false, error: `Unsupported school collection: ${collectionName}` };
  }
  return {
    ok: true,
    path: `schools/${schoolId}/${collectionName}/${docId}`,
    schoolId,
    collectionName,
    docId,
    isSchoolRoot: false,
  };
}

function validateSchoolCollectionPath(
  rawPath: string,
  expectedSchoolId?: string
): { ok: true; collectionPath: string; schoolId: string; collectionName: string } | { ok: false; error: string } {
  const parts = normalizeParts(rawPath);
  if (parts.length !== 3 || parts[0] !== "schools") {
    return { ok: false, error: "Expected schools/{schoolId}/{collection}" };
  }
  if (!parts.every((p) => SAFE_SEGMENT_RE.test(p))) {
    return { ok: false, error: "Invalid characters in collection path" };
  }
  const schoolId = parts[1];
  const collectionName = parts[2];
  if (expectedSchoolId && expectedSchoolId !== schoolId) {
    return { ok: false, error: "Mismatched schoolId" };
  }
  if (!ALLOWED_SCHOOL_COLLECTIONS.has(collectionName)) {
    return { ok: false, error: `Unsupported school collection: ${collectionName}` };
  }
  return {
    ok: true,
    collectionPath: `schools/${schoolId}/${collectionName}`,
    schoolId,
    collectionName,
  };
}

export async function handleSchoolKvSync(
  rawBody: any,
  caller: AuthenticatedCaller | null
): Promise<{ status: number; body: Record<string, any> }> {
  if (!caller || caller.isAnonymous) {
    return { status: 401, body: { ok: false, error: "Authenticated school account required" } };
  }

  const op = String(rawBody?.op || "set").trim().toLowerCase();
  const explicitSchoolId = String(rawBody?.schoolId || "").trim();

  if (op === "batch_set" || op === "batch_delete") {
    const rawItems = Array.isArray(rawBody?.items) ? rawBody.items.slice(0, 200) : [];
    if (rawItems.length === 0) {
      return { status: 400, body: { ok: false, error: "No batch items supplied" } };
    }
    const validated: Array<{
      path: string;
      schoolId: string;
      collectionName: string;
      docId: string;
      data?: Record<string, any>;
    }> = [];
    for (const item of rawItems) {
      const p = typeof item === "string" ? item : item?.path;
      const v = validateSchoolSubPath(String(p || ""), explicitSchoolId || undefined);
      if (!v.ok || v.isSchoolRoot) {
        return { status: 400, body: { ok: false, error: !v.ok ? v.error : "Root batch not allowed" } };
      }
      validated.push({
        path: v.path,
        schoolId: v.schoolId,
        collectionName: v.collectionName,
        docId: v.docId,
        data: typeof item === "object" ? item?.data : undefined,
      });
    }

    const distinctSchools = Array.from(new Set(validated.map((x) => x.schoolId)));
    for (const sid of distinctSchools) {
      const isStaff = await isAuthorizedSchoolStaff(caller, sid);
      if (!isStaff) {
        const allStudentWritable =
          op === "batch_set" &&
          validated.every((x) => x.schoolId !== sid || STUDENT_WRITABLE_COLLECTIONS.has(x.collectionName));
        const isMember = allStudentWritable ? await isAuthorizedSchoolMember(caller, sid) : false;
        if (!isMember) {
          return { status: 403, body: { ok: false, error: "Not authorized for target school" } };
        }
      }
    }

    let okCount = 0;
    await Promise.all(
      validated.map(async (item) => {
        if (op === "batch_delete") {
          const [sbOk, rtdbOk] = await Promise.all([
            isSupabaseServiceRoleConfigured() ? deleteKvDocFromSupabase(item.path) : Promise.resolve(false),
            rtdbAdminDelete(item.path),
          ]);
          if (sbOk || rtdbOk) okCount++;
        } else {
          const payload = { ...(item.data || {}), id: item.data?.id || item.docId, schoolId: item.data?.schoolId || item.schoolId };
          const [sbOk, rtdbOk] = await Promise.all([
            isSupabaseServiceRoleConfigured() ? upsertKvDocInSupabase(item.path, payload, item.schoolId) : Promise.resolve(false),
            rtdbAdminPut(item.path, payload),
          ]);
          if (sbOk || rtdbOk) okCount++;
        }
      })
    );

    return {
      status: 200,
      body: { ok: okCount === validated.length, synced: okCount, total: validated.length },
    };
  }

  const parsed = validateSchoolSubPath(String(rawBody?.path || ""), explicitSchoolId || undefined);
  if (!parsed.ok) {
    return { status: 400, body: { ok: false, error: parsed.error } };
  }

  if (parsed.isSchoolRoot) {
    const isAdmin = await isAuthorizedSchoolAdmin(caller, parsed.schoolId);
    if (!isAdmin) {
      return { status: 403, body: { ok: false, error: "School admin authorization required" } };
    }
    const payload = rawBody?.data && typeof rawBody.data === "object" ? { ...rawBody.data } : {};
    const merge = op !== "set";
    // Strip nested collections so RTDB patch never clobbers child collections
    delete payload.students;
    delete payload.classes;
    delete payload.sessions;
    delete payload.teachers;
    delete payload.subjects;
    delete payload.lessons;
    delete payload.fees;

    const [sbOk, rtdbOk, rtdbProfOk] = await Promise.all([
      isSupabaseServiceRoleConfigured()
        ? merge
          ? patchSchoolInSupabase(parsed.schoolId, payload)
          : upsertSchoolInSupabase(parsed.schoolId, payload)
        : Promise.resolve(false),
      rtdbAdminPatch(`schools/${parsed.schoolId}`, payload),
      rtdbAdminPatch(`schools_profiles/${parsed.schoolId}`, { id: parsed.schoolId, ...payload }),
    ]);

    return {
      status: sbOk || rtdbOk || rtdbProfOk ? 200 : 500,
      body: {
        ok: Boolean(sbOk || rtdbOk || rtdbProfOk),
        supabaseOk: sbOk,
        rtdbOk: Boolean(rtdbOk || rtdbProfOk),
      },
    };
  }

  const isStaff = await isAuthorizedSchoolStaff(caller, parsed.schoolId);
  if (!isStaff) {
    const canMemberWrite =
      op !== "delete" &&
      STUDENT_WRITABLE_COLLECTIONS.has(parsed.collectionName) &&
      (await isAuthorizedSchoolMember(caller, parsed.schoolId));
    if (!canMemberWrite) {
      return { status: 403, body: { ok: false, error: "School staff authorization required" } };
    }
  }

  if (op === "delete") {
    const [sbOk, rtdbOk] = await Promise.all([
      isSupabaseServiceRoleConfigured() ? deleteKvDocFromSupabase(parsed.path) : Promise.resolve(false),
      rtdbAdminDelete(parsed.path),
    ]);
    return {
      status: sbOk || rtdbOk ? 200 : 500,
      body: { ok: Boolean(sbOk || rtdbOk), supabaseOk: sbOk, rtdbOk },
    };
  }

  const rawData = rawBody?.data && typeof rawBody.data === "object" ? { ...rawBody.data } : {};
  const isMerge = (op === "merge" || op === "update") && !isEncryptedEnvelope(rawData);
  const payload = isMerge
    ? rawData
    : {
        ...rawData,
        id: rawData.id || parsed.docId,
        schoolId: rawData.schoolId || parsed.schoolId,
      };

  const [sbOk, rtdbOk] = await Promise.all([
    isSupabaseServiceRoleConfigured()
      ? isMerge
        ? patchKvDocInSupabase(parsed.path, payload, parsed.schoolId)
        : upsertKvDocInSupabase(parsed.path, payload, parsed.schoolId)
      : Promise.resolve(false),
    isMerge ? rtdbAdminPatch(parsed.path, payload) : rtdbAdminPut(parsed.path, payload),
  ]);

  return {
    status: sbOk || rtdbOk ? 200 : 500,
    body: { ok: Boolean(sbOk || rtdbOk), supabaseOk: sbOk, rtdbOk },
  };
}

export async function handleSchoolKvQuery(
  rawBody: any,
  caller: AuthenticatedCaller | null
): Promise<{ status: number; body: Record<string, any> }> {
  if (!caller || caller.isAnonymous) {
    return { status: 401, body: { ok: false, error: "Authenticated school account required" } };
  }

  const kind = String(rawBody?.kind || "collection").trim().toLowerCase();
  const explicitSchoolId = String(rawBody?.schoolId || "").trim();

  if (kind === "doc") {
    const parsed = validateSchoolSubPath(String(rawBody?.path || ""), explicitSchoolId || undefined);
    if (!parsed.ok) return { status: 400, body: { ok: false, error: parsed.error } };
    const isStaff = await isAuthorizedSchoolStaff(caller, parsed.schoolId);
    if (!isStaff) {
      const canMemberRead =
        !parsed.isSchoolRoot &&
        MEMBER_READABLE_COLLECTIONS.has(parsed.collectionName) &&
        (await isAuthorizedSchoolMember(caller, parsed.schoolId));
      if (!canMemberRead) {
        return { status: 403, body: { ok: false, error: "School staff authorization required" } };
      }
    }

    if (parsed.isSchoolRoot) {
      const [sbSchool, rtdbProf] = await Promise.all([
        getSchoolFromSupabase(parsed.schoolId).catch(() => null),
        rtdbAdminFetch<any>(`schools_profiles/${parsed.schoolId}`).catch(() => null),
      ]);
      const data = sbSchool || rtdbProf ? { ...(rtdbProf || {}), ...(sbSchool || {}), id: parsed.schoolId } : null;
      return { status: 200, body: { ok: true, exists: Boolean(data), data } };
    }

    const [sbDoc, rtdbDoc] = await Promise.all([
      getKvDocFromSupabase<any>(parsed.path).catch(() => null),
      rtdbAdminFetch<any>(parsed.path).catch(() => null),
    ]);
    let merged = sbDoc || rtdbDoc || null;
    if (sbDoc && rtdbDoc && typeof sbDoc === "object" && typeof rtdbDoc === "object") {
      const sbTs = Date.parse(sbDoc.updatedAt || sbDoc.createdAt || "") || 0;
      const rtTs = Date.parse(rtdbDoc.updatedAt || rtdbDoc.createdAt || "") || 0;
      merged = rtTs >= sbTs ? { ...sbDoc, ...rtdbDoc } : { ...rtdbDoc, ...sbDoc };
    }
    return { status: 200, body: { ok: true, exists: Boolean(merged), data: merged } };
  }

  const colParsed = validateSchoolCollectionPath(String(rawBody?.path || ""), explicitSchoolId || undefined);
  if (!colParsed.ok) return { status: 400, body: { ok: false, error: colParsed.error } };

  const isStaff = await isAuthorizedSchoolStaff(caller, colParsed.schoolId);
  if (!isStaff) {
    const canMemberRead =
      MEMBER_READABLE_COLLECTIONS.has(colParsed.collectionName) &&
      (await isAuthorizedSchoolMember(caller, colParsed.schoolId));
    if (!canMemberRead) {
      return { status: 403, body: { ok: false, error: "School staff authorization required" } };
    }
  }

  const [sbRows, rtdbVal] = await Promise.all([
    queryKvCollectionFromSupabase<any>(colParsed.collectionPath, {
      schoolId: colParsed.schoolId,
      limit: Number(rawBody?.limit) || 2000,
    }).catch(() => null),
    rtdbAdminFetch<Record<string, any>>(colParsed.collectionPath).catch(() => null),
  ]);

  const mergedMap = new Map<string, any>();
  const mergeRow = (id: string, row: any) => {
    if (!id || !row || typeof row !== "object") return;
    const candidate = { ...row, id: row.id || id, schoolId: row.schoolId || colParsed.schoolId };
    const prev = mergedMap.get(id);
    if (!prev) {
      mergedMap.set(id, candidate);
      return;
    }
    const prevTs = Date.parse(prev.updatedAt || prev.createdAt || "") || 0;
    const nextTs = Date.parse(candidate.updatedAt || candidate.createdAt || "") || 0;
    mergedMap.set(id, nextTs >= prevTs ? { ...prev, ...candidate } : { ...candidate, ...prev });
  };

  if (Array.isArray(sbRows)) {
    sbRows.forEach((r) => mergeRow(r.id || r.data?.id, r.data));
  }
  if (rtdbVal && typeof rtdbVal === "object") {
    Object.entries(rtdbVal).forEach(([k, v]) => mergeRow(v?.id || k, v));
  }

  return {
    status: 200,
    body: {
      ok: true,
      rows: Array.from(mergedMap.entries()).map(([id, data]) => ({ id, data })),
    },
  };
}
