// @ts-nocheck
import React, { useState, useEffect } from "react";
import {
  getAllSchools, getSessions, getClasses,
  verifySchoolLockCode, saveSchoolUserProfile, linkStudentAccount
} from "../../school-firebase";
import type { School, SchoolSession, SchoolClass, SchoolUserProfile } from "../../school-types";
import { sanitizeIndianPhoneInput } from "../../utils/schoolReferralSiblingEngine";
import { isCoachingInstitute } from "../../utils/instituteMode";
import {
  School as SchoolIcon, Lock, Unlock, ChevronRight, ChevronLeft,
  Loader2, Search, CheckCircle, ArrowLeft, BookOpen, Link2, User, Phone, Hash, ShieldCheck, AlertCircle,
  GraduationCap, Eye, EyeOff
} from "lucide-react";

interface Props {
  uid: string;
  displayName: string;
  email: string;
  onJoined: () => void;
  onBack?: () => void;
}

export const SchoolJoinScreen: React.FC<Props> = ({ uid, displayName, email, onJoined, onBack }) => {
  const [schools, setSchools] = useState<School[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSchool, setSelectedSchool] = useState<School | null>(null);

  // Form fields as requested: Name, Mobile Number, Roll Number
  const [studentName, setStudentName] = useState(displayName || "");
  const [mobileNumber, setMobileNumber] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");

  const [linking, setLinking] = useState(false);
  const [linkResult, setLinkResult] = useState<{ success: boolean; message: string } | null>(null);

  // Staff / Teacher Lock Code tab
  const [entryMode, setEntryMode] = useState<"student" | "staff_lock">("student");
  const [lockCode, setLockCode] = useState("");
  const [showLockCode, setShowLockCode] = useState(false);
  const [lockError, setLockError] = useState("");
  const [verifyingLock, setVerifyingLock] = useState(false);

  useEffect(() => {
    getAllSchools()
      .then(list => setSchools(list.filter(s => s.active)))
      .catch(() => {})
      .finally(() => setLoadingSchools(false));
  }, []);

  const filteredSchools = schools.filter(s =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.address || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectSchool = async (school: School) => {
    setSelectedSchool(school);
    setLinkResult(null);
    setLockError("");
    try {
      const sess = await getSessions(school.id);
      const active = sess.find(s => s.active) || sess[0];
      if (active) {
        const cls = await getClasses(school.id, active.id);
        setClasses(cls);
        if (cls.length > 0) setSelectedClassId(cls[0].id);
      }
    } catch (e) {}
  };

  const handleVerifyStudentLink = async () => {
    if (!selectedSchool) return;
    if (!studentName.trim()) {
      return setLinkResult({ success: false, message: "Kripya apna poora Naam daalein." });
    }
    if (!mobileNumber.trim() || mobileNumber.replace(/\D/g, "").length < 10) {
      return setLinkResult({ success: false, message: "Kripya 10 ankon ka Mobile Number daalein." });
    }
    if (!rollNumber.trim()) {
      return setLinkResult({ success: false, message: "Kripya apna Roll Number daalein." });
    }

    setLinking(true);
    setLinkResult(null);

    try {
      const res = await linkStudentAccount(
        selectedSchool.id,
        uid,
        studentName.trim(),
        mobileNumber.trim(),
        rollNumber.trim(),
        selectedClassId || undefined
      );

      setLinkResult(res);

      if (res.success) {
        setTimeout(() => {
          onJoined();
        }, 1200);
      }
    } catch (err: any) {
      setLinkResult({
        success: false,
        message: err?.message || "❌ Record match nahi hua. Kripya apna Naam, Roll Number aur Mobile Number dobara check karein."
      });
    } finally {
      setLinking(false);
    }
  };

  const handleStaffLockVerify = async () => {
    if (!selectedSchool || !lockCode.trim()) return;
    setVerifyingLock(true);
    setLockError("");
    try {
      const ok = await verifySchoolLockCode(selectedSchool.id, lockCode.trim());
      if (ok) {
        const profile: SchoolUserProfile = {
          uid,
          schoolId: selectedSchool.id,
          role: "SCHOOL_ADMIN",
          name: displayName || email,
          email,
        };
        await saveSchoolUserProfile(profile);
        onJoined();
      } else {
        setLockError("Galat lock code. Dobara try karein ya School Admin se lein.");
      }
    } catch (e: any) {
      setLockError(e?.message || "Error verifying lock code.");
    } finally {
      setVerifyingLock(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-16">
      {/* Top Navbar */}
      <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-4 py-3.5 text-slate-900 dark:text-white sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              if (selectedSchool) {
                setSelectedSchool(null);
                setLinkResult(null);
              } else if (onBack) {
                onBack();
              }
            }}
            className="flex items-center gap-1.5 text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> {selectedSchool ? "Schools List" : "Student Dashboard"}
          </button>
          <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            SCHOOL+ PORTAL
          </span>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5">
        {!selectedSchool ? (
          /* STEP 1: SELECT SCHOOL */
          <div className="space-y-4">
            {/* Deep Emerald Welcome Hero */}
            <div className="rounded-3xl bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#0f766e] text-white p-6 shadow-lg border border-emerald-400/20 relative overflow-hidden">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-200/90">
                    LEARN · GROW · LEAD
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                    Welcome to your school.
                  </h1>
                  <p className="text-xs sm:text-sm text-emerald-100/90 max-w-md">
                    Apna school ya coaching chunein, aur apna naam, mobile number व roll number verify karke portal link karein.
                  </p>
                </div>
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-8 h-8 text-emerald-100" />
                </div>
              </div>
            </div>

            {/* Search Box */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="School ya Coaching ka naam ya pata search karein..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-sm font-semibold text-slate-800 dark:text-white shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {loadingSchools ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
              </div>
            ) : filteredSchools.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center text-slate-400 space-y-2">
                <SchoolIcon className="w-10 h-10 mx-auto opacity-30 text-emerald-600" />
                <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Koi school nahi mila</p>
                <p className="text-xs">Abhi koi active school list me nahi hai.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredSchools.map(school => (
                  <button
                    key={school.id}
                    type="button"
                    onClick={() => handleSelectSchool(school)}
                    className="w-full bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-xs border border-slate-200/90 dark:border-slate-800 hover:border-emerald-500 dark:hover:border-emerald-500 hover:shadow-md transition-all flex items-center gap-3.5 text-left group cursor-pointer"
                  >
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-white font-black text-lg shadow-xs overflow-hidden relative"
                      style={{ background: school.bannerColor || "#065f46" }}
                    >
                      <span>{school.name.slice(0, 1).toUpperCase()}</span>
                      {school.logoUrl && (
                        <img
                          src={school.logoUrl}
                          alt={school.name}
                          className="absolute inset-0 w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-extrabold text-slate-900 dark:text-white text-base leading-tight truncate group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                          {school.name}
                        </p>
                        {isCoachingInstitute(school) && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                            Coaching
                          </span>
                        )}
                      </div>
                      {school.address && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{school.address}</p>
                      )}
                      {school.tagline && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold truncate">{school.tagline}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0 text-slate-400 group-hover:text-emerald-600 transition-colors">
                      <span className="text-xs font-bold hidden sm:inline">Enter</span>
                      <ChevronRight className="w-5 h-5" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* STEP 2: STUDENT DETAILS FORM (NAME + MOBILE + ROLL NO MATCHING) */
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Deep Emerald School Header Hero */}
            <div className="p-6 bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#0f766e] text-white relative">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-sm flex items-center justify-center font-black text-xl shadow-xs shrink-0 overflow-hidden relative">
                  <span>{selectedSchool.name.slice(0, 1).toUpperCase()}</span>
                  {selectedSchool.logoUrl && (
                    <img
                      src={selectedSchool.logoUrl}
                      alt="Logo"
                      className="absolute inset-0 w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-200/90">
                    LEARN · GROW · LEAD
                  </p>
                  <h2 className="text-lg sm:text-xl font-extrabold truncate mt-0.5">{selectedSchool.name}</h2>
                  {selectedSchool.address && (
                    <p className="text-xs text-emerald-100/85 truncate">{selectedSchool.address}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Tab switch: Student Link vs Admin/Staff Lock */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-1.5 gap-1">
              <button
                type="button"
                onClick={() => setEntryMode("student")}
                className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  entryMode === "student"
                    ? "bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs border border-slate-200/80 dark:border-slate-700"
                    : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                }`}
              >
                <User className="w-4 h-4" /> Student &amp; Parent Portal
              </button>
              <button
                type="button"
                onClick={() => setEntryMode("staff_lock")}
                className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  entryMode === "staff_lock"
                    ? "bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs border border-slate-200/80 dark:border-slate-700"
                    : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                }`}
              >
                <Lock className="w-4 h-4" /> Staff / Admin Passcode
              </button>
            </div>

            {entryMode === "student" ? (
              <div className="p-5 sm:p-6 space-y-4">
                <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-3.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    First time here? Quick Student Verification
                  </p>
                  <p className="mt-1 text-slate-600 dark:text-emerald-200/80 leading-relaxed">
                    Apna <strong>Poora Naam</strong>, <strong>10-digit Mobile Number</strong> aur <strong>Roll Number</strong> daalein.
                    School record match hote hi aapka student account link ho jayega.
                  </p>
                </div>

                {/* Field 1: Student Name */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Student Full Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rahul Sharma"
                    value={studentName}
                    onChange={e => setStudentName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm font-semibold focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {/* Field 2: Mobile Number with +91 Prefix Badge */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Registered Mobile Number *
                  </label>
                  <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden focus-within:border-emerald-600">
                    <span className="px-3.5 flex items-center justify-center bg-slate-100 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-600 dark:text-slate-300 font-mono">
                      +91
                    </span>
                    <input
                      type="tel"
                      maxLength={18}
                      placeholder="10-digit mobile number"
                      value={mobileNumber}
                      onChange={e => setMobileNumber(sanitizeIndianPhoneInput(e.target.value))}
                      className="flex-1 px-3.5 py-3 bg-transparent text-slate-900 dark:text-white text-sm font-semibold font-mono focus:outline-none"
                    />
                  </div>
                </div>

                {/* Field 3: Roll Number */}
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Roll Number *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 12 ya 101"
                    value={rollNumber}
                    onChange={e => setRollNumber(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm font-semibold font-mono focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {/* Optional Class / Batch Selector */}
                {classes.length > 0 && (
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                      {isCoachingInstitute(selectedSchool) ? "Batch / Course:" : "Class (कक्षा):"}
                    </label>
                    <select
                      value={selectedClassId}
                      onChange={e => setSelectedClassId(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm font-semibold"
                    >
                      <option value="">
                        {isCoachingInstitute(selectedSchool) ? "Sabhi Batches mein khojein" : "Sabhi Classes mein khojein"}
                      </option>
                      {classes.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name}{c.batchTiming ? ` (${c.batchTiming})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Status Result Alert */}
                {linkResult && (
                  <div
                    className={`p-4 rounded-xl text-xs font-bold flex items-start gap-2.5 ${
                      linkResult.success
                        ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 border border-emerald-200"
                        : "bg-rose-50 dark:bg-rose-900/30 text-rose-800 dark:text-rose-200 border border-rose-200"
                    }`}
                  >
                    {linkResult.success ? (
                      <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    )}
                    <div>{linkResult.message}</div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleVerifyStudentLink}
                  disabled={linking}
                  className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer"
                >
                  {linking ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Verifying Student Record...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-5 h-5" /> Verify &amp; Enter Student Portal
                    </>
                  )}
                </button>
              </div>
            ) : (
              /* STAFF LOCK CODE VIEW */
              <div className="p-5 sm:p-6 space-y-4">
                <div className="text-center space-y-1">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                    <Lock className="w-6 h-6" />
                  </div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white text-sm pt-1">School Passcode Required</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Agar aap teacher ya admin hain to school ka lock code daalkar enter karein.
                  </p>
                </div>

                <div>
                  <div className="relative">
                    <input
                      type={showLockCode ? "text" : "password"}
                      placeholder="Enter school passcode..."
                      value={lockCode}
                      onChange={e => { setLockCode(e.target.value); setLockError(""); }}
                      onKeyDown={e => e.key === "Enter" && handleStaffLockVerify()}
                      className="w-full pl-4 pr-11 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-center text-lg font-black tracking-widest text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLockCode((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer p-1"
                      aria-label={showLockCode ? "Hide passcode" : "Show passcode"}
                    >
                      {showLockCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {lockError && <p className="text-xs text-rose-500 font-bold mt-1.5 text-center">{lockError}</p>}
                </div>

                <button
                  type="button"
                  onClick={handleStaffLockVerify}
                  disabled={verifyingLock || !lockCode.trim()}
                  className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  {verifyingLock ? <Loader2 className="w-4 h-4 animate-spin" /> : "Unlock & Enter Portal"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
