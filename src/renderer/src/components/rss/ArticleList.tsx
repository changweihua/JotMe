import React, { useEffect, useCallback } from 'react';
import { useRssStore } from '@/stores/rssStore';
import { useShallow } from 'zustand/react/shallow';
import { Star, Clock } from 'lucide-react';
import { Button, ScrollArea, Spinner, Toolbar, ToolbarTitle } from 'glisse';
import { useI18n } from '@/stores/languageStore';

function timeAgo(
  dateStr: string | null,
  t: ReturnType<typeof useI18n>['t'],
  locale: string,
): string {
  if (!dateStr) return '';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return t('rss.justNow');
  if (diff < 3600) return t('rss.minutesAgo', { n: Math.floor(diff / 60) });
  if (diff < 86400) return t('rss.hoursAgo', { n: Math.floor(diff / 3600) });
  if (diff < 2592000) return t('rss.daysAgo', { n: Math.floor(diff / 86400) });
  return new Date(dateStr).toLocaleDateString(locale);
}

export default function ArticleList() {
  const {
    articles,
    selectedArticleId,
    setSelectedArticle,
    markRead,
    toggleStar,
    isLoading,
    filter,
    selectedFeedId,
  } = useRssStore(
    useShallow((s) => ({
      articles: s.articles,
      selectedArticleId: s.selectedArticleId,
      setSelectedArticle: s.setSelectedArticle,
      markRead: s.markRead,
      toggleStar: s.toggleStar,
      isLoading: s.isLoading,
      filter: s.filter,
      selectedFeedId: s.selectedFeedId,
    })),
  );

  const { t, resolvedLanguage } = useI18n();
  const locale = resolvedLanguage === 'zh' ? 'zh-CN' : 'en-US';
  const currentIndex = articles.findIndex((a) => a.id === selectedArticleId);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      switch (e.key) {
        case 'j':
        case 'ArrowDown': {
          e.preventDefault();
          const next = Math.min(currentIndex + 1, articles.length - 1);
          if (articles[next]) setSelectedArticle(articles[next].id);
          break;
        }
        case 'k':
        case 'ArrowUp': {
          e.preventDefault();
          const prev = Math.max(currentIndex - 1, 0);
          if (articles[prev]) setSelectedArticle(articles[prev].id);
          break;
        }
        case 'Enter': {
          const article = articles[currentIndex];
          if (article?.url) {
            window.open(article.url, '_blank');
            markRead(article.id);
          }
          break;
        }
        case 's': {
          const article = articles[currentIndex];
          if (article) toggleStar(article.id);
          break;
        }
        case 'r': {
          const article = articles[currentIndex];
          if (article) {
            if (article.is_read) {
              // mark unread not available via markRead, just refresh
            } else {
              markRead(article.id);
            }
          }
          break;
        }
      }
    },
    [articles, currentIndex, setSelectedArticle, markRead, toggleStar],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Mark as read when selected
  useEffect(() => {
    if (selectedArticleId) {
      const article = articles.find((a) => a.id === selectedArticleId);
      if (article && !article.is_read) {
        markRead(selectedArticleId);
      }
    }
  }, [selectedArticleId, articles, markRead]);

  return (
    <div className="w-80 h-full flex flex-col surface-card overflow-hidden">
      {/* Header: 标题 + 篇数，与订阅源栏共用 Toolbar 结构（刷新已并入标题栏工具栏） */}
      <div className="p-3 pb-2 border-b border-[var(--color-border-subtle)]">
        <Toolbar
          className="w-full min-h-[var(--app-ctl-h)]"
          aria-label={t('rss.articleList')}
          items={[
            <ToolbarTitle
              key="title"
              title={
                filter === 'starred'
                  ? t('rss.starred')
                  : filter === 'unread'
                    ? t('rss.unread')
                    : t('rss.allArticles')
              }
              subtitle={t('rss.articleCount', { n: articles.length })}
            />,
          ]}
        />
      </div>

      {/* Article list */}
      <ScrollArea className="flex-1">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner className="text-[var(--color-text-tertiary)]" />
          </div>
        ) : articles.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <div className="w-10 h-10 rounded-full bg-[var(--color-surface-inset)] flex items-center justify-center mb-3">
              <Clock className="w-5 h-5 text-[var(--color-text-tertiary)]" />
            </div>
            <p className="text-xs text-[var(--color-text-secondary)]">{t('rss.empty')}</p>
            <p className="text-caption text-[var(--color-text-tertiary)] mt-1">
              {t('rss.emptyHint')}
            </p>
          </div>
        ) : (
          articles.map((article) => (
            <Button
              key={article.id}
              onClick={() => setSelectedArticle(article.id)}
              className="w-full text-left min-h-[var(--lg-control-size)] transition-colors cursor-pointer"
              style={{
                height: 'auto',
                padding: '10px 12px',
                borderRadius: 0,
                border: 'none',
                borderBottom: '1px solid var(--color-border-subtle)',
                justifyContent: 'flex-start',
                textAlign: 'left',
                ...(selectedArticleId === article.id
                  ? { backgroundColor: 'color-mix(in srgb, var(--color-blue-500) 8%, transparent)' }
                  : {}),
              }}
            >
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    {!article.is_read && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-blue-500)] shrink-0" />
                    )}
                    <h4
                      className={`text-xs leading-tight truncate ${
                        article.is_read
                          ? 'text-[var(--color-text-secondary)]'
                          : 'text-[var(--color-text)] font-medium'
                      }`}
                    >
                      {article.title}
                    </h4>
                  </div>
                  <div className="flex items-center gap-1.5 text-caption text-[var(--color-text-tertiary)]">
                    {article.feed_title && <span className="truncate">{article.feed_title}</span>}
                    {article.feed_title && article.published_at && <span>·</span>}
                    <span className="shrink-0">{timeAgo(article.published_at, t, locale)}</span>
                  </div>
                </div>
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
                  aria-label={t('rss.star')}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleStar(article.id);
                  }}
                />
              </div>
            </Button>
          ))
        )}
      </ScrollArea>
    </div>
  );
}
