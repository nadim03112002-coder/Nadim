import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCcw, Home, WifiOff, Copy, Check } from 'lucide-react';
import { storage } from '../utils/storage';
import { logErrorToFirebase, extractFunctionName, deriveErrorReason, getErrorLoggerContextSnapshot } from '../utils/errorLogger';
import { reportCrash } from '../utils/maintenanceManager';
import { MaintenanceScreen } from './MaintenanceScreen';

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    }
  } catch {}
  return false;
}

interface Props {
  children: ReactNode;
  fallbackLabel?: string;
  resetKey?: string | number;
  onError?: (error: Error, info: ErrorInfo) => void;
  compact?: boolean;
  /** When set, crash is auto-reported to Firebase RTDB and a maintenance screen is shown. */
  crashTarget?: 'studentDashboard' | 'adminDashboard';
  /** Override maintenance title shown when crashTarget is set */
  maintenanceTitle?: string;
  /** Override maintenance message shown when crashTarget is set */
  maintenanceMessage?: string;
  /** Override retry minutes shown when crashTarget is set */
  maintenanceRetryMinutes?: number;
  /** Custom fallback renderer — overrides compact/crashTarget fallback. Receives (error, onRetry). */
  fallback?: (error: Error | null, onRetry: () => void) => ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  componentStack?: string;
  retryCount: number;
  copied: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    componentStack: undefined,
    retryCount: 0,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidUpdate(prevProps: Props) {
    if (
      this.state.hasError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false, error: null, componentStack: undefined, retryCount: 0, copied: false });
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.props.onError?.(error, errorInfo);
    const msg = error?.message || error?.toString() || '';
    const compStack = errorInfo?.componentStack ?? undefined;
    this.setState({ componentStack: compStack });

    const isViteHookMismatch =
      msg.includes("Cannot read properties of null (reading 'useState')") ||
      msg.includes("Cannot read properties of null (reading 'useEffect')") ||
      msg.includes("Cannot read properties of null (reading 'useRef')") ||
      msg.includes("Invalid hook call");

    const isChunkError =
      msg.includes('ChunkLoadError') ||
      msg.includes('Loading chunk') ||
      msg.includes('Failed to fetch dynamically') ||
      msg.includes('dynamically imported module') ||
      msg.includes('Importing a module script failed');

    if (isViteHookMismatch) {
      try {
        const lastReload = Number(sessionStorage.getItem('nst_vite_hook_reload_ts') || '0');
        if (Date.now() - lastReload > 15000) {
          sessionStorage.setItem('nst_vite_hook_reload_ts', String(Date.now()));
          const clearCaches =
            typeof window !== 'undefined' && 'caches' in window
              ? window.caches
                  .keys()
                  .then((keys) =>
                    Promise.all(
                      keys
                        .filter((k) => k === 'nsta-assets-v2' || k === 'nsta-pages-v2' || k === 'nsta-shell-v2')
                        .map((k) => window.caches.delete(k))
                    )
                  )
              : Promise.resolve();
          const updateSw =
            typeof navigator !== 'undefined' && 'serviceWorker' in navigator
              ? navigator.serviceWorker
                  .getRegistrations()
                  .then((regs) => Promise.allSettled(regs.map((r) => r.update())))
              : Promise.resolve();
          void Promise.allSettled([clearCaches, updateSw]).finally(() => {
            window.location.reload();
          });
          return;
        }
      } catch {}
    }

    // Only log real app errors to Firebase, skip transient network / dev-server chunk load blips
    if (!isChunkError) {
      logErrorToFirebase(error, {
        type: 'react',
        severity: 'critical',
        componentStack: compStack,
        moduleName: this.props.fallbackLabel,
        functionName: extractFunctionName(error?.stack, compStack),
      }).catch(() => {});
    }

    // Smart Crash Protection: auto-report crash to Firebase so admin can see it (do not report transient chunk load errors)
    if (this.props.crashTarget && !isChunkError) {
      reportCrash(this.props.crashTarget, msg).catch(() => {});
    }

    if (isChunkError) {
      console.warn('[IIC] ChunkLoadError / Dynamic import failed — auto-retrying in 600ms…');
      if (this.state.retryCount < 5) {
        setTimeout(() => {
          this.setState(s => ({ hasError: false, error: null, retryCount: s.retryCount + 1 }));
        }, 600);
        return;
      }
      try { window.location.reload(); } catch {}
      return;
    }

    console.error('[IIC] ErrorBoundary caught:', error, errorInfo);
  }

  private handleCopyCrashReport = () => {
    const err = this.state.error;
    const msg = err?.message || String(err || 'Unknown error');
    const fn = extractFunctionName(err?.stack, this.state.componentStack) || 'Unknown';
    const ctx = getErrorLoggerContextSnapshot();
    const lines = [
      `SCHOOL+ Crash Report`,
      `Module: ${this.props.fallbackLabel || ctx.activeModule || 'Unknown'}`,
      `Function: ${fn}`,
      `Reason: ${deriveErrorReason(msg, 'react')}`,
      `User: ${ctx.userName || 'Guest'} (${ctx.userRole || 'Unknown'})`,
      ctx.studentName ? `Student: ${ctx.studentName}${ctx.className ? ` (${ctx.className})` : ''}` : '',
      ctx.userPhone ? `Phone: ${ctx.userPhone}` : '',
      `Error: ${msg}`,
      `Stack: ${(err?.stack || '').slice(0, 600)}`,
    ].filter(Boolean).join('\n');

    void copyTextSafely(lines).then((ok) => {
      if (ok) {
        this.setState({ copied: true });
        setTimeout(() => this.setState({ copied: false }), 2000);
      }
    });
  };

  private handleRetry = () => {
    const errText = this.state.error?.message || this.state.error?.toString() || '';
    const isChunkError =
      errText.includes('ChunkLoadError') ||
      errText.includes('Loading chunk') ||
      errText.includes('Failed to fetch dynamically') ||
      errText.includes('dynamically imported module') ||
      errText.includes('Importing a module script failed');

    if (isChunkError) {
      try {
        sessionStorage.clear();
        window.location.reload();
      } catch {}
      this.setState({ hasError: false, error: null, retryCount: 0 });
      return;
    }
    this.setState(s => ({ hasError: false, error: null, retryCount: s.retryCount + 1 }));
  };

  private handleGoHome = () => {
    storage.setItem('nst_active_student_tab', 'HOME');
    localStorage.removeItem('nst_active_view');
    this.setState({ hasError: false, error: null, retryCount: 0 });
    try { window.history.pushState({}, '', '/'); } catch {}
    window.location.reload();
  };

  private handleReset = () => {
    // Only clear content/cache keys — preserve user session and saved notes
    // so the user doesn't get logged out and lose access to their data.
    const KEEP_KEYS = ['nst_current_user', 'nst_users', 'nst_firebase_project_id', 'nst_user_history', 'nst_system_settings'];
    Object.keys(localStorage).forEach(k => {
      if (!KEEP_KEYS.includes(k)) localStorage.removeItem(k);
    });
    storage.clearContentCache().catch(() => {});
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) return this.props.children;

    const isOffline = !navigator.onLine;
    const label = this.props.fallbackLabel ?? 'page';

    const errText = this.state.error?.message || this.state.error?.toString() || '';
    const isChunkError =
      errText.includes('ChunkLoadError') ||
      errText.includes('Loading chunk') ||
      errText.includes('Failed to fetch dynamically') ||
      errText.includes('dynamically imported module') ||
      errText.includes('Importing a module script failed');

    // Custom fallback takes priority over built-in renders
    if (this.props.fallback) {
      return this.props.fallback(this.state.error, this.handleRetry) as React.ReactElement;
    }

    if (isChunkError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-900 text-white text-center">
          <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mb-4" />
          <h2 className="text-lg font-bold text-slate-100">App Load Ho Raha Hai...</h2>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            Module connect ho raha hai, kripya 1 second intezar karein.
          </p>
          <button
            onClick={this.handleRetry}
            className="mt-4 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold rounded-xl shadow active:scale-95 transition-all flex items-center gap-2"
          >
            <RefreshCcw size={14} /> Dobara Koshish Karein
          </button>
        </div>
      );
    }

    // Smart Crash Protection: show professional maintenance screen instead of React error
    if (this.props.crashTarget === 'studentDashboard' && !isOffline) {
      return (
        <MaintenanceScreen
          title={this.props.maintenanceTitle}
          message={this.props.maintenanceMessage}
          retryMinutes={this.props.maintenanceRetryMinutes}
          pageName={this.props.fallbackLabel}
          onRetry={this.handleRetry}
          onGoHome={this.handleGoHome}
        />
      );
    }

    if (this.props.compact) {
      return (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 rounded-2xl p-4 my-2"
        >
          <div className="flex items-center gap-2 text-sm text-red-700 font-semibold">
            {isOffline
              ? <><WifiOff size={16} className="shrink-0" /> Offline — {label} failed to load</>
              : <><span aria-hidden>⚠️</span> Error in {label}</>
            }
          </div>
          {this.state.retryCount < 2 && (
            <button
              onClick={this.handleRetry}
              aria-label={`Retry ${label}`}
              className="shrink-0 flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-xl hover:bg-blue-100 transition-colors"
            >
              <RefreshCcw size={13} /> Retry
            </button>
          )}
        </div>
      );
    }

    return (
      <div
        role="alert"
        aria-live="assertive"
        className="min-h-screen flex flex-col items-center justify-center p-5 text-center font-sans"
        style={{ background: 'linear-gradient(135deg,#f8fafc 0%,#eff6ff 100%)' }}>
        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 w-full max-w-sm p-6">

          {isOffline ? (
            <div className="w-14 h-14 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <WifiOff size={26} className="text-amber-500" aria-hidden />
            </div>
          ) : (
            <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl" aria-hidden>⚠️</span>
            </div>
          )}

          <h1 className="text-lg font-black text-slate-800 mb-1">
            {isOffline ? 'No internet connection' : 'Something went wrong'}
          </h1>
          <p className="text-slate-500 text-xs mb-4">
            {isOffline
              ? 'Check your network connection and try again.'
              : `An error occurred in ${label}. The admin has been notified.`}
          </p>

          {/* Technical error details — intentionally hidden from users.
              Admin ko Firebase RTDB ke error_logs mein poori detail milti hai. */}

          <div className="space-y-2.5">
            {this.state.retryCount < 2 && (
              <button onClick={this.handleRetry}
                aria-label="Try again"
                className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-blue-700 transition-colors shadow-md shadow-blue-100">
                <RefreshCcw size={15} aria-hidden /> Try Again
              </button>
            )}
            <button onClick={this.handleGoHome}
              aria-label="Go to Home"
              className="w-full bg-slate-100 text-slate-700 font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-slate-200 transition-colors">
              <Home size={15} aria-hidden /> Go to Home
            </button>
            <button onClick={this.handleCopyCrashReport}
              aria-label="Copy Error Details"
              className="w-full bg-amber-50 text-amber-800 border border-amber-200 font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 hover:bg-amber-100 transition-colors text-xs">
              {this.state.copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
              {this.state.copied ? 'Copied! Admin/Support ko bhejein' : 'Copy Error Report'}
            </button>
            <button onClick={this.handleReset}
              aria-label="Reset app"
              className="w-full text-slate-400 text-[10px] py-1 hover:text-red-400 transition-colors">
              Reset App (last resort)
            </button>
          </div>
        </div>
      </div>
    );
  }
}
