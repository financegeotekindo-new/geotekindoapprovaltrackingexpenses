import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface ViewErrorBoundaryProps {
  /** Changing this key automatically resets a caught error (e.g. when switching tabs). */
  resetKey: string;
  language?: 'id' | 'en' | 'zh';
  onGoDashboard?: () => void;
  children: React.ReactNode;
}

interface ViewErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ViewErrorBoundary extends React.Component<
  ViewErrorBoundaryProps,
  ViewErrorBoundaryState
> {
  constructor(props: ViewErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ViewErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Unexpected rendering error';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[GATE ViewErrorBoundary] Caught view render error:', error, info?.componentStack);
  }

  componentDidUpdate(prevProps: ViewErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = this.props.language || 'id';
    const copy =
      lang === 'zh'
        ? {
            title: '此页面暂时无法显示',
            desc: '发生了意外的界面错误或模块加载中断。您的登录会话与数据仍安全保存，请重试加载此视图。',
            retry: '重新加载视图',
            home: '返回仪表盘',
          }
        : lang === 'en'
          ? {
              title: 'This view could not be displayed',
              desc: 'An unexpected rendering or module loading error occurred. Your session and data remain safe — reload this view or return to the Dashboard.',
              retry: 'Reload View',
              home: 'Back to Dashboard',
            }
          : {
              title: 'Tampilan ini gagal dimuat',
              desc: 'Terjadi gangguan tampilan atau pemuatan modul. Sesi login dan data Anda tetap aman — silakan muat ulang tampilan ini atau kembali ke Dashboard.',
              retry: 'Muat Ulang Tampilan',
              home: 'Kembali ke Dashboard',
            };

    return (
      <div className="w-full max-w-2xl mx-auto my-8 bg-white border border-slate-200 rounded-xl shadow-xs p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-bold text-[#00204A]">{copy.title}</h3>
          <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
            {copy.desc}
          </p>
        </div>
        {this.state.errorMessage && (
          <p className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 break-words max-w-lg mx-auto">
            {this.state.errorMessage}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={this.handleRetry}
            className="px-4 py-2 bg-[#00204A] hover:bg-[#002B7F] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-teal-300" />
            <span>{copy.retry}</span>
          </button>
          {this.props.onGoDashboard && (
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                this.props.onGoDashboard?.();
              }}
              className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5 text-slate-500" />
              <span>{copy.home}</span>
            </button>
          )}
        </div>
      </div>
    );
  }
}
