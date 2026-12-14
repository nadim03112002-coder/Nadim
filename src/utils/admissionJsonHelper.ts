import type { SchoolClass, SeniorStream } from "../school-types";
import { sanitizeIndianPhoneInput } from "./schoolReferralSiblingEngine";

export interface JsonHelperFieldEntry {
  id: string;
  path: string;
  label: string;
  value: string;
  normalizedKey: string;
  isImportant: boolean;
  isNumericId: boolean;
  autoMappedTo?: string;
}

export interface MappedAdmissionValues {
  studentName?: string;
  fatherName?: string;
  motherName?: string;
  dateOfBirth?: string;
  gender?: "male" | "female" | "other";
  classId?: string;
  classNameMatched?: string;
  stream?: SeniorStream;
  rollNo?: string;
  admissionNo?: string;
  admissionDate?: string;
  bloodGroup?: string;
  category?: string;
  religion?: string;
  nationality?: string;
  apaarId?: string;
  aadhaarNo?: string;
  birthCertificateNo?: string;
  fatherOccupation?: string;
  fatherQualification?: string;
  fatherAadhaar?: string;
  fatherPhone?: string;
  fatherWhatsapp?: string;
  motherOccupation?: string;
  motherQualification?: string;
  motherAadhaar?: string;
  motherPhone?: string;
  motherWhatsapp?: string;
  phone?: string;
  whatsappNo?: string;
  email?: string;
  annualIncome?: string;
  identificationMark?: string;
  medicalHistory?: string;
  emergencyContact?: string;
  emergencyPhone?: string;
  emergencyRelation?: string;
  emergencyWhatsapp?: string;
  address?: string;
  correspondenceAddress?: string;
  city?: string;
  pincode?: string;
  previousSchool?: string;
  previousClass?: string;
  previousMarks?: string;
  previousBoard?: string;
  previousTcNo?: string;
  previousTcDate?: string;
  usesBus?: boolean;
  busRoute?: string;
  busStop?: string;
  bankAccountName?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  photoUrl?: string;
}

export interface ParsedAdmissionJsonResult {
  records: Record<string, unknown>[];
  rawText: string;
}

const normalizeKey = (raw: string): string =>
  String(raw || "")
    .toLowerCase()
    .replace(/\[\d+\]/g, "")
    .replace(/[^a-z0-9\u0900-\u097f]/g, "");

const humanizeKey = (path: string): string => {
  const leaf = path.split(".").slice(-2).join(" › ");
  return leaf
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function parseAdmissionJsonText(rawText: string): ParsedAdmissionJsonResult {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) {
    throw new Error("JSON खाली है। कृपया .json फ़ाइल चुनें या JSON पेस्ट करें।");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err: any) {
    throw new Error(
      `अमान्य JSON फॉर्मेट: ${err?.message || "कृपया सही JSON { ... } या [ ... ] डालें।"}`
    );
  }

  const records = extractJsonRecords(parsed);
  if (records.length === 0) {
    throw new Error("JSON में कोई छात्र डेटा ऑब्जेक्ट नहीं मिला।");
  }

  return { records, rawText: trimmed };
}

export function extractJsonRecords(parsed: unknown): Record<string, unknown>[] {
  if (Array.isArray(parsed)) {
    return parsed.filter(isPlainObject);
  }
  if (!isPlainObject(parsed)) {
    return [];
  }

  const arrayContainerKeys = [
    "students",
    "records",
    "applications",
    "admissions",
    "items",
    "rows",
    "list",
    "data",
  ];
  for (const key of arrayContainerKeys) {
    const val = parsed[key];
    if (Array.isArray(val)) {
      const objs = val.filter(isPlainObject);
      if (objs.length > 0) return objs;
    }
  }

  const singleWrapperKeys = ["student", "application", "admission", "record", "data", "profile"];
  for (const key of singleWrapperKeys) {
    const val = parsed[key];
    if (isPlainObject(val)) {
      return [{ ...parsed, ...val }];
    }
  }

  return [parsed];
}

export function flattenJsonRecord(
  record: Record<string, unknown>,
  maxDepth = 5
): Array<{ path: string; label: string; value: string; normalizedKey: string }> {
  const results: Array<{ path: string; label: string; value: string; normalizedKey: string }> = [];
  const seenPaths = new Set<string>();

  const walk = (node: unknown, prefix: string, depth: number) => {
    if (depth > maxDepth || node === null || node === undefined) return;
    if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
      const strVal = String(node).trim();
      if (!strVal) return;
      if (seenPaths.has(prefix)) return;
      seenPaths.add(prefix);
      results.push({
        path: prefix,
        label: humanizeKey(prefix),
        value: strVal,
        normalizedKey: normalizeKey(prefix),
      });
      return;
    }

    if (Array.isArray(node)) {
      const primitives = node.filter(
        (x) => typeof x === "string" || typeof x === "number" || typeof x === "boolean"
      );
      if (primitives.length > 0 && primitives.length === node.length) {
        const joined = primitives.map((x) => String(x).trim()).filter(Boolean).join(", ");
        if (joined && !seenPaths.has(prefix)) {
          seenPaths.add(prefix);
          results.push({
            path: prefix,
            label: humanizeKey(prefix),
            value: joined,
            normalizedKey: normalizeKey(prefix),
          });
        }
        return;
      }
      node.slice(0, 10).forEach((item, idx) => {
        walk(item, `${prefix}[${idx + 1}]`, depth + 1);
      });
      return;
    }

    if (isPlainObject(node)) {
      Object.entries(node).forEach(([k, v]) => {
        const nextPath = prefix ? `${prefix}.${k}` : k;
        walk(v, nextPath, depth + 1);
      });
    }
  };

  walk(record, "", 0);
  return results;
}

const normalizeDateValue = (raw?: string): string | undefined => {
  if (!raw) return undefined;
  const s = raw.trim();
  // YYYY-MM-DD or YYYY/MM/DD or ISO
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    const mm = Number(m);
    const dd = Number(d);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${y}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    }
  }
  return undefined;
};

const cleanAadhaar = (raw?: string): string | undefined => {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12) return digits;
  return raw.trim() || undefined;
};

const cleanPincode = (raw?: string): string | undefined => {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 6) return digits.slice(0, 6);
  return raw.trim() || undefined;
};

const normalizeGender = (raw?: string): "male" | "female" | "other" | undefined => {
  if (!raw) return undefined;
  const v = raw.trim().toLowerCase();
  if (["m", "male", "boy", "ladka", "purush", "son", "पुत्र", "बालक"].includes(v)) return "male";
  if (["f", "female", "girl", "ladki", "mahila", "daughter", "पुत्री", "बालिका"].includes(v)) return "female";
  if (["other", "o", "transgender", "अन्य"].includes(v)) return "other";
  return undefined;
};

const normalizeClassToken = (val: string): string => {
  const s = val
    .toLowerCase()
    .replace(/class|std|standard|grade|kaksha|section|sec|\(.*?\)/g, " ")
    .replace(/[^a-z0-9]/g, "")
    .trim();
  const romanMap: Record<string, string> = {
    i: "1",
    ii: "2",
    iii: "3",
    iv: "4",
    v: "5",
    vi: "6",
    vii: "7",
    viii: "8",
    ix: "9",
    x: "10",
    xi: "11",
    xii: "12",
  };
  if (romanMap[s]) return romanMap[s];
  if (s === "nur" || s === "nursery" || s === "nc" || s === "pg" || s === "playgroup") return "nursery";
  if (s === "lkg" || s === "kg1" || s === "lowkg") return "lkg";
  if (s === "ukg" || s === "kg2" || s === "uppkg" || s === "upperkg") return "ukg";
  return s.replace(/(st|nd|rd|th)$/i, "");
};

const matchClassFromPool = (rawClass: string | undefined, classes: SchoolClass[]): SchoolClass | undefined => {
  if (!rawClass || !classes || classes.length === 0) return undefined;
  const direct = classes.find(
    (c) =>
      c.id.toLowerCase() === rawClass.trim().toLowerCase() ||
      c.name.trim().toLowerCase() === rawClass.trim().toLowerCase()
  );
  if (direct) return direct;
  const targetTok = normalizeClassToken(rawClass);
  if (!targetTok) return undefined;
  return classes.find((c) => normalizeClassToken(c.name) === targetTok);
};

const normalizeCategory = (raw?: string): string | undefined => {
  if (!raw) return undefined;
  const u = raw.trim().toUpperCase();
  if (u === "GEN" || u === "GENERAL" || u === "UR" || u === "UNRESERVED") return "General";
  if (u === "OBC" || u === "BC" || u === "BC-1" || u === "BC-2" || u === "EBC") return "OBC";
  if (u === "SC") return "SC";
  if (u === "ST") return "ST";
  if (u === "EWS") return "EWS";
  return raw.trim();
};

const normalizeStream = (raw?: string): SeniorStream | undefined => {
  if (!raw) return undefined;
  const l = raw.trim().toLowerCase();
  if (l.includes("sci")) return "Science";
  if (l.includes("com")) return "Commerce";
  if (l.includes("art") || l.includes("human")) return "Arts";
  return undefined;
};

export function mapAdmissionRecord(
  record: Record<string, unknown>,
  availableClasses: SchoolClass[] = []
): {
  mapped: MappedAdmissionValues;
  entries: JsonHelperFieldEntry[];
  autoFilledFields: Array<{ key: keyof MappedAdmissionValues; label: string; value: string }>;
} {
  const flat = flattenJsonRecord(record);

  const pick = (candidates: string[], excludeSubstrings: string[] = []): { value: string; path: string } | undefined => {
    // 1. Exact leaf/full key match in candidate priority order
    for (const cand of candidates) {
      const candNorm = normalizeKey(cand);
      const exact = flat.find((f) => {
        const leafNorm = normalizeKey(f.path.split(".").pop() || f.path);
        const fullNorm = f.normalizedKey;
        if (excludeSubstrings.some((ex) => fullNorm.includes(ex))) return false;
        return leafNorm === candNorm || fullNorm === candNorm;
      });
      if (exact) return { value: exact.value, path: exact.path };
    }
    // 2. Partial suffix/contains match for longer descriptors
    for (const cand of candidates) {
      const candNorm = normalizeKey(cand);
      if (candNorm.length < 4) continue;
      const partial = flat.find((f) => {
        if (excludeSubstrings.some((ex) => f.normalizedKey.includes(ex))) return false;
        return f.normalizedKey.endsWith(candNorm);
      });
      if (partial) return { value: partial.value, path: partial.path };
    }
    return undefined;
  };

  const mapped: MappedAdmissionValues = {};
  const mappedPaths = new Map<string, string>();
  const autoFilledFields: Array<{ key: keyof MappedAdmissionValues; label: string; value: string }> = [];

  const assign = <K extends keyof MappedAdmissionValues>(
    key: K,
    displayLabel: string,
    val: MappedAdmissionValues[K] | undefined,
    sourcePath?: string
  ) => {
    if (val === undefined || val === null || val === "") return;
    mapped[key] = val;
    if (sourcePath) mappedPaths.set(sourcePath, displayLabel);
    autoFilledFields.push({
      key,
      label: displayLabel,
      value: String(val),
    });
  };

  const studentNameHit = pick(
    ["studentName", "fullName", "childName", "applicantName", "candidateName", "pupilName", "name", "naam", "chhatraName"],
    ["father", "mother", "guardian", "school", "bank", "class", "branch", "teacher", "emergency", "pita", "mata"]
  );
  assign("studentName", "Student Name", studentNameHit?.value, studentNameHit?.path);

  const fatherNameHit = pick(
    ["fatherName", "fathersName", "father", "fatherFullName", "pitaName", "pitaKaNaam", "guardianFather", "guardianName"],
    ["aadhaar", "aadhar", "phone", "mobile", "whatsapp", "occupation", "qual", "income", "email"]
  );
  assign("fatherName", "Father Name", fatherNameHit?.value, fatherNameHit?.path);

  const motherNameHit = pick(
    ["motherName", "mothersName", "mother", "motherFullName", "mataName", "mataKaNaam"],
    ["aadhaar", "aadhar", "phone", "mobile", "whatsapp", "occupation", "qual", "tongue"]
  );
  assign("motherName", "Mother Name", motherNameHit?.value, motherNameHit?.path);

  const dobHit = pick(["dateOfBirth", "dob", "birthDate", "dobDate", "janamTithi"]);
  const normDob = normalizeDateValue(dobHit?.value);
  if (normDob) assign("dateOfBirth", "Date of Birth", normDob, dobHit?.path);

  const genderHit = pick(["gender", "sex", "ling"]);
  const normGender = normalizeGender(genderHit?.value);
  if (normGender) assign("gender", "Gender", normGender, genderHit?.path);

  const classHit = pick(["classId", "className", "class", "std", "standard", "grade", "applyingForClass", "kaksha"], ["previous", "old", "prev"]);
  const matchedCls = matchClassFromPool(classHit?.value, availableClasses);
  if (matchedCls) {
    assign("classId", "Class", matchedCls.id, classHit?.path);
    mapped.classNameMatched = matchedCls.name;
  }

  const streamHit = pick(["stream", "subjectStream", "faculty"]);
  const normStream = normalizeStream(streamHit?.value);
  if (normStream) assign("stream", "Stream", normStream, streamHit?.path);

  const rollHit = pick(["rollNo", "rollNumber", "roll"]);
  assign("rollNo", "Roll No", rollHit?.value, rollHit?.path);

  const admNoHit = pick(["admissionNo", "admNo", "srNo", "scholarNo", "registrationNo", "regNo"]);
  assign("admissionNo", "Admission No", admNoHit?.value, admNoHit?.path);

  const admDateHit = pick(["admissionDate", "dateOfAdmission", "joiningDate", "joinDate"]);
  const normAdmDate = normalizeDateValue(admDateHit?.value);
  if (normAdmDate) assign("admissionDate", "Admission Date", normAdmDate, admDateHit?.path);

  const aadhaarHit = pick(
    ["aadhaarNo", "aadharNo", "studentAadhaar", "studentAadhar", "aadhaar", "aadhar", "uidai", "uid"],
    ["father", "mother", "guardian", "pita", "mata"]
  );
  const cleanedAadhaar = cleanAadhaar(aadhaarHit?.value);
  if (cleanedAadhaar) assign("aadhaarNo", "Student Aadhaar", cleanedAadhaar, aadhaarHit?.path);

  const fatherAadhaarHit = pick(["fatherAadhaar", "fatherAadhar", "fathersAadhaar", "pitaAadhaar"]);
  const cleanedFatherAadhaar = cleanAadhaar(fatherAadhaarHit?.value);
  if (cleanedFatherAadhaar) assign("fatherAadhaar", "Father Aadhaar", cleanedFatherAadhaar, fatherAadhaarHit?.path);

  const motherAadhaarHit = pick(["motherAadhaar", "motherAadhar", "mothersAadhaar", "mataAadhaar"]);
  const cleanedMotherAadhaar = cleanAadhaar(motherAadhaarHit?.value);
  if (cleanedMotherAadhaar) assign("motherAadhaar", "Mother Aadhaar", cleanedMotherAadhaar, motherAadhaarHit?.path);

  const birthCertHit = pick(["birthCertificateNo", "birthCertNo", "dobCertNo"]);
  assign("birthCertificateNo", "Birth Certificate No", birthCertHit?.value, birthCertHit?.path);

  const apaarHit = pick(["apaarId", "apaar", "abcId", "pen", "penNo", "udisePen"]);
  assign("apaarId", "APAAR / PEN ID", apaarHit?.value, apaarHit?.path);

  const phoneHit = pick(
    ["phone", "mobile", "mobileNo", "phoneNumber", "contact", "contactNo", "primaryMobile", "parentPhone", "mob", "mobNo"],
    ["father", "mother", "emergency", "whatsapp", "alt"]
  );
  const fatherPhoneHit = pick(["fatherPhone", "fatherMobile", "fatherMobileNo", "fatherContact", "pitaMobile"]);
  const motherPhoneHit = pick(["motherPhone", "motherMobile", "motherMobileNo", "motherContact", "mataMobile"]);

  const primaryPhoneClean = sanitizeIndianPhoneInput(phoneHit?.value || fatherPhoneHit?.value || "");
  if (primaryPhoneClean) {
    assign("phone", "Primary Mobile", primaryPhoneClean, phoneHit?.path || fatherPhoneHit?.path);
  }
  const fPhoneClean = sanitizeIndianPhoneInput(fatherPhoneHit?.value || "");
  if (fPhoneClean) assign("fatherPhone", "Father Mobile", fPhoneClean, fatherPhoneHit?.path);
  const mPhoneClean = sanitizeIndianPhoneInput(motherPhoneHit?.value || "");
  if (mPhoneClean) assign("motherPhone", "Mother Mobile", mPhoneClean, motherPhoneHit?.path);

  const waHit = pick(["whatsappNo", "whatsapp", "waNumber", "whatsappNumber"], ["father", "mother", "emergency"]);
  const fWaHit = pick(["fatherWhatsapp", "fatherWa"]);
  const mWaHit = pick(["motherWhatsapp", "motherWa"]);
  const waClean = sanitizeIndianPhoneInput(waHit?.value || fWaHit?.value || primaryPhoneClean || "");
  if (waClean) assign("whatsappNo", "WhatsApp No", waClean, waHit?.path || fWaHit?.path);
  const fWaClean = sanitizeIndianPhoneInput(fWaHit?.value || "");
  if (fWaClean) assign("fatherWhatsapp", "Father WhatsApp", fWaClean, fWaHit?.path);
  const mWaClean = sanitizeIndianPhoneInput(mWaHit?.value || "");
  if (mWaClean) assign("motherWhatsapp", "Mother WhatsApp", mWaClean, mWaHit?.path);

  const emailHit = pick(["email", "emailId", "parentEmail", "studentEmail", "gmail"]);
  assign("email", "Email", emailHit?.value, emailHit?.path);

  const catHit = pick(["category", "casteCategory", "socialCategory", "caste"]);
  const normCat = normalizeCategory(catHit?.value);
  if (normCat) assign("category", "Category", normCat, catHit?.path);

  const religionHit = pick(["religion", "dharm"]);
  assign("religion", "Religion", religionHit?.value, religionHit?.path);

  const bloodHit = pick(["bloodGroup", "blood"]);
  assign("bloodGroup", "Blood Group", bloodHit?.value, bloodHit?.path);

  const natHit = pick(["nationality"]);
  assign("nationality", "Nationality", natHit?.value, natHit?.path);

  const incomeHit = pick(["annualIncome", "familyIncome", "income"]);
  assign("annualIncome", "Annual Income", incomeHit?.value, incomeHit?.path);

  const idMarkHit = pick(["identificationMark", "idMark", "bodyMark"]);
  assign("identificationMark", "Identification Mark", idMarkHit?.value, idMarkHit?.path);

  const medHit = pick(["medicalHistory", "medical", "allergies"]);
  assign("medicalHistory", "Medical Info", medHit?.value, medHit?.path);

  const fOccHit = pick(["fatherOccupation", "fatherJob", "fatherWork"]);
  assign("fatherOccupation", "Father Occupation", fOccHit?.value, fOccHit?.path);

  const fQualHit = pick(["fatherQualification", "fatherEducation"]);
  assign("fatherQualification", "Father Qualification", fQualHit?.value, fQualHit?.path);

  const mOccHit = pick(["motherOccupation", "motherJob", "motherWork"]);
  assign("motherOccupation", "Mother Occupation", mOccHit?.value, mOccHit?.path);

  const mQualHit = pick(["motherQualification", "motherEducation"]);
  assign("motherQualification", "Mother Qualification", mQualHit?.value, mQualHit?.path);

  const emgContactHit = pick(["emergencyContact", "guardianName", "emergencyName"]);
  assign("emergencyContact", "Emergency Contact", emgContactHit?.value, emgContactHit?.path);
  const emgPhoneHit = pick(["emergencyPhone", "emergencyMobile", "guardianPhone"]);
  const emgPhoneClean = sanitizeIndianPhoneInput(emgPhoneHit?.value || "");
  if (emgPhoneClean) assign("emergencyPhone", "Emergency Phone", emgPhoneClean, emgPhoneHit?.path);
  const emgRelHit = pick(["emergencyRelation", "guardianRelation"]);
  assign("emergencyRelation", "Emergency Relation", emgRelHit?.value, emgRelHit?.path);

  // Address (either direct address OR compose from village + post + ps + block + dist + state)
  const addressHit = pick(
    ["address", "permanentAddress", "fullAddress", "residentialAddress", "homeAddress", "pata"],
    ["correspondence", "current", "present", "email"]
  );
  if (addressHit?.value) {
    assign("address", "Address", addressHit.value, addressHit.path);
  } else {
    const addrParts = [
      pick(["village", "vill", "mohalla", "ward", "street", "houseNo"])?.value,
      pick(["post", "po", "postOffice"])?.value,
      pick(["ps", "policeStation", "thana"])?.value,
      pick(["block", "tehsil", "taluka"])?.value,
      pick(["district", "dist"])?.value,
      pick(["state"])?.value,
    ].filter(Boolean);
    if (addrParts.length > 0) {
      assign("address", "Address", addrParts.join(", "));
    }
  }

  const corrAddrHit = pick(["correspondenceAddress", "currentAddress", "presentAddress"]);
  assign("correspondenceAddress", "Correspondence Address", corrAddrHit?.value, corrAddrHit?.path);

  const cityHit = pick(["city", "town", "district", "dist", "village"]);
  assign("city", "City / District", cityHit?.value, cityHit?.path);

  const pinHit = pick(["pincode", "pinCode", "pin", "postalCode", "zip"]);
  const cleanedPin = cleanPincode(pinHit?.value);
  if (cleanedPin) assign("pincode", "Pincode", cleanedPin, pinHit?.path);

  const prevSchoolHit = pick(["previousSchool", "lastSchool", "prevSchool", "oldSchool"]);
  assign("previousSchool", "Previous School", prevSchoolHit?.value, prevSchoolHit?.path);

  const prevClassHit = pick(["previousClass", "lastClass", "prevClass"]);
  assign("previousClass", "Previous Class", prevClassHit?.value, prevClassHit?.path);

  const prevMarksHit = pick(["previousMarks", "lastMarks", "previousPercentage", "prevPercentage"]);
  assign("previousMarks", "Previous Marks", prevMarksHit?.value, prevMarksHit?.path);

  const prevBoardHit = pick(["previousBoard", "lastBoard"]);
  assign("previousBoard", "Previous Board", prevBoardHit?.value, prevBoardHit?.path);

  const tcNoHit = pick(["previousTcNo", "tcNo", "tcNumber"]);
  assign("previousTcNo", "TC Number", tcNoHit?.value, tcNoHit?.path);

  const tcDateHit = pick(["previousTcDate", "tcDate"]);
  const normTcDate = normalizeDateValue(tcDateHit?.value);
  if (normTcDate) assign("previousTcDate", "TC Date", normTcDate, tcDateHit?.path);

  const busRouteHit = pick(["busRoute", "transportRoute", "route"]);
  assign("busRoute", "Bus Route", busRouteHit?.value, busRouteHit?.path);
  const busStopHit = pick(["busStop", "stopName", "pickupPoint", "stop"]);
  assign("busStop", "Bus Stop", busStopHit?.value, busStopHit?.path);
  const usesBusHit = pick(["usesBus", "busRequired", "transportRequired", "bus"]);
  if (usesBusHit?.value) {
    const boolBus = /^(true|yes|1|ha|haan|हाँ)$/i.test(usesBusHit.value.trim());
    if (boolBus || busRouteHit?.value || busStopHit?.value) {
      assign("usesBus", "Bus Transport", true, usesBusHit.path);
    }
  } else if (busRouteHit?.value || busStopHit?.value) {
    assign("usesBus", "Bus Transport", true);
  }

  const bankAccNameHit = pick(["bankAccountName", "accountHolderName", "accountHolder"]);
  assign("bankAccountName", "Bank Account Holder", bankAccNameHit?.value, bankAccNameHit?.path);
  const bankNameHit = pick(["bankName"]);
  assign("bankName", "Bank Name", bankNameHit?.value, bankNameHit?.path);
  const bankAccNoHit = pick(["bankAccountNumber", "accountNumber", "accNo"]);
  assign("bankAccountNumber", "Bank Account No", bankAccNoHit?.value, bankAccNoHit?.path);
  const ifscHit = pick(["bankIfsc", "ifsc", "ifscCode"]);
  assign("bankIfsc", "IFSC Code", ifscHit?.value?.toUpperCase(), ifscHit?.path);

  const photoHit = pick(["photoUrl", "photo", "avatar", "imageUrl"]);
  if (photoHit?.value && /^(https?:\/\/|data:image\/)/i.test(photoHit.value)) {
    assign("photoUrl", "Photo URL", photoHit.value, photoHit.path);
  }

  const importantPattern = /(name|father|mother|aadhaar|aadhar|phone|mobile|whatsapp|dob|birth|class|address|city|pin|apaar|pen|roll|adm|bank|ifsc|email|category)/i;
  const numericIdPattern = /(aadhaar|aadhar|phone|mobile|whatsapp|pin|apaar|pen|account|ifsc|roll|adm|dob|birth)/i;

  const entries: JsonHelperFieldEntry[] = flat.map((f, idx) => ({
    id: `${idx}_${f.path}`,
    path: f.path,
    label: f.label,
    value: f.value,
    normalizedKey: f.normalizedKey,
    isImportant: importantPattern.test(f.path),
    isNumericId: numericIdPattern.test(f.path) || /^\d{6,}$/.test(f.value),
    autoMappedTo: mappedPaths.get(f.path),
  }));

  return { mapped, entries, autoFilledFields };
}

export async function copyTextSafely(text: string): Promise<boolean> {
  const value = String(text ?? "");
  if (!value) return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback for WebView / APK / insecure context
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const SAMPLE_ADMISSION_JSON_TEXT = JSON.stringify(
  {
    studentName: "Aarav Kumar",
    className: "Class 1",
    dateOfBirth: "2019-05-14",
    gender: "male",
    fatherName: "Rajesh Kumar",
    motherName: "Sunita Devi",
    aadhaarNo: "452189632145",
    fatherAadhaar: "784512369852",
    mobile: "9876543210",
    whatsappNo: "9876543210",
    category: "OBC",
    apaarId: "102938475612",
    address: "Ward 04, Station Road, Madhubani",
    city: "Madhubani",
    pincode: "847211",
    previousSchool: "Bal Vidya Mandir",
  },
  null,
  2
);
