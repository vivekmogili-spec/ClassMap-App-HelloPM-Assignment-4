import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Something went wrong.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while loading this screen. Try refreshing the page.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          friendly = `Database access error: ${parsed.error}`;
        }
      } catch {
        if (this.state.message) {
          friendly = this.state.message;
        }
      }

      return (
        <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-4">
            <h1 className="text-lg font-semibold">Unable to load page</h1>
            <p className="text-sm text-[#5B5F6B] break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-sm font-medium hover:bg-[#253DB8] transition-colors cursor-pointer"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
