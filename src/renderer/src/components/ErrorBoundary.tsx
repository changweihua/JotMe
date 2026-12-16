import { Component, ReactNode } from 'react';
import { Button } from 'glisse';
import { translate, useLanguageStore } from '../stores/languageStore';
import type { TranslationKey } from '../lib/i18n';

/** class 组件没有 hooks：按当前语言同步取文案（语言切换时整页重挂载） */
const tr = (key: TranslationKey): string =>
  translate(useLanguageStore.getState().resolvedLanguage, key);

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
    this.setState({ errorInfo: errorInfo.componentStack || null });
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <div className="h-full flex items-center justify-center p-8">
            <div className="w-full max-w-lg">
              <div className="surface-card p-8 text-center">
                <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-red-50 dark:bg-red-950/30 flex items-center justify-center">
                  <svg
                    className="w-8 h-8 text-red-500"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.5}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9 3.75h.008v.008H12v-.008z"
                    />
                  </svg>
                </div>
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                  {tr('error.title')}
                </h2>
                <p className="text-sm text-zinc-500 dark:text-text-tertiary mb-1 leading-relaxed">
                  {this.state.error?.message || tr('error.unknown')}
                </p>
                {this.state.errorInfo && (
                  <details className="mt-3 text-left">
                    <summary className="text-xs text-text-tertiary cursor-pointer hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors">
                      {tr('error.details')}
                    </summary>
                    <pre className="mt-2 p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-inset)] text-caption text-zinc-600 dark:text-text-tertiary overflow-x-auto leading-relaxed border border-[var(--color-border)]">
                      {this.state.errorInfo}
                    </pre>
                  </details>
                )}
                <div className="flex items-center justify-center gap-3 mt-6">
                  <Button
                    variant="glass"
                    onClick={() => this.setState({ hasError: false, error: null, errorInfo: null })}
                  >
                    {tr('error.retry')}
                  </Button>
                  <Button variant="filled" onClick={() => window.location.reload()}>
                    {tr('error.reload')}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
