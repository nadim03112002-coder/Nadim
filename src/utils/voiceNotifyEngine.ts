// @ts-nocheck
/**
 * NSTA Voice Notification Engine
 * Provides smart, human-grade text-to-speech for all incoming school & student notifications
 * (Fee alerts, Attendance in/out, Homework, Messenger chats, Store bookings, Driver updates).
 */
import {
  announceIncomingVoiceCaller,
  formatPrivacySafeFeeNotification,
  isCallerVoiceAnnounceEnabled,
  markCallVoiceHandled,
  stopIncomingVoiceCallerSpeech,
  wasCallVoiceRecentlyHandled,
} from "./schoolCallerId";

export interface VoiceNotifyConfig {
  enabled: boolean;
  rate: number; // 0.8 to 1.5 (default 1.0)
  pitch: number; // 0.8 to 1.2 (default 1.0)
  volume: number; // 0 to 1 (default 1.0)
  preferredLang: "hi-IN" | "en-IN" | "en-US";
}

const STORAGE_KEY = "nst_voice_notification_config";

export const getVoiceNotifyConfig = (): VoiceNotifyConfig => {
  if (typeof window === "undefined") {
    return { enabled: true, rate: 1.0, pitch: 1.0, volume: 1.0, preferredLang: "hi-IN" };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { enabled: true, rate: 1.0, pitch: 1.0, volume: 1.0, preferredLang: "hi-IN" };
};

export const saveVoiceNotifyConfig = (cfg: Partial<VoiceNotifyConfig>): VoiceNotifyConfig => {
  const current = getVoiceNotifyConfig();
  const next = { ...current, ...cfg };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
};

// Text cleaner specifically optimized for Indian school announcements
export const cleanTextForSpeech = (text: string): string => {
  if (!text) return "";

  let clean = text;

  // Replace Rupees symbol with "रुपये"
  clean = clean.replace(/₹\s*([0-9,]+)/g, "$1 रुपये");
  clean = clean.replace(/Rs\.?\s*([0-9,]+)/gi, "$1 रुपये");

  // Clean common abbreviations & call phrases so Hindi TTS pronounces them clearly
  clean = clean.replace(/\bAdm\.?\s*No\.?:?\s*([a-zA-Z0-9_-]+)/gi, "एडमिशन नंबर $1");
  clean = clean.replace(/\bRoll\s*No\.?:?\s*([0-9]+)/gi, "रोल नंबर $1");
  clean = clean.replace(/\bStd\.?\b/gi, "कक्षा");
  clean = clean.replace(/\bSec\.?\b/gi, "सेक्शन");
  clean = clean.replace(/\bClass Group Call\b/gi, "क्लास ग्रुप कॉल");
  clean = clean.replace(/\bVideo Call\b/gi, "वीडियो कॉल");
  clean = clean.replace(/\bVoice Call\b/gi, "वॉइस कॉल");
  clean = clean.replace(/\bMissed Call\b/gi, "मिस्ड कॉल");
  clean = clean.replace(/\bCall Ended\b/gi, "कॉल समाप्त हुई");
  clean = clean.replace(/\bCall Cancelled\b/gi, "कॉल रद्द हुई");
  clean = clean.replace(/\bClass Teacher\b/gi, "क्लास टीचर");
  clean = clean.replace(/\bSchool Admin\b/gi, "स्कूल एडमिन");

  // Clean emojis and special symbols
  clean = clean.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F900}-\u{1F9FF}\u{1F018}-\u{1F0F5}\u{1F200}-\u{1F270}]/gu, " ");

  // Turn separators and parens into clean micro-pauses so TTS doesn't read punctuation awkwardly
  clean = clean.replace(/\r?\n+/g, "। ");
  clean = clean.replace(/\s*[•·—–|]+\s*/g, ", ");
  clean = clean.replace(/\(\s*/g, ", ");
  clean = clean.replace(/\s*\)/g, " ");
  clean = clean.replace(/\s*&\s*/g, " और ");

  // Strip Markdown characters (*, _, #, ~, `, [, ])
  clean = clean.replace(/[*_#~`[\]]/g, " ");

  // Collapse consecutive whitespaces
  clean = clean.replace(/\s+/g, " ").trim();

  return clean;
};

// Find the best matching Hindi or Indian voice available on device
export const pickBestVoice = (voices: SpeechSynthesisVoice[], preferredLang: string = "hi-IN"): SpeechSynthesisVoice | null => {
  if (!voices || voices.length === 0) return null;

  // Priority 1: Exact language match for Hindi
  const hiVoice = voices.find(v => v.lang === "hi-IN" || v.lang.startsWith("hi"));
  if (preferredLang.startsWith("hi") && hiVoice) return hiVoice;

  // Priority 2: Indian English
  const inEnVoice = voices.find(v => v.lang === "en-IN" || v.name.toLowerCase().includes("india"));
  if (inEnVoice) return inEnVoice;

  // Priority 3: Google Hindi / Google Indian English if installed
  const googleVoice = voices.find(v => v.name.toLowerCase().includes("google") && (v.lang.includes("hi") || v.lang.includes("in")));
  if (googleVoice) return googleVoice;

  // Priority 4: Default language voice
  const langMatch = voices.find(v => v.lang.startsWith(preferredLang.slice(0, 2)));
  if (langMatch) return langMatch;

  return voices[0] || null;
};

let isSpeakingActive = false;
const recentSpokenCache = new Map<string, number>();
let sharedAudioCtx: AudioContext | null = null;
let hasPrimedSpeechEngine = false;
let hasUserActivation = false;

interface PendingSpeechItem {
  title: string;
  body?: string;
  options?: { force?: boolean; rate?: number; playTone?: boolean; dedupeKey?: string };
  queuedAt: number;
}
const pendingSpeechQueue: PendingSpeechItem[] = [];

const getSharedAudioContext = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
};

const enqueuePendingSpeech = (
  title: string,
  body?: string,
  options?: { force?: boolean; rate?: number; playTone?: boolean; dedupeKey?: string }
) => {
  const now = Date.now();
  const key = options?.dedupeKey || `${title}|${body || ""}`;
  const alreadyQueued = pendingSpeechQueue.some(
    (item) => (item.options?.dedupeKey || `${item.title}|${item.body || ""}`) === key
  );
  if (alreadyQueued) return;
  pendingSpeechQueue.push({
    title,
    body,
    options: { ...options, dedupeKey: `${key}__retry` },
    queuedAt: now,
  });
  while (pendingSpeechQueue.length > 3) {
    pendingSpeechQueue.shift();
  }
};

const flushPendingSpeechQueue = () => {
  if (pendingSpeechQueue.length === 0) return;
  const now = Date.now();
  const nextItem = pendingSpeechQueue.shift();
  if (!nextItem) return;
  if (now - nextItem.queuedAt > 90_000) {
    flushPendingSpeechQueue();
    return;
  }
  speakNotification(nextItem.title, nextItem.body, nextItem.options);
};

const normalizeDedupeKey = (title: string, body?: string, explicitKey?: string): string => {
  if (explicitKey && explicitKey.trim()) return `id:${explicitKey.trim()}`;
  const combined = `${title || ""}|${body || ""}`.replace(/\s+/g, " ").trim().toLowerCase();
  return `txt:${combined.slice(0, 180)}`;
};

const shouldSkipDuplicateSpeech = (key: string, windowMs = 12000): boolean => {
  if (!key) return false;
  const now = Date.now();
  const prev = recentSpokenCache.get(key);
  if (prev && now - prev < windowMs) {
    return true;
  }
  recentSpokenCache.set(key, now);
  if (recentSpokenCache.size > 100) {
    for (const [k, ts] of recentSpokenCache.entries()) {
      if (now - ts > 60000) recentSpokenCache.delete(k);
    }
  }
  return false;
};

// Pleasant two-tone chime (880Hz -> 1320Hz) alerting user before speech
export const playNotificationTone = () => {
  if (typeof window === "undefined") return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);

    // Two-tone bell chime
    osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
    osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.12); // E6

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.42);
  } catch {}
};

/**
 * Main speech trigger for any notification title & body
 */
export const speakNotification = (
  title: string,
  body?: string,
  options?: {
    force?: boolean;
    rate?: number;
    playTone?: boolean;
    dedupeKey?: string;
    onCharIndex?: (charIndex: number, cleanSpeech: string) => void;
    onSpeechEnd?: () => void;
  }
): boolean => {
  if (typeof window === "undefined") {
    return false;
  }

  const config = getVoiceNotifyConfig();
  if (!config.enabled && !options?.force) {
    return false;
  }

  const dKey = normalizeDedupeKey(title, body, options?.dedupeKey);
  if (shouldSkipDuplicateSpeech(dKey)) {
    return false;
  }

  const rawContent = body ? `${title}. ${body}` : title;
  const cleanSpeech = cleanTextForSpeech(rawContent);
  if (!cleanSpeech) return false;

  // Prefer native Android TextToSpeech when running inside the LIFE MAKER APK
  const androidBridge = (window as any).LifeMakerAndroid;
  if (androidBridge && typeof androidBridge.speakNativeVoice === "function") {
    try {
      if (options?.playTone !== false) {
        playNotificationTone();
      }
      androidBridge.speakNativeVoice(cleanSpeech, dKey);
      return true;
    } catch {}
  }

  if (!("speechSynthesis" in window)) {
    return false;
  }

  try {
    if (options?.playTone !== false) {
      playNotificationTone();
    }

    const userActivationActive = Boolean(
      hasUserActivation ||
        (typeof navigator !== "undefined" && (navigator as any).userActivation?.isActive) ||
        (typeof navigator !== "undefined" && (navigator as any).userActivation?.hasBeenActive)
    );

    if (!userActivationActive && !options?.force) {
      enqueuePendingSpeech(title, body, options);
    }

    // Cancel any previous speech so notifications don't overlap awkwardly
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      try { window.speechSynthesis.resume(); } catch {}
    }

    const utterance = new SpeechSynthesisUtterance(cleanSpeech);
    utterance.rate = options?.rate || config.rate || 1.0;
    utterance.pitch = config.pitch || 1.0;
    utterance.volume = config.volume || 1.0;

    const voices = window.speechSynthesis.getVoices();
    const voice = pickBestVoice(voices, config.preferredLang);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = config.preferredLang || "hi-IN";
    }

    utterance.onstart = () => {
      isSpeakingActive = true;
      window.dispatchEvent(new CustomEvent("nst_voice_speaking_state", { detail: { speaking: true, text: cleanSpeech } }));
    };

    utterance.onboundary = (event: any) => {
      if (typeof event?.charIndex === "number" && event.charIndex >= 0) {
        try {
          options?.onCharIndex?.(event.charIndex, cleanSpeech);
        } catch {}
      }
    };

    utterance.onend = () => {
      isSpeakingActive = false;
      window.dispatchEvent(new CustomEvent("nst_voice_speaking_state", { detail: { speaking: false } }));
      try {
        options?.onSpeechEnd?.();
      } catch {}
    };

    utterance.onerror = (e: any) => {
      isSpeakingActive = false;
      const errCode = String(e?.error || "").toLowerCase();
      if (errCode === "not-allowed" || errCode === "audio-busy" || errCode === "interrupted") {
        enqueuePendingSpeech(title, body, options);
      }
      console.warn("[VoiceNotifyEngine] Speech error:", e);
      window.dispatchEvent(new CustomEvent("nst_voice_speaking_state", { detail: { speaking: false } }));
    };

    // Call speechSynthesis.speak synchronously (no setTimeout) so user-gesture activation is never lost on Chrome Android / iOS Safari
    window.speechSynthesis.speak(utterance);

    return true;
  } catch (err) {
    console.warn("[VoiceNotifyEngine] Failed to speak notification:", err);
    enqueuePendingSpeech(title, body, options);
    return false;
  }
};

/**
 * Stop currently playing voice
 */
export const stopVoiceNotification = () => {
  pendingSpeechQueue.length = 0;
  try {
    (window as any).LifeMakerAndroid?.stopNativeVoice?.();
  } catch {}
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
      isSpeakingActive = false;
      window.dispatchEvent(new CustomEvent("nst_voice_speaking_state", { detail: { speaking: false } }));
    } catch {}
  }
};

/**
 * Play a test voice sample
 */
export const testVoiceNotificationSample = () => {
  return speakNotification(
    "नमस्ते!",
    "स्कूल नोटिफिकेशन आवाज़ सक्रिय है। अब सभी ज़रूरी संदेश बोलकर सुनाए जाएंगे।",
    { force: true, dedupeKey: `test_${Date.now()}` }
  );
};

// Global Listener initialization - connects to foreground notifications & tap-to-speak
if (typeof window !== "undefined") {
  // 1. Listen for foreground push/in-app notifications
  window.addEventListener("nst_foreground_notification", (event: any) => {
    const detail = event?.detail;
    const rawVoice =
      detail?.voiceSpeak ??
      detail?.payload?.voiceSpeak ??
      detail?.payload?.data?.voiceSpeak;
    const notifType = String(
      detail?.type ||
        detail?.payload?.type ||
        detail?.payload?.data?.type ||
        ""
    )
      .trim()
      .toUpperCase();
    const voiceExplicitlyOff =
      rawVoice === false ||
      rawVoice === 0 ||
      String(rawVoice).trim() === "0" ||
      String(rawVoice).trim().toLowerCase() === "false";

    if (notifType === "CALL_CANCELLED" || notifType === "CALL_ENDED" || notifType === "CALL_ACCEPTED") {
      stopIncomingVoiceCallerSpeech();
      stopVoiceNotification();
      return;
    }

    if (detail?.alreadySpoken || detail?.suppressVoice) return;

    if (notifType === "CALL_INCOMING") {
      if (voiceExplicitlyOff || !isCallerVoiceAnnounceEnabled()) return;
      const extra = detail?.extraData || detail?.payload?.extraData || detail?.payload?.data || {};
      const callId = String(extra?.callId || "").trim();
      if (callId && wasCallVoiceRecentlyHandled(callId, 6000)) {
        return;
      }
      const callUrl = String(detail?.url || detail?.payload?.url || extra?.url || "");
      const rawCallType = String(detail?.callType || extra?.callType || "").trim().toLowerCase();
      const resolvedCallType: "voice" | "video" | "sim" =
        rawCallType === "video" || String(detail?.title || "").toLowerCase().includes("video")
          ? "video"
          : rawCallType === "voice" || callUrl.includes("callId=") || Boolean(callId)
          ? "voice"
          : "sim";
      const callerName = String(
        extra?.callerName || detail?.senderName || detail?.payload?.senderName || detail?.title || "स्कूल स्टाफ"
      ).trim();
      const callerRole = String(extra?.callerRole || detail?.callerRole || "").trim();
      const schoolName = String(extra?.schoolName || detail?.schoolName || "").trim();
      const dedupeKey = callId
        ? `call_${callId}`
        : detail?.id || detail?.payload?.id || detail?.payload?.data?.id;
      if (callId) {
        markCallVoiceHandled(callId);
      }
      if (callerName || detail?.body) {
        announceIncomingVoiceCaller({
          callerName,
          callerRole,
          schoolName,
          callType: resolvedCallType,
          dedupeKey,
          force: Boolean(detail?.force),
        });
      }
      return;
    }

    const threadType = String(
      detail?.threadType ||
        detail?.payload?.threadType ||
        detail?.payload?.data?.threadType ||
        ""
    )
      .trim()
      .toUpperCase();
    const targetUrl = String(
      detail?.url || detail?.payload?.url || detail?.payload?.data?.url || ""
    );
    const isChatThread =
      threadType === "TEACHER_CHAT" ||
      threadType === "STUDENT_CHAT" ||
      targetUrl.includes("subTab=teacher") ||
      targetUrl.includes("subTab=friend");
    let messengerVoiceEnabled = true;
    try {
      const saved = localStorage.getItem("nsta_messenger_voice_announcements");
      messengerVoiceEnabled = saved === null ? true : JSON.parse(saved) !== false;
    } catch {
      messengerVoiceEnabled = localStorage.getItem("nsta_messenger_voice_announcements") !== "false";
    }
    if (voiceExplicitlyOff || (isChatThread && !messengerVoiceEnabled)) {
      return;
    }
    if (detail && (detail.title || detail.body)) {
      const extra = detail?.extraData || detail?.payload?.extraData || detail?.payload?.data || {};
      const safeFee = formatPrivacySafeFeeNotification({
        type: notifType,
        title: detail.title,
        body: detail.body,
        monthLabel: extra?.monthLabel || detail?.monthLabel,
        dueDate: extra?.dueDate || detail?.dueDate,
        slipType: extra?.slipType || detail?.slipType,
        audience: extra?.audience || detail?.audience,
        userId: detail?.userId || extra?.userId,
      });
      speakNotification(safeFee.title || "नया नोटिफिकेशन", safeFee.body, {
        dedupeKey: detail.id || detail.payload?.id || detail?.payload?.data?.id,
        force: Boolean(detail.force),
      });
    }
  });

  // 2. Listen for explicit voice notice events
  window.addEventListener("nst_voice_speak_notice", (event: any) => {
    const detail = event?.detail;
    if (detail && (detail.title || detail.text)) {
      speakNotification(detail.title || detail.text, detail.body, {
        dedupeKey: detail.id,
        force: Boolean(detail.force),
      });
    }
  });

  // 3. User Gesture Audio & Speech Unlocker (pre-warm AudioContext + silent TTS utterance and auto-flush queued notifications)
  const unlockAudioAndFlush = () => {
    hasUserActivation = true;
    try {
      const ctx = getSharedAudioContext();
      if (ctx && ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      if ("speechSynthesis" in window) {
        window.speechSynthesis.getVoices();
        if (window.speechSynthesis.paused) {
          try { window.speechSynthesis.resume(); } catch {}
        }
        if (!hasPrimedSpeechEngine && pendingSpeechQueue.length === 0) {
          hasPrimedSpeechEngine = true;
          try {
            const silent = new SpeechSynthesisUtterance("");
            silent.volume = 0;
            window.speechSynthesis.speak(silent);
          } catch {}
        }
      }
      flushPendingSpeechQueue();
    } catch {}
  };
  window.addEventListener("pointerdown", unlockAudioAndFlush, { passive: true });
  window.addEventListener("click", unlockAudioAndFlush, { passive: true });
  window.addEventListener("touchstart", unlockAudioAndFlush, { passive: true });
  window.addEventListener("keydown", unlockAudioAndFlush, { passive: true });
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && hasUserActivation) {
        flushPendingSpeechQueue();
      }
    });
  }
}

