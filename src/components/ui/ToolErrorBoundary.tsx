import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface ToolErrorBoundaryProps {
  toolName: string;
  resetKey: string;
  children: ReactNode;
}

interface ToolErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

/**
 * Isolates runtime and lazy-chunk loading errors inside individual tool workspaces
 * so the rest of Toolora stays usable and users get accessible recovery actions.
 */
export class ToolErrorBoundary extends Component<
  ToolErrorBoundaryProps,
  ToolErrorBoundaryState
> {
  state: ToolErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ToolErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error interrupted this tool.',
    };
  }

  componentDidUpdate(prevProps: ToolErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error(`ToolErrorBoundary caught error in ${this.props.toolName}:`, error, info);
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      const isChunkError =
        this.state.errorMessage?.toLowerCase().includes('dynamically imported module') ||
        this.state.errorMessage?.toLowerCase().includes('loading chunk') ||
        this.state.errorMessage?.toLowerCase().includes('failed to fetch');

      return (
        <div
          role="alert"
          className="mx-auto my-8 max-w-2xl rounded-2xl border border-rose-200 bg-rose-50/80 p-6 text-center sm:p-8 dark:border-rose-900/60 dark:bg-rose-950/30"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display mt-4 text-lg font-bold text-slate-950 dark:text-white">
            {isChunkError
              ? `Could not load ${this.props.toolName}`
              : `${this.props.toolName} encountered an issue`}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {isChunkError
              ? 'The tool bundle could not be downloaded—this can happen when offline or right after an app update. Reload or try again once connected.'
              : this.state.errorMessage}
          </p>
          <div className="mt-6 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try Again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Reload Page
            </button>
            <Link
              to="/tools"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-transparent px-4 text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
            >
              Browse All Tools
            </Link>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
