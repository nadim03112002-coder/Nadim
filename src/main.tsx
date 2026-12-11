import React, { Component, ErrorInfo, ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './app.css';
import { Toaster } from 'sonner';
import './services/offlineSyncService';
import { logErrorToFirebase, extractFunctionName, deriveErrorReason, getErrorLoggerContextSnapshot } from './utils/errorLogger';
import { copyTextSafely } from './components/ErrorBoundary';

// Tier 1 Google Maps Platform Demo Key quota & auth failure detection
if (typeof window !== 'undefined') {
  (window as any).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };

  // Disable tap-and-hold text selection & browser long-press selection callout outside form fields
  const isEditableTarget = (target: EventTarget | null): boolean => {
    if (!target || !(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    return Boolean(target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'));
  };

  document.addEventListener('selectstart', (e) => {
    if (!isEditableTarget(e.target)) {
      e.preventDefault();
    }
  });

  document.addEventListener('contextmenu', (e) => {
    if (!isEditableTarget(e.target)) {
      e.preventDefault();
    }
  });
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  copied?: boolean;
}

class RootErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, copied: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error, copied: false };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in React tree:', error, errorInfo);
    const errStr = String(error?.message || error || '');
    const isChunkOrHookError =
      errStr.includes("reading 'useState'") ||
      errStr.includes("Invalid hook call") ||
      errStr.includes("Failed to fetch dynamically imported module");

    logErrorToFirebase(error, {
      type: 'react',
      severity: 'critical',
      componentStack: errorInfo?.componentStack ?? undefined,
      moduleName: 'Root Application',
      functionName: extractFunctionName(error?.stack, errorInfo?.componentStack ?? undefined),
    }).catch(() => {});

    // Auto-recover from stale chunks / dual React instance when dev server was restarted (never loop while offline)
    const isOnlineNow = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (isChunkOrHookError && isOnlineNow) {
      const reloadKey = '__nsta_stale_chunk_reload';
      const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
      if (Date.now() - lastReload > 8000) {
        sessionStorage.setItem(reloadKey, String(Date.now()));
        console.warn('[RootErrorBoundary] Detected stale dev module mismatch, clearing SW module cache and reloading...');
        void clearStaleDevModuleCaches().finally(() => {
          window.location.reload();
        });
      }
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  handleCopyDetails = () => {
    const err = this.state.error;
    const msg = err?.message || String(err || 'Unknown error');
    const ctx = getErrorLoggerContextSnapshot();
    const report = [
      `SCHOOL+ Crash Report`,
      `Module: ${ctx.activeModule || 'Root Application'}`,
      `Function: ${extractFunctionName(err?.stack) || 'Unknown'}`,
      `Reason: ${deriveErrorReason(msg, 'react')}`,
      `User: ${ctx.userName || 'Guest'} (${ctx.userRole || 'Unknown'})`,
      `Error: ${msg}`,
      `Stack: ${(err?.stack || '').slice(0, 600)}`,
    ].join('\n');
    void copyTextSafely(report).then((ok) => {
      if (ok) {
        this.setState({ copied: true });
        setTimeout(() => this.setState({ copied: false }), 2000);
      }
    });
  };

  handleReset = () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch (e) {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center shadow-2xl">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-2xl">
              ⚠️
            </div>
            <h2 className="text-xl font-bold text-slate-100 mb-2">Application Notice</h2>
            <p className="text-sm text-slate-400 mb-6">
              A temporary issue occurred while rendering. Admin has been notified automatically. Click below to reload.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={this.handleReload}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-xl text-sm transition-colors shadow-lg shadow-blue-600/25"
              >
                Reload App
              </button>
              <button
                onClick={this.handleCopyDetails}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 font-medium rounded-xl text-sm transition-colors border border-slate-700"
              >
                {this.state.copied ? '✓ Copied' : 'Copy Error'}
              </button>
              <button
                onClick={this.handleReset}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl text-sm transition-colors border border-slate-700"
              >
                Reset Data
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

async function clearStaleDevModuleCaches(): Promise<void> {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(
        keys.map(async (key) => {
          if (key === 'nsta-assets-v2' || key === 'nsta-pages-v2' || key === 'nsta-shell-v2') {
            await window.caches.delete(key);
            return;
          }
          if (!key.startsWith('nsta-')) return;
          try {
            const cache = await window.caches.open(key);
            const reqs = await cache.keys();
            await Promise.all(
              reqs
                .filter((req) => {
                  try {
                    const p = new URL(req.url).pathname;
                    return (
                      p.startsWith('/src/') ||
                      p.startsWith('/@') ||
                      p.startsWith('/node_modules/') ||
                      p.includes('/.vite/')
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
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.allSettled(regs.map((r) => r.unregister()));
    }
  } catch {}
}

if (typeof window !== 'undefined' && import.meta.env.DEV) {
  void clearStaleDevModuleCaches();
}

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <RootErrorBoundary>
        <App />
        <Toaster richColors position="top-center" />
      </RootErrorBoundary>
    </React.StrictMode>
  );

  // Register unified root PWA & Web Push Service Worker in production builds only
  // (avoid caching stale Vite dev modules inside AI Studio preview)
  if (typeof window !== 'undefined' && !import.meta.env.DEV && 'serviceWorker' in navigator) {
    const registerOfflineSw = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((registration) => {
          void registration.update().catch(() => {});
          // If an updated worker is waiting, activate it smoothly
          if (registration.waiting) {
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          window.addEventListener('online', () => {
            registration.update().catch(() => {});
          });
        })
        .catch(() => {
          navigator.serviceWorker
            .register('/firebase-messaging-sw.js', { scope: '/', updateViaCache: 'none' })
            .catch(() => {});
        });
    };

    if (document.readyState === 'complete') {
      registerOfflineSw();
    } else {
      window.addEventListener('load', registerOfflineSw, { once: true });
    }
  }
}


