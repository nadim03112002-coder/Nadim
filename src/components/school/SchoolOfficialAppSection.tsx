import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  FolderDown,
  Share2,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import QRCode from "react-qr-code";
import { toast } from "sonner";
import type { School } from "../../school-types";
import { resolveTelegramUrl } from "../../services/telegramStorageService";
import { safeOpenExternalUrl } from "../../utils/safeBrowserActions";
import {
  buildSchoolApkFileName,
  getSchoolApkAbsoluteUrl,
  getSchoolApkQueryKey,
  getSchoolDirectApkDownloadPath,
  getSchoolNativeSafeApkHref,
  hasCustomNativeApkConfigured,
  isAndroidNativeWebView,
  normalizeGuidePdfUrls,
  triggerAndroidApkDownloadHandoff,
} from "../../utils/schoolApkUtils";

interface SchoolApkInfoResponse {
  ok?: boolean;
  available?: boolean;
  schoolId?: string;
  schoolCode?: string;
  schoolName?: string;
  fileName?: string;
  versionName?: string;
  versionCode?: number;
  updateNotes?: string;
  sourceType?: string;
  isStoreLink?: boolean;
  hasCustomSchoolApk?: boolean;
  isLegacyTwaConfigured?: boolean;
  fileSizeBytes?: number | null;
  downloadUrl?: string;
}

interface Props {
  school: School;
  logoUrl?: string;
  hasValidLogo?: boolean;
  bannerColor?: string;
  id?: string;
}

function formatBytesMb(bytes?: number | null): string | null {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return null;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export const SchoolOfficialAppSection: React.FC<Props> = ({
  school,
  logoUrl,
  hasValidLogo = false,
  bannerColor = "#1e3a8a",
  id = "official-school-app",
}) => {
  const [apkInfo, setApkInfo] = useState<SchoolApkInfoResponse | null>(null);
  const [infoLoaded, setInfoLoaded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [downloadStarted, setDownloadStarted] = useState(false);

  const schoolKey = useMemo(() => getSchoolApkQueryKey(school), [school?.id, school?.code]);

  useEffect(() => {
    let active = true;
    setApkInfo(null);
    setInfoLoaded(false);
    setDownloadStarted(false);
    setShowInstallGuide(false);

    fetch(`/api/school-apk-info?school=${encodeURIComponent(schoolKey)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data && data.ok) {
          setApkInfo(data);
        }
        setInfoLoaded(true);
      })
      .catch(() => {
        if (active) setInfoLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [schoolKey, school?.erpAppUrl, school?.websiteConfig?.customApkUrl, school?.latestApkVersionName]);

  const isNativeApkAvailable = infoLoaded
    ? Boolean(apkInfo?.available)
    : hasCustomNativeApkConfigured(school);

  const fileName = useMemo(
    () =>
      apkInfo?.fileName ||
      buildSchoolApkFileName(school.name, school.websiteConfig?.customApkFileName),
    [apkInfo?.fileName, school.name, school.websiteConfig?.customApkFileName]
  );

  const isStoreLink = Boolean(apkInfo?.isStoreLink);
  const downloadPath = useMemo(() => {
    if (isStoreLink && apkInfo?.downloadUrl) return apkInfo.downloadUrl;
    return apkInfo?.downloadUrl || getSchoolDirectApkDownloadPath(school);
  }, [isStoreLink, apkInfo?.downloadUrl, school]);

  const absoluteDownloadUrl = useMemo(() => {
    if (/^https?:\/\//i.test(downloadPath)) return downloadPath;
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}${downloadPath}`;
    }
    return getSchoolApkAbsoluteUrl(school);
  }, [downloadPath, school]);

  const versionName =
    apkInfo?.versionName || school.latestApkVersionName || "1.1.0";
  const fileSizeLabel = formatBytesMb(apkInfo?.fileSizeBytes);
  const updateNotes =
    apkInfo?.updateNotes ||
    school.apkUpdateNotes ||
    `Full Native Android App: Parent Call Screening, Live Bus GPS, Hindi Voice Alerts, Fee Passbook & Marksheets for ${school.name}.`;

  const nativeWebView = isAndroidNativeWebView();
  const effectiveAnchorHref = useMemo(
    () => getSchoolNativeSafeApkHref(school, downloadPath, isStoreLink),
    [school, downloadPath, isStoreLink]
  );
  const guidePdf = useMemo(
    () => normalizeGuidePdfUrls(school.websiteConfig?.nstaGuidePdfUrl),
    [school.websiteConfig?.nstaGuidePdfUrl]
  );

  const handleTriggerApkDownload = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isNativeApkAvailable) {
      e.preventDefault();
      toast.error("Is school ka asli Native Android .apk abhi upload nahi hua hai.");
      return;
    }
    if (isStoreLink) {
      e.preventDefault();
      safeOpenExternalUrl(downloadPath);
      return;
    }
    setDownloadStarted(true);
    setShowInstallGuide(true);
    if (nativeWebView) {
      e.preventDefault();
      triggerAndroidApkDownloadHandoff(downloadPath, school);
      toast.success(`Chrome me ${fileName} download start ho raha hai — Phone ke Downloads / Files folder me save hoga!`);
      return;
    }
    toast.success(`Downloading ${fileName} — Mobile ke Downloads / Files folder me dikhega!`);
  };

  const handleCopyApkLink = () => {
    try {
      navigator.clipboard?.writeText(absoluteDownloadUrl);
      setCopiedLink(true);
      toast.success(`${school.name} Native APK link copy ho gaya!`);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Link copy nahi ho paya.");
    }
  };

  const handleShareApkWhatsApp = () => {
    const msg = `Download ${school.name} Official Native Android App (.APK)\nFile: ${fileName} (v${versionName})\nDirect Download Link: ${absoluteDownloadUrl}`;
    safeOpenExternalUrl(`https://wa.me/?text=${encodeURIComponent(msg)}`);
  };

  return (
    <section id={id} className="max-w-6xl mx-auto px-4 scroll-mt-24">
      <div className="bg-[#070D19] text-white rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-r from-emerald-400 via-amber-400 to-indigo-400" />

        <div className="p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Left Content: School Personal Native APK Identity & Download Action */}
          <div className={isNativeApkAvailable ? "lg:col-span-8 space-y-4 min-w-0" : "lg:col-span-12 space-y-4 min-w-0"}>
            <div className="flex items-start gap-3.5">
              {hasValidLogo && logoUrl ? (
                <img
                  src={resolveTelegramUrl(logoUrl)}
                  alt={school.name}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-contain bg-white p-1 border border-white/20 shrink-0 shadow-md"
                />
              ) : (
                <div
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl text-white font-black text-lg flex items-center justify-center shrink-0 border border-white/20 shadow-md"
                  style={{ backgroundColor: bannerColor }}
                >
                  {(school.name || "SC").slice(0, 2).toUpperCase()}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                    <Smartphone className="w-3 h-3" />
                    <span>Native Android App (.APK Only — No PWA)</span>
                  </span>
                  {isNativeApkAvailable && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-bold font-mono tabular-nums">
                      v{versionName}
                      {fileSizeLabel ? ` · ${fileSizeLabel}` : ""}
                    </span>
                  )}
                  {isNativeApkAvailable && apkInfo?.hasCustomSchoolApk && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/35 text-indigo-200 text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      <span>School Dedicated Build</span>
                    </span>
                  )}
                </div>

                <h2
                  className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {isNativeApkAvailable
                    ? `Download ${school.name} Official Android App (.APK)`
                    : `${school.name} Native Android App (.APK)`}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {updateNotes}
                </p>
              </div>
            </div>

            {isNativeApkAvailable ? (
              <>
                {/* Exact Visible File Pill */}
                <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileArchive className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="text-slate-300 shrink-0">Mobile APK File:</span>
                    <code className="font-mono font-bold text-emerald-300 truncate">
                      {fileName}
                    </code>
                  </div>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <FolderDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Saved in Phone Downloads / My Files</span>
                  </span>
                </div>

                {/* Primary Download & Share Actions */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 pt-1">
                  <a
                    href={effectiveAnchorHref}
                    download={isStoreLink || nativeWebView ? undefined : fileName}
                    onClick={handleTriggerApkDownload}
                    className="min-h-[46px] px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>
                      {isStoreLink
                        ? `Open ${school.name} App Store`
                        : `Download School Native APK (.apk)`}
                    </span>
                  </a>

                  <div className="grid grid-cols-2 sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyApkLink}
                      className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-amber-300" />
                      )}
                      <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleShareApkWhatsApp}
                      className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Share APK</span>
                    </button>
                  </div>
                </div>

                {/* Download Confirmation + Clear Mobile Install Guide */}
                {(showInstallGuide || downloadStarted) && !isStoreLink && (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/35 p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {downloadStarted
                            ? `${fileName} download start ho chuka hai!`
                            : `Mobile me ${fileName} kaise install karein:`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowInstallGuide(false)}
                        className="text-[11px] text-slate-300 hover:text-white underline cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                    <ol className="list-decimal list-inside space-y-1 text-slate-200 leading-relaxed text-[11px] sm:text-xs">
                      <li>
                        Apne mobile ke <strong>Files / My Files → Downloads</strong> folder me{" "}
                        <code className="px-1.5 py-0.5 rounded bg-black/40 text-emerald-300 font-mono">
                          {fileName}
                        </code>{" "}
                        file par tap karein.
                      </li>
                      <li>
                        Agar permission maange to <strong>Settings → Allow from this source</strong> ON karein.
                      </li>
                      <li>
                        <strong>Install</strong> dabayein — App install hone ke baad <strong>{school.name}</strong> login open karein.
                      </li>
                    </ol>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl bg-amber-400/10 border border-amber-400/35 p-4 text-xs sm:text-sm space-y-1.5 text-amber-100">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Native Android .APK Upload Pending by School Admin</span>
                </div>
                <p className="text-slate-200 text-xs leading-relaxed">
                  {school.name} ka personal <strong>Native Android APK</strong> ({fileName}) abhi School Admin panel se upload nahi kiya gaya hai. PWA/WebAPK yahan nahi diya jata — asli Native APK upload hone ke baad download button automatic live ho jayega.
                </p>
              </div>
            )}

            {guidePdf && (
              <div className="rounded-xl bg-sky-500/10 border border-sky-400/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-sky-500/20 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0 mt-0.5">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white leading-snug">
                      NSTA AI × WhatsApp × School+ App Complete Guide (PDF)
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      App aur WhatsApp AI features samajhne ke liye guide dekhein (click par hi khulegi — fast load).
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => safeOpenExternalUrl(guidePdf.viewUrl)}
                    className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Read Guide PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => safeOpenExternalUrl(guidePdf.downloadUrl)}
                    className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-300" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Live Scannable QR Card */}
          {isNativeApkAvailable && (
            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <div className="w-full max-w-[240px] rounded-2xl bg-white text-slate-900 p-4 border border-amber-300/60 shadow-xl flex flex-col items-center text-center space-y-2.5">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                  <QRCode value={absoluteDownloadUrl} size={136} level="M" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700">
                    Scan to Download .APK
                  </p>
                  <p className="text-xs font-bold text-slate-900 line-clamp-1">
                    {school.name}
                  </p>
                  <p className="text-[10px] font-mono text-slate-500 break-all line-clamp-1">
                    {fileName}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
