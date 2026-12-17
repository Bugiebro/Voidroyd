import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected application error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0D14] text-[#F4F1DE] flex items-center justify-center p-6">
          <div className="retro-panel max-w-md w-full p-6">
            <h1 className="text-xl font-bold text-[#FFB000] mb-2">VOIDROYD ERROR</h1>
            <p className="text-sm text-slate-300 mb-4">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="retro-btn px-4 py-2 text-xs font-bold text-[#0B0D14] bg-[#FFB000] hover:bg-[#FFC947] cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
