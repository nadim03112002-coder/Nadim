import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

interface BackHandlerEntry {
  id: string;
  priority: number;
  seq: number;
  onBack: () => void;
}

declare global {
  interface Window {
    __nstHandleBackPress?: () => 'handled' | 'root';
  }
}

const backStack: BackHandlerEntry[] = [];
let seqCounter = 0;
let initialized = false;
let isExiting = false;
let lastRootBackAt = 0;
let lastHandledBackAt = 0;
let lastKnownHref = typeof window !== 'undefined' ? window.location.href : '/';
let routePopHandler: (() => void) | null = null;

function isOnRootPath(): boolean {
  try {
    const p = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
    const sp = new URLSearchParams(window.location.search);
    const hasSpecialVerify = Boolean(
      sp.get('verify') ||
        sp.get('verify-certificate') ||
        sp.get('cNo') ||
        sp.get('certNo') ||
        sp.get('dispatchNo') ||
        sp.get('v') === 'id'
    );
    return p === '/' && !hasSpecialVerify;
  } catch {
    return true;
  }
}

function isInsideNativeAndroidWebView(): boolean {
  try {
    return Boolean((window as any).LifeMakerAndroid);
  } catch {
    return false;
  }
}

export function syncCurrentUrlForBackNavigation(): void {
  if (typeof window === 'undefined') return;
  lastKnownHref = window.location.href;
  lastRootBackAt = 0;
}

/**
 * Ensures there is a guarded history entry on top of the stack so pressing
 * browser/Android Back fires `popstate` instead of leaving the SPA immediately.
 */
export function ensureBackTrapArmed(targetHref?: string, forcePush: boolean = false): void {
  if (typeof window === 'undefined' || isExiting) return;
  try {
    const state = window.history.state;
    if (!forcePush && state && state.__nstBackTrap === true) {
      return;
    }
    const hrefToKeep = targetHref || window.location.href;
    window.history.pushState(
      {
        ...(state && typeof state === 'object' ? state : {}),
        __nstBackTrap: true,
        __nstTrapSeq: Date.now(),
      },
      '',
      hrefToKeep
    );
    lastKnownHref = window.location.href;
  } catch {
    // Ignore history restrictions in sandboxed frames
  }
}

function removeBackHandlerById(id: string): void {
  const idx = backStack.findIndex((item) => item.id === id);
  if (idx !== -1) {
    backStack.splice(idx, 1);
  }
}

function popHighestPriorityHandler(): BackHandlerEntry | null {
  if (backStack.length === 0) return null;
  let bestIdx = 0;
  for (let i = 1; i < backStack.length; i++) {
    const cur = backStack[i];
    const best = backStack[bestIdx];
    if (
      cur.priority > best.priority ||
      (cur.priority === best.priority && cur.seq > best.seq)
    ) {
      bestIdx = i;
    }
  }
  const [picked] = backStack.splice(bestIdx, 1);
  return picked || null;
}

/**
 * Synchronous back handler invoked directly by Android native `MainActivity.kt`
 * before WebView history or `finish()` is ever considered.
 * Returns `'handled'` if an in-app layer/modal/tab/route stepped back,
 * or `'root'` ONLY when genuinely on the root home screen with nothing open.
 */
export function handleAppBackPress(): 'handled' | 'root' {
  if (typeof window === 'undefined') return 'root';

  // 1. Always close the topmost registered modal / overlay / sub-view / tab first
  if (backStack.length > 0) {
    const top = popHighestPriorityHandler();
    lastRootBackAt = 0;
    lastHandledBackAt = Date.now();
    ensureBackTrapArmed(window.location.href);
    if (top) {
      try {
        top.onBack();
      } catch (err) {
        console.warn('[BackNav] Handler error:', err);
      }
    }
    return 'handled';
  }

  // 2. If currently on a non-root route (e.g. /login, /admission, /verify), navigate cleanly back to root
  if (!isOnRootPath()) {
    lastRootBackAt = 0;
    lastHandledBackAt = Date.now();
    try {
      window.history.replaceState({ __nstBackTrap: true }, '', '/');
      lastKnownHref = window.location.href;
      routePopHandler?.();
      ensureBackTrapArmed(window.location.href, true);
    } catch {
      try {
        routePopHandler?.();
      } catch {}
    }
    return 'handled';
  }

  // 3. Guard against rapid accidental double-tap immediately after closing a sub-screen
  if (Date.now() - lastHandledBackAt < 450) {
    return 'handled';
  }

  return 'root';
}

export function initGlobalBackNavigation(onRoutePop?: () => void): () => void {
  routePopHandler = onRoutePop || null;
  if (typeof window === 'undefined') return () => {};

  // Always expose the synchronous native hook for Android MainActivity
  window.__nstHandleBackPress = handleAppBackPress;

  if (initialized) {
    return () => {
      routePopHandler = null;
    };
  }
  initialized = true;
  lastKnownHref = window.location.href;

  // Arm the history trap immediately on boot (don't wait only for pointerdown)
  ensureBackTrapArmed();

  const onUserGesture = () => {
    if (isExiting) return;
    if (backStack.length > 0 || isOnRootPath()) {
      ensureBackTrapArmed();
    }
  };

  const onPopState = () => {
    if (isExiting) return;

    const prevHref = lastKnownHref;
    const nextHref = window.location.href;
    const urlChanged = prevHref !== nextHref;
    lastKnownHref = nextHref;

    // Priority 1: Always close the topmost active modal / sub-view / tab first
    if (backStack.length > 0) {
      const top = popHighestPriorityHandler();
      ensureBackTrapArmed(urlChanged ? prevHref : nextHref, true);
      lastRootBackAt = 0;
      lastHandledBackAt = Date.now();
      if (top) {
        try {
          top.onBack();
        } catch (err) {
          console.warn('[BackNav] Handler error:', err);
        }
      }
      return;
    }

    // Priority 2: If URL actually changed (e.g., /login -> / or /admission -> /), let App router transition
    if (urlChanged) {
      lastRootBackAt = 0;
      lastHandledBackAt = Date.now();
      try {
        routePopHandler?.();
      } catch {}
      if (isOnRootPath()) {
        ensureBackTrapArmed(window.location.href, true);
      }
      return;
    }

    // Priority 3: On non-root routes (/login, /admission, /verify), return to root instead of exiting
    if (!isOnRootPath()) {
      lastRootBackAt = 0;
      lastHandledBackAt = Date.now();
      try {
        window.history.replaceState({ __nstBackTrap: true }, '', '/');
        lastKnownHref = window.location.href;
        routePopHandler?.();
        ensureBackTrapArmed(window.location.href, true);
      } catch {
        try {
          routePopHandler?.();
        } catch {}
      }
      return;
    }

    // Prevent a fast double-tap right after closing a modal/sub-screen from exiting immediately
    const now = Date.now();
    if (now - lastHandledBackAt < 500) {
      ensureBackTrapArmed(window.location.href, true);
      return;
    }

    // Inside Native Android APK, MainActivity handles root double-back exit directly
    if (isInsideNativeAndroidWebView()) {
      ensureBackTrapArmed(window.location.href, true);
      return;
    }

    // Priority 4 (Browser / PWA): Double-Back-to-Exit safety ONLY at true root Home
    if (now - lastRootBackAt < 2200) {
      isExiting = true;
      try {
        toast.dismiss('nst-back-exit-toast');
      } catch {}
      setTimeout(() => {
        try {
          window.history.back();
        } catch {}
        setTimeout(() => {
          isExiting = false;
          lastRootBackAt = 0;
        }, 600);
      }, 0);
      return;
    }

    lastRootBackAt = now;
    ensureBackTrapArmed(window.location.href, true);
    try {
      toast.info('बाहर निकलने के लिए फिर से Back दबाएं', {
        id: 'nst-back-exit-toast',
        duration: 2000,
      });
    } catch {}
  };

  window.addEventListener('pointerdown', onUserGesture, { passive: true, capture: true });
  window.addEventListener('keydown', onUserGesture, { passive: true, capture: true });
  window.addEventListener('popstate', onPopState);

  return () => {
    routePopHandler = null;
  };
}

/**
 * Registers an active modal, drawer, sub-view, or feature tab into the global Back stack.
 * When the user presses Android/browser Back, the highest-priority (and most recently opened)
 * layer closes first instead of exiting the app.
 */
export function useBackHandler(
  isActive: boolean,
  onBack: () => void,
  priority: number = 0
): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!isActive || typeof window === 'undefined') return;
    const id = `nst_back_${++seqCounter}`;
    backStack.push({
      id,
      priority,
      seq: seqCounter,
      onBack: () => onBackRef.current(),
    });
    ensureBackTrapArmed();
    return () => {
      removeBackHandlerById(id);
    };
  }, [isActive, priority]);
}
