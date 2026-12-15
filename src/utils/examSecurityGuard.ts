import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export interface ExamSecurityBridge {
  isNativeApp?: () => boolean;
  setExamSecureMode?: (enabled: boolean) => boolean;
  isExamSecureModeEnabled?: () => boolean;
  setScreenCaptureBlocked?: (enabled: boolean) => boolean;
  isScreenCaptureBlocked?: () => boolean;
  startExamScreenPinning?: () => boolean;
  stopExamScreenPinning?: () => void;
  isExamScreenPinned?: () => boolean;
}

function getExamBridge(): ExamSecurityBridge | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { LifeMakerAndroid?: ExamSecurityBridge }).LifeMakerAndroid || null;
}

let activeSecureLockCount = 0;
let activeCaptureBlockCount = 0;

function syncNativeCaptureFallback(): void {
  const bridge = getExamBridge();
  if (!bridge) return;
  const needsExamMode = activeSecureLockCount > 0;
  const needsCaptureBlock = activeCaptureBlockCount > 0;
  try {
    if (bridge.setScreenCaptureBlocked) {
      bridge.setScreenCaptureBlocked(needsCaptureBlock);
      bridge.setExamSecureMode?.(needsExamMode);
    } else if (bridge.setExamSecureMode) {
      // Backward compatibility for already-installed APKs: setExamSecureMode enables FLAG_SECURE
      bridge.setExamSecureMode(needsExamMode || needsCaptureBlock);
    }
  } catch {}
}

export function retainNativeExamSecureMode(): boolean {
  activeSecureLockCount += 1;
  syncNativeCaptureFallback();
  const bridge = getExamBridge();
  return Boolean(bridge?.setExamSecureMode || bridge?.setScreenCaptureBlocked);
}

export function releaseNativeExamSecureMode(): void {
  activeSecureLockCount = Math.max(0, activeSecureLockCount - 1);
  syncNativeCaptureFallback();
  if (activeSecureLockCount > 0) return;
  const bridge = getExamBridge();
  try {
    bridge?.stopExamScreenPinning?.();
  } catch {}
}

export function retainContentCaptureBlock(): boolean {
  activeCaptureBlockCount += 1;
  syncNativeCaptureFallback();
  const bridge = getExamBridge();
  return Boolean(bridge?.setScreenCaptureBlocked || bridge?.setExamSecureMode);
}

export function releaseContentCaptureBlock(): void {
  activeCaptureBlockCount = Math.max(0, activeCaptureBlockCount - 1);
  syncNativeCaptureFallback();
}

export interface UseScreenCaptureGuardOptions {
  active?: boolean;
  label?: string;
}

/**
 * Blocks Android screenshots & screen recordings (FLAG_SECURE via native bridge)
 * plus browser copy, right-click, drag, text selection, PrintScreen, and print shortcuts
 * on study content (notes, PDFs, videos, quizzes, question banks) without triggering exam auto-submit.
 */
export function useScreenCaptureGuard(
  active: boolean = true,
  options?: Omit<UseScreenCaptureGuardOptions, "active">
): { isNativeProtected: boolean } {
  const [isNativeProtected, setIsNativeProtected] = useState(false);
  const label = options?.label || "कंटेंट सुरक्षा";

  useEffect(() => {
    if (!active) {
      setIsNativeProtected(false);
      return;
    }

    const enabledNative = retainContentCaptureBlock();
    setIsNativeProtected(enabledNative);

    const prevUserSelect = document.body.style.userSelect;
    const prevWebkitSelect = (document.body.style as any).webkitUserSelect || "";
    const prevTouchCallout = (document.body.style as any).webkitTouchCallout || "";
    document.body.style.userSelect = "none";
    (document.body.style as any).webkitUserSelect = "none";
    (document.body.style as any).webkitTouchCallout = "none";

    const isEditableField = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
    };

    const handleBlockedCopy = (e: ClipboardEvent) => {
      if (isEditableField(e.target)) return;
      e.preventDefault();
      toast.error(`🔒 ${label}: कॉपी करना प्रतिबंधित है!`, {
        id: "content-copy-blocked",
        duration: 2000,
      });
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableField(e.target)) return;
      e.preventDefault();
    };

    const handleSelectStart = (e: Event) => {
      if (isEditableField(e.target)) return;
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      if (isEditableField(e.target)) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key?.toLowerCase() || "";
      if (e.key === "PrintScreen") {
        e.preventDefault();
        toast.error(`🔒 ${label}: स्क्रीनशॉट लेना प्रतिबंधित है!`, {
          id: "content-shot-blocked",
          duration: 2400,
        });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && ["c", "x", "u", "s", "p"].includes(key)) {
        if (isEditableField(e.target) && ["c", "x"].includes(key)) return;
        e.preventDefault();
        toast.error(`🔒 ${label}: सेव, कॉपी या प्रिंट प्रतिबंधित है।`, {
          id: "content-shortcut-blocked",
          duration: 2200,
        });
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c", "s"].includes(key)) {
        e.preventDefault();
      }
      if (e.key === "F12") {
        e.preventDefault();
      }
    };

    document.addEventListener("copy", handleBlockedCopy);
    document.addEventListener("cut", handleBlockedCopy);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("selectstart", handleSelectStart);
    document.addEventListener("dragstart", handleDragStart);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      releaseContentCaptureBlock();
      document.body.style.userSelect = prevUserSelect;
      (document.body.style as any).webkitUserSelect = prevWebkitSelect;
      (document.body.style as any).webkitTouchCallout = prevTouchCallout;

      document.removeEventListener("copy", handleBlockedCopy);
      document.removeEventListener("cut", handleBlockedCopy);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("selectstart", handleSelectStart);
      document.removeEventListener("dragstart", handleDragStart);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [active, label]);

  return { isNativeProtected };
}

export interface UseExamSecurityGuardOptions {
  active: boolean;
  examLabel?: string;
  maxViolations?: number;
  autoSubmitOnMax?: boolean;
  autoPinScreen?: boolean;
  onViolation?: (count: number, reason: string) => void;
  onAutoSubmit?: (reason: string, count: number) => void;
}

export interface UseExamSecurityGuardResult {
  isNativeAndroid: boolean;
  nativeSecureActive: boolean;
  isScreenPinned: boolean;
  violationCount: number;
  maxViolations: number;
  lastViolationReason: string | null;
  warningBanner: string | null;
  dismissWarning: () => void;
  requestScreenPinning: () => boolean;
  resetViolations: () => void;
}

function formatViolationReasonHi(reason: string): string {
  switch (reason) {
    case "screen_unpinned":
      return "स्क्रीन पिन (Kiosk Lock) हटाना";
    case "multi_window_split":
      return "स्प्लिट-स्क्रीन / मल्टी-विंडो";
    case "app_backgrounded":
    case "tab_hidden":
      return "दूसरा ऐप या टैब खोलना";
    case "overlay_or_focus_lost":
    case "window_blur":
      return "फ्लोटिंग AI / पॉपअप या स्क्रीन से बाहर जाना";
    case "copy_attempt":
      return "प्रश्न कॉपी करने की कोशिश";
    default:
      return "स्क्रीन फ़ोकस बदलना";
  }
}

export function useExamSecurityGuard(
  options: UseExamSecurityGuardOptions
): UseExamSecurityGuardResult {
  const {
    active,
    maxViolations = 3,
    autoSubmitOnMax = true,
    autoPinScreen = true,
    onViolation,
    onAutoSubmit,
  } = options;

  const [violationCount, setViolationCount] = useState(0);
  const [lastViolationReason, setLastViolationReason] = useState<string | null>(null);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [nativeSecureActive, setNativeSecureActive] = useState(false);
  const [isScreenPinned, setIsScreenPinned] = useState(false);

  const countRef = useRef(0);
  const lastEventAtRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  const suppressBlurUntilRef = useRef(0);
  const onViolationRef = useRef(onViolation);
  const onAutoSubmitRef = useRef(onAutoSubmit);

  useEffect(() => {
    onViolationRef.current = onViolation;
  }, [onViolation]);

  useEffect(() => {
    onAutoSubmitRef.current = onAutoSubmit;
  }, [onAutoSubmit]);

  const isNativeAndroid = Boolean(
    getExamBridge()?.setExamSecureMode || getExamBridge()?.isNativeApp?.()
  );

  const resetViolations = useCallback(() => {
    countRef.current = 0;
    autoSubmittedRef.current = false;
    setViolationCount(0);
    setLastViolationReason(null);
    setWarningBanner(null);
  }, []);

  const dismissWarning = useCallback(() => {
    setWarningBanner(null);
  }, []);

  const requestScreenPinning = useCallback((): boolean => {
    const bridge = getExamBridge();
    try {
      if (bridge?.startExamScreenPinning) {
        suppressBlurUntilRef.current = Date.now() + 5500;
        const ok = Boolean(bridge.startExamScreenPinning());
        window.setTimeout(() => {
          try {
            setIsScreenPinned(Boolean(bridge.isExamScreenPinned?.()));
          } catch {}
        }, 850);
        return ok;
      }
    } catch {}
    return false;
  }, []);

  useEffect(() => {
    if (!active) {
      setNativeSecureActive(false);
      setIsScreenPinned(false);
      return;
    }

    countRef.current = 0;
    autoSubmittedRef.current = false;
    setViolationCount(0);
    setLastViolationReason(null);
    setWarningBanner(null);

    const enabledNative = retainNativeExamSecureMode();
    setNativeSecureActive(enabledNative);

    const bridge = getExamBridge();
    try {
      setIsScreenPinned(Boolean(bridge?.isExamScreenPinned?.()));
    } catch {
      setIsScreenPinned(false);
    }

    let autoPinTimeoutId: number | null = null;
    if (autoPinScreen && bridge?.startExamScreenPinning) {
      autoPinTimeoutId = window.setTimeout(() => {
        autoPinTimeoutId = null;
        try {
          if (!bridge.isExamScreenPinned?.()) {
            suppressBlurUntilRef.current = Date.now() + 5500;
            bridge.startExamScreenPinning?.();
          } else {
            setIsScreenPinned(true);
          }
        } catch {}
      }, 450);
    }

    // Prevent text selection / long-press callout on test UI
    const prevUserSelect = document.body.style.userSelect;
    const prevWebkitSelect = (document.body.style as any).webkitUserSelect || "";
    const prevTouchCallout = (document.body.style as any).webkitTouchCallout || "";
    document.body.style.userSelect = "none";
    (document.body.style as any).webkitUserSelect = "none";
    (document.body.style as any).webkitTouchCallout = "none";

    const recordViolation = (reason: string) => {
      if (autoSubmittedRef.current) return;
      const now = Date.now();
      if (now - lastEventAtRef.current < 1500) return;
      lastEventAtRef.current = now;

      const nextCount = countRef.current + 1;
      countRef.current = nextCount;
      setViolationCount(nextCount);
      setLastViolationReason(reason);

      const reasonHi = formatViolationReasonHi(reason);
      onViolationRef.current?.(nextCount, reason);

      if (autoSubmitOnMax && nextCount >= maxViolations) {
        autoSubmittedRef.current = true;
        const maxMsg = `🚨 एंटी-चीट अलर्ट (${nextCount}/${maxViolations}): "${reasonHi}" के कारण टेस्ट ऑटो-सबमिट हो रहा है!`;
        setWarningBanner(maxMsg);
        toast.error(maxMsg, { duration: 6000 });
        onAutoSubmitRef.current?.(reason, nextCount);
      } else {
        const warnMsg = `⚠️ चेतावनी ${nextCount}/${maxViolations}: ${reasonHi} मना है! ${maxViolations - nextCount} बार और होने पर टेस्ट ऑटो-सबमिट हो जाएगा।`;
        setWarningBanner(warnMsg);
        toast.warning(warnMsg, { duration: 4500 });
      }
    };

    const isEditableField = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
    };

    const handleBlockedClipboard = (e: ClipboardEvent) => {
      if (isEditableField(e.target) && e.type === "paste") return;
      e.preventDefault();
      toast.error("🔒 परीक्षा सुरक्षा: प्रश्न कॉपी/पेस्ट करना प्रतिबंधित है!", {
        id: "exam-copy-blocked",
        duration: 2200,
      });
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleSelectStart = (e: Event) => {
      if (isEditableField(e.target)) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key?.toLowerCase() || "";
      if (e.key === "PrintScreen") {
        e.preventDefault();
        toast.error("🔒 परीक्षा सुरक्षा: स्क्रीनशॉट लेना प्रतिबंधित है!", {
          id: "exam-shot-blocked",
          duration: 2500,
        });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && ["c", "x", "u", "s", "p"].includes(key)) {
        if (isEditableField(e.target) && key === "x") return;
        e.preventDefault();
        toast.error("🔒 परीक्षा के दौरान कॉपी/प्रिंट शॉर्टकट बंद हैं।", {
          id: "exam-shortcut-blocked",
          duration: 2200,
        });
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(key)) {
        e.preventDefault();
      }
      if (e.key === "F12") {
        e.preventDefault();
      }
    };

    const handleNativeFocusViolation = (evt: Event) => {
      const detail = (evt as CustomEvent<{ reason?: string }>).detail;
      recordViolation(detail?.reason || "overlay_or_focus_lost");
    };

    const handleNativePinState = (evt: Event) => {
      const detail = (evt as CustomEvent<{ pinned?: boolean }>).detail;
      const pinned = Boolean(detail?.pinned);
      setIsScreenPinned(pinned);
      if (pinned && suppressBlurUntilRef.current > Date.now()) {
        suppressBlurUntilRef.current = Date.now() + 400;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordViolation("tab_hidden");
      }
    };

    let blurTimeoutId: number | null = null;
    const handleWindowBlur = () => {
      if (Date.now() < suppressBlurUntilRef.current) return;
      if (blurTimeoutId !== null) window.clearTimeout(blurTimeoutId);
      blurTimeoutId = window.setTimeout(() => {
        blurTimeoutId = null;
        if (Date.now() < suppressBlurUntilRef.current) return;
        if (!document.hasFocus()) {
          recordViolation("window_blur");
        }
      }, 320);
    };

    document.addEventListener("copy", handleBlockedClipboard);
    document.addEventListener("cut", handleBlockedClipboard);
    document.addEventListener("paste", handleBlockedClipboard);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("selectstart", handleSelectStart);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("android-exam-focus-violation", handleNativeFocusViolation);
    window.addEventListener("android-exam-pin-state", handleNativePinState);

    return () => {
      if (autoPinTimeoutId !== null) window.clearTimeout(autoPinTimeoutId);
      if (blurTimeoutId !== null) window.clearTimeout(blurTimeoutId);
      releaseNativeExamSecureMode();
      document.body.style.userSelect = prevUserSelect;
      (document.body.style as any).webkitUserSelect = prevWebkitSelect;
      (document.body.style as any).webkitTouchCallout = prevTouchCallout;

      document.removeEventListener("copy", handleBlockedClipboard);
      document.removeEventListener("cut", handleBlockedClipboard);
      document.removeEventListener("paste", handleBlockedClipboard);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("selectstart", handleSelectStart);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("android-exam-focus-violation", handleNativeFocusViolation);
      window.removeEventListener("android-exam-pin-state", handleNativePinState);
    };
  }, [active, maxViolations, autoSubmitOnMax, autoPinScreen]);

  return {
    isNativeAndroid,
    nativeSecureActive,
    isScreenPinned,
    violationCount,
    maxViolations,
    lastViolationReason,
    warningBanner,
    dismissWarning,
    requestScreenPinning,
    resetViolations,
  };
}
