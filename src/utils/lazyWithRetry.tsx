import React, { Component, Suspense, useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { PremiumLoadingState } from "../components/school/PremiumLoadingState";

const PRELOADED_IMPORTERS = new WeakSet<() => Promise<unknown>>();

export function preloadLazyChunk<T>(importer: () => Promise<T>): void {
  if (typeof window === "undefined" || PRELOADED_IMPORTERS.has(importer)) return;
  PRELOADED_IMPORTERS.add(importer);
  try {
    void importer().catch(() => {
      PRELOADED_IMPORTERS.delete(importer);
    });
  } catch {
    PRELOADED_IMPORTERS.delete(importer);
  }
}

export function scheduleIdlePreload(
  importers: Array<() => Promise<unknown>>,
  delayMs = 2200
): () => void {
  if (typeof window === "undefined") return () => {};
  const timer = window.setTimeout(() => {
    const run = () => {
      importers.forEach((imp, idx) => {
        window.setTimeout(() => preloadLazyChunk(imp), idx * 350);
      });
    };
    const w = window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
    if (typeof w.requestIdleCallback === "function") {
      w.requestIdleCallback(run, { timeout: 2000 });
    } else {
      run();
    }
  }, delayMs);
  return () => window.clearTimeout(timer);
}

export function isChunkLoadError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || "");
  return (
    msg.includes("ChunkLoadError") ||
    msg.includes("Loading chunk") ||
    msg.includes("Loading CSS chunk") ||
    msg.includes("Failed to fetch dynamically") ||
    msg.includes("dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("Unable to preload CSS") ||
    msg.includes("error loading dynamically imported module") ||
    msg.includes("504") ||
    msg.includes("Outdated Optimize Dep")
  );
}

export function isViteHookMismatchError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || "");
  return (
    msg.includes("Cannot read properties of null (reading 'useState')") ||
    msg.includes("Cannot read properties of null (reading 'useEffect')") ||
    msg.includes("Cannot read properties of null (reading 'useRef')") ||
    msg.includes("Cannot read properties of null (reading 'useContext')") ||
    msg.includes("Invalid hook call")
  );
}

export async function clearStaleModuleCaches(): Promise<void> {
  try {
    if (typeof window !== "undefined" && "caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.map(async (key) => {
          if (
            key === "nsta-assets-v2" ||
            key === "nsta-pages-v2" ||
            key === "nsta-shell-v2" ||
            key === "nsta-lazy-assets-v3"
          ) {
            await window.caches.delete(key);
            return;
          }
          if (!key.startsWith("nsta-")) return;
          try {
            const cache = await window.caches.open(key);
            const reqs = await cache.keys();
            await Promise.all(
              reqs
                .filter((req) => {
                  try {
                    const p = new URL(req.url).pathname;
                    return (
                      p.startsWith("/src/") ||
                      p.startsWith("/@") ||
                      p.startsWith("/node_modules/") ||
                      p.startsWith("/assets/") ||
                      p.includes("/.vite/")
                    );
                  } catch {
                    return false;
                  }
                })
                .map((req) => cache.delete(req))
            );
          } catch {}
        })
      );
    }
  } catch {}
  try {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(regs.map((r) => r.update()));
    }
  } catch {}
}

/**
 * Clears stale cached HTML/chunk entries and triggers at most 1 throttled reload
 * when online so users don't get stuck on "Reload Page" after a new deployment or Vite re-bundle.
 * Returns true if a reload was initiated.
 */
export function recoverFromStaleChunkOrHooks(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  try {
    const tsKey = "__nsta_lazy_chunk_reload";
    const winKey = "__nsta_lazy_chunk_reload_win";
    const now = Date.now();
    const lastTs = Number(sessionStorage.getItem(tsKey) || 0);
    if (now - lastTs < 12000) return false;

    const rawWin = sessionStorage.getItem(winKey) || "";
    const [winStartStr, countStr] = rawWin.split(":");
    const winStart = Number(winStartStr || 0);
    let count = Number(countStr || 0);
    if (now - winStart > 60000) {
      count = 0;
    }
    if (count >= 2) return false;

    sessionStorage.setItem(tsKey, String(now));
    sessionStorage.setItem(winKey, `${count === 0 ? now : winStart}:${count + 1}`);
    void clearStaleModuleCaches().finally(() => {
      window.location.reload();
    });
    return true;
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} load timeout (${Math.round(ms / 1000)}s)`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  moduleName = "Module"
): React.LazyExoticComponent<T> {
  let retryListeners: Array<() => void> = [];

  const createLazyAttempt = () =>
    React.lazy(async () => {
      const offlineAtStart = typeof navigator !== "undefined" && navigator.onLine === false;
      const maxAttempts = offlineAtStart ? 1 : 4;
      const timeoutMs = offlineAtStart ? 4500 : 25000;
      let lastErr: unknown;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          return await withTimeout(importer(), timeoutMs, moduleName);
        } catch (err) {
          lastErr = err;
          if (attempt < maxAttempts && (typeof navigator === "undefined" || navigator.onLine !== false)) {
            await new Promise((res) => window.setTimeout(res, attempt * 500));
          } else {
            break;
          }
        }
      }

      if (isChunkLoadError(lastErr) || isViteHookMismatchError(lastErr)) {
        if (recoverFromStaleChunkOrHooks()) {
          return new Promise<never>(() => {});
        }
      }

      const FallbackCard: React.FC = () => {
        const isOfflineNow = typeof navigator !== "undefined" && navigator.onLine === false;
        return (
          <div className="min-h-[260px] flex flex-col items-center justify-center p-6 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 m-3 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-3">
              <WifiOff className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {isOfflineNow ? `${moduleName} अभी ऑफ़लाइन उपलब्ध नहीं है` : `${moduleName} load nahi ho saka`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
              {isOfflineNow
                ? "इस सेक्शन को पहली बार खोलने के लिए इंटरनेट ज़रूरी है। नेट आते ही यह अपने-आप सेव हो जाएगा।"
                : "Network slow ya naya app update aaya ho sakta hai. Dobara koshish karein."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
              <button
                type="button"
                onClick={() => {
                  currentLazy = createLazyAttempt();
                  retryListeners.forEach((fn) => fn());
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => {
                  void clearStaleModuleCaches().finally(() => window.location.reload());
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        );
      };
      void lastErr;
      return { default: FallbackCard as unknown as T };
    });

  let currentLazy = createLazyAttempt();

  const ResilientLazyWrapper = React.forwardRef<any, any>((props, ref) => {
    const [, setTick] = useState(0);
    useEffect(() => {
      const listener = () => setTick((t) => t + 1);
      retryListeners.push(listener);
      return () => {
        retryListeners = retryListeners.filter((l) => l !== listener);
      };
    }, []);
    const ActiveComp = currentLazy as unknown as React.ComponentType<any>;
    return <ActiveComp {...props} ref={ref} />;
  });

  ResilientLazyWrapper.displayName = `Lazy(${moduleName})`;
  return ResilientLazyWrapper as unknown as React.LazyExoticComponent<T>;
}

const DelayedLoadingFallback: React.FC<{
  title?: string;
  onRetry?: () => void;
}> = ({ title = "Loading...", onRetry }) => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 18000);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <PremiumLoadingState
      title={`${title} khul raha hai...`}
      subtitle={
        slow
          ? "Internet slow lag raha hai. Agar ruka rahe toh Retry ya Reload dabayein."
          : "Synchronizing module components"
      }
      tone="auto"
      variant="section"
      accent="emerald"
      actions={
        slow ? (
          <>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => void clearStaleModuleCaches().finally(() => window.location.reload())}
              className="px-3.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
            >
              Reload App
            </button>
          </>
        ) : undefined
      }
    />
  );
};

interface ErrorBoundaryState {
  hasError: boolean;
  retryCount: number;
}

class LazyErrorBoundary extends Component<
  { title?: string; resetKey?: string | number; onReset?: () => void; children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, retryCount: 0 };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { title?: string; resetKey?: string | number }) {
    if (
      this.state.hasError &&
      (prevProps.title !== this.props.title || prevProps.resetKey !== this.props.resetKey)
    ) {
      this.setState({ hasError: false, retryCount: 0 });
    }
  }

  componentDidCatch(error: Error) {
    console.warn(`[LazyErrorBoundary] ${this.props.title || "Module"} caught:`, error);
    if (isViteHookMismatchError(error) || isChunkLoadError(error)) {
      if (this.state.retryCount < 2) {
        window.setTimeout(() => {
          this.setState((s) => ({ hasError: false, retryCount: s.retryCount + 1 }));
          this.props.onReset?.();
        }, 550);
        return;
      }
      recoverFromStaleChunkOrHooks();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[240px] flex flex-col items-center justify-center p-6 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 m-3">
          <p className="text-sm font-black text-slate-900 dark:text-white">
            {this.props.title || "Page"} open karne me error aaya
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Niche Retry ya Reload par tap karein.
          </p>
          <div className="flex items-center gap-2 mt-4">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, retryCount: 0 });
                this.props.onReset?.();
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void clearStaleModuleCaches().finally(() => window.location.reload())}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const LazyPanelBoundary: React.FC<{
  title?: string;
  panelName?: string;
  resetKey?: string | number;
  children: React.ReactNode;
}> = ({ title, panelName, resetKey, children }) => {
  const [retryKey, setRetryKey] = useState(0);
  const resolvedTitle = title || panelName || "Module";
  const handleRetry = () => setRetryKey((k) => k + 1);

  return (
    <LazyErrorBoundary title={resolvedTitle} resetKey={resetKey} onReset={handleRetry}>
      <Suspense fallback={<DelayedLoadingFallback title={resolvedTitle} onRetry={handleRetry} />}>
        <React.Fragment key={retryKey}>{children}</React.Fragment>
      </Suspense>
    </LazyErrorBoundary>
  );
};
