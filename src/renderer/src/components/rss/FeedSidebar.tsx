import React, { useState, useRef } from 'react';
import { useRssStore } from '@/stores/rssStore';
import { useShallow } from 'zustand/react/shallow';
import {
  Rss,
  Star,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  Plus,
  RefreshCw,
  MoreHorizontal,
  Trash2,
  CheckCheck,
  Download,
  Upload,
  Pencil,
} from 'lucide-react';
import {
  Button,
  Combobox,
  ContextMenu,
  Input,
  Modal,
  SearchField,
  Spinner,
  Toolbar,
  ToolbarTitle,
} from 'glisse';
import { OverlayMenu } from '@/components/OverlayMenu';
import { useI18n } from '@/stores/languageStore';
import { useRubberBandScroll } from '@/hooks/useRubberBandScroll';

export default function FeedSidebar() {
  const { t } = useI18n();
  const setScrollNode = useRubberBandScroll();
  const {
    feeds,
    categories,
    selectedFeedId,
    filter,
    searchQuery,
    editingFeed,
    setSelectedFeed,
    setFilter,
    setSearchQuery,
    setShowAddFeedDialog,
    refreshAll,
    deleteFeed,
    markAllRead,
    setEditingFeed,
    updateFeed,
    isRefreshing,
  } = useRssStore(
    useShallow((s) => ({
      feeds: s.feeds,
      categories: s.categories,
      selectedFeedId: s.selectedFeedId,
      filter: s.filter,
      searchQuery: s.searchQuery,
      editingFeed: s.editingFeed,
      setSelectedFeed: s.setSelectedFeed,
      setFilter: s.setFilter,
      setSearchQuery: s.setSearchQuery,
      setShowAddFeedDialog: s.setShowAddFeedDialog,
      refreshAll: s.refreshAll,
      deleteFeed: s.deleteFeed,
      markAllRead: s.markAllRead,
      setEditingFeed: s.setEditingFeed,
      updateFeed: s.updateFeed,
      isRefreshing: s.isRefreshing,
    })),
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<number>>(new Set());
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editCategoryId, setEditCategoryId] = useState<number | null>(null);

  const toggleCategory = (id: number) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalUnread = feeds.reduce((sum, f) => sum + (f.unread_count ?? 0), 0);

  const feedsByCategory = new Map<number | null, typeof feeds>();
  for (const feed of feeds) {
    const key = feed.category_id ?? null;
    const arr = feedsByCategory.get(key) ?? [];
    arr.push(feed);
    feedsByCategory.set(key, arr);
  }

  const filteredFeeds = (feedList: typeof feeds) => {
    if (!searchQuery) return feedList;
    return feedList.filter((f) =>
      (f.title ?? f.url).toLowerCase().includes(searchQuery.toLowerCase()),
    );
  };

  const openEditDialog = (feedId: number) => {
    const feed = feeds.find((f) => f.id === feedId);
    if (!feed) return;
    setEditTitle(feed.title ?? '');
    setEditUrl(feed.url);
    setEditCategoryId(feed.category_id ?? null);
    setEditingFeed(feed);
  };

  const handleSaveEdit = async () => {
    if (!editingFeed) return;
    await updateFeed(editingFeed.id, {
      title: editTitle,
      url: editUrl,
      category_id: editCategoryId,
    });
  };

  const handleExportOpml = async () => {
    const { exportOpml } = useRssStore.getState();
    const xml = await exportOpml();
    const blob = new Blob([xml], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jotme-feeds.opml';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportOpml = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const { importOpml } = useRssStore.getState();
    await importOpml(text);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <>
      <div className="w-64 h-full flex flex-col surface-card overflow-hidden">
        {/* Header: 标题 + 刷新 + 添加订阅 + OPML 菜单，统一收进 Toolbar */}
        <div className="p-3 pb-2 border-b border-[var(--color-border-subtle)]">
          <Toolbar
            className="w-full"
            aria-label={t('rss.feedsAria')}
            items={[
              <ToolbarTitle
                key="title"
                title={t('rss.feeds')}
                subtitle={t('rss.feedCount', { n: feeds.length })}
              />,
              'spacer',
              [
                {
                  label: t('rss.refreshAll'),
                  icon: isRefreshing ? <Spinner /> : <RefreshCw />,
                  disabled: isRefreshing,
                  onSelect: () => refreshAll(),
                },
                {
                  label: t('rss.addFeed'),
                  icon: <Plus />,
                  onSelect: () => setShowAddFeedDialog(true),
                },
              ],
              <OverlayMenu
                key="opml"
                aria-label={t('rss.moreActions')}
                icon={<MoreHorizontal />}
                align="end"
                items={[
                  {
                    label: t('rss.importOpml'),
                    icon: <Upload />,
                    onSelect: () => fileInputRef.current?.click(),
                  },
                  {
                    label: t('rss.exportOpml'),
                    icon: <Download />,
                    onSelect: () => void handleExportOpml(),
                  },
                ]}
              />,
            ]}
          />
          <input
            ref={fileInputRef}
            type="file"
            aria-label={t('rss.importOpmlFile')}
            accept=".opml,.xml"
            onChange={handleImportOpml}
            className="hidden"
          />
        </div>

        <div className="px-3 pb-3">
          {/* 搜索 */}
          <SearchField
            placeholder={t('rss.searchFeeds')}
            aria-label={t('rss.searchFeeds')}
            value={searchQuery}
            onValueChange={(next) => setSearchQuery(next)}
          />
        </div>

        {/* 快速筛选 */}
        <div className="px-2 py-2 space-y-0.5">
          <button
            onClick={() => setSelectedFeed(null)}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 min-h-[var(--lg-control-size)] rounded-lg text-caption transition-colors ${
              selectedFeedId === null
                ? 'bg-[var(--color-blue-500)]/10 text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)] font-medium'
                : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-inset)]'
            }`}
          >
            <Rss className="w-3.5 h-3.5" />
            <span className="flex-1 text-left">{t('rss.allArticles')}</span>
            {totalUnread > 0 && (
              <span className="px-1.5 py-0.5 text-caption font-medium rounded-full bg-[var(--color-blue-500)]/15 text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)]">
                {totalUnread}
              </span>
            )}
          </button>

          {/* 筛选标签页 */}
          {(['all', 'unread', 'starred'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 min-h-[var(--lg-control-size)] rounded-lg text-caption transition-colors ${
                filter === f && selectedFeedId === null
                  ? 'bg-[var(--color-surface-inset)] text-[var(--color-text)] font-medium'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-inset)]'
              }`}
            >
              {f === 'all' && (
                <span className="w-3.5 h-3.5 flex items-center justify-center text-caption">●</span>
              )}
              {f === 'unread' && <Eye className="w-3.5 h-3.5" />}
              {f === 'starred' && <Star className="w-3.5 h-3.5" />}
              <span className="flex-1 text-left">
                {f === 'all' ? t('rss.all') : f === 'unread' ? t('rss.unread') : t('rss.starred')}
              </span>
            </button>
          ))}
        </div>

        <div className="mx-2 border-t border-[var(--color-border-subtle)]" />

        {/* 订阅列表 */}
        <div ref={setScrollNode} className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
          {/* 未分类订阅 */}
          {filteredFeeds(feedsByCategory.get(null) ?? []).map((feed) => (
            <ContextMenu
              key={feed.id}
              aria-label={feed.title ?? feed.url}
              items={[
                {
                  label: t('rss.editFeed'),
                  icon: <Pencil />,
                  onSelect: () => openEditDialog(feed.id),
                },
                {
                  label: t('rss.markAllRead'),
                  icon: <CheckCheck />,
                  onSelect: () => markAllRead(feed.id),
                },
                'separator',
                {
                  label: t('rss.deleteFeed'),
                  icon: <Trash2 />,
                  destructive: true,
                  onSelect: () => deleteFeed(feed.id),
                },
              ]}
            >
              <FeedItem
                feed={feed}
                isSelected={selectedFeedId === feed.id}
                onSelect={() => setSelectedFeed(feed.id)}
              />
            </ContextMenu>
          ))}

          {/* 分类 */}
          {categories.map((cat) => {
            const catFeeds = filteredFeeds(feedsByCategory.get(cat.id) ?? []);
            const expanded = expandedCategories.has(cat.id);
            const catUnread = catFeeds.reduce((s, f) => s + (f.unread_count ?? 0), 0);

            return (
              <div key={cat.id}>
                <button
                  onClick={() => toggleCategory(cat.id)}
                  className="w-full flex items-center gap-1.5 px-2 py-1.5 min-h-[var(--lg-control-size)] rounded-md text-caption font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-inset)] transition-colors"
                >
                  {expanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  <span className="flex-1 text-left truncate">{cat.name}</span>
                  {catUnread > 0 && (
                    <span className="text-caption text-[var(--color-text-tertiary)]">
                      {catUnread}
                    </span>
                  )}
                </button>
                {expanded &&
                  catFeeds.map((feed) => (
                    <ContextMenu
                      key={feed.id}
                      aria-label={feed.title ?? feed.url}
                      items={[
                        {
                          label: t('rss.editFeed'),
                          icon: <Pencil />,
                          onSelect: () => openEditDialog(feed.id),
                        },
                        {
                          label: t('rss.markAllRead'),
                          icon: <CheckCheck />,
                          onSelect: () => markAllRead(feed.id),
                        },
                        'separator',
                        {
                          label: t('rss.deleteFeed'),
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => deleteFeed(feed.id),
                        },
                      ]}
                    >
                      <FeedItem
                        feed={feed}
                        isSelected={selectedFeedId === feed.id}
                        onSelect={() => setSelectedFeed(feed.id)}
                        indented
                      />
                    </ContextMenu>
                  ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* 编辑订阅对话框 —— 渲染在 overflow-hidden 容器之外 */}
      <Modal
        open={!!editingFeed}
        onOpenChange={(next) => {
          if (!next) setEditingFeed(null);
        }}
        title={t('rss.editFeed')}
        footer={
          <>
            <Button variant="glass" onClick={() => setEditingFeed(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="filled" onClick={handleSaveEdit}>
              {t('rss.save')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-caption text-[var(--color-text-secondary)]">
              {t('rss.titleLabel')}
            </label>
            <Input
              type="text"
              value={editTitle}
              onValueChange={setEditTitle}
              placeholder={t('rss.feedTitlePlaceholder')}
              aria-label={t('rss.titleLabel')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-caption text-[var(--color-text-secondary)]">URL</label>
            <Input
              type="text"
              value={editUrl}
              onValueChange={setEditUrl}
              placeholder="https://example.com/feed.rss"
              aria-label={t('rss.feedUrl')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-caption text-[var(--color-text-secondary)]">
              {t('rss.category')}
            </label>
            <Combobox
              items={[
                { value: '', label: t('rss.uncategorized') },
                ...categories.map((cat) => ({ value: String(cat.id), label: cat.name })),
              ]}
              value={String(editCategoryId ?? '')}
              onValueChange={(next) => setEditCategoryId(next ? Number(next) : null)}
              aria-label={t('rss.category')}
            />
          </div>
        </div>
      </Modal>
    </>
  );
}

function FeedItem({
  feed,
  isSelected,
  onSelect,
  indented,
}: {
  feed: { id: number; title: string | null; url: string; unread_count?: number };
  isSelected: boolean;
  onSelect: () => void;
  indented?: boolean;
}) {
  const hostname = (() => {
    try {
      return new URL(feed.url).hostname.replace('www.', '');
    } catch {
      return feed.url;
    }
  })();

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-2 rounded-lg text-caption transition-colors ${
        indented ? 'pl-7 pr-2' : 'px-2'
      } min-h-[calc(var(--lg-control-size)_-_2px)] ${
        isSelected
          ? 'bg-[var(--color-blue-500)]/10 text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)] font-medium'
          : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-inset)]'
      }`}
    >
      <img
        src={`https://www.google.com/s2/favicons?domain=${hostname}&sz=32`}
        alt=""
        className="w-3.5 h-3.5 rounded-sm shrink-0"
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = 'none';
        }}
      />
      <span className="flex-1 text-left truncate">{feed.title ?? hostname}</span>
      {(feed.unread_count ?? 0) > 0 && (
        <span className="px-1.5 py-0.5 text-caption font-medium rounded-full bg-[var(--color-blue-500)]/15 text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)] shrink-0">
          {feed.unread_count}
        </span>
      )}
    </button>
  );
}
