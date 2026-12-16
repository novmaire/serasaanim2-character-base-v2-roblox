import { Component, type ErrorInfo, type ReactNode } from 'react';

interface StudioErrorBoundaryProps {
  children: ReactNode;
}

interface StudioErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class StudioErrorBoundary extends Component<
  StudioErrorBoundaryProps,
  StudioErrorBoundaryState
> {
  state: StudioErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: unknown): StudioErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Terjadi kesalahan pada aplikasi studio.',
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('StudioErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen flex items-center justify-center bg-[#e7e9ee] p-6 text-zinc-900">
          <div className="max-w-md w-full rounded-xl bg-white border border-zinc-900/15 shadow-lg p-6 space-y-3">
            <h1 className="text-base font-bold text-zinc-900">Roblox Animation Studio</h1>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Terjadi kendala saat memuat tampilan studio: {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer"
            >
              Muat Ulang Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
