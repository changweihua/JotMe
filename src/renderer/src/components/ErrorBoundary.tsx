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
  /** 变化时自动清除错误状态（路由级边界传入 pathname，切换页面后恢复渲染） */
  resetKey?: string | number;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: string | null;
  /** 上一次渲染时的 resetKey，用于检测路由切换并清除错误态 */
  prevResetKey: string | number | undefined;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      prevResetKey: props.resetKey,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, errorInfo: null };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey === state.prevResetKey) return null;

    // resetKey 变化（切换路由）时同步记录并清除旧的错误状态，避免停留在错误页
    return {
      prevResetKey: props.resetKey,
      ...(state.hasError ? { hasError: false, error: null, errorInfo: null } : {}),
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary 捕获：', error, errorInfo);
    this.setState({ errorInfo: errorInfo.componentStack || null });
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <div className="h-full flex items-center justify-center p-8">
            <div className="w-full max-w-lg">
              <div className="surface-card p-8 text-center">
                <div className="w-16 h-16 mx-auto mb-5 rounded-lg bg-red-50 dark:bg-red-950/30 flex items-center justify-center">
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
                <h2 className="text-lg font-semibold text-text mb-2">{tr('error.title')}</h2>
                <p className="text-body text-text-tertiary mb-1 leading-relaxed">
                  {this.state.error?.message || tr('error.unknown')}
                </p>
                {this.state.errorInfo && (
                  <details className="mt-3 text-left">
                    <summary className="text-caption text-text-tertiary cursor-pointer hover:text-text-secondary transition-colors">
                      {tr('error.details')}
                    </summary>
                    <pre className="mt-2 p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-inset)] text-caption text-text-secondary dark:text-text-tertiary overflow-x-auto leading-relaxed border border-[var(--color-border)]">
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
