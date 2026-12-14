import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  sectionTitle?: string;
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
      message: error?.message || 'خطای غیرمنتظره در رندر این بخش رخ داد.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="seismic-panel rounded-2xl p-6 border-red-200 bg-red-50/80 text-right space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-red-800">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            <span>
              خطا در بارگذاری بخش {this.props.sectionTitle ? `«${this.props.sectionTitle}»` : 'سامانه'}
            </span>
          </div>
          <p className="text-xs text-red-900 leading-relaxed font-mono-tech" dir="ltr">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>تلاش مجدد برای نمایش بخش</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
