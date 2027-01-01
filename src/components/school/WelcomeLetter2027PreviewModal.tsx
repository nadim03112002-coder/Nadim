import React, { useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";
import { Download, Loader2, Printer, X } from "lucide-react";
import { toast } from "sonner";
import type { School } from "../../school-types";
import { getSavedSchoolLogo } from "./feeReceiptUtils";
import { printElementInIframe } from "./AdmissionFormPrintModal";
import { exportElementToPdf } from "../../utils/universalPdfExport";

interface WelcomeLetter2027PreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  school: School | null;
  defaultOwnerName?: string;
  defaultAppUrl?: string;
}

const RibbonFlag2027: React.FC<{ year: string }> = ({ year }) => (
  <div
    style={{
      position: "relative",
      width: "82px",
      height: "84px",
      marginRight: "20px",
      marginTop: "0px",
      flexShrink: 0,
      zIndex: 3,
      filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.32))",
    }}
  >
    <svg
      viewBox="0 0 82 84"
      width="82"
      height="84"
      style={{ display: "block" }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wlGoldRibbon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f3d882" />
          <stop offset="50%" stopColor="#d9aa47" />
          <stop offset="100%" stopColor="#ba8624" />
        </linearGradient>
      </defs>
      <polygon
        points="0,0 82,0 82,68 41,83 0,68"
        fill="url(#wlGoldRibbon)"
        stroke="#9a6f1e"
        strokeWidth="1.2"
      />
      <polygon
        points="3,1 79,1 79,66 41,80 3,66"
        fill="none"
        stroke="#fef3c7"
        strokeWidth="0.8"
        opacity="0.7"
      />
    </svg>
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-start",
        paddingTop: "14px",
        color: "#0b192b",
        textAlign: "center",
        lineHeight: 1.05,
      }}
    >
      <span style={{ fontSize: "9px", fontWeight: 800, letterSpacing: "0.04em" }}>
        WELCOME TO
      </span>
      <span style={{ fontSize: "24px", fontWeight: 900, letterSpacing: "-0.02em", marginTop: "2px" }}>
        {year}
      </span>
    </div>
  </div>
);

const PeopleGoldIcon: React.FC = () => (
  <svg width="18" height="15" viewBox="0 0 24 20" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
    <circle cx="9" cy="6" r="3.4" fill="#b8892c" />
    <path d="M2.5 17.5C2.5 13.8 5.4 11.2 9 11.2C12.6 11.2 15.5 13.8 15.5 17.5" fill="#b8892c" />
    <circle cx="16.8" cy="7.2" r="2.7" fill="#d4ab4e" />
    <path d="M13.5 17.2C13.9 14.3 15.8 12.2 18.2 12.2C20.5 12.2 22 14.2 22 17.2" fill="#d4ab4e" />
  </svg>
);

const ChatBubbleGoldIcon: React.FC = () => (
  <svg width="17" height="15" viewBox="0 0 24 22" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
    <path
      d="M4 3.5H20C21.1 3.5 22 4.4 22 5.5V15.5C22 16.6 21.1 17.5 20 17.5H9L4.5 21V17.5H4C2.9 17.5 2 16.6 2 15.5V5.5C2 4.4 2.9 3.5 4 3.5Z"
      fill="#c59738"
    />
  </svg>
);

const SmartphoneGoldIcon: React.FC = () => (
  <svg width="14" height="18" viewBox="0 0 18 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
    <rect x="2" y="1.5" width="14" height="21" rx="2.5" stroke="#b8892c" strokeWidth="2" fill="#fffdf6" />
    <rect x="4.5" y="4.5" width="9" height="12.5" rx="1" fill="#e6c368" />
    <circle cx="9" cy="19.5" r="1.1" fill="#8a6621" />
  </svg>
);

const ScissorCutIcon: React.FC<{ flip?: boolean }> = ({ flip = false }) => (
  <svg
    width="16"
    height="14"
    viewBox="0 0 24 20"
    fill="none"
    aria-hidden="true"
    style={{ transform: flip ? "scaleX(-1)" : undefined, flexShrink: 0 }}
  >
    <circle cx="5.5" cy="5.5" r="3" stroke="#475569" strokeWidth="1.8" />
    <circle cx="5.5" cy="14.5" r="3" stroke="#475569" strokeWidth="1.8" />
    <path d="M8 7L20 14.5" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M8 13L20 5.5" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const ChipBadgeIcon: React.FC = () => (
  <div
    style={{
      width: "44px",
      height: "44px",
      borderRadius: "8px",
      backgroundColor: "#0d1e33",
      border: "1.5px solid #c99c3c",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="8" y="8" width="16" height="16" rx="2.5" stroke="#38bdf8" strokeWidth="1.6" />
      <rect x="11.5" y="11.5" width="9" height="9" rx="1.5" stroke="#e6c368" strokeWidth="1.3" />
      <path d="M12 4V8M16 4V8M20 4V8M12 24V28M16 24V28M20 24V28M4 12H8M4 16H8M4 20H8M24 12H28M24 16H28M24 20H28" stroke="#38bdf8" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  </div>
);

export const WelcomeLetter2027PreviewModal: React.FC<WelcomeLetter2027PreviewModalProps> = ({
  isOpen,
  onClose,
  school,
  defaultOwnerName = "Nadim Sir",
  defaultAppUrl = "https://lmps27.vercel.app",
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [ownerName, setOwnerName] = useState(defaultOwnerName || "Nadim Sir");
  const [yearLabel, setYearLabel] = useState("2027");
  const [showAppPromo, setShowAppPromo] = useState(true);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);

  useEffect(() => {
    if (defaultOwnerName) setOwnerName(defaultOwnerName);
  }, [defaultOwnerName]);

  useEffect(() => {
    if (!isOpen) return;
    const updateScale = () => {
      const availableW = Math.max(280, window.innerWidth - 40);
      setPreviewScale(Math.min(1, availableW / 794));
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, [isOpen]);

  if (!isOpen) return null;

  const schoolName = (school?.name || "LIFE MAKER PUBLIC SCHOOL").trim();
  const schoolAddress = (school?.address || "DHARAKA MARKET AFFOUR NAGRA SARAN").trim();
  const schoolPhone = (school?.phone || "9525400122, 9835763641").trim();
  const rawDir = String(school?.directorName || "").trim();
  const rawPrin = String(school?.principalName || "").trim();
  const directorDisplay = /^(director(?:\s*sir)?)$/i.test(rawDir) || !rawDir ? "Ehsan Hussain" : rawDir;
  const principalDisplay = /^(principal(?:\s*sir)?)$/i.test(rawPrin) || !rawPrin ? "SHAHID KHAN SIR" : rawPrin;
  const cleanOwner = ownerName.trim() || "Nadim Sir";
  const appUrl = (defaultAppUrl || "https://lmps27.vercel.app").trim();
  const resolvedLogo = getSavedSchoolLogo(school?.logoUrl, school?.id);
  const isLmps = /life\s*maker\s*public\s*school/i.test(schoolName);
  const hindiHeading = isLmps
    ? "लाइफ मेकर पब्लिक स्कूल की ओर से स्वागत पत्र"
    : `${schoolName} की ओर से स्वागत पत्र`;
  const schoolInitials =
    schoolName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "SC";

  const handlePrint = () => {
    if (!sheetRef.current) return;
    printElementInIframe(sheetRef.current, `Welcome Letter ${yearLabel} - ${schoolName}`, "", "portrait");
  };

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    const toastId = toast.loading("Welcome Letter A4 PDF तैयार हो रहा है...");
    try {
      const slug = schoolName.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 32) || "School";
      await exportElementToPdf(sheetRef.current, {
        filename: `Welcome_Letter_${yearLabel}_${slug}.pdf`,
        format: "a4",
        orientation: "portrait",
        widthPx: 794,
        heightPx: 1123,
        marginMm: 0,
        scale: 2,
        pageMode: "fit_single",
        backgroundColor: "#eef1f6",
      });
      toast.success("Welcome Letter A4 PDF डाउनलोड हो गया!", { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || "PDF बनाने में समस्या आई", { id: toastId });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const renderHalfLetter = (isHindi: boolean) => {
    const bulletItems = isHindi
      ? [
          "नया प्रवेश (New Admission) एवं प्रवेश जानकारी",
          "मासिक शुल्क (Monthly Fee) व शुल्क सूचना",
          "तुरंत शुल्क पर्ची (Fee Slip) व भुगतान रसीद (PDF)",
          "प्रवेश पत्र (Admit Card) व पहचान पत्र (ID Card PDF)",
          "अंकपत्र (Marksheet) एवं परीक्षा परिणाम (Result)",
          "छात्र उपस्थिति (Attendance) व गृहकार्य (Homework)",
          "विद्यालय बस मार्ग (Bus Routes) एवं अन्य जानकारी",
        ]
      : [
          "New Admissions & Admission Enquiries",
          "Monthly Fees & Automatic Fee Reminders",
          "Instant Fee Slips & Payment Receipts (PDF)",
          "Admit Cards & Student ID Cards (PDF)",
          "Marksheet & Examination Results",
          "Student Attendance & Homework Updates",
          "School Bus Routes & Related Information",
        ];

    return (
      <div
        style={{
          height: "548px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: isHindi
            ? "linear-gradient(180deg, #e8ecf2 0%, #d5dbe4 100%)"
            : "linear-gradient(180deg, #eef1f6 0%, #f7f6f2 100%)",
          color: "#0f172a",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "relative",
            height: "70px",
            background: "linear-gradient(90deg, #0b192b 0%, #17314f 50%, #0b192b 100%)",
            borderBottom: "3px solid #cfa546",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingLeft: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px", minWidth: 0, flex: 1 }}>
            <div
              style={{
                width: "50px",
                height: "50px",
                borderRadius: "9999px",
                backgroundColor: "#0d1e33",
                border: "2px solid #d9b15b",
                boxShadow: "inset 0 0 0 2px #8a6621",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                flexShrink: 0,
              }}
            >
              {resolvedLogo ? (
                <img
                  src={resolvedLogo}
                  alt={schoolName}
                  crossOrigin="anonymous"
                  style={{ width: "40px", height: "40px", objectFit: "cover", borderRadius: "9999px" }}
                />
              ) : (
                <span style={{ color: "#f5d98e", fontWeight: 800, fontSize: "13px" }}>
                  {schoolInitials}
                </span>
              )}
            </div>

            <div style={{ minWidth: 0, paddingRight: "12px" }}>
              <div
                style={{
                  fontSize: isHindi ? "18.5px" : schoolName.length > 26 ? "16px" : "18px",
                  fontWeight: 800,
                  color: "#f7f1e1",
                  letterSpacing: isHindi ? "0" : "0.01em",
                  lineHeight: 1.15,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {isHindi ? hindiHeading : `WELCOME LETTER FROM ${schoolName.toUpperCase()}`}
              </div>
              <div
                style={{
                  fontSize: "10.2px",
                  color: "#d1d9e4",
                  marginTop: "3px",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {isHindi
                  ? `${schoolName.toUpperCase()} | स्वागत है ${yearLabel} | व्हाट्सएप डेस्क: ${cleanOwner}`
                  : `${schoolAddress.toUpperCase()}${schoolPhone ? ` | Office: ${schoolPhone}` : ""} | WhatsApp Desk: ${cleanOwner}`}
              </div>
            </div>
          </div>

          <div style={{ alignSelf: "flex-start" }}>
            <RibbonFlag2027 year={yearLabel} />
          </div>
        </div>

        <div
          style={{
            flex: 1,
            padding: "14px 20px 10px 20px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <div
            style={{
              borderRadius: "8px",
              background: isHindi
                ? "linear-gradient(180deg, #fcfaf4 0%, #f1eee6 100%)"
                : "linear-gradient(180deg, #fcf9f1 0%, #f3efe4 100%)",
              border: "1px solid #d7c395",
              padding: "10px 16px",
              boxShadow: "0 1px 3px rgba(15,23,42,0.06)",
            }}
          >
            <div style={{ fontSize: "13px", fontWeight: 800, color: "#0f172a", marginBottom: "3px" }}>
              {isHindi
                ? `सुप्रभात! ${schoolName} में आपका हार्दिक स्वागत है!`
                : `Good Morning! Welcome to ${schoolName}!`}
            </div>
            <div style={{ fontSize: "10.3px", color: "#1e293b", lineHeight: 1.42 }}>
              {isHindi ? (
                <>
                  <strong>महत्वपूर्ण सूचना - 1 जनवरी {yearLabel}:</strong>{" "}
                  <strong>1 जनवरी {yearLabel}</strong> से इस व्हाट्सएप अकाउंट पर{" "}
                  <strong>NSTA AI</strong> आधिकारिक रूप से उपलब्ध है! जब भी{" "}
                  <strong>{cleanOwner}</strong> उपलब्ध नहीं होंगे, मैं तुरंत आपकी सहायता करूँगा। विद्यालय से जुड़ी सभी जानकारी एवं सेवाएँ आप सीधे इस व्हाट्सएप चैट से प्राप्त कर सकते हैं।
                </>
              ) : (
                <>
                  <strong>IMPORTANT ANNOUNCEMENT - 1 JANUARY {yearLabel}:</strong> From{" "}
                  <strong>1 January {yearLabel}</strong>, <strong>NSTA AI</strong> is officially available on this WhatsApp account! Whenever{" "}
                  <strong>{cleanOwner}</strong> is unavailable, I will assist you instantly. You can get school-related information and services directly through this WhatsApp chat.
                </>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "12px", flex: 1, minHeight: 0 }}>
            <div
              style={{
                flex: "1.22",
                backgroundColor: "#ffffff",
                border: "1px solid #d5cab4",
                borderRadius: "8px",
                padding: "11px 14px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                <PeopleGoldIcon />
                <span style={{ fontSize: "12.5px", fontWeight: 800, color: "#0f172a" }}>
                  {isHindi ? "मैं आपकी क्या-क्या सहायता कर सकता हूँ?" : "What Can I Help You With?"}
                </span>
              </div>
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-evenly",
                  flex: 1,
                }}
              >
                {bulletItems.map((item) => (
                  <li
                    key={item}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: isHindi ? "10.3px" : "10.7px",
                      color: "#334155",
                      lineHeight: 1.35,
                    }}
                  >
                    <span
                      style={{
                        width: "5px",
                        height: "5px",
                        borderRadius: "9999px",
                        backgroundColor: "#c99c3c",
                        flexShrink: 0,
                      }}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div
              style={{
                flex: "1",
                backgroundColor: "#ffffff",
                border: "1px solid #d5cab4",
                borderRadius: "8px",
                padding: "11px 14px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <ChatBubbleGoldIcon />
                  <span style={{ fontSize: "12.3px", fontWeight: 800, color: "#0f172a" }}>
                    {isHindi ? `सीधे ${cleanOwner} से बात करनी है?` : `Talk Directly to ${cleanOwner}`}
                  </span>
                </div>
                <div style={{ fontSize: isHindi ? "10.0px" : "10.2px", color: "#1e293b", lineHeight: 1.45 }}>
                  {isHindi ? (
                    <>
                      <p style={{ margin: "0 0 7px 0" }}>
                        AI को रोकने के लिए <strong>&quot;Stop AI&quot;</strong>, <strong>&quot;AI band&quot;</strong> या{" "}
                        <strong>&quot;Sir se baat&quot;</strong> लिखें (या Poll में <strong>सीधी बात</strong> चुनें)।
                      </p>
                      <p style={{ margin: "0 0 7px 0" }}>
                        इस चैट में AI <strong>24 घंटे</strong> के लिए रुक जाएगा ताकि आप सीधे{" "}
                        <strong>{cleanOwner}</strong> से बात कर सकें।
                      </p>
                      <p style={{ margin: 0 }}>
                        AI फिर से चालू करने के लिए <strong>&quot;Start AI&quot;</strong> या <strong>#on</strong> लिखें।
                      </p>
                    </>
                  ) : (
                    <>
                      <p style={{ margin: "0 0 7px 0" }}>
                        To pause AI anytime, send <strong>&quot;Stop AI&quot;</strong>, <strong>&quot;AI band&quot;</strong>, or{" "}
                        <strong>&quot;Sir se baat&quot;</strong> (or tap <strong>Talk to Sir</strong> in Poll).
                      </p>
                      <p style={{ margin: "0 0 7px 0" }}>
                        AI replies pause for <strong>24 hours</strong> so you can communicate directly with{" "}
                        <strong>{cleanOwner}</strong>.
                      </p>
                      <p style={{ margin: 0 }}>
                        To start AI again anytime, send <strong>&quot;Start AI&quot;</strong> or <strong>#on</strong>.
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div
                style={{
                  backgroundColor: "#efe7d0",
                  border: "1px solid #d2bc84",
                  borderRadius: "6px",
                  padding: "6px 10px",
                  fontSize: "10.0px",
                  fontWeight: 700,
                  color: "#0f172a",
                }}
              >
                {isHindi ? (
                  <>मेनू के लिए <strong>0</strong> और AI रोकने को <strong>Stop AI</strong> भेजें।</>
                ) : (
                  <>Tip: Send <strong>0</strong> for Menu, or <strong>Stop AI</strong> to pause.</>
                )}
              </div>
            </div>
          </div>

          {showAppPromo && (
            <div
              style={{
                borderRadius: "8px",
                background: isHindi
                  ? "linear-gradient(180deg, #f7f3e7 0%, #ece6d6 100%)"
                  : "linear-gradient(180deg, #f7f3e7 0%, #f0ead8 100%)",
                border: "1px solid #d6c294",
                padding: "8px 12px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "7px", marginBottom: "3px" }}>
                  <SmartphoneGoldIcon />
                  <span style={{ fontSize: "11.5px", fontWeight: 800, color: "#0f172a" }}>
                    {isHindi
                      ? "School+ ऐप डाउनलोड और संदेश सुनने की सुविधा:"
                      : "Download the School+ App & Message Reading Facility:"}
                  </span>
                </div>
                <div style={{ fontSize: isHindi ? "10px" : "10.2px", color: "#334155", lineHeight: 1.4 }}>
                  {isHindi ? (
                    <>
                      संदेश पढ़ने में दिक्कत हो रही है? <strong>School+</strong> ऐप में{" "}
                      <strong>NSTA AI</strong> संदेश पढ़कर सुनाता है! अपना खाता बनाएँ और छात्र के{" "}
                      <strong>डिजिटल ID कार्ड</strong> का QR स्कैन करके बच्चे को जोड़ें। लिंक:{" "}
                      <strong>{appUrl}</strong>
                    </>
                  ) : (
                    <>
                      Trouble reading messages? <strong>NSTA AI</strong> reads messages aloud in the{" "}
                      <strong>School+</strong> App! Create your account &amp; link your child by scanning their{" "}
                      <strong>Student Digital ID Card QR code</strong>. Download: <strong>{appUrl}</strong>
                    </>
                  )}
                </div>
              </div>

              <div
                style={{
                  border: "1.5px solid #1e3a5f",
                  borderRadius: "6px",
                  backgroundColor: "#ffffff",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  flexShrink: 0,
                }}
              >
                <div style={{ padding: "4px" }}>
                  <QRCode value={appUrl} size={46} level="M" />
                </div>
                <div
                  style={{
                    width: "100%",
                    backgroundColor: "#0d1e33",
                    color: "#f8fafc",
                    fontSize: "7.5px",
                    fontWeight: 800,
                    textAlign: "center",
                    padding: "2px 4px",
                    letterSpacing: "0.04em",
                  }}
                >
                  SCAN APP
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              borderTop: `1px solid ${isHindi ? "#94a3b8" : "#cbd5e1"}`,
              paddingTop: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            <div style={{ width: "230px", fontSize: "10px", lineHeight: 1.4, color: "#1e293b" }}>
              <div style={{ fontWeight: 800, color: "#0f172a" }}>
                {isHindi ? "विद्यालय प्रबंधन (Management):" : "SCHOOL MANAGEMENT:"}
              </div>
              <div>
                {isHindi ? "निदेशक (Director): " : "Director: "}
                <strong>{directorDisplay}</strong>
              </div>
              <div>
                {isHindi ? "प्रधानाचार्य (Principal): " : "Principal: "}
                <strong>{principalDisplay}</strong>
              </div>
            </div>

            <div
              style={{
                flex: 1,
                borderLeft: `1px solid ${isHindi ? "#94a3b8" : "#cbd5e1"}`,
                borderRight: `1px solid ${isHindi ? "#94a3b8" : "#cbd5e1"}`,
                padding: "2px 10px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: "10.3px", fontWeight: 800, color: "#0f172a", lineHeight: 1.3 }}>
                {isHindi
                  ? `${schoolName} से जुड़ने के लिए धन्यवाद!`
                  : `Thank you for being a part of ${schoolName}!`}
              </div>
              <div style={{ fontSize: "9.5px", fontWeight: 700, color: "#475569", marginTop: "2px" }}>
                Powered by NSTA AI | School+ Ecosystem
              </div>
            </div>

            <div style={{ width: "230px", display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "9px" }}>
              <div style={{ textAlign: "right", lineHeight: 1.3 }}>
                <div style={{ fontSize: "9.2px", fontWeight: 800, color: "#1e293b" }}>
                  {isHindi ? "ऐप व AI निर्माता (Developer):" : "DEVELOPED BY:"}
                </div>
                <div style={{ fontSize: "12px", fontWeight: 900, color: "#0f172a" }}>
                  NADIM ANWAR
                </div>
                <div style={{ fontSize: "9.5px", color: "#475569" }}>
                  School+ App &amp; NSTA AI
                </div>
              </div>
              <ChipBadgeIcon />
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[10000] bg-slate-950/85 backdrop-blur-md flex flex-col">
      <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-black text-white">
              Welcome Letter ({yearLabel}) — Official Bilingual A4
            </h3>
            <p className="text-[11px] text-slate-400">
              Top: English · Middle Cut Line · Bottom: Hindi (2-in-1 A4 Print &amp; WhatsApp PDF)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="text"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="WhatsApp Desk (e.g. Nadim Sir)"
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white w-36"
            aria-label="WhatsApp Desk Owner Name"
          />
          <input
            type="text"
            value={yearLabel}
            onChange={(e) => setYearLabel(e.target.value.slice(0, 6))}
            placeholder="2027"
            className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white w-20 text-center font-bold"
            aria-label="Welcome Year"
          />
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={showAppPromo}
              onChange={(e) => setShowAppPromo(e.target.checked)}
              className="accent-amber-500"
            />
            <span>App QR</span>
          </label>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Print A4</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={isDownloadingPdf}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {isDownloadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            aria-label="Close Preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-6 flex justify-center items-start bg-slate-950/60">
        <div
          style={{
            width: `${794 * previewScale}px`,
            height: `${1123 * previewScale}px`,
            overflow: "hidden",
            boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
            borderRadius: "4px",
          }}
        >
          <div
            ref={sheetRef}
            data-pdf-lock-light="true"
            className="nst-isolated-print-light"
            style={{
              width: "794px",
              height: "1123px",
              backgroundColor: "#eef1f6",
              fontFamily: "'Plus Jakarta Sans', 'Noto Sans Devanagari', system-ui, sans-serif",
              transform: `scale(${previewScale})`,
              transformOrigin: "top left",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            {renderHalfLetter(false)}

            <div
              style={{
                height: "27px",
                backgroundColor: "#f1f3f6",
                display: "flex",
                alignItems: "center",
                padding: "0 14px",
                gap: "8px",
              }}
            >
              <ScissorCutIcon />
              <div
                style={{
                  flex: 1,
                  borderTop: "1.5px dashed #475569",
                  height: 0,
                }}
              />
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 800,
                  color: "#1e293b",
                  letterSpacing: "0.06em",
                  backgroundColor: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: "4px",
                  padding: "2px 10px",
                  whiteSpace: "nowrap",
                }}
              >
                CUT HERE | यहाँ से काटें
              </span>
              <div
                style={{
                  flex: 1,
                  borderTop: "1.5px dashed #475569",
                  height: 0,
                }}
              />
              <ScissorCutIcon flip />
            </div>

            {renderHalfLetter(true)}
          </div>
        </div>
      </div>
    </div>
  );
};
