import { AlertTriangle, Home, RotateCcw, Trash2 } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import {
  clearFavoriteToolIds,
  clearRecentToolIds,
  THEME_STORAGE_KEY,
} from '../../utils/storage';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Intentionally avoid logging sensitive user inputs or file payloads to the console.
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, message: '' });
    if (window.location.pathname !== '/') {
      window.location.assign('/');
    }
  };

  private handleResetPreferences = () => {
    try {
      clearRecentToolIds();
      clearFavoriteToolIds();
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore restricted storage errors
    }
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
        <div
          role="alert"
          aria-live="assertive"
          className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-6 shadow-sm sm:p-8 dark:border-rose-900/60 dark:bg-slate-900"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Something went wrong in Toolora
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Your files stayed on your device and were not uploaded. Reload the page or return to
                the homepage to continue safely.
              </p>
              {this.state.message && (
                <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs break-words text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {this.state.message}
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reload Toolora
                </button>
                <button
                  type="button"
                  onClick={this.handleGoHome}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  Return Home
                </button>
                <button
                  type="button"
                  onClick={this.handleResetPreferences}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-transparent px-3.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Local Preferences
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
