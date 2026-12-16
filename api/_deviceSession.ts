import crypto from "crypto";
import {
  type AuthenticatedCaller,
  isAuthorizedSchoolAdmin,
  isAuthorizedSchoolStaff,
  isSchoolAdminRoleValue,
  mintAppSessionToken,
  mintFirebaseCustomToken,
  rtdbAdminDelete,
  rtdbAdminFetch,
  rtdbAdminPatch,
  rtdbAdminPut,
  syncSchoolUserRecordServer,
} from "./_firebaseAdminAuth.js";
import {
  deleteKvCollectionFromSupabase,
  getKvDocFromSupabase,
  patchKvDocInSupabase,
  upsertKvDocInSupabase,
} from "./_supabaseServer.js";

const HARDWARE_DEVICE_ID_RE = /^and_[a-f0-9]{32}$/;
const SAFE_PATH_SEGMENT_RE = /^[A-Za-z0-9_.-]{1,100}$/;

const restoreRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRestoreRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = restoreRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    restoreRateBuckets.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (bucket.count >= 15) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export function isValidHardwareDeviceId(deviceId?: string | null): boolean {
  return HARDWARE_DEVICE_ID_RE.test(String(deviceId || "").trim());
}

function sanitizePathSegment(raw?: string | null): string {
  const clean = String(raw || "").trim().replace(/[.#$[\]/\s]+/g, "_");
  if (!clean || !SAFE_PATH_SEGMENT_RE.test(clean)) return "";
  return clean;
}

const SAFE_USER_STRING_FIELDS = [
  "id",
  "uid",
  "linkedGoogleUid",
  "displayId",
  "name",
  "displayName",
  "email",
  "photoURL",
  "role",
  "schoolRole",
  "userType",
  "schoolId",
  "schoolName",
  "schoolCode",
  "provider",
  "studentId",
  "teacherId",
  "admissionNo",
  "classId",
  "className",
  "section",
  "board",
  "classLevel",
  "mobile",
  "phone",
  "fatherPhone",
  "driverId",
  "busId",
  "subscriptionTier",
  "studyMode",
] as const;

function sanitizeSessionUserSnapshot(rawUser: Record<string, any> | null | undefined): Record<string, any> | null {
  if (!rawUser || typeof rawUser !== "object") return null;
  const uid = String(rawUser.uid || rawUser.id || "").trim();
  if (!uid) return null;

  const clean: Record<string, any> = {};
  for (const field of SAFE_USER_STRING_FIELDS) {
    const val = rawUser[field];
    if (typeof val === "string" && val.trim().length > 0) {
      clean[field] = val.trim().slice(0, 320);
    }
  }
  clean.id = String(clean.id || uid);
  clean.uid = String(clean.uid || uid);
  if (Array.isArray(rawUser.studentIds)) {
    clean.studentIds = rawUser.studentIds
      .map((s: any) => String(s || "").trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  if (typeof rawUser.profileCompleted === "boolean") clean.profileCompleted = rawUser.profileCompleted;
  if (typeof rawUser.isGuest === "boolean") clean.isGuest = rawUser.isGuest;
  if (typeof rawUser.isAdmin === "boolean") clean.isAdmin = rawUser.isAdmin;
  if (typeof rawUser.isSuperAdmin === "boolean") clean.isSuperAdmin = rawUser.isSuperAdmin;
  if (typeof rawUser.credits === "number" && Number.isFinite(rawUser.credits)) clean.credits = rawUser.credits;
  if (typeof rawUser.diamonds === "number" && Number.isFinite(rawUser.diamonds)) clean.diamonds = rawUser.diamonds;
  if (typeof rawUser.streak === "number" && Number.isFinite(rawUser.streak)) clean.streak = rawUser.streak;
  if (typeof rawUser.totalScore === "number" && Number.isFinite(rawUser.totalScore)) {
    clean.totalScore = rawUser.totalScore;
  }
  return clean;
}

export type SchoolDeviceAlertType =
  | "TAMPER_ATTEMPT"
  | "CLEAR_DATA_RECONNECTED"
  | "FCM_UNREGISTERED"
  | "DEVICE_ADMIN_DISABLED";

export async function logSchoolDeviceAlert(input: {
  schoolId?: string | null;
  type: SchoolDeviceAlertType;
  severity?: "high" | "medium" | "info";
  title: string;
  message: string;
  deviceId?: string | null;
  userId?: string | null;
  userName?: string | null;
  userRole?: string | null;
  studentId?: string | null;
  platform?: string | null;
  atMs?: number;
}): Promise<boolean> {
  const safeSchoolId = sanitizePathSegment(input.schoolId);
  if (!safeSchoolId) return false;

  const ts =
    typeof input.atMs === "number" && Number.isFinite(input.atMs) && input.atMs > 0
      ? Math.floor(input.atMs)
      : Date.now();
  const alertId = `alt_${ts}_${crypto.randomBytes(4).toString("hex")}`;
  const cleanDeviceId = String(input.deviceId || "").trim().slice(0, 64);

  const alertRecord = {
    id: alertId,
    schoolId: safeSchoolId,
    type: input.type,
    severity: input.severity || (input.type === "CLEAR_DATA_RECONNECTED" ? "info" : "high"),
    title: String(input.title || "Device Security Alert").trim().slice(0, 140),
    message: String(input.message || "").trim().slice(0, 360),
    ...(cleanDeviceId ? { deviceId: cleanDeviceId } : {}),
    ...(input.userId ? { userId: String(input.userId).trim().slice(0, 120) } : {}),
    ...(input.userName ? { userName: String(input.userName).trim().slice(0, 120) } : {}),
    ...(input.userRole ? { userRole: String(input.userRole).trim().slice(0, 60) } : {}),
    ...(input.studentId ? { studentId: String(input.studentId).trim().slice(0, 120) } : {}),
    ...(input.platform ? { platform: String(input.platform).trim().slice(0, 40) } : {}),
    createdAt: new Date(ts).toISOString(),
    createdAtMs: ts,
  };

  await Promise.allSettled([
    rtdbAdminPut(`schools/${safeSchoolId}/device_alerts/${alertId}`, alertRecord),
    upsertKvDocInSupabase(`schools/${safeSchoolId}/device_alerts/${alertId}`, alertRecord, safeSchoolId),
  ]);
  return true;
}

export async function bindDeviceSessionHandler(
  body: Record<string, any>,
  caller: AuthenticatedCaller | null
): Promise<{ status: number; body: Record<string, any> }> {
  if (!caller) {
    return { status: 401, body: { ok: false, error: "Authentication required" } };
  }

  const deviceId = String(body?.deviceId || "").trim();
  if (!isValidHardwareDeviceId(deviceId)) {
    return { status: 400, body: { ok: false, error: "Valid Android hardware deviceId required" } };
  }

  const sanitizedUser = sanitizeSessionUserSnapshot(body?.user);
  if (!sanitizedUser) {
    return { status: 400, body: { ok: false, error: "Valid user profile required" } };
  }

  const requestedRole = String(sanitizedUser.role || "").trim().toUpperCase();
  const isPrivilegedRole =
    requestedRole === "SUPERADMIN" ||
    requestedRole === "SUPER_ADMIN" ||
    requestedRole === "ADMIN" ||
    isSchoolAdminRoleValue(requestedRole);

  if (caller.isAnonymous) {
    // Anonymous Firebase sessions are allowed ONLY for student/teacher/driver portal sessions, never Admin/SuperAdmin
    if (isPrivilegedRole) {
      return { status: 403, body: { ok: false, error: "Verified sign-in required for admin session binding" } };
    }
    if (!sanitizedUser.schoolId && !sanitizedUser.studentId && !sanitizedUser.teacherId && !sanitizedUser.driverId) {
      return { status: 403, body: { ok: false, error: "School membership required" } };
    }
  } else if (!caller.isSuperAdmin) {
    const ownsUser =
      sanitizedUser.uid === caller.uid ||
      sanitizedUser.id === caller.uid ||
      sanitizedUser.linkedGoogleUid === caller.uid ||
      (caller.studentId && sanitizedUser.studentId === caller.studentId) ||
      (Array.isArray(caller.studentIds) && sanitizedUser.studentId && caller.studentIds.includes(sanitizedUser.studentId));
    if (!ownsUser) {
      return { status: 403, body: { ok: false, error: "Cannot bind another user's session" } };
    }
    if (requestedRole === "SUPERADMIN" || requestedRole === "SUPER_ADMIN") {
      return { status: 403, body: { ok: false, error: "Not authorized for superadmin binding" } };
    }
  }

  const nowIso = new Date().toISOString();
  const schoolId = sanitizePathSegment(sanitizedUser.schoolId || caller.schoolId || "");
  const record = {
    deviceId,
    uid: sanitizedUser.uid,
    authUid: caller.uid,
    isAnonymousAuth: Boolean(caller.isAnonymous),
    schoolId,
    role: requestedRole || caller.role || "STUDENT",
    ...(sanitizedUser.studentId ? { studentId: sanitizedUser.studentId } : {}),
    ...(Array.isArray(sanitizedUser.studentIds) && sanitizedUser.studentIds.length > 0
      ? { studentIds: sanitizedUser.studentIds }
      : {}),
    platform: "android_native",
    revoked: false,
    user: sanitizedUser,
    updatedAt: nowIso,
  };

  await Promise.allSettled([
    rtdbAdminPut(`device_sessions/${deviceId}`, record),
    upsertKvDocInSupabase(`device_sessions/${deviceId}`, record, schoolId || undefined),
  ]);

  return { status: 200, body: { ok: true, deviceId, schoolId } };
}

export async function restoreDeviceSessionHandler(
  body: Record<string, any>,
  clientIp: string
): Promise<{ status: number; body: Record<string, any> }> {
  const deviceId = String(body?.deviceId || "").trim();
  if (!isValidHardwareDeviceId(deviceId)) {
    return { status: 400, body: { ok: false, error: "Valid Android hardware deviceId required" } };
  }

  const rateKey = `${clientIp}:${deviceId}`;
  if (!checkRestoreRateLimit(rateKey)) {
    return { status: 429, body: { ok: false, error: "Too many restore attempts. Please wait." } };
  }

  const record =
    (await rtdbAdminFetch<any>(`device_sessions/${deviceId}`)) ||
    (await getKvDocFromSupabase<any>(`device_sessions/${deviceId}`));

  if (!record || typeof record !== "object") {
    return { status: 404, body: { ok: false, error: "No saved device session" } };
  }
  if (record.revoked === true) {
    return { status: 403, body: { ok: false, error: "Device session logged out" } };
  }

  const restoredUser = sanitizeSessionUserSnapshot(record.user);
  if (!restoredUser) {
    return { status: 404, body: { ok: false, error: "Saved session is empty" } };
  }

  const schoolIdHint = sanitizePathSegment(body?.schoolIdHint);
  const recordSchoolId = sanitizePathSegment(record.schoolId || restoredUser.schoolId);
  const isSuper = String(restoredUser.role || "").toUpperCase() === "SUPERADMIN";
  if (schoolIdHint && recordSchoolId && !isSuper && schoolIdHint !== recordSchoolId) {
    return { status: 403, body: { ok: false, error: "Session belongs to another school" } };
  }

  let uninstallGuardPinHash = "";
  let uninstallPinRequired = true;
  if (recordSchoolId) {
    const schoolDoc =
      (await getKvDocFromSupabase<any>(`schools/${recordSchoolId}`)) ||
      (await rtdbAdminFetch<any>(`schools/${recordSchoolId}/info`)) ||
      (await rtdbAdminFetch<any>(`schools_profiles/${recordSchoolId}`));
    if (schoolDoc && typeof schoolDoc === "object") {
      uninstallGuardPinHash = String(schoolDoc.uninstallGuardPinHash || "").trim();
      uninstallPinRequired = schoolDoc.uninstallPinRequired !== false;
    }
  }

  const studentIds = Array.from(
    new Set<string>([
      ...(Array.isArray(restoredUser.studentIds) ? restoredUser.studentIds.map((x: any) => String(x || "").trim()) : []),
      ...(Array.isArray(record.studentIds) ? record.studentIds.map((x: any) => String(x || "").trim()) : []),
      ...(restoredUser.studentId ? [String(restoredUser.studentId).trim()] : []),
      ...(record.studentId ? [String(record.studentId).trim()] : []),
    ].filter(Boolean))
  ).slice(0, 20);

  const restoredRole = String(restoredUser.role || record.role || "STUDENT").trim().toUpperCase();
  const resolvedUid = String(record.authUid || restoredUser.uid || restoredUser.id || "").trim();
  const isNonAdminSchoolPortal =
    !isSuper &&
    !isSchoolAdminRoleValue(restoredRole) &&
    restoredRole !== "ADMIN" &&
    restoredRole !== "SUPER_ADMIN" &&
    Boolean(recordSchoolId) &&
    Boolean(restoredUser.studentId || restoredUser.teacherId || restoredUser.driverId || studentIds.length > 0);
  const canIssueVerifiedToken = !isSuper && Boolean(resolvedUid) && (!record.isAnonymousAuth || isNonAdminSchoolPortal);

  const customToken = canIssueVerifiedToken
    ? mintFirebaseCustomToken(resolvedUid, {
        role: restoredRole || "STUDENT",
        ...(recordSchoolId ? { schoolId: recordSchoolId } : {}),
        ...(restoredUser.studentId || studentIds[0] ? { studentId: restoredUser.studentId || studentIds[0] } : {}),
        ...(studentIds.length > 0 ? { studentIds } : {}),
      })
    : null;

  const isSilentRefresh = Boolean(body?.silentRefresh);
  const nowMs = Date.now();
  const lastRestoredMs = Number(record.lastRestoredAlertAtMs || 0);
  const patchPayload = {
    lastRestoredAt: new Date(nowMs).toISOString(),
    ...(!isSilentRefresh && nowMs - lastRestoredMs > 60_000 ? { lastRestoredAlertAtMs: nowMs } : {}),
  };

  const backgroundTasks: Promise<any>[] = [
    rtdbAdminPatch(`device_sessions/${deviceId}`, patchPayload),
    patchKvDocInSupabase(`device_sessions/${deviceId}`, patchPayload, recordSchoolId || undefined),
  ];
  if (canIssueVerifiedToken && recordSchoolId) {
    backgroundTasks.push(
      syncSchoolUserRecordServer({
        uid: resolvedUid,
        schoolId: recordSchoolId,
        role: restoredRole || "STUDENT",
        name: restoredUser.name,
        email: restoredUser.email,
        studentId: restoredUser.studentId || studentIds[0],
        teacherId: restoredUser.teacherId,
        driverId: restoredUser.driverId,
      })
    );
  }

  if (!isSilentRefresh && recordSchoolId && nowMs - lastRestoredMs > 60_000) {
    backgroundTasks.push(
      logSchoolDeviceAlert({
        schoolId: recordSchoolId,
        type: "CLEAR_DATA_RECONNECTED",
        severity: "info",
        title: "Clear Data Detected — Auto Reconnected",
        message: `${restoredUser.name || "User"} (${restoredUser.role || "USER"}) ka local app data clear hua tha, hardware device ID se account auto-reconnect ho gaya.`,
        deviceId,
        userId: restoredUser.id,
        userName: restoredUser.name,
        userRole: restoredUser.role,
        studentId: restoredUser.studentId,
        platform: "android_native",
        atMs: nowMs,
      })
    );
  }
  await Promise.allSettled(backgroundTasks);

  const appSessionToken =
    !isSuper && resolvedUid
      ? mintAppSessionToken({
          uid: resolvedUid,
          email: String(restoredUser.email || "").trim().toLowerCase(),
          emailVerified: canIssueVerifiedToken || !record.isAnonymousAuth,
          role: restoredRole || "STUDENT",
          schoolId: recordSchoolId,
          studentId: String(restoredUser.studentId || studentIds[0] || "").trim(),
          studentIds,
          isAnonymous: canIssueVerifiedToken ? false : Boolean(record.isAnonymousAuth),
          provider: "device_restore",
          scope: "portal",
        })
      : null;

  return {
    status: 200,
    body: {
      ok: true,
      user: restoredUser,
      ...(customToken ? { customToken } : {}),
      ...(appSessionToken ? { appSessionToken } : {}),
      uninstallGuardPinHash,
      uninstallPinRequired,
    },
  };
}

export async function revokeDeviceSessionHandler(
  body: Record<string, any>,
  caller: AuthenticatedCaller | null
): Promise<{ status: number; body: Record<string, any> }> {
  const deviceId = String(body?.deviceId || "").trim();
  if (!isValidHardwareDeviceId(deviceId)) {
    return { status: 400, body: { ok: false, error: "Valid hardware deviceId required" } };
  }
  if (!caller) {
    return { status: 401, body: { ok: false, error: "Authentication required to revoke device session" } };
  }

  const existing =
    (await rtdbAdminFetch<any>(`device_sessions/${deviceId}`)) ||
    (await getKvDocFromSupabase<any>(`device_sessions/${deviceId}`));

  if (existing && typeof existing === "object") {
    const owns =
      caller.isSuperAdmin ||
      existing.authUid === caller.uid ||
      existing.uid === caller.uid ||
      Boolean(existing.isAnonymousAuth && caller.isAnonymous);
    if (!owns) {
      return { status: 403, body: { ok: false, error: "Not authorized to revoke this device session" } };
    }
  }

  const patchPayload = {
    revoked: true,
    revokedAt: new Date().toISOString(),
  };

  await Promise.allSettled([
    rtdbAdminPatch(`device_sessions/${deviceId}`, patchPayload),
    patchKvDocInSupabase(`device_sessions/${deviceId}`, patchPayload),
  ]);

  return { status: 200, body: { ok: true, revoked: true } };
}

export async function reportDeviceAlertsHandler(
  body: Record<string, any>,
  caller: AuthenticatedCaller | null
): Promise<{ status: number; body: Record<string, any> }> {
  if (!caller) {
    return { status: 401, body: { ok: false, error: "Authentication required" } };
  }

  const schoolId = sanitizePathSegment(body?.schoolId || caller.schoolId);
  if (!schoolId) {
    return { status: 400, body: { ok: false, error: "schoolId is required" } };
  }

  const deviceId = String(body?.deviceId || "").trim();
  const attempts = Array.isArray(body?.attempts) ? body.attempts.slice(0, 10) : [];
  if (attempts.length === 0) {
    return { status: 200, body: { ok: true, recorded: 0 } };
  }

  const userName = String(body?.userName || "").trim().slice(0, 100);
  const userRole = String(body?.userRole || (caller.isAnonymous ? "STUDENT" : caller.role)).trim().slice(0, 40);
  const userId = String(body?.userId || caller.uid).trim().slice(0, 120);
  const studentId = String(body?.studentId || caller.studentId || "").trim().slice(0, 120);

  let recorded = 0;
  for (const item of attempts) {
    const reason = String(item?.reason || "Uninstall / Tamper Attempt").trim().slice(0, 140);
    const atMs = Number(item?.atMs || Date.now());
    const ok = await logSchoolDeviceAlert({
      schoolId,
      type: reason.toLowerCase().includes("admin") ? "DEVICE_ADMIN_DISABLED" : "TAMPER_ATTEMPT",
      severity: "high",
      title: `Guard Blocked: ${reason}`,
      message: `${userName || "User"} (${userRole}) ke phone par "${reason}" try kiya gaya — Uninstall Guard ne block kar diya.`,
      deviceId,
      userId,
      userName,
      userRole,
      studentId,
      platform: "android_native",
      atMs,
    });
    if (ok) recorded++;
  }

  return { status: 200, body: { ok: true, recorded } };
}

export async function listSchoolDeviceAlertsHandler(
  schoolIdRaw: string,
  caller: AuthenticatedCaller | null
): Promise<{ status: number; body: Record<string, any> }> {
  if (!caller || caller.isAnonymous) {
    return { status: 401, body: { ok: false, error: "School staff authentication required" } };
  }
  const schoolId = sanitizePathSegment(schoolIdRaw);
  if (!schoolId) {
    return { status: 400, body: { ok: false, error: "Valid schoolId required" } };
  }
  if (!(await isAuthorizedSchoolStaff(caller, schoolId))) {
    return { status: 403, body: { ok: false, error: "Not authorized to view school device alerts" } };
  }

  const rawMap = await rtdbAdminFetch<Record<string, any>>(`schools/${schoolId}/device_alerts`);
  const list = rawMap && typeof rawMap === "object"
    ? Object.values(rawMap)
        .filter((x) => x && typeof x === "object")
        .sort((a: any, b: any) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
        .slice(0, 50)
    : [];

  return { status: 200, body: { ok: true, alerts: list } };
}

export async function clearSchoolDeviceAlertsHandler(
  schoolIdRaw: string,
  caller: AuthenticatedCaller | null
): Promise<{ status: number; body: Record<string, any> }> {
  if (!caller || caller.isAnonymous) {
    return { status: 401, body: { ok: false, error: "School Admin authentication required" } };
  }
  const schoolId = sanitizePathSegment(schoolIdRaw);
  if (!schoolId) {
    return { status: 400, body: { ok: false, error: "Valid schoolId required" } };
  }
  if (!(await isAuthorizedSchoolAdmin(caller, schoolId))) {
    return { status: 403, body: { ok: false, error: "Only School Admin can clear device alerts" } };
  }

  await Promise.allSettled([
    rtdbAdminDelete(`schools/${schoolId}/device_alerts`),
    deleteKvCollectionFromSupabase(`schools/${schoolId}/device_alerts`),
  ]);
  return { status: 200, body: { ok: true } };
}
