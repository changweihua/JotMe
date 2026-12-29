import React, { useState, useCallback, useRef, useEffect, type ReactNode } from 'react';
import { useRssStore } from '@/stores/rssStore';
import { useShallow } from 'zustand/react/shallow';
import { ExternalLink, Star, Clock, User, FileDown, Hash } from 'lucide-react';
import { Button, Progress } from 'glisse';
import ReactMarkdown from 'react-markdown';
import { Tooltip } from '../common/Tooltip';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github.css';
import { useI18n, translate, useLanguageStore } from '@/stores/languageStore';
import { formatDateTime } from '@/lib/format';
import { openExternalUrl } from '@/lib/openExternal';
import { useRubberBandScroll } from '@/hooks/useRubberBandScroll';
import type { ResolvedLanguage } from '@/lib/i18n';

function formatDate(dateStr: string | null, lang?: ResolvedLanguage): string {
  if (!dateStr) return '';
  return formatDateTime(dateStr, lang);
}

function isExternalLink(href: string | undefined): boolean {
  if (!href) return false;
  return href.startsWith('http://') || href.startsWith('https://');
}

const headingCounts = new Map<string, number>();
function uniqueSlug(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const count = headingCounts.get(base) || 0;
  headingCounts.set(base, count + 1);
  return count > 0 ? `${base}-${count}` : base;
}

// ── Mermaid Diagram ──
// 按需加载：mermaid 连同 elk 布局约 4.9MB，只有文章里真的出现图表时才拉取
type MermaidModule = typeof import('mermaid').default;
let mermaidInstance: MermaidModule | null = null;

async function loadMermaid(isDark: boolean): Promise<MermaidModule> {
  if (!mermaidInstance) {
    const mod = await import('mermaid');
    mermaidInstance = mod.default;
  }
  mermaidInstance.initialize({
    startOnLoad: false,
    theme: isDark ? 'dark' : 'default',
    securityLevel: 'loose',
  });
  return mermaidInstance;
}

function MermaidDiagram({ code }: { code: string }) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  // tRef 模式（DESIGN.md §7 禁令）：t 不进 effect 依赖，渲染失败时经 tRef 读最新语言的错误文案
  const tRef = useRef(t);
  // 在 effect 中维护 latest-ref，避免 render 期间访问 ref（声明在渲染 effect 之前，同一次提交内先执行）
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (!containerRef.current) return;

    const isDark = document.body.classList.contains('dark');

    const renderDiagram = async () => {
      if (!containerRef.current) return;
      try {
        const mermaid = await loadMermaid(isDark);
        const id = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const { svg } = await mermaid.render(id, code.trim());
        if (containerRef.current) {
          containerRef.current.innerHTML = svg;
        }
      } catch (err) {
        console.error('[ArticleReader] Mermaid 渲染失败', err);
        if (containerRef.current) {
          containerRef.current.innerHTML = `<pre style="color: var(--color-error); padding: 12px; background: var(--color-error-subtle); border-radius: 6px;">${tRef.current('rss.mermaidError')}</pre>`;
        }
      }
    };

    renderDiagram();
  }, [code]);

  return <div ref={containerRef} className="github-mermaid" />;
}

// ── Custom Code Block (with language label + copy button) ──
// children 可选：对齐 react-markdown 的 Components 类型（其 props 中 children 为可选）
function CodeBlock({
  children,
  className,
  ...props
}: {
  children?: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const match = /language-(\w+)/.exec(className || '');
  const language = match ? match[1] : '';
  const codeString = typeof children === 'string' ? children : String(children);

  // Only show copy button for block code (has language class)
  const isBlockCode = !!match;

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = codeString;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [codeString]);

  if (isBlockCode) {
    // Mermaid diagram
    if (language === 'mermaid') {
      return <MermaidDiagram code={codeString} />;
    }

    return (
      <div className="github-code-block">
        <div className="github-code-header">
          <span className="github-code-lang">{language}</span>
          <Tooltip label={copied ? t('rss.copied') : t('rss.copyCode')}>
            <button
              onClick={handleCopy}
              className="github-code-copy"
              aria-label={copied ? t('rss.copied') : t('rss.copyCode')}
            >
              {copied ? (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0z" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25v-7.5z" />
                  <path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25v-7.5zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25h-7.5z" />
                </svg>
              )}
            </button>
          </Tooltip>
        </div>
        <pre className={className} style={{ margin: 0, padding: '16px', overflowX: 'auto' }}>
          <code className={className} {...props}>
            {children}
          </code>
        </pre>
      </div>
    );
  }

  // Inline code
  return (
    <code className={`github-inline-code ${className || ''}`} {...props}>
      {children}
    </code>
  );
}

// ── Custom Components ──
const components = {
  // Headings with bottom border + anchor
  h1: ({ children, ...props }: any) => (
    <h1 className="github-heading github-heading-1" {...props}>
      {children}
      <a
        href={`#${uniqueSlug(String(children))}`}
        className="github-anchor"
        aria-label={String(children)}
      >
        <Hash className="github-anchor-icon" />
      </a>
    </h1>
  ),
  h2: ({ children, ...props }: any) => (
    <h2 className="github-heading github-heading-2" {...props}>
      {children}
      <a
        href={`#${uniqueSlug(String(children))}`}
        className="github-anchor"
        aria-label={String(children)}
      >
        <Hash className="github-anchor-icon" />
      </a>
    </h2>
  ),
  h3: ({ children, ...props }: any) => (
    <h3 className="github-heading github-heading-3" {...props}>
      {children}
      <a
        href={`#${uniqueSlug(String(children))}`}
        className="github-anchor"
        aria-label={String(children)}
      >
        <Hash className="github-anchor-icon" />
      </a>
    </h3>
  ),
  h4: ({ children, ...props }: any) => (
    <h4 className="github-heading github-heading-4" {...props}>
      {children}
      <a
        href={`#${uniqueSlug(String(children))}`}
        className="github-anchor"
        aria-label={String(children)}
      >
        <Hash className="github-anchor-icon" />
      </a>
    </h4>
  ),
  h5: ({ children, ...props }: any) => (
    <h5 className="github-heading github-heading-5" {...props}>
      {children}
      <a
        href={`#${uniqueSlug(String(children))}`}
        className="github-anchor"
        aria-label={String(children)}
      >
        <Hash className="github-anchor-icon" />
      </a>
    </h5>
  ),
  h6: ({ children, ...props }: any) => (
    <h6 className="github-heading github-heading-6" {...props}>
      {children}
      <a
        href={`#${uniqueSlug(String(children))}`}
        className="github-anchor"
        aria-label={String(children)}
      >
        <Hash className="github-anchor-icon" />
      </a>
    </h6>
  ),

  // Code blocks with language label and copy
  code: CodeBlock,

  // Links with external icon
  a: ({ href, children, ...props }: any) => (
    <a
      href={href}
      className="github-link"
      target={isExternalLink(href) ? '_blank' : undefined}
      rel={isExternalLink(href) ? 'noopener noreferrer' : undefined}
      {...props}
    >
      {children}
      {isExternalLink(href) && <ExternalLink className="github-external-icon" />}
    </a>
  ),

  // Blockquotes
  blockquote: ({ children, ...props }: any) => (
    <blockquote className="github-blockquote" {...props}>
      {children}
    </blockquote>
  ),

  // Tables with responsive wrapper
  table: ({ children, ...props }: any) => (
    <div className="github-table-wrapper">
      <table className="github-table" {...props}>
        {children}
      </table>
    </div>
  ),
  thead: ({ children, ...props }: any) => (
    <thead className="github-thead" {...props}>
      {children}
    </thead>
  ),
  th: ({ children, ...props }: any) => (
    <th className="github-th" {...props}>
      {children}
    </th>
  ),
  td: ({ children, ...props }: any) => (
    <td className="github-td" {...props}>
      {children}
    </td>
  ),

  // Images
  img: ({ src, alt, ...props }: any) => (
    <img
      src={src}
      alt={alt}
      className="github-image"
      loading="lazy"
      onError={(e) => {
        e.currentTarget.style.display = 'none';
      }}
      {...props}
    />
  ),

  // Horizontal rules
  hr: (props: any) => <hr className="github-hr" {...props} />,

  // Task list checkboxes
  input: ({ checked, ...props }: any) => {
    if (props.type === 'checkbox') {
      return (
        <input
          type="checkbox"
          aria-label={translate(useLanguageStore.getState().resolvedLanguage, 'rss.taskCheckbox')}
          checked={checked}
          className="github-task-checkbox"
          readOnly
          {...props}
        />
      );
    }
    return <input aria-label={props['aria-label']} {...props} />;
  },

  // Lists with proper spacing
  ul: ({ children, ...props }: any) => (
    <ul className="github-list github-list-unordered" {...props}>
      {children}
    </ul>
  ),
  ol: ({ children, ...props }: any) => (
    <ol className="github-list github-list-ordered" {...props}>
      {children}
    </ol>
  ),
  li: ({ children, ...props }: any) => (
    <li className="github-list-item" {...props}>
      {children}
    </li>
  ),
};

export default function ArticleReader() {
  const { t, resolvedLanguage } = useI18n();
  const setScrollNode = useRubberBandScroll();
  const { articles, selectedArticleId, toggleStar } = useRssStore(
    useShallow((s) => ({
      articles: s.articles,
      selectedArticleId: s.selectedArticleId,
      toggleStar: s.toggleStar,
    })),
  );
  const article = articles.find((a) => a.id === selectedArticleId);
  const contentRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ stage: '', percent: 0 });

  // 监听 PDF 导出进度事件（必须在早期返回之前）
  useEffect(() => {
    const unsub = window.api.feed.onExportPdfProgress?.((data) => {
      setExportProgress(data);
      if (data.stage === 'done' || data.percent >= 100) {
        setTimeout(() => {
          setExporting(false);
          setExportProgress({ stage: '', percent: 0 });
        }, 1500);
      }
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  // 导出超时安全网：15秒后强制重置
  useEffect(() => {
    if (!exporting) return;
    const timer = setTimeout(() => {
      setExporting(false);
      setExportProgress({ stage: '', percent: 0 });
    }, 15000);
    return () => clearTimeout(timer);
  }, [exporting]);

  if (!article) {
    return (
      <div className="flex-1 h-full flex flex-col items-center justify-center surface-card">
        <div className="w-14 h-14 rounded-full bg-[var(--color-surface-inset)] flex items-center justify-center mb-4">
          <Clock className="w-7 h-7 text-[var(--color-text-tertiary)]" />
        </div>
        <p className="text-body text-[var(--color-text-secondary)] font-medium">
          {t('rss.selectArticle')}
        </p>
        <p className="text-caption text-[var(--color-text-tertiary)] mt-1">{t('rss.navHint')}</p>
      </div>
    );
  }

  const content = article.content || article.summary || '';

  const handleExportPdf = async () => {
    if (!contentRef.current || exporting) return;
    setExporting(true);
    setExportProgress({ stage: 'preparing', percent: 0 });

    const renderedHtml = contentRef.current.innerHTML || content;
    const metadata = {
      feedTitle: article.feed_title || '',
      author: article.author || '',
      publishedAt: article.published_at || '',
      url: article.url || '',
    };
    try {
      const result = await window.api.feed.exportPdf(renderedHtml, article.title, metadata);
      if (result?.success) {
        window.api.notification?.show?.({
          title: t('rss.pdfSaved'),
          body: result.filePath || '',
          urgency: 'normal',
        });
      } else {
        setExporting(false);
        setExportProgress({ stage: '', percent: 0 });
      }
    } catch {
      setExporting(false);
      setExportProgress({ stage: '', percent: 0 });
    }
  };

  return (
    <div className="flex-1 h-full flex flex-col surface-card overflow-hidden">
      {/* Article header */}
      <div className="px-6 py-4 border-b border-[var(--color-border-subtle)] shrink-0">
        <h1 className="text-lg font-semibold text-[var(--color-text)] leading-snug mb-2">
          {article.title}
        </h1>
        <div className="flex items-center gap-3 text-caption text-[var(--color-text-tertiary)]">
          {article.feed_title && (
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[var(--color-blue-500)]" />
              {article.feed_title}
            </span>
          )}
          {article.author && (
            <span className="flex items-center gap-1">
              <User className="w-3.5 h-3.5" />
              {article.author}
            </span>
          )}
          {article.published_at && (
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatDate(article.published_at, resolvedLanguage)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Button
            icon={
              <Star
                className={
                  article.is_starred
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-[var(--color-text-tertiary)]'
                }
              />
            }
            onClick={() => toggleStar(article.id)}
          >
            {article.is_starred ? t('rss.starred') : t('rss.star')}
          </Button>
          {article.url && (
            <Button
              icon={<ExternalLink />}
              onClick={() => {
                // article.url 为 string | null，箭头回调内不会保留外层 JSX 的收窄，此处再判空；
                // 打开前校验 scheme，拒绝 javascript: 等危险链接
                if (article.url) openExternalUrl(article.url);
              }}
            >
              {t('rss.openInBrowser')}
            </Button>
          )}
          <Button
            icon={<FileDown />}
            loading={exporting}
            disabled={exporting}
            onClick={handleExportPdf}
          >
            {exporting ? t('rss.exporting') : t('rss.exportPdf')}
          </Button>
        </div>
      </div>

      {/* Article content */}
      <div ref={setScrollNode} className="flex-1 overflow-y-auto px-6 py-4">
        {content ? (
          <div className="obsidian-markdown" ref={contentRef}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeHighlight]}
              components={components}
            >
              {content}
            </ReactMarkdown>
          </div>
        ) : (
          <p className="text-body text-[var(--color-text-tertiary)] italic">{t('rss.noContent')}</p>
        )}
      </div>

      {/* PDF 导出进度条动画覆盖层 */}
      {exporting && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)' }}
        >
          <div
            className="app-squircle rounded-[var(--radius-popover)] p-8 min-w-[320px] text-center"
            style={{ background: 'var(--color-surface)', boxShadow: '0 20px 60px rgba(0,0,0,0.3)' }}
          >
            {/* 进度圆环 */}
            <div className="relative w-16 h-16 mx-auto mb-5">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  fill="none"
                  stroke="var(--color-border-subtle)"
                  strokeWidth="4"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="28"
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 28}`}
                  strokeDashoffset={`${2 * Math.PI * 28 * (1 - exportProgress.percent / 100)}`}
                  style={{ transition: 'stroke-dashoffset 0.4s ease-out' }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                {exportProgress.stage === 'done' ? (
                  <svg
                    className="w-7 h-7"
                    style={{ color: 'var(--color-success)' }}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" className="export-check-path" />
                  </svg>
                ) : (
                  <span
                    className="text-body font-semibold"
                    style={{ color: 'var(--color-text-secondary)' }}
                  >
                    {exportProgress.percent}%
                  </span>
                )}
              </div>
            </div>

            {/* 状态文字 */}
            <p className="text-body font-medium mb-3" style={{ color: 'var(--color-text)' }}>
              {exportProgress.stage === 'preparing' && t('rss.exportPreparing')}
              {exportProgress.stage === 'rendering' && t('rss.exportRendering')}
              {exportProgress.stage === 'generating' && t('rss.exportGenerating')}
              {exportProgress.stage === 'saving' && t('rss.exportSaving')}
              {exportProgress.stage === 'done' && t('rss.exportDone')}
            </p>

            {/* 进度条 */}
            <Progress
              value={exportProgress.percent}
              className="export-progress-bar w-full"
              aria-label={t('rss.exportProgress')}
              style={
                {
                  height: 6,
                  maxWidth: 'none',
                  borderRadius: 9999,
                  background: 'var(--color-surface-inset)',
                  '--lg-fill':
                    exportProgress.stage === 'done'
                      ? 'var(--color-success)'
                      : 'linear-gradient(90deg, var(--color-accent), color-mix(in srgb, var(--color-accent) 70%, white))',
                } as React.CSSProperties
              }
            />

            {/* 隐藏的动画触发样式 */}
            <style>{`
              @keyframes exportCheckDraw {
                from { stroke-dasharray: 24; stroke-dashoffset: 24; }
                to { stroke-dasharray: 24; stroke-dashoffset: 0; }
              }
              .export-check-path {
                animation: exportCheckDraw 0.4s ease-out forwards;
              }
              @keyframes exportProgressPulse {
                0%, 100% { opacity: 1; }
                50% { opacity: 0.6; }
              }
              .export-progress-bar .lg-progress-fill {
                animation: exportProgressPulse 1.5s ease-in-out infinite;
              }
              [export-progress-done] .export-progress-bar .lg-progress-fill {
                animation: none;
              }
            `}</style>
          </div>
        </div>
      )}
    </div>
  );
}
