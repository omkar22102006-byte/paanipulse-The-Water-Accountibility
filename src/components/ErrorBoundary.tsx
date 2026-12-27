import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error captured cleanly by UI boundary without exposing internal stack traces
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060E1A] text-[#EBF3FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-[#0D1C31] border border-[#94C5E8]/20 p-7 text-center space-y-4">
            <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" aria-hidden="true" />
            <h1 className="text-lg font-semibold text-[#F0F6FC]">
              Something interrupted this view
            </h1>
            <p className="text-sm text-[#94A9C3] leading-relaxed">
              PAANIPULSE encountered an unexpected interface error. Your saved local workspace
              data remains intact.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] text-[#061224] text-sm font-semibold transition-colors"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Reload workspace</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
