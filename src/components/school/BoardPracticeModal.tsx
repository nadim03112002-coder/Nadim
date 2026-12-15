import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  FileText,
  Flame,
  FlaskConical,
  Globe2,
  GraduationCap,
  Grid3X3,
  Layers,
  Loader2,
  Megaphone,
  Phone,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { School } from "../../school-types";
import { getAppLang, setAppLang } from "../../utils/appLang";
const campusHeroImg = "/images/school_campus_hero_1794756374517.jpg";
const smartLabImg = "/images/smart_classroom_lab_1794756374079.jpg";
const sportsArenaImg = "/images/school_sports_arena_1794756373791.jpg";
import { resolveTelegramUrl } from "../../services/telegramStorageService";
import { getSavedSchoolLogo, isAppLogo } from "../../utils/schoolLogoUtils";
import {
  buildDefaultSchoolTickerItems,
  parseCustomTickerItems,
} from "../../utils/schoolTickerUtils";
import { resolveWebsiteAdmissionSessionLabel } from "../../utils/safeBrowserActions";
import { isAdmissionOfferActive } from "../../utils/admissionOfferUtils";
import {
  BOARD_CATEGORIES,
  BOARD_LESSONS,
  BOARD_SUBJECTS,
  BSEB_LESSONS,
  clearClassWrongQuestions,
  getAllLessonsForBoard,
  getCategoriesForClass,
  getClassObjectiveTarget,
  getLessonSubtopics,
  getLessonsForClassSubject,
  loadActivePracticeSession,
  loadBoardPracticeProgress,
  loadCategoryMixQuestions,
  loadGenuineLessonCounts,
  loadLessonQuestions,
  loadMegaMixQuestions,
  loadQuestionsByIds,
  loadSubjectMixQuestions,
  localizeBoardQuestion,
  recordLessonMastery,
  recordQuestionOutcome,
  saveActivePracticeSession,
  toggleBookmarkId,
  type ActivePracticeSession,
  type BoardCategoryId,
  type BoardClassKey,
  type BoardClassLevel,
  type BoardEdition,
  type BoardLessonMeta,
  type BoardMcqQuestion,
  type BoardPracticeProgress,
  type BoardSubjectId,
  type PracticeFeedbackStyle,
  type PracticeLang,
  type PracticeMode,
} from "../../data/boardPractice";
import { CompetencyQuestionBody } from "./CompetencyQuestionBody";
import { BoardMcqPaperPickerModal } from "./BoardMcqPaperPickerModal";
import { useScreenCaptureGuard } from "../../utils/examSecurityGuard";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  school: School;
  initialClassLevel?: BoardClassLevel;
  initialCategory?: BoardCategoryId;
  initialLang?: PracticeLang;
  standalone?: boolean;
  hideSchoolPromo?: boolean;
  onOpenAdmission?: () => void;
  onViewFees?: () => void;
}

type ModalStage = "setup" | "running" | "result";

const FIXED_QUESTION_COUNT = 100 as const;
const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

const SUBJECT_ICONS: Record<BoardSubjectId, React.ReactNode> = {
  physics: <Flame className="w-3.5 h-3.5" />,
  chemistry: <FlaskConical className="w-3.5 h-3.5" />,
  biology: <BookOpen className="w-3.5 h-3.5" />,
  history: <BookOpen className="w-3.5 h-3.5" />,
  geography: <Globe2 className="w-3.5 h-3.5" />,
  polity: <Layers className="w-3.5 h-3.5" />,
  economics: <Layers className="w-3.5 h-3.5" />,
  mathematics: <Calculator className="w-3.5 h-3.5" />,
  hindi: <BookOpen className="w-3.5 h-3.5" />,
  english: <BookOpen className="w-3.5 h-3.5" />,
  evs: <Globe2 className="w-3.5 h-3.5" />,
  gk: <Award className="w-3.5 h-3.5" />,
};

function formatDuration(ms: number): string {
  const secs = Math.max(1, Math.floor(ms / 1000));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  if (mins === 0) return `${rem}s`;
  return `${mins}m ${rem}s`;
}

function getSavedSessionHiTitles(saved: ActivePracticeSession): {
  titleHi: string;
  subtitleHi: string;
} {
  if (saved.mode === "lesson" && saved.lessonId) {
    const lesson =
      getAllLessonsForBoard("bseb").find((l) => l.id === saved.lessonId) ||
      getAllLessonsForBoard("cbse").find((l) => l.id === saved.lessonId);
    if (lesson) {
      return {
        titleHi: `कक्षा ${saved.classLevel} · ${BOARD_SUBJECTS[lesson.subjectId].hindiName}`,
        subtitleHi: `अध्याय ${lesson.chapterNo}: ${lesson.hindiTitle}`,
      };
    }
  }
  if (saved.mode === "subject_mix" && saved.subjectId) {
    return {
      titleHi: `कक्षा ${saved.classLevel} · ${BOARD_SUBJECTS[saved.subjectId].hindiName} मिक्स`,
      subtitleHi: `सभी अध्यायों का मिक्स सेट (${saved.questionIds.length} प्रश्न)`,
    };
  }
  if (saved.mode === "category_mix" && saved.categoryId) {
    const cat = getCategoriesForClass(saved.classLevel).find((c) => c.id === saved.categoryId)
      || BOARD_CATEGORIES.find((c) => c.id === saved.categoryId);
    return {
      titleHi: `कक्षा ${saved.classLevel} · ${cat?.hindiLabel || "संयुक्त"} मिक्स`,
      subtitleHi: `${cat?.subjects.map((s) => BOARD_SUBJECTS[s].hindiName).join(" + ") || ""} (${saved.questionIds.length} प्रश्न)`,
    };
  }
  if (saved.mode === "mega_mix") {
    return {
      titleHi: `कक्षा ${saved.classLevel} · संपूर्ण बोर्ड मॉक`,
      subtitleHi:
        saved.classLevel <= 5
          ? `हिंदी, अंग्रेजी, गणित, EVS व जी.के. (${saved.questionIds.length} प्रश्न)`
          : `विज्ञान, सामाजिक विज्ञान व गणित (${saved.questionIds.length} प्रश्न)`,
    };
  }
  if (saved.mode === "revision") {
    return {
      titleHi: saved.title.includes("Missed")
        ? `कक्षा ${saved.classLevel} · गलत सवाल रिवीजन`
        : `कक्षा ${saved.classLevel} · सेव किए गए प्रश्न`,
      subtitleHi: `रिवीजन के लिए ${saved.questionIds.length} चुने गए प्रश्न`,
    };
  }
  return { titleHi: saved.title, subtitleHi: saved.subtitle };
}


export const BoardPracticeModal: React.FC<Props> = ({
  isOpen,
  onClose,
  school,
  initialClassLevel = 10,
  initialCategory = "science",
  initialLang,
  standalone = false,
  hideSchoolPromo = false,
  onOpenAdmission,
  onViewFees,
}) => {
  const effectiveHideSchoolPromo = Boolean(hideSchoolPromo || standalone);
  const [stage, setStage] = useState<ModalStage>("setup");
  useScreenCaptureGuard(isOpen && (stage === "running" || stage === "result"), {
    label: "बोर्ड क्विज़ सुरक्षा",
  });
  const [practiceLang, setPracticeLang] = useState<PracticeLang>(() =>
    initialLang || (getAppLang() === "HI" ? "hi" : "en")
  );
  const [classLevel, setClassLevel] = useState<BoardClassLevel>(initialClassLevel);
  const [activeCategory, setActiveCategory] = useState<BoardCategoryId>(initialCategory);
  const [activeSubject, setActiveSubject] = useState<BoardSubjectId>(
    BOARD_CATEGORIES.find((c) => c.id === initialCategory)?.subjects[0] || "physics"
  );
  const [paperMakerOpen, setPaperMakerOpen] = useState(false);
  const [feedbackStyle, setFeedbackStyle] = useState<PracticeFeedbackStyle>("instant");
  const [showClassDrawer, setShowClassDrawer] = useState(false);
  const [genuineCountsByLesson, setGenuineCountsByLesson] = useState<Record<string, number>>({});

  const [progress, setProgress] = useState<BoardPracticeProgress>(() =>
    loadBoardPracticeProgress()
  );
  const [savedSession, setSavedSession] = useState<ActivePracticeSession | null>(() =>
    loadActivePracticeSession()
  );

  // Active Quiz Runtime State
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [sessionMeta, setSessionMeta] = useState<{
    mode: PracticeMode;
    titleEn: string;
    titleHi: string;
    subtitleEn: string;
    subtitleHi: string;
    subjectId?: BoardSubjectId;
    categoryId?: BoardCategoryId;
    lessonId?: string;
    startedAt: number;
  } | null>(null);
  const [rawQuestions, setRawQuestions] = useState<BoardMcqQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showPalette, setShowPalette] = useState(false);
  const [showReviewList, setShowReviewList] = useState(false);
  const [finishDurationMs, setFinishDurationMs] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);

  // Live School Branding, Auto-Slide Publicity Ticker & Campus Photo Carousel State
  const tickerScrollRef = useRef<HTMLDivElement | null>(null);
  const tickerPausedRef = useRef<boolean>(false);
  const tickerResumeTimerRef = useRef<number | null>(null);
  const campusStripRef = useRef<HTMLDivElement | null>(null);
  const campusStripPausedRef = useRef<boolean>(false);
  const campusResumeTimerRef = useRef<number | null>(null);
  const [schoolLogoLoaded, setSchoolLogoLoaded] = useState(false);
  const [schoolLogoFailed, setSchoolLogoFailed] = useState(false);
  const [cardMediaFailed, setCardMediaFailed] = useState<Record<string, boolean>>({});
  const [cardMediaLoaded, setCardMediaLoaded] = useState<Record<string, boolean>>({});

  const isHi = practiceLang === "hi";
  const boardEdition: BoardEdition = isHi ? "bseb" : "cbse";
  const tr = (hi: string, en: string) => (isHi ? hi : en);

  const handleToggleLang = (nextLang: PracticeLang) => {
    setPracticeLang(nextLang);
    setAppLang(nextLang === "hi" ? "HI" : "EN");
  };

  const websiteCfg = school?.websiteConfig || {};
  const activeSessionLabel = useMemo(
    () => resolveWebsiteAdmissionSessionLabel({ school }),
    [school]
  );
  const admissionsOpen = websiteCfg.admissionsOpen ?? true;
  const offerCfg = websiteCfg.admissionOffer;
  const offerActive = isAdmissionOfferActive(offerCfg);
  const offerDiscountPct = offerActive
    ? Math.max(0, Math.min(90, Math.round(Number(offerCfg?.discountPercent || 0))))
    : 0;
  const schoolPrimaryPhone = String(websiteCfg.whatsappNumber || school?.phone || "").trim();

  const resolvedSchoolLogo = useMemo(() => {
    const saved = getSavedSchoolLogo(school?.logoUrl, school?.id);
    if (!saved || isAppLogo(saved)) return "";
    return resolveTelegramUrl(saved);
  }, [school?.logoUrl, school?.id]);

  useEffect(() => {
    setSchoolLogoLoaded(false);
    setSchoolLogoFailed(false);
  }, [resolvedSchoolLogo]);

  const tickerEnabled = websiteCfg.topTickerEnabled ?? true;
  const tickerItems = useMemo(() => {
    const custom = parseCustomTickerItems(websiteCfg.topTickerText);
    const base =
      custom.length > 0
        ? custom
        : buildDefaultSchoolTickerItems({
            school,
            sessionLabel: activeSessionLabel,
            admissionsOpen,
            highlights: websiteCfg.highlights,
          });
    if (offerActive && offerDiscountPct > 0) {
      const offerMsg = `${offerCfg?.badgeText || "Special Admission Offer"}: ${offerDiscountPct}% OFF · Session ${activeSessionLabel}`;
      return [offerMsg, ...base];
    }
    return base;
  }, [
    websiteCfg.topTickerText,
    websiteCfg.highlights,
    school,
    activeSessionLabel,
    admissionsOpen,
    offerActive,
    offerDiscountPct,
    offerCfg?.badgeText,
  ]);

  const promoCampusSlides = useMemo(() => {
    const customFacilities = Array.isArray(websiteCfg.campusFacilities)
      ? websiteCfg.campusFacilities
      : [];
    if (customFacilities.length > 0) {
      return customFacilities.map((f, idx) => {
        const fallbackImg =
          f.defaultSlot === "stem"
            ? smartLabImg
            : f.defaultSlot === "sports"
            ? sportsArenaImg
            : campusHeroImg;
        const raw = typeof f.imageUrl === "string" ? f.imageUrl.trim() : "";
        const usable = Boolean(
          raw && !raw.startsWith("fbmedia://") && !raw.startsWith("rtdbmedia://")
        );
        return {
          id: f.id || `slide_${idx}`,
          title: f.title || `Campus Photo ${idx + 1}`,
          img: usable ? resolveTelegramUrl(raw) : fallbackImg,
          fallbackImg,
        };
      });
    }
    const offerImgs = Array.isArray(offerCfg?.images)
      ? offerCfg!.images.filter((im) => Boolean(im?.url?.trim()))
      : [];
    if (offerImgs.length > 0) {
      return offerImgs.map((im, idx) => ({
        id: im.id || `offer_slide_${idx}`,
        title: im.caption || offerCfg?.title || school?.name || "Campus Highlights",
        img: resolveTelegramUrl(im.url.trim()),
        fallbackImg: campusHeroImg,
      }));
    }
    const rawHero = typeof websiteCfg.heroBannerUrl === "string" ? websiteCfg.heroBannerUrl.trim() : "";
    const usableHero = Boolean(
      rawHero && !rawHero.startsWith("fbmedia://") && !rawHero.startsWith("rtdbmedia://")
    );
    return [
      {
        id: "fac_academic",
        title: tr("सुरक्षित शैक्षणिक परिसर", "Safe Academic Block"),
        img: usableHero ? resolveTelegramUrl(rawHero) : campusHeroImg,
        fallbackImg: campusHeroImg,
      },
      {
        id: "fac_stem",
        title: tr("स्मार्ट क्लासरूम व लैब", "Smart Classrooms & STEM Labs"),
        img: smartLabImg,
        fallbackImg: smartLabImg,
      },
      {
        id: "fac_sports",
        title: tr("खेल व एथलेटिक्स मैदान", "Sports & Athletics Arena"),
        img: sportsArenaImg,
        fallbackImg: sportsArenaImg,
      },
    ];
  }, [websiteCfg.campusFacilities, websiteCfg.heroBannerUrl, offerCfg, school?.name, isHi]);

  useEffect(() => {
    if (!isOpen || !tickerEnabled || tickerItems.length === 0) return;
    const el = tickerScrollRef.current;
    if (!el) return;
    const speedPx =
      websiteCfg.topTickerSpeed === "fast"
        ? 60
        : websiteCfg.topTickerSpeed === "normal"
        ? 40
        : 24;
    let rafId = 0;
    let lastTime = performance.now();
    let accum = el.scrollLeft;

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      if (!tickerPausedRef.current && el) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > el.clientWidth) {
          if (Math.abs(el.scrollLeft - accum) > 2) {
            accum = el.scrollLeft;
          }
          accum += speedPx * dt;
          if (accum >= halfWidth) accum -= halfWidth;
          el.scrollLeft = accum;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (tickerResumeTimerRef.current) window.clearTimeout(tickerResumeTimerRef.current);
    };
  }, [isOpen, tickerEnabled, tickerItems, websiteCfg.topTickerSpeed]);

  useEffect(() => {
    if (!isOpen || stage !== "result" || effectiveHideSchoolPromo || promoCampusSlides.length === 0) return;
    const el = campusStripRef.current;
    if (!el) return;
    let rafId = 0;
    let lastTime = performance.now();
    let accum = el.scrollLeft;

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      if (!campusStripPausedRef.current && el) {
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > el.clientWidth) {
          if (Math.abs(el.scrollLeft - accum) > 2) {
            accum = el.scrollLeft;
          }
          accum += 20 * dt;
          if (accum >= halfWidth) accum -= halfWidth;
          el.scrollLeft = accum;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (campusResumeTimerRef.current) window.clearTimeout(campusResumeTimerRef.current);
    };
  }, [isOpen, stage, effectiveHideSchoolPromo, promoCampusSlides]);

  const pauseTopTicker = (resumeAfterMs?: number) => {
    tickerPausedRef.current = true;
    if (tickerResumeTimerRef.current) {
      window.clearTimeout(tickerResumeTimerRef.current);
      tickerResumeTimerRef.current = null;
    }
    if (typeof resumeAfterMs === "number") {
      tickerResumeTimerRef.current = window.setTimeout(() => {
        tickerPausedRef.current = false;
      }, resumeAfterMs);
    }
  };

  const pauseCampusStrip = (resumeAfterMs?: number) => {
    campusStripPausedRef.current = true;
    if (campusResumeTimerRef.current) {
      window.clearTimeout(campusResumeTimerRef.current);
      campusResumeTimerRef.current = null;
    }
    if (typeof resumeAfterMs === "number") {
      campusResumeTimerRef.current = window.setTimeout(() => {
        campusStripPausedRef.current = false;
      }, resumeAfterMs);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setProgress(loadBoardPracticeProgress());
    setSavedSession(loadActivePracticeSession());
  }, [isOpen]);

  const categoriesForClass = useMemo(
    () => getCategoriesForClass(classLevel),
    [classLevel]
  );

  useEffect(() => {
    const validCat = categoriesForClass.find((c) => c.id === activeCategory);
    if (!validCat) {
      const nextCat = categoriesForClass[0];
      if (nextCat) {
        setActiveCategory(nextCat.id);
        setActiveSubject(nextCat.subjects[0]);
      }
      return;
    }
    if (!validCat.subjects.includes(activeSubject)) {
      setActiveSubject(validCat.subjects[0]);
    }
  }, [categoriesForClass, activeCategory, activeSubject]);

  useEffect(() => {
    if (!isOpen || stage !== "setup") return;
    let cancelled = false;

    loadGenuineLessonCounts(classLevel, activeSubject, boardEdition)
      .then((counts) => {
        if (!cancelled) setGenuineCountsByLesson(counts);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, stage, classLevel, activeSubject, boardEdition]);

  const questions = useMemo(
    () => rawQuestions.map((q) => localizeBoardQuestion(q, practiceLang)),
    [rawQuestions, practiceLang]
  );

  useEffect(() => {
    if (stage !== "running" || !sessionMeta || rawQuestions.length === 0) return;
    const payload: ActivePracticeSession = {
      classLevel,
      mode: sessionMeta.mode,
      title: sessionMeta.titleEn,
      titleHi: sessionMeta.titleHi,
      subtitle: sessionMeta.subtitleEn,
      subtitleHi: sessionMeta.subtitleHi,
      subjectId: sessionMeta.subjectId,
      categoryId: sessionMeta.categoryId,
      lessonId: sessionMeta.lessonId,
      feedbackStyle,
      questionIds: rawQuestions.map((q) => q.id),
      answers,
      currentIdx,
      startedAt: sessionMeta.startedAt,
    };
    saveActivePracticeSession(payload);
    setSavedSession(payload);
  }, [stage, sessionMeta, rawQuestions, answers, currentIdx, classLevel, feedbackStyle]);

  const classKey = String(classLevel) as BoardClassKey;
  const wrongIds = useMemo(
    () =>
      (progress.wrongIdsByClass[classKey] || []).filter((id) =>
        boardEdition === "bseb" ? id.startsWith("bseb_") : !id.startsWith("bseb_")
      ),
    [progress.wrongIdsByClass, classKey, boardEdition]
  );
  const bookmarkIds = useMemo(
    () =>
      (progress.bookmarkIdsByClass[classKey] || []).filter((id) =>
        boardEdition === "bseb" ? id.startsWith("bseb_") : !id.startsWith("bseb_")
      ),
    [progress.bookmarkIdsByClass, classKey, boardEdition]
  );

  const lessonsForSubject: BoardLessonMeta[] = useMemo(
    () => getLessonsForClassSubject(classLevel, activeSubject, boardEdition),
    [classLevel, activeSubject, boardEdition]
  );

  const classLessonCount = useMemo(
    () => getAllLessonsForBoard(boardEdition).filter((l) => l.classLevel === classLevel).length,
    [classLevel, boardEdition]
  );

  const currentQuestion = questions[currentIdx] || null;

  const liveCounts = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let wrong = 0;
    for (const q of questions) {
      const chosen = answers[q.id];
      if (typeof chosen === "number") {
        attempted++;
        if (chosen === q.correctIndex) correct++;
        else wrong++;
      }
    }
    return {
      attempted,
      correct,
      wrong,
      total: questions.length,
      pct: questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0,
    };
  }, [questions, answers]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map<
      BoardSubjectId,
      { subjectId: BoardSubjectId; total: number; correct: number; attempted: number }
    >();
    for (const q of questions) {
      const entry = map.get(q.subjectId) || {
        subjectId: q.subjectId,
        total: 0,
        correct: 0,
        attempted: 0,
      };
      entry.total += 1;
      const chosen = answers[q.id];
      if (typeof chosen === "number") {
        entry.attempted += 1;
        if (chosen === q.correctIndex) entry.correct += 1;
      }
      map.set(q.subjectId, entry);
    }
    return Array.from(map.values());
  }, [questions, answers]);

  const startSession = (params: {
    mode: PracticeMode;
    titleEn: string;
    titleHi: string;
    subtitleEn: string;
    subtitleHi: string;
    list: BoardMcqQuestion[];
    subjectId?: BoardSubjectId;
    categoryId?: BoardCategoryId;
    lessonId?: string;
    restoredAnswers?: Record<string, number>;
    restoredIdx?: number;
    restoredStartedAt?: number;
  }) => {
    if (params.list.length === 0) {
      toast.error(tr("इस सेट में अभी कोई प्रश्न लोड नहीं हुआ।", "No questions loaded for this set."));
      return;
    }
    setRawQuestions(params.list);
    setAnswers(params.restoredAnswers || {});
    setCurrentIdx(params.restoredIdx || 0);
    setShowPalette(false);
    setShowReviewList(false);
    setCopiedShare(false);
    setSessionMeta({
      mode: params.mode,
      titleEn: params.titleEn,
      titleHi: params.titleHi,
      subtitleEn: params.subtitleEn,
      subtitleHi: params.subtitleHi,
      subjectId: params.subjectId,
      categoryId: params.categoryId,
      lessonId: params.lessonId,
      startedAt: params.restoredStartedAt || Date.now(),
    });
    setStage("running");
  };

  const handleStartLesson = async (lesson: BoardLessonMeta) => {
    setLoadingQuestions(true);
    try {
      const list = await loadLessonQuestions(
        classLevel,
        lesson.subjectId,
        lesson.id,
        FIXED_QUESTION_COUNT,
        undefined,
        boardEdition,
        true
      );

      startSession({
        mode: "lesson",
        titleEn: `Class ${classLevel} · ${BOARD_SUBJECTS[lesson.subjectId].name}`,
        titleHi: `कक्षा ${classLevel} · ${BOARD_SUBJECTS[lesson.subjectId].hindiName}`,
        subtitleEn: `Ch. ${lesson.chapterNo}: ${lesson.title} (${list.length} MCQs)`,
        subtitleHi: `अध्याय ${lesson.chapterNo}: ${lesson.hindiTitle} (${list.length} प्रश्न)`,
        subjectId: lesson.subjectId,
        lessonId: lesson.id,
        list,
      });
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleStartSubjectMix = async (subjectId: BoardSubjectId) => {
    setLoadingQuestions(true);
    try {
      const list = await loadSubjectMixQuestions(
        classLevel,
        subjectId,
        FIXED_QUESTION_COUNT,
        `submix_${boardEdition}_${classLevel}_${subjectId}_${Date.now()}`,
        boardEdition,
        true
      );
      startSession({
        mode: "subject_mix",
        titleEn: `Class ${classLevel} · ${BOARD_SUBJECTS[subjectId].name} Mix`,
        titleHi: `कक्षा ${classLevel} · ${BOARD_SUBJECTS[subjectId].hindiName} मिक्स`,
        subtitleEn: `All Chapters Mixed (${list.length} MCQs)`,
        subtitleHi: `सभी अध्यायों का मिक्स सेट (${list.length} प्रश्न)`,
        subjectId,
        list,
      });
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleStartCategoryMix = async (categoryId: BoardCategoryId) => {
    setLoadingQuestions(true);
    try {
      const cat = categoriesForClass.find((c) => c.id === categoryId) || categoriesForClass[0];
      const list = await loadCategoryMixQuestions(
        classLevel,
        categoryId,
        FIXED_QUESTION_COUNT,
        `catmix_${boardEdition}_${classLevel}_${categoryId}_${Date.now()}`,
        boardEdition,
        true
      );
      startSession({
        mode: "category_mix",
        titleEn: `Class ${classLevel} · ${cat?.label || "Combined"} Mix`,
        titleHi: `कक्षा ${classLevel} · ${cat?.hindiLabel || "संयुक्त"} मिक्स`,
        subtitleEn: `${cat?.subjects.map((s) => BOARD_SUBJECTS[s].name).join(" + ")} (${list.length} MCQs)`,
        subtitleHi: `${cat?.subjects.map((s) => BOARD_SUBJECTS[s].hindiName).join(" + ")} (${list.length} प्रश्न)`,
        categoryId,
        list,
      });
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleStartMegaMix = async () => {
    setLoadingQuestions(true);
    try {
      const list = await loadMegaMixQuestions(
        classLevel,
        FIXED_QUESTION_COUNT,
        `megamix_${boardEdition}_${classLevel}_${Date.now()}`,
        boardEdition,
        true
      );
      startSession({
        mode: "mega_mix",
        titleEn:
          classLevel >= 9
            ? `Class ${classLevel} · Full-Syllabus Board Mock`
            : `Class ${classLevel} · Full-Syllabus Mock`,
        titleHi:
          classLevel >= 9
            ? `कक्षा ${classLevel} · संपूर्ण बिहार बोर्ड मॉक`
            : `कक्षा ${classLevel} · संपूर्ण पाठ्यक्रम मॉक`,
        subtitleEn:
          classLevel <= 5
            ? `Hindi, English, Maths, EVS & GK (${list.length} MCQs)`
            : `Science, Social Science & Maths (${list.length} MCQs)`,
        subtitleHi:
          classLevel >= 9
            ? `विज्ञान, सामाजिक विज्ञान, आपदा प्रबंधन व गणित (${list.length} प्रश्न)`
            : classLevel <= 5
            ? `हिंदी, अंग्रेजी, गणित, पर्यावरण व सामान्य ज्ञान (${list.length} प्रश्न)`
            : `विज्ञान, सामाजिक विज्ञान व गणित (${list.length} प्रश्न)`,
        list,
      });
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleStartRevision = async (source: "wrong" | "bookmark", customIds?: string[]) => {
    const ids = customIds || (source === "wrong" ? wrongIds : bookmarkIds);
    if (ids.length === 0) {
      toast.info(
        source === "wrong"
          ? tr("अभी कोई गलत सवाल सेव नहीं है — अभ्यास शुरू करें!", "No missed questions saved yet — start practicing!")
          : tr("अभी कोई प्रश्न सेव नहीं है।", "No bookmarked questions yet.")
      );
      return;
    }
    setLoadingQuestions(true);
    try {
      const list = await loadQuestionsByIds(classLevel, ids);
      startSession({
        mode: "revision",
        titleEn:
          source === "wrong"
            ? `Class ${classLevel} · Missed Questions`
            : `Class ${classLevel} · Saved Questions`,
        titleHi:
          source === "wrong"
            ? `कक्षा ${classLevel} · गलत सवाल रिवीजन`
            : `कक्षा ${classLevel} · सेव किए गए प्रश्न`,
        subtitleEn: `${list.length} Questions Selected for Revision`,
        subtitleHi: `रिवीजन के लिए ${list.length} चुने गए प्रश्न`,
        list,
      });
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleResumeSavedSession = async () => {
    if (!savedSession) return;
    setLoadingQuestions(true);
    try {
      const isSavedBseb = savedSession.questionIds.some((id) => id.startsWith("bseb_"));
      if (isSavedBseb && !isHi) {
        handleToggleLang("hi");
      } else if (!isSavedBseb && isHi) {
        handleToggleLang("en");
      }
      setClassLevel(savedSession.classLevel);
      setFeedbackStyle(savedSession.feedbackStyle);
      const loaded = await loadQuestionsByIds(
        savedSession.classLevel,
        savedSession.questionIds
      );
      const byId = new Map(loaded.map((q) => [q.id, q]));
      const ordered = savedSession.questionIds
        .map((id) => byId.get(id))
        .filter((x): x is BoardMcqQuestion => Boolean(x));
      if (ordered.length === 0) {
        saveActivePracticeSession(null);
        setSavedSession(null);
        toast.error(tr("सेव किया गया सत्र समाप्त हो गया है।", "Saved session has expired."));
        return;
      }
      const fallbackTitles = getSavedSessionHiTitles(savedSession);
      startSession({
        mode: savedSession.mode,
        titleEn: savedSession.title,
        titleHi: savedSession.titleHi || fallbackTitles.titleHi,
        subtitleEn: savedSession.subtitle,
        subtitleHi: savedSession.subtitleHi || fallbackTitles.subtitleHi,
        subjectId: savedSession.subjectId,
        categoryId: savedSession.categoryId,
        lessonId: savedSession.lessonId,
        list: ordered,
        restoredAnswers: savedSession.answers,
        restoredIdx: Math.min(savedSession.currentIdx, ordered.length - 1),
        restoredStartedAt: savedSession.startedAt,
      });
    } finally {
      setLoadingQuestions(false);
    }
  };

  const handleSelectOption = (optIdx: number) => {
    if (!currentQuestion) return;
    if (feedbackStyle === "instant" && typeof answers[currentQuestion.id] === "number") {
      return;
    }
    const nextAnswers = { ...answers, [currentQuestion.id]: optIdx };
    setAnswers(nextAnswers);

    if (feedbackStyle === "instant") {
      const isCorrect = optIdx === currentQuestion.correctIndex;
      setProgress((prev) =>
        recordQuestionOutcome(prev, classLevel, currentQuestion.id, isCorrect)
      );
    }
  };

  const handleSubmitTest = () => {
    if (!sessionMeta) return;
    let updated = progress;
    if (feedbackStyle === "exam") {
      for (const q of questions) {
        const chosen = answers[q.id];
        if (typeof chosen === "number") {
          updated = recordQuestionOutcome(
            updated,
            classLevel,
            q.id,
            chosen === q.correctIndex
          );
        }
      }
    }

    if (sessionMeta.mode === "lesson" && sessionMeta.lessonId) {
      updated = recordLessonMastery(
        updated,
        sessionMeta.lessonId,
        liveCounts.correct,
        questions.length
      );
    }

    setProgress(updated);
    setFinishDurationMs(Date.now() - sessionMeta.startedAt);
    saveActivePracticeSession(null);
    setSavedSession(null);
    setStage("result");
  };

  const handleExitToSetup = () => {
    setStage("setup");
    setShowPalette(false);
  };

  const handleToggleBookmark = (questionId: string) => {
    setProgress((prev) => toggleBookmarkId(prev, classLevel, questionId));
  };

  const missedInCurrentTest = useMemo(
    () =>
      questions.filter((q) => {
        const chosen = answers[q.id];
        return typeof chosen === "number" && chosen !== q.correctIndex;
      }),
    [questions, answers]
  );

  const shareText = useMemo(() => {
    if (!sessionMeta) return "";
    if (isHi) {
      return `${school.name} फ्री कक्षा ${classLevel} ${liveCounts.total}-MCQ अभ्यास में मेरा स्कोर: ${liveCounts.correct}/${liveCounts.total} (${liveCounts.pct}%) — ${sessionMeta.titleHi}! आप भी अपनी तैयारी जांचें।`;
    }
    return `${school.name} Free Class ${classLevel} ${liveCounts.total}-MCQ Practice score: ${liveCounts.correct}/${liveCounts.total} (${liveCounts.pct}%) — ${sessionMeta.titleEn}! Test your preparation for free.`;
  }, [school.name, classLevel, liveCounts, sessionMeta, isHi]);

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
      toast.success(
        tr("स्कोर कॉपी हो गया — WhatsApp पर शेयर करें!", "Score copied to clipboard")
      );
    } catch {
      toast.info(shareText);
    }
  };

  if (!isOpen) return null;

  const activeSubjectMeta = BOARD_SUBJECTS[activeSubject] || BOARD_SUBJECTS.mathematics;
  const activeCatMeta =
    categoriesForClass.find((c) => c.id === activeCategory) || categoriesForClass[0];
  const skippedCount = Math.max(0, liveCounts.total - liveCounts.attempted);

  // Radial gauge metrics for result summary
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, Math.max(0, liveCounts.pct)) / 100);
  const ringStrokeColor =
    liveCounts.pct >= 75 ? "#10B981" : liveCounts.pct >= 45 ? "#F59E0B" : "#F43F5E";

  return (
    <div
      className={
        standalone
          ? "min-h-screen min-h-[100dvh] w-full bg-[#FAFBFD] dark:bg-[#090E1A] flex items-stretch justify-center"
          : "fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-stretch sm:items-center justify-center sm:p-4"
      }
      role={standalone ? "main" : "dialog"}
      aria-modal={standalone ? undefined : true}
      aria-label={tr("1st–12th Quiz · कक्षा 1 से 12 तैयारी", "1st–12th Quiz · CBSE & BSEB Prep")}
    >
      <div
        className={
          standalone
            ? "w-full max-w-5xl bg-white dark:bg-[#0B111E] sm:border-x border-slate-200/80 dark:border-slate-800 flex flex-col min-h-[100dvh]"
            : "w-full sm:max-w-4xl bg-white dark:bg-[#0B111E] sm:rounded-2xl border-0 sm:border border-slate-200/90 dark:border-slate-800 shadow-2xl flex flex-col max-h-[100dvh] sm:max-h-[92vh] overflow-hidden"
        }
      >
        {/* ── SLIM AUTO-SLIDE SCHOOL BAR AT THE VERY TOP (HIDDEN IN STANDALONE EMBED MODE) ── */}
        {!standalone && tickerEnabled && tickerItems.length > 0 && (
          <div className="shrink-0 bg-[#0B1324] text-slate-200 border-b border-slate-800/90 flex items-center gap-2 px-2.5 sm:px-4 h-8 text-[11px]">
            <span className="inline-flex items-center gap-1 text-amber-400 font-semibold whitespace-nowrap shrink-0 pr-2 border-r border-white/10">
              <Megaphone className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline max-w-[140px] truncate">{school.name}</span>
              <span className="sm:hidden">{tr("अपडेट्स", "Updates")}</span>
            </span>

            <div
              ref={tickerScrollRef}
              onMouseEnter={() => pauseTopTicker()}
              onMouseLeave={() => pauseTopTicker(400)}
              onTouchStart={() => pauseTopTicker()}
              onTouchEnd={() => pauseTopTicker(1400)}
              onPointerDown={() => pauseTopTicker()}
              onPointerUp={() => pauseTopTicker(1400)}
              style={{
                maskImage:
                  "linear-gradient(to right, transparent 0%, black 14px, black calc(100% - 14px), transparent 100%)",
                WebkitMaskImage:
                  "linear-gradient(to right, transparent 0%, black 14px, black calc(100% - 14px), transparent 100%)",
              }}
              className="flex-1 min-w-0 overflow-x-auto no-scrollbar touch-pan-x select-none cursor-grab active:cursor-grabbing py-1"
            >
              <div className="inline-flex items-center whitespace-nowrap w-max">
                {[0, 1].map((dupIdx) => (
                  <div key={dupIdx} className="inline-flex items-center gap-3.5 pr-6">
                    {tickerItems.map((itemText, idx) => {
                      const lower = itemText.toLowerCase();
                      const isPhoneItem = Boolean(
                        schoolPrimaryPhone && itemText.includes(schoolPrimaryPhone)
                      );
                      const isAdmissionItem =
                        !isPhoneItem &&
                        !effectiveHideSchoolPromo &&
                        admissionsOpen &&
                        Boolean(onOpenAdmission) &&
                        (lower.includes("admission") ||
                          lower.includes("apply") ||
                          lower.includes("off"));
                      return (
                        <React.Fragment key={`${dupIdx}-${idx}`}>
                          {isPhoneItem ? (
                            <a
                              href={`tel:${schoolPrimaryPhone}`}
                              className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-semibold whitespace-nowrap tabular-nums"
                            >
                              <Phone className="w-3 h-3 text-amber-400 shrink-0" />
                              <span>{itemText}</span>
                            </a>
                          ) : isAdmissionItem ? (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenAdmission?.();
                              }}
                              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-semibold whitespace-nowrap cursor-pointer"
                            >
                              <span>{itemText}</span>
                            </button>
                          ) : (
                            <span className="text-slate-200/95 font-medium whitespace-nowrap">
                              {itemText}
                            </span>
                          )}
                          <span aria-hidden="true" className="text-amber-400/70">•</span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL HEADER ─────────────────────────────────────────────────── */}
        <header className="shrink-0 px-3.5 sm:px-6 h-15 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2.5 bg-white dark:bg-[#0B111E]">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {stage !== "setup" ? (
              <button
                type="button"
                onClick={handleExitToSetup}
                className="w-9 h-9 -ml-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label={tr("अध्यायों पर वापस जाएँ", "Back to Chapters")}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                <GraduationCap className="w-4.5 h-4.5" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-[15px] font-bold tracking-tight text-slate-950 dark:text-white truncate leading-tight">
                {stage === "setup"
                  ? tr("1st–12th Quiz (कक्षा 1 से 12 तैयारी)", "1st–12th Quiz · CBSE & BSEB Prep")
                  : isHi
                  ? sessionMeta?.titleHi
                  : sessionMeta?.titleEn}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                {stage === "setup"
                  ? tr(
                      `${classLevel >= 11 ? "बिहार बोर्ड इंटर (BSEB +2)" : "बिहार बोर्ड (SCERT)"} · कक्षा ${classLevel} · ${classLessonCount} अध्याय · अद्वितीय MCQs`,
                      `CBSE (NCERT) · Class ${classLevel} · ${classLessonCount} Chapters · Unique MCQs`
                    )
                  : isHi
                  ? sessionMeta?.subtitleHi
                  : sessionMeta?.subtitleEn}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!standalone && stage === "setup" && (
              <button
                type="button"
                onClick={() => setPaperMakerOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] sm:text-xs font-bold shadow-sm transition cursor-pointer whitespace-nowrap"
                title={tr("लेसन-वाइज़ स्कूल क्वेश्चन पेपर बनाएं", "Create Lesson-Wise School Question Paper")}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>{tr("स्कूल पेपर", "Paper Maker")}</span>
              </button>
            )}

            {/* Compact Board / Medium Switcher (BSEB हिन्दी | CBSE EN) */}
            <div
              className="inline-flex items-center bg-slate-100 dark:bg-slate-800/90 p-0.5 rounded-lg border border-slate-200/70 dark:border-slate-700/70"
              role="group"
              aria-label="Board & language medium"
            >
              <button
                type="button"
                onClick={() => handleToggleLang("hi")}
                className={`px-2 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isHi
                    ? "bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                BSEB हिन्दी
              </button>
              <button
                type="button"
                onClick={() => handleToggleLang("en")}
                className={`px-2 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  !isHi
                    ? "bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                CBSE EN
              </button>
            </div>

            {!standalone && (
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-lg text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                aria-label={tr("बंद करें", "Close practice modal")}
              >
                <X className="w-4.5 h-4.5" />
              </button>
            )}
          </div>
        </header>

        {/* ── LOADING OVERLAY ──────────────────────────────────────────────── */}
        {loadingQuestions && (
          <div className="flex-1 flex flex-col items-center justify-center p-12 gap-3 text-slate-600 dark:text-slate-300">
            <Loader2 className="w-6 h-6 animate-spin text-slate-900 dark:text-white" />
            <p className="text-sm font-medium">
              {tr("अध्याय के चुनिंदा MCQs लोड हो रहे हैं...", "Loading unique chapter MCQs...")}
            </p>
          </div>
        )}

        {/* ── STAGE 1: SETUP & CHAPTER EXPLORER ────────────────────────────── */}
        {!loadingQuestions && stage === "setup" && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6 bg-[#FAFBFD] dark:bg-[#090E1A]">
            {/* Resume Unfinished Session Banner (quiet hairline bar) */}
            {savedSession && (
              <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/90 dark:border-amber-800/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-amber-950 dark:text-amber-200">
                    {tr("अधूरा टेस्ट सेव है", "Unfinished session saved")}
                  </p>
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 truncate tabular-nums">
                    {isHi
                      ? savedSession.titleHi || getSavedSessionHiTitles(savedSession).titleHi
                      : savedSession.title}{" "}
                    · {Object.keys(savedSession.answers).length}/
                    {savedSession.questionIds.length} {tr("हल किए गए", "answered")}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResumeSavedSession}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    <span>{tr("जारी रखें", "Resume")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveActivePracticeSession(null);
                      setSavedSession(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs font-medium cursor-pointer transition-colors"
                  >
                    {tr("हटाएँ", "Discard")}
                  </button>
                </div>
              </div>
            )}

            {/* Compact Single-Row Control Bar: Left Class Drawer + Center Mode Toggle + Right Important Qs */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 min-w-0">
              {/* Left: Class Drawer Trigger */}
              <button
                type="button"
                onClick={() => setShowClassDrawer(true)}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-950 dark:text-white text-[11px] sm:text-xs font-bold shadow-2xs cursor-pointer transition-colors whitespace-nowrap shrink-0"
                title={tr("कक्षा बदलें", "Switch Class")}
              >
                <span>{tr(`कक्षा ${classLevel}`, `Class ${classLevel}`)}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              </button>

              {/* Right: Instant vs Test Mode */}
              <div className="inline-grid grid-cols-2 bg-slate-200/80 dark:bg-slate-800/90 p-0.5 rounded-lg shrink-0">
                <button
                  type="button"
                  onClick={() => setFeedbackStyle("instant")}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    feedbackStyle === "instant"
                      ? "bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                  }`}
                >
                  <span className="sm:hidden">{tr("तुरंत", "Instant")}</span>
                  <span className="hidden sm:inline">{tr("तुरंत उत्तर", "Instant")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackStyle("exam")}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    feedbackStyle === "exam"
                      ? "bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                  }`}
                >
                  <span className="sm:hidden">{tr("परीक्षा", "Test")}</span>
                  <span className="hidden sm:inline">{tr("परीक्षा मोड", "Test Mode")}</span>
                </button>
              </div>
            </div>

            {/* Compact Focal Anchor: Full-Syllabus Board Mock */}
            <section className="rounded-xl bg-[#0F172A] dark:bg-[#111827] text-white border border-slate-800 px-3.5 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-xs text-slate-400 tabular-nums truncate">
                  <span className="text-amber-400 font-semibold">
                    {tr("संपूर्ण पाठ्यक्रम मॉक", "Full-Syllabus Mock")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {classLevel <= 5
                      ? tr("5 विषय · अद्वितीय प्रश्न", "5 Subjects · Unique MCQs")
                      : tr("सभी विषय · मिक्स अभ्यास", "All Subjects · Mixed Practice")}
                  </span>
                </div>
                <h3 className="text-sm sm:text-lg font-bold tracking-tight text-white leading-snug truncate mt-0.5">
                  {classLevel >= 9
                    ? tr(
                        `कक्षा ${classLevel} महा बोर्ड मिक्स मॉक`,
                        `Class ${classLevel} Mega Board Mix Mock`
                      )
                    : tr(
                        `कक्षा ${classLevel} महा संपूर्ण पाठ्यक्रम मॉक`,
                        `Class ${classLevel} Mega Full-Syllabus Mock`
                      )}
                </h3>
                <p className="hidden sm:block text-xs text-slate-300 truncate mt-0.5">
                  {classLevel <= 5
                    ? tr(
                        "हिंदी, अंग्रेजी, गणित, पर्यावरण (EVS) और सामान्य ज्ञान से चुनिंदा अद्वितीय प्रश्न।",
                        "Curated unique questions across Hindi, English, Maths, EVS & General Knowledge."
                      )
                    : tr(
                        "भौतिकी, रसायन, जीव विज्ञान, गणित व सामाजिक विज्ञान से संतुलित अद्वितीय प्रश्न।",
                        "Balanced unique board mock across Science, Maths & Social Science."
                      )}
                </p>
              </div>

              <button
                type="button"
                onClick={handleStartMegaMix}
                className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-950 font-bold text-[11px] sm:text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Shuffle className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{tr("शुरू करें", "Start Mix")}</span>
                <span className="hidden sm:inline">{tr("मॉक शुरू करें", "Start Mock")}</span>
              </button>
            </section>

            {/* Compact Revision Utility Row (no nested bloated card) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 py-3 border-y border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {tr("रिवीजन फ़ोल्डर", "Revision Folder")}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {progress.totalSolvedCount} {tr("प्रश्न हल", "Solved")}
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleStartRevision("wrong")}
                  className="flex-1 sm:flex-initial px-3 py-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-800 hover:border-rose-200 dark:hover:border-rose-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors tabular-nums whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>{tr("गलत सवाल", "Missed")}</span>
                  <span className="text-rose-600 dark:text-rose-400 font-bold">
                    ({wrongIds.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStartRevision("bookmark")}
                  className="flex-1 sm:flex-initial px-3 py-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors tabular-nums whitespace-nowrap"
                >
                  <BookmarkCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>{tr("सेव प्रश्न", "Saved")}</span>
                  <span className="text-slate-500 dark:text-slate-400 font-bold">
                    ({bookmarkIds.length})
                  </span>
                </button>

                {wrongIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setProgress((prev) =>
                        clearClassWrongQuestions(prev, classLevel, boardEdition)
                      );
                      toast.success(
                        tr("गलत सवालों की सूची साफ़ हो गई।", "Missed questions list cleared.")
                      );
                    }}
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 hover:text-rose-600 hover:border-rose-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    title={tr("गलत सवाल साफ़ करें", "Clear missed list")}
                    aria-label={tr("गलत सवाल साफ़ करें", "Clear missed list")}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Chapter Explorer */}
            <section className="space-y-4">
              {/* Category Editorial Underline Tabs + Category Mix Link */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
                  {categoriesForClass.map((cat) => {
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActiveCategory(cat.id)}
                        className={`pb-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                          active
                            ? "border-slate-950 dark:border-white text-slate-950 dark:text-white"
                            : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                      >
                        {isHi ? cat.hindiLabel : cat.label}
                      </button>
                    );
                  })}
                </div>

                {activeCategory !== "mathematics" && activeCatMeta && (
                  <button
                    type="button"
                    onClick={() => handleStartCategoryMix(activeCategory)}
                    className="pb-2.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>
                      {isHi
                        ? `${activeCatMeta.hindiLabel} मिक्स`
                        : `${activeCatMeta.label} Mix`}
                    </span>
                  </button>
                )}
              </div>

              {/* Sub-Subject Selector + Subject Mix Single Row */}
              <div className="flex items-center justify-between gap-2 min-w-0">
                {activeCatMeta && activeCatMeta.subjects.length > 1 ? (
                  <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                    {activeCatMeta.subjects.map((subId) => {
                      const sub = BOARD_SUBJECTS[subId];
                      const active = activeSubject === subId;
                      return (
                        <button
                          key={subId}
                          type="button"
                          onClick={() => setActiveSubject(subId)}
                          className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white"
                              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          {SUBJECT_ICONS[subId]}
                          <span>{isHi ? sub.hindiName : sub.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex-1 min-w-0 text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums truncate">
                    {isHi
                      ? `कक्षा ${classLevel} ${activeSubjectMeta.hindiName} · ${lessonsForSubject.length} अध्याय`
                      : `Class ${classLevel} ${activeSubjectMeta.name} · ${lessonsForSubject.length} Chapters`}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleStartSubjectMix(activeSubject)}
                  title={
                    isHi
                      ? `${activeSubjectMeta.hindiName} सभी अध्याय मिक्स`
                      : `${activeSubjectMeta.name} All Chapters Mix`
                  }
                  className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Shuffle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="sm:hidden">
                    {isHi ? "मिक्स टेस्ट" : "Mix Test"}
                  </span>
                  <span className="hidden sm:inline">
                    {isHi
                      ? `${activeSubjectMeta.hindiName} फुल मिक्स`
                      : `${activeSubjectMeta.name} Full Mix`}
                  </span>
                </button>
              </div>

              {/* Clean Chapter Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {lessonsForSubject.map((lesson) => {
                  const stat = progress.lessonStats[lesson.id];
                  const masteryPct = stat?.bestPct ?? null;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => handleStartLesson(lesson)}
                      className="group text-left rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A]/80 hover:border-slate-400 dark:hover:border-slate-600 p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer"
                    >
                      <div className="space-y-1.5 w-full">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span className="font-semibold">
                            {tr(
                              `अध्याय ${String(lesson.chapterNo).padStart(2, "0")}`,
                              `Chapter ${String(lesson.chapterNo).padStart(2, "0")}`
                            )}{" "}
                            ·{" "}
                            {(() => {
                              const effectiveCnt = genuineCountsByLesson[lesson.id];
                              const targetMin = getClassObjectiveTarget(classLevel);
                              if (effectiveCnt !== undefined && effectiveCnt >= targetMin) {
                                return (
                                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                    {tr(`${effectiveCnt} प्रश्न · फुल बुक`, `${effectiveCnt} MCQs · Full Book`)}
                                  </span>
                                );
                              }
                              if (effectiveCnt !== undefined) {
                                return tr(
                                  `${effectiveCnt} प्रश्न उपलब्ध`,
                                  `${effectiveCnt} MCQs Available`
                                );
                              }
                              return tr("ऑब्जेक्टिव बुक", "Objective Book");
                            })()}
                          </span>
                          {masteryPct !== null ? (
                            <span
                              className={`font-bold ${
                                masteryPct >= 75
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : masteryPct >= 40
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              {masteryPct}% {tr("तैयार", "Mastered")}
                            </span>
                          ) : (
                            <span>{tr("नया पाठ", "Ready")}</span>
                          )}
                        </div>

                        <h5 className="text-sm font-bold text-slate-950 dark:text-white leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                          {isHi ? lesson.hindiTitle : lesson.title}
                        </h5>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {isHi ? lesson.title : lesson.hindiTitle}
                        </p>
                        {(() => {
                          const subMeta = getLessonSubtopics(lesson);
                          const subList = isHi ? subMeta.hindiSubtopics : subMeta.subtopics;
                          return subList.length > 0 ? (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 pt-0.5">
                              {subList.length} {tr("उप-विषय", "Subtopics")} · {subList.slice(0, 2).join(" · ")}
                            </p>
                          ) : null;
                        })()}
                      </div>

                      <div className="w-full space-y-2 pt-1">
                        {masteryPct !== null && (
                          <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                masteryPct >= 75
                                  ? "bg-emerald-500"
                                  : masteryPct >= 40
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                              }`}
                              style={{ width: `${Math.min(100, masteryPct)}%` }}
                            />
                          </div>
                        )}
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 group-hover:text-slate-950 dark:group-hover:text-white">
                          <span>{tr("अभ्यास शुरू करें", "Start Practice")}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 group-hover:text-slate-900 dark:group-hover:text-white transition-all" />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ── STAGE 2: ACTIVE MCQ RUNNER ───────────────────────────────────── */}
        {!loadingQuestions && stage === "running" && currentQuestion && (
          <>
            {/* Hairline Flush Progress Track */}
            <div className="shrink-0 h-1 w-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full bg-slate-900 dark:bg-blue-500 transition-all duration-200"
                style={{
                  width: `${Math.round(((currentIdx + 1) / questions.length) * 100)}%`,
                }}
              />
            </div>

            {/* Clean Status Sub-Bar */}
            <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                <span className="text-slate-950 dark:text-white font-bold">
                  {currentIdx + 1}/{questions.length}
                </span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span>
                  {tr("हल", "Solved")} {liveCounts.attempted}
                </span>
                {feedbackStyle === "instant" && (
                  <>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{liveCounts.correct}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{liveCounts.wrong}</span>
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPalette((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline">{tr("सूची", "Grid")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSubmitTest}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-semibold cursor-pointer transition-colors"
                >
                  {tr("सबमिट करें", "Finish")}
                </button>
              </div>
            </div>

            {/* Collapsible Question Jump Grid */}
            {showPalette && (
              <div className="shrink-0 max-h-44 overflow-y-auto px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-10 sm:grid-cols-12 md:grid-cols-16 gap-1.5">
                  {questions.map((q, idx) => {
                    const chosen = answers[q.id];
                    const isAnswered = typeof chosen === "number";
                    const isCurrent = idx === currentIdx;
                    let cls =
                      "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700";
                    if (isAnswered) {
                      if (feedbackStyle === "instant") {
                        cls =
                          chosen === q.correctIndex
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-rose-600 text-white border-rose-600";
                      } else {
                        cls = "bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600";
                      }
                    }
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setCurrentIdx(idx);
                          setShowPalette(false);
                        }}
                        className={`h-7 rounded-md text-[11px] font-semibold tabular-nums border cursor-pointer transition-colors ${cls} ${
                          isCurrent
                            ? "ring-2 ring-blue-600 dark:ring-amber-400 ring-offset-1 dark:ring-offset-slate-900"
                            : ""
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Question Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-6 space-y-5 bg-white dark:bg-[#0B111E]">
              {/* Unboxed Subject · Lesson · Subtopic Meta + Bookmark */}
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  <span className="font-semibold text-slate-900 dark:text-slate-200">
                    {isHi
                      ? BOARD_SUBJECTS[currentQuestion.subjectId].hindiName
                      : BOARD_SUBJECTS[currentQuestion.subjectId].name}
                  </span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{currentQuestion.lessonTitle}</span>
                  {(currentQuestion.subtopicHi || currentQuestion.subtopic) && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="text-indigo-700 dark:text-indigo-300 font-medium">
                        {isHi
                          ? currentQuestion.subtopicHi || currentQuestion.subtopic
                          : currentQuestion.subtopic}
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleBookmark(currentQuestion.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                    bookmarkIds.includes(currentQuestion.id)
                      ? "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300"
                      : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {bookmarkIds.includes(currentQuestion.id) ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>{tr("सेव है", "Saved")}</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>{tr("सेव करें", "Save")}</span>
                    </>
                  )}
                </button>
              </div>

              {/* 8-Format Competency Question Prompt */}
              <div className="space-y-2">
                <span className="inline-block text-xs font-mono font-bold tabular-nums text-slate-400 dark:text-slate-500">
                  {tr("प्रश्न", "Question")} {String(currentIdx + 1).padStart(2, "0")}
                </span>
                <CompetencyQuestionBody
                  question={currentQuestion.question}
                  questionType={currentQuestion.questionType}
                  statements={currentQuestion.statements}
                  assertion={currentQuestion.assertion}
                  reason={currentQuestion.reason}
                  matchColumns={currentQuestion.matchColumns}
                  passage={currentQuestion.passage}
                  options={currentQuestion.options}
                  lang={practiceLang}
                />
              </div>

              {/* Options */}
              {(() => {
                const chosen = answers[currentQuestion.id];
                const isAnswered = typeof chosen === "number";
                const revealNow = feedbackStyle === "instant" && isAnswered;

                return (
                  <div className="space-y-2.5">
                    {currentQuestion.options.map((optText, oIdx) => {
                      const isChosen = chosen === oIdx;
                      const isCorrectOpt = oIdx === currentQuestion.correctIndex;

                      let btnStyle =
                        "bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600 text-slate-900 dark:text-slate-100";
                      let letterStyle =
                        "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300";
                      let statusBadge: React.ReactNode = null;

                      if (revealNow) {
                        if (isCorrectOpt) {
                          btnStyle =
                            "bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-500 text-emerald-950 dark:text-emerald-100";
                          letterStyle = "bg-emerald-600 text-white";
                          statusBadge = (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{tr("सही", "Correct")}</span>
                            </span>
                          );
                        } else if (isChosen) {
                          btnStyle =
                            "bg-rose-50/70 dark:bg-rose-950/35 border-rose-500 text-rose-950 dark:text-rose-100";
                          letterStyle = "bg-rose-600 text-white";
                          statusBadge = (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 shrink-0">
                              <XCircle className="w-4 h-4" />
                              <span>{tr("गलत", "Wrong")}</span>
                            </span>
                          );
                        } else {
                          btnStyle =
                            "bg-slate-50/60 dark:bg-slate-900/30 border-slate-200/70 dark:border-slate-800/60 text-slate-400 dark:text-slate-500";
                        }
                      } else if (isChosen) {
                        btnStyle =
                          "bg-slate-900/5 dark:bg-blue-950/40 border-slate-900 dark:border-blue-500 text-slate-950 dark:text-white";
                        letterStyle = "bg-slate-900 dark:bg-blue-600 text-white";
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => handleSelectOption(oIdx)}
                          className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${btnStyle}`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${letterStyle}`}
                            >
                              {OPTION_LETTERS[oIdx]}
                            </span>
                            <span className="text-sm sm:text-[15px] font-medium leading-snug">
                              {optText}
                            </span>
                          </div>
                          {statusBadge}
                        </button>
                      );
                    })}

                    {/* Clean Explanation Box */}
                    {revealNow && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 mt-3">
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          {chosen === currentQuestion.correctIndex ? (
                            <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{tr("सही उत्तर · व्याख्या", "Correct · Explanation")}</span>
                            </span>
                          ) : (
                            <span className="text-rose-700 dark:text-rose-400 inline-flex items-center gap-1.5">
                              <XCircle className="w-4 h-4" />
                              <span>
                                {tr(
                                  `सही उत्तर: विकल्प ${OPTION_LETTERS[currentQuestion.correctIndex]}`,
                                  `Correct Answer: Option ${OPTION_LETTERS[currentQuestion.correctIndex]}`
                                )}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {currentQuestion.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Footer Prev / Next */}
            <footer className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B111E] flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{tr("पिछला", "Previous")}</span>
              </button>

              <span className="text-xs font-mono font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {currentIdx + 1} / {questions.length}
              </span>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
                  }
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs sm:text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>{tr("अगला", "Next")}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitTest}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{tr("टेस्ट सबमिट करें", "Submit Test")}</span>
                </button>
              )}
            </footer>
          </>
        )}

        {/* ── STAGE 3: EXECUTIVE RESULT REPORT ────────────────────────────── */}
        {!loadingQuestions && stage === "result" && sessionMeta && (
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 bg-[#FAFBFD] dark:bg-[#090E1A]">
            {/* Executive Score Card */}
            <section className="rounded-2xl bg-[#0F172A] dark:bg-[#111827] text-white border border-slate-800 overflow-hidden">
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex items-center gap-4 sm:gap-5">
                  {/* Precision Radial Score Ring */}
                  <div className="relative w-22 h-22 shrink-0 flex items-center justify-center">
                    <svg className="w-22 h-22 -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
                      <circle
                        cx="46"
                        cy="46"
                        r={ringRadius}
                        fill="none"
                        stroke="rgba(255,255,255,0.1)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="46"
                        cy="46"
                        r={ringRadius}
                        fill="none"
                        stroke={ringStrokeColor}
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)" }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-extrabold tabular-nums leading-none text-white">
                        {liveCounts.pct}%
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        {tr("स्कोर", "Score")}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {liveCounts.pct >= 80
                          ? tr("उत्कृष्ट प्रदर्शन · बोर्ड टॉपर स्तर", "Excellent · Board Topper Level")
                          : liveCounts.pct >= 60
                          ? tr("अच्छी तैयारी · अभ्यास जारी रखें", "Good Preparation · Keep Practicing")
                          : tr("रिवीजन ज़रूरी है · गलत सवाल दोहराएँ", "Revision Recommended · Review Missed")}
                      </span>
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight text-white">
                      {liveCounts.correct}{" "}
                      <span className="text-slate-400 font-semibold text-lg sm:text-xl">
                        / {liveCounts.total}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400 truncate">
                      {isHi ? sessionMeta.subtitleHi : sessionMeta.subtitleEn}
                    </p>
                  </div>
                </div>

                {/* Disciplined Primary + Secondary Actions (No Rainbow Clutter) */}
                <div className="flex flex-col sm:items-end gap-2 shrink-0">
                  <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                    {missedInCurrentTest.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleStartRevision(
                            "wrong",
                            missedInCurrentTest.map((q) => q.id)
                          )
                        }
                        className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors tabular-nums whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>
                          {tr("गलत सवाल दोहराएँ", "Revise Missed")} ({missedInCurrentTest.length})
                        </span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={handleStartMegaMix}
                      className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                        missedInCurrentTest.length > 0
                          ? "bg-white/10 hover:bg-white/15 border border-white/15 text-white"
                          : "bg-white hover:bg-slate-100 text-slate-950"
                      }`}
                    >
                      <Shuffle className="w-3.5 h-3.5 shrink-0" />
                      <span>{tr("नया 100-MCQ मिक्स", "New 100-MCQ Mix")}</span>
                    </button>
                  </div>

                  {/* Quiet Share Row */}
                  <div className="flex items-center gap-4 pt-1 text-xs">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-400 hover:text-emerald-300 font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{tr("WhatsApp पर शेयर करें", "Share on WhatsApp")}</span>
                    </a>
                    <span className="text-slate-700" aria-hidden="true">|</span>
                    <button
                      type="button"
                      onClick={handleCopyShare}
                      className="text-slate-300 hover:text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copiedShare ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedShare ? tr("कॉपी हुआ", "Copied") : tr("स्कोर कॉपी करें", "Copy Score")}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 4-Column Structured Telemetry Bar */}
              <div className="grid grid-cols-4 border-t border-white/10 bg-white/[0.03] divide-x divide-white/10">
                <div className="px-3 py-3 text-center">
                  <p className="text-[11px] text-slate-400">{tr("सही", "Correct")}</p>
                  <p className="text-sm sm:text-base font-bold text-emerald-400 tabular-nums mt-0.5">
                    {liveCounts.correct}
                  </p>
                </div>
                <div className="px-3 py-3 text-center">
                  <p className="text-[11px] text-slate-400">{tr("गलत", "Wrong")}</p>
                  <p className="text-sm sm:text-base font-bold text-rose-400 tabular-nums mt-0.5">
                    {liveCounts.wrong}
                  </p>
                </div>
                <div className="px-3 py-3 text-center">
                  <p className="text-[11px] text-slate-400">{tr("छोड़े", "Skipped")}</p>
                  <p className="text-sm sm:text-base font-bold text-slate-300 tabular-nums mt-0.5">
                    {skippedCount}
                  </p>
                </div>
                <div className="px-3 py-3 text-center">
                  <p className="text-[11px] text-slate-400 inline-flex items-center gap-1 justify-center">
                    <Clock className="w-3 h-3" />
                    <span>{tr("समय", "Time")}</span>
                  </p>
                  <p className="text-sm sm:text-base font-bold text-white tabular-nums mt-0.5">
                    {formatDuration(finishDurationMs)}
                  </p>
                </div>
              </div>
            </section>

            {/* Subject-Wise Breakdown (when multi-subject) */}
            {subjectBreakdown.length > 1 && (
              <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A]/80 p-4 sm:p-5 space-y-3.5">
                <h4 className="text-sm font-bold text-slate-950 dark:text-white">
                  {tr("विषय-वार स्कोर विवरण", "Subject-Wise Accuracy")}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {subjectBreakdown.map((row) => {
                    const pct = Math.round((row.correct / row.total) * 100);
                    return (
                      <div key={row.subjectId} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-800 dark:text-slate-200">
                            {isHi
                              ? BOARD_SUBJECTS[row.subjectId].hindiName
                              : BOARD_SUBJECTS[row.subjectId].name}
                          </span>
                          <span className="tabular-nums text-slate-500 dark:text-slate-400">
                            {row.correct}/{row.total} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 75
                                ? "bg-emerald-500"
                                : pct >= 45
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Expandable Full Answer Review */}
            <section className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A]/80 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowReviewList((v) => !v)}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-sm font-semibold text-slate-950 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Eye className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span>
                    {tr(
                      `सभी ${questions.length} प्रश्नों के उत्तर व व्याख्या देखें`,
                      `Review All ${questions.length} Questions & Explanations`
                    )}
                  </span>
                </span>
                {showReviewList ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {showReviewList && (
                <div className="border-t border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 max-h-96 overflow-y-auto">
                  {questions.map((q, idx) => {
                    const chosen = answers[q.id];
                    const isRight = chosen === q.correctIndex;
                    return (
                      <div key={q.id} className="p-4 sm:px-5 space-y-1.5 text-xs sm:text-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0 space-y-1">
                            <span className="font-mono tabular-nums text-[11px] font-bold text-slate-400">
                              Q{String(idx + 1).padStart(2, "0")}
                            </span>
                            <CompetencyQuestionBody
                              question={q.question}
                              questionType={q.questionType}
                              statements={q.statements}
                              assertion={q.assertion}
                              reason={q.reason}
                              matchColumns={q.matchColumns}
                              passage={q.passage}
                              options={q.options}
                              subtopic={isHi ? q.subtopicHi || q.subtopic : q.subtopic}
                              lang={practiceLang}
                              compact
                            />
                          </div>
                          {typeof chosen === "number" ? (
                            isRight ? (
                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1 shrink-0 text-xs">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {tr("सही", "Correct")}
                              </span>
                            ) : (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold inline-flex items-center gap-1 shrink-0 text-xs">
                                <XCircle className="w-3.5 h-3.5" />
                                {tr("गलत", "Wrong")}
                              </span>
                            )
                          ) : (
                            <span className="text-slate-400 font-medium shrink-0 text-xs">
                              {tr("छोड़ा गया", "Skipped")}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                          {tr("सही उत्तर:", "Correct:")}{" "}
                          {OPTION_LETTERS[q.correctIndex]}.{" "}
                          {q.options[q.correctIndex]}
                          {typeof chosen === "number" && !isRight && (
                            <span className="text-rose-600 dark:text-rose-400 ml-2 font-medium">
                              ({tr("आपका उत्तर:", "Yours:")}{" "}
                              {OPTION_LETTERS[chosen]}. {q.options[chosen]})
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {q.explanation}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Upgraded Compact School Branding & Auto-Sliding Campus Card */}
            {!effectiveHideSchoolPromo && (
              <section className="rounded-xl overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-sm">
                {/* Compact Header Band with Real School Logo + Live Session / Offer */}
                <div className="px-3.5 sm:px-4 py-2.5 bg-[#0F172A] dark:bg-[#090F1E] border-b border-amber-400/20 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-white/10 border border-amber-400/35 text-amber-300 font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                      {resolvedSchoolLogo && !schoolLogoFailed ? (
                        <img
                          src={resolvedSchoolLogo}
                          alt={school.name}
                          referrerPolicy="no-referrer"
                          onLoad={(e) => {
                            if (e.currentTarget.naturalWidth > 0) setSchoolLogoLoaded(true);
                            else setSchoolLogoFailed(true);
                          }}
                          onError={() => setSchoolLogoFailed(true)}
                          className={`w-full h-full object-contain p-0.5 bg-white transition-opacity ${
                            schoolLogoLoaded ? "opacity-100" : "opacity-0"
                          }`}
                        />
                      ) : (
                        <span>{(school.name || "LM").slice(0, 2).toUpperCase()}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate tracking-tight">
                        {school.name}
                      </p>
                      {school.address && (
                        <p className="text-[10px] text-slate-400 truncate">
                          {school.address}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      offerActive && offerDiscountPct > 0
                        ? "text-emerald-300"
                        : "text-amber-300"
                    }`}
                  >
                    {offerActive && offerDiscountPct > 0
                      ? `${offerDiscountPct}% OFF · ${activeSessionLabel}`
                      : tr(`सत्र ${activeSessionLabel} प्रवेश`, `Session ${activeSessionLabel}`)}
                  </span>
                </div>

                {/* Compact Auto-Sliding Campus Photos Strip */}
                {promoCampusSlides.length > 0 && (
                  <div
                    ref={campusStripRef}
                    onMouseEnter={() => pauseCampusStrip()}
                    onMouseLeave={() => pauseCampusStrip(400)}
                    onTouchStart={() => pauseCampusStrip()}
                    onTouchEnd={() => pauseCampusStrip(1400)}
                    onPointerDown={() => pauseCampusStrip()}
                    onPointerUp={() => pauseCampusStrip(1400)}
                    className="overflow-x-auto no-scrollbar touch-pan-x select-none cursor-grab active:cursor-grabbing bg-slate-950/95 px-3 py-2.5 border-b border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="inline-flex items-center w-max">
                      {[0, 1].map((dupIdx) => (
                        <div key={dupIdx} className="inline-flex items-center gap-2.5 pr-2.5">
                          {promoCampusSlides.map((slide, sIdx) => {
                            const pKey = `${slide.id}_${sIdx}`;
                            const primaryFailed = Boolean(cardMediaFailed[`p_${pKey}`]);
                            const fallbackFailed = Boolean(cardMediaFailed[`f_${pKey}`]);
                            const activeSrc = primaryFailed ? slide.fallbackImg : slide.img;
                            const isLoaded = Boolean(cardMediaLoaded[`${pKey}_${activeSrc}`]);

                            return (
                              <div
                                key={`${dupIdx}-${pKey}`}
                                className="w-36 sm:w-44 h-20 sm:h-24 rounded-lg overflow-hidden bg-slate-900 border border-white/10 relative shrink-0"
                              >
                                {(!isLoaded || fallbackFailed) && (
                                  <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center bg-gradient-to-br from-[#0F172A] to-[#1E293B]">
                                    <Building2 className="w-4 h-4 text-amber-300/80 mb-1" />
                                    <p className="text-[10px] font-semibold text-white/80 line-clamp-1">
                                      {slide.title}
                                    </p>
                                  </div>
                                )}
                                {!fallbackFailed && (
                                  <img
                                    src={activeSrc}
                                    alt={slide.title}
                                    referrerPolicy="no-referrer"
                                    onLoad={(e) => {
                                      if (e.currentTarget.naturalWidth > 0) {
                                        setCardMediaLoaded((prev) =>
                                          prev[`${pKey}_${activeSrc}`]
                                            ? prev
                                            : { ...prev, [`${pKey}_${activeSrc}`]: true }
                                        );
                                      } else if (!primaryFailed && activeSrc !== slide.fallbackImg) {
                                        setCardMediaFailed((prev) => ({ ...prev, [`p_${pKey}`]: true }));
                                      } else {
                                        setCardMediaFailed((prev) => ({ ...prev, [`f_${pKey}`]: true }));
                                      }
                                    }}
                                    onError={() => {
                                      if (!primaryFailed && activeSrc !== slide.fallbackImg) {
                                        setCardMediaFailed((prev) => ({ ...prev, [`p_${pKey}`]: true }));
                                      } else {
                                        setCardMediaFailed((prev) => ({ ...prev, [`f_${pKey}`]: true }));
                                      }
                                    }}
                                    className={`w-full h-full object-cover transition-opacity duration-300 ${
                                      isLoaded ? "opacity-100" : "opacity-0"
                                    }`}
                                  />
                                )}
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-2 py-1">
                                  <p className="text-[10px] font-semibold text-white truncate">
                                    {slide.title}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Compact Info + Direct Actions */}
                <div className="p-3.5 sm:p-4 space-y-3">
                  <div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-snug tracking-tight">
                      {offerActive && offerDiscountPct > 0
                        ? offerCfg?.title ||
                          tr(
                            `${school.name} — ${offerDiscountPct}% एडमिशन छूट`,
                            `${school.name} — ${offerDiscountPct}% Admission Offer`
                          )
                        : tr(
                            `सत्र ${activeSessionLabel} · नर्सरी से कक्षा 9 नामांकन प्रारंभ`,
                            `Session ${activeSessionLabel} · Admissions Open`
                          )}
                    </h4>
                    <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5 line-clamp-2">
                      {websiteCfg.heroSubheadline ||
                        tr(
                          "पारदर्शी मासिक फीस, स्मार्ट क्लासरूम व ऑनलाइन एडमिशन की सुविधा।",
                          "Transparent monthly fee ledger, smart classrooms & instant online admission."
                        )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {onViewFees && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewFees();
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                      >
                        {tr("फीस व सीटें", "Fees & Seats")}
                      </button>
                    )}
                    {schoolPrimaryPhone && (
                      <a
                        href={`tel:${schoolPrimaryPhone}`}
                        className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>{tr("कॉल", "Call")}</span>
                      </a>
                    )}
                    {onOpenAdmission && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAdmission();
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-xs"
                      >
                        <span>{tr("ऑनलाइन एडमिशन", "Apply Online")}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Clean Footer Navigation */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handleExitToSetup}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{tr("दूसरा पाठ / मिक्स टेस्ट चुनें", "Choose Another Lesson or Mix")}</span>
              </button>
            </div>
          </div>
        )}

        {/* Left Slide-Over Class Selection Drawer */}
        {showClassDrawer && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex justify-start"
            onClick={() => setShowClassDrawer(false)}
          >
            <div
              className="w-72 max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col animate-in slide-in-from-left duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-black text-slate-950 dark:text-white">
                    {tr("कक्षा चुनें", "Select Class")}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tr("कक्षा 1 से 12 तक कोई भी चुनें", "Choose from Class 1 to 12")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowClassDrawer(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                  aria-label={tr("बंद करें", "Close")}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1] as BoardClassLevel[]).map((cls) => {
                  const selected = classLevel === cls;
                  const stageTag =
                    cls >= 11
                      ? tr("इंटरमीडिएट · बोर्ड (+2)", "Senior Secondary (+2)")
                      : cls >= 9
                      ? tr("हाई स्कूल · बोर्ड", "High School")
                      : cls >= 6
                      ? tr("मिडिल स्कूल", "Middle School")
                      : tr("प्राइमरी स्कूल", "Primary");
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => {
                        setClassLevel(cls);
                        setShowClassDrawer(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                        selected
                          ? "bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white shadow-sm"
                          : "bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-black">
                          {tr(`कक्षा ${cls}`, `Class ${cls}`)}
                        </p>
                        <p
                          className={`text-[10px] ${
                            selected
                              ? "text-slate-300 dark:text-slate-600"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {stageTag}
                        </p>
                      </div>
                      {selected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        <BoardMcqPaperPickerModal
          isOpen={paperMakerOpen}
          onClose={() => setPaperMakerOpen(false)}
          school={school}
          initialBoard={boardEdition}
          initialClassLevel={classLevel}
          initialSubjectId={activeSubject}
        />
      </div>
    </div>
  );
};
