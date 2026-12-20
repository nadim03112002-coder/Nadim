export function normalizeSchoolDomain(raw?: string | null): string {
  const input = String(raw || "").trim().toLowerCase();
  if (!input) return "";
  try {
    const withProto = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const u = new URL(withProto);
    return u.hostname.toLowerCase().replace(/^www\./, "").trim();
  } catch {
    return input
      .replace(/^https?:\/\//i, "")
      .split("/")[0]
      .split("?")[0]
      .split("#")[0]
      .split(":")[0]
      .toLowerCase()
      .replace(/^www\./, "")
      .trim();
  }
}

export function extractHostnameFromOrigin(originOrHost?: string | null): string {
  return normalizeSchoolDomain(originOrHost);
}

export function extractSchoolDomainsList(school?: {
  customDomain?: string | null;
  customDomains?: string[] | null;
} | null): string[] {
  if (!school) return [];
  const out = new Set<string>();
  const addRaw = (val?: string | null) => {
    String(val || "")
      .split(/[,\s]+/)
      .map((part) => normalizeSchoolDomain(part))
      .filter(Boolean)
      .forEach((d) => out.add(d));
  };
  addRaw(school.customDomain);
  if (Array.isArray(school.customDomains)) {
    school.customDomains.forEach((d) => addRaw(d));
  }
  return Array.from(out);
}

export function matchesSchoolDomain(
  school: { customDomain?: string | null; customDomains?: string[] | null } | null | undefined,
  hostnameOrOrigin?: string | null
): boolean {
  const target = normalizeSchoolDomain(hostnameOrOrigin);
  if (!target) return false;
  const domains = extractSchoolDomainsList(school);
  return domains.includes(target);
}

export function findSchoolByDomain<
  T extends { customDomain?: string | null; customDomains?: string[] | null }
>(schools: T[], hostnameOrOrigin?: string | null): T | undefined {
  const target = normalizeSchoolDomain(hostnameOrOrigin);
  if (!target || !Array.isArray(schools)) return undefined;
  return schools.find((s) => matchesSchoolDomain(s, target));
}

export const DEFAULT_VERIFIED_ANDROID_PACKAGE_ID = "app.lifemaker.school";

export function buildAndroidPackageId(opts: {
  customPackageId?: string | null;
  schoolCode?: string | null;
  schoolName?: string | null;
  schoolId?: string | null;
  preferUniqueSlug?: boolean;
}): string {
  const explicit = String(opts.customPackageId || "").trim().toLowerCase();
  if (/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/.test(explicit)) {
    return explicit;
  }
  if (!opts.preferUniqueSlug) {
    return DEFAULT_VERIFIED_ANDROID_PACKAGE_ID;
  }
  const rawSlug = String(opts.schoolCode || opts.schoolName || opts.schoolId || "school")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  let cleanSlug = rawSlug.slice(0, 22);
  if (!cleanSlug || !/^[a-z]/.test(cleanSlug)) {
    cleanSlug = `s${cleanSlug || "school"}`.slice(0, 22);
  }
  return `app.lifemaker.${cleanSlug}`;
}
