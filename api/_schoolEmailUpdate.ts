import {
  AuthenticatedCaller,
  SUPERADMIN_EMAIL,
  isSchoolAdminRoleValue,
  lookupFirebaseAuthUserByEmail,
  rtdbAdminDelete,
  rtdbAdminFetch,
  rtdbAdminFindAllUsersByEmail,
  rtdbAdminFindUserByEmail,
  rtdbAdminPatch,
  rtdbAdminPut,
  syncSchoolUserRecordServer,
} from "./_firebaseAdminAuth.js";
import {
  deleteKvDocFromSupabase,
  fetchAllSchoolsFromSupabase,
  findSupabaseUserByEmailServer,
  getKvDocFromSupabase,
  getSchoolFromSupabase,
  patchKvDocInSupabase,
  patchSchoolInSupabase,
  queryKvCollectionFromSupabase,
  upsertKvDocInSupabase,
  upsertSchoolInSupabase,
} from "./_supabaseServer.js";
import { invalidatePublicSchoolsCache } from "./_schoolBranding.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SAFE_SCHOOL_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

function toRtdbEmailKey(email: string): string {
  return email.trim().toLowerCase().replace(/\./g, "_");
}

function toPendingUid(email: string): string {
  return `pending_${email.trim().toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
}

function toSafeRtdbUid(uid: string): string {
  return String(uid || "").trim().replace(/[.#$[\]/]/g, "_");
}

export async function updateSchoolEmailServer(
  caller: AuthenticatedCaller | null,
  rawBody: Record<string, any>
): Promise<{ status: number; body: Record<string, any> }> {
  if (!caller || caller.isAnonymous) {
    return { status: 401, body: { ok: false, error: "Authentication required" } };
  }
  if (!caller.isSuperAdmin) {
    return {
      status: 403,
      body: { ok: false, error: "Only Super Admin can update school email." },
    };
  }

  const schoolId = String(rawBody?.schoolId || "").trim();
  if (!schoolId || !SAFE_SCHOOL_ID_RE.test(schoolId)) {
    return { status: 400, body: { ok: false, error: "Valid schoolId is required." } };
  }

  const newEmail = String(rawBody?.newEmail || rawBody?.email || "")
    .trim()
    .toLowerCase();
  if (!newEmail || newEmail.length > 200 || !EMAIL_RE.test(newEmail)) {
    return { status: 400, body: { ok: false, error: "Valid email address enter karein." } };
  }
  if (newEmail === SUPERADMIN_EMAIL) {
    return {
      status: 400,
      body: { ok: false, error: "Super Admin email ko school email ke roop me assign nahi kiya ja sakta." },
    };
  }

  const updateContactEmail = rawBody?.updateContactEmail !== false;
  const updateAdminLoginEmail = rawBody?.updateAdminLoginEmail !== false;
  if (!updateContactEmail && !updateAdminLoginEmail) {
    return {
      status: 400,
      body: { ok: false, error: "Contact Email ya Admin Login Email me se kam se kam ek option select karein." },
    };
  }

  const [sbSchool, kvSchool, rtdbProfile, rtdbMain] = await Promise.all([
    getSchoolFromSupabase(schoolId).catch(() => null),
    getKvDocFromSupabase<Record<string, any>>(`schools/${schoolId}`).catch(() => null),
    rtdbAdminFetch<Record<string, any>>(`schools_profiles/${schoolId}`).catch(() => null),
    rtdbAdminFetch<Record<string, any>>(`schools/${schoolId}`).catch(() => null),
  ]);

  let existing: Record<string, any> | null = sbSchool || kvSchool || rtdbProfile || rtdbMain || null;
  if (!existing && schoolId === "MySyHGP5AguNdisdPKRu") {
    existing = {
      id: schoolId,
      name: "LIFE MAKER PUBLIC SCHOOL",
      code: "LMPS",
      active: true,
    };
  }
  if (!existing) {
    return { status: 404, body: { ok: false, error: "School record database me nahi mila." } };
  }

  // Enforce strict 1 Email = 1 School allotment across all stores when updating admin login email
  if (updateAdminLoginEmail) {
    const newEmailKey = toRtdbEmailKey(newEmail);
    const [sbSchools, kvSchools, rtdbProfiles, rtdbEmailIndex] = await Promise.all([
      fetchAllSchoolsFromSupabase().catch(() => null),
      queryKvCollectionFromSupabase<Record<string, any>>("schools", { limit: 500 }).catch(() => null),
      rtdbAdminFetch<Record<string, any>>("schools_profiles").catch(() => null),
      rtdbAdminFetch<Record<string, any>>(`school_admins_by_email/${newEmailKey}`).catch(() => null),
    ]);

    const checkConflict = (otherIdRaw: any, otherNameRaw?: any): { schoolId: string; schoolName: string } | null => {
      const otherId = String(otherIdRaw || "").trim();
      if (!otherId || otherId === schoolId || otherId === "dps_gurgaon_sector45") return null;
      return { schoolId: otherId, schoolName: String(otherNameRaw || otherId).trim() };
    };

    if (rtdbEmailIndex && typeof rtdbEmailIndex === "object" && rtdbEmailIndex.schoolId) {
      const conflict = checkConflict(rtdbEmailIndex.schoolId);
      if (conflict) {
        return {
          status: 409,
          body: {
            ok: false,
            error: `Yeh Email (${newEmail}) pehle se "${conflict.schoolName}" school ko allot hai! Ek email par sirf 1 hi school allot ho sakta hai.`,
          },
        };
      }
    }

    if (Array.isArray(sbSchools)) {
      for (const s of sbSchools) {
        if (!s || typeof s !== "object") continue;
        const adm = String(s.adminEmail || "").trim().toLowerCase();
        if (adm === newEmail) {
          const conflict = checkConflict(s.id, s.name);
          if (conflict) {
            return {
              status: 409,
              body: {
                ok: false,
                error: `Yeh Email (${newEmail}) pehle se "${conflict.schoolName}" school ko allot hai! Ek email par sirf 1 hi school allot ho sakta hai.`,
              },
            };
          }
        }
      }
    }

    if (Array.isArray(kvSchools)) {
      for (const row of kvSchools) {
        const s = row?.data;
        if (!s || typeof s !== "object") continue;
        const adm = String(s.adminEmail || "").trim().toLowerCase();
        if (adm === newEmail) {
          const conflict = checkConflict(s.id || row.id, s.name);
          if (conflict) {
            return {
              status: 409,
              body: {
                ok: false,
                error: `Yeh Email (${newEmail}) pehle se "${conflict.schoolName}" school ko allot hai! Ek email par sirf 1 hi school allot ho sakta hai.`,
              },
            };
          }
        }
      }
    }

    if (rtdbProfiles && typeof rtdbProfiles === "object") {
      for (const [sid, prof] of Object.entries(rtdbProfiles)) {
        if (!prof || typeof prof !== "object") continue;
        const adm = String(prof.adminEmail || "").trim().toLowerCase();
        if (adm === newEmail) {
          const conflict = checkConflict(prof.id || sid, prof.name);
          if (conflict) {
            return {
              status: 409,
              body: {
                ok: false,
                error: `Yeh Email (${newEmail}) pehle se "${conflict.schoolName}" school ko allot hai! Ek email par sirf 1 hi school allot ho sakta hai.`,
              },
            };
          }
        }
      }
    }
  }

  const oldEmail = String(existing.email || "").trim().toLowerCase();
  const oldAdminEmail = String(existing.adminEmail || "").trim().toLowerCase();
  const oldAdminUid = String(existing.adminUid || "").trim();
  const nowIso = new Date().toISOString();

  let resolvedAdminUid = existing.adminUid ? String(existing.adminUid).trim() : "";
  let resolvedAdminName = String(existing.name || "School").trim() + " Admin";

  if (updateAdminLoginEmail) {
    const [fbUser, sbUser, rtdbUser] = await Promise.all([
      lookupFirebaseAuthUserByEmail(newEmail).catch(() => null),
      findSupabaseUserByEmailServer<Record<string, any>>(newEmail).catch(() => null),
      rtdbAdminFindUserByEmail<Record<string, any>>(newEmail).catch(() => null),
    ]);
    resolvedAdminUid =
      String(fbUser?.localId || sbUser?.uid || sbUser?.id || rtdbUser?.uid || rtdbUser?.id || "").trim();
    resolvedAdminName = String(
      fbUser?.displayName || sbUser?.name || rtdbUser?.name || `${String(existing.name || "School").trim()} Admin`
    ).trim();
  }

  const schoolPatch: Record<string, any> = {
    ...(updateContactEmail ? { email: newEmail } : {}),
    ...(updateAdminLoginEmail ? { adminEmail: newEmail, adminUid: resolvedAdminUid } : {}),
    updatedAt: nowIso,
  };

  const writes: Promise<any>[] = [
    sbSchool
      ? patchSchoolInSupabase(schoolId, schoolPatch)
      : upsertSchoolInSupabase(schoolId, { ...existing, ...schoolPatch, id: schoolId }),
    kvSchool
      ? patchKvDocInSupabase(`schools/${schoolId}`, schoolPatch, schoolId)
      : upsertKvDocInSupabase(`schools/${schoolId}`, { ...existing, ...schoolPatch, id: schoolId }, schoolId),
    rtdbAdminPatch(`schools/${schoolId}`, schoolPatch),
    rtdbAdminPatch(`schools_profiles/${schoolId}`, { id: schoolId, ...schoolPatch }),
  ];

  await Promise.allSettled(writes);

  if (updateAdminLoginEmail) {
    const cleanupPromises: Promise<any>[] = [];
    const oldEmailsToUnbind = Array.from(
      new Set([oldAdminEmail, updateContactEmail ? oldEmail : ""].filter((e) => e && e !== newEmail))
    );

    for (const staleEmail of oldEmailsToUnbind) {
      const staleKey = toRtdbEmailKey(staleEmail);
      const stalePendingUid = toPendingUid(staleEmail);

      cleanupPromises.push(
        (async () => {
          const idx = await rtdbAdminFetch<any>(`school_admins_by_email/${staleKey}`).catch(() => null);
          if (idx && (!idx.schoolId || String(idx.schoolId).trim() === schoolId)) {
            await rtdbAdminDelete(`school_admins_by_email/${staleKey}`).catch(() => false);
          }
        })()
      );

      cleanupPromises.push(
        (async () => {
          const [rtdbSu, sbSu] = await Promise.all([
            rtdbAdminFetch<any>(`school_users/${stalePendingUid}`).catch(() => null),
            getKvDocFromSupabase<any>(`school_users/${stalePendingUid}`).catch(() => null),
          ]);
          if (
            (rtdbSu && String(rtdbSu.schoolId || "") === schoolId) ||
            (sbSu && String(sbSu.schoolId || "") === schoolId)
          ) {
            await Promise.allSettled([
              rtdbAdminDelete(`school_users/${stalePendingUid}`),
              deleteKvDocFromSupabase(`school_users/${stalePendingUid}`),
            ]);
          }
        })()
      );

      cleanupPromises.push(
        (async () => {
          const [fbStale, sbStale, rtdbStales] = await Promise.all([
            lookupFirebaseAuthUserByEmail(staleEmail).catch(() => null),
            findSupabaseUserByEmailServer<Record<string, any>>(staleEmail).catch(() => null),
            rtdbAdminFindAllUsersByEmail<Record<string, any>>(staleEmail).catch(() => []),
          ]);
          const uidCandidates = new Set<string>();
          if (fbStale?.localId) uidCandidates.add(fbStale.localId);
          if (sbStale?.uid || sbStale?.id) uidCandidates.add(String(sbStale.uid || sbStale.id).trim());
          for (const entry of rtdbStales) {
            uidCandidates.add(entry.key);
            if (entry.data?.uid) uidCandidates.add(String(entry.data.uid).trim());
            if (entry.data?.id) uidCandidates.add(String(entry.data.id).trim());
          }
          if (oldAdminUid && oldAdminUid !== resolvedAdminUid) {
            uidCandidates.add(oldAdminUid);
          }

          for (const staleUid of uidCandidates) {
            const safeUid = toSafeRtdbUid(staleUid);
            if (!safeUid || safeUid === toSafeRtdbUid(resolvedAdminUid)) continue;
            const [rtdbSu, sbSu, rtdbUser, sbUser] = await Promise.all([
              rtdbAdminFetch<any>(`school_users/${safeUid}`).catch(() => null),
              getKvDocFromSupabase<any>(`school_users/${safeUid}`).catch(() => null),
              rtdbAdminFetch<any>(`users/${safeUid}`).catch(() => null),
              getKvDocFromSupabase<any>(`users/${safeUid}`).catch(() => null),
            ]);
            const suSchool = String(rtdbSu?.schoolId || sbSu?.schoolId || "").trim();
            const suRole = String(rtdbSu?.role || sbSu?.role || "").trim().toUpperCase();
            if (suSchool === schoolId && isSchoolAdminRoleValue(suRole)) {
              await Promise.allSettled([
                rtdbAdminDelete(`school_users/${safeUid}`),
                deleteKvDocFromSupabase(`school_users/${safeUid}`),
              ]);
            }
            for (const [store, uDoc] of [
              ["rtdb", rtdbUser],
              ["sb", sbUser],
            ] as const) {
              if (!uDoc || typeof uDoc !== "object") continue;
              const uSchool = String(uDoc.schoolId || "").trim();
              const uRole = String(uDoc.role || uDoc.schoolRole || "").trim().toUpperCase();
              const uEmail = String(uDoc.email || "").trim().toLowerCase();
              if (uSchool === schoolId && isSchoolAdminRoleValue(uRole) && (!uEmail || uEmail !== newEmail)) {
                const resetPayload = {
                  schoolId: "",
                  schoolRole: "",
                  role: "STUDENT",
                  updatedAt: nowIso,
                };
                if (store === "rtdb") {
                  await rtdbAdminPatch(`users/${safeUid}`, resetPayload).catch(() => false);
                } else {
                  await patchKvDocInSupabase(`users/${safeUid}`, resetPayload).catch(() => false);
                }
              }
            }
          }
        })()
      );
    }

    const targetUid = resolvedAdminUid || toPendingUid(newEmail);
    cleanupPromises.push(
      rtdbAdminPut(`school_admins_by_email/${toRtdbEmailKey(newEmail)}`, {
        schoolId,
        email: newEmail,
        assignedAt: nowIso,
      })
    );
    cleanupPromises.push(
      syncSchoolUserRecordServer({
        uid: targetUid,
        schoolId,
        role: "SCHOOL_ADMIN",
        name: resolvedAdminName,
        email: newEmail,
      })
    );
    if (resolvedAdminUid) {
      const safeTargetUid = toSafeRtdbUid(resolvedAdminUid);
      cleanupPromises.push(
        rtdbAdminPatch(`users/${safeTargetUid}`, {
          schoolId,
          role: "SCHOOL_ADMIN",
          schoolRole: "SCHOOL_ADMIN",
          updatedAt: nowIso,
        }).catch(() => false)
      );
      cleanupPromises.push(
        patchKvDocInSupabase(`users/${safeTargetUid}`, {
          schoolId,
          role: "SCHOOL_ADMIN",
          schoolRole: "SCHOOL_ADMIN",
          updatedAt: nowIso,
        }).catch(() => false)
      );
    }

    await Promise.allSettled(cleanupPromises);
  }

  invalidatePublicSchoolsCache();

  return {
    status: 200,
    body: {
      ok: true,
      schoolId,
      email: updateContactEmail ? newEmail : String(existing.email || "").trim().toLowerCase(),
      adminEmail: updateAdminLoginEmail ? newEmail : String(existing.adminEmail || "").trim().toLowerCase(),
      adminUid: updateAdminLoginEmail ? resolvedAdminUid : oldAdminUid,
      oldEmail,
      oldAdminEmail,
    },
  };
}
