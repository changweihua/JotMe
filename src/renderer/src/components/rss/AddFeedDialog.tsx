import React, { useState } from 'react';
import { useRssStore } from '@/stores/rssStore';
import { useShallow } from 'zustand/react/shallow';
import { AlertCircle } from 'lucide-react';
import { Button, Combobox, Input, Modal } from 'glisse';
import { useI18n } from '@/stores/languageStore';

export default function AddFeedDialog() {
  const { t } = useI18n();
  const { showAddFeedDialog, setShowAddFeedDialog, addFeed, categories } = useRssStore(
    useShallow((s) => ({
      showAddFeedDialog: s.showAddFeedDialog,
      setShowAddFeedDialog: s.setShowAddFeedDialog,
      addFeed: s.addFeed,
      categories: s.categories,
    })),
  );
  const [url, setUrl] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState('');

  if (!showAddFeedDialog) return null;

  const handleAdd = async () => {
    if (!url.trim()) return;
    setError('');
    setIsAdding(true);
    try {
      await addFeed(url.trim(), categoryId);
      setUrl('');
      setCategoryId(null);
      setShowAddFeedDialog(false);
    } catch (e: any) {
      setError(e?.message ?? t('rss.addError'));
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <Modal
      open={showAddFeedDialog}
      onOpenChange={(next) => {
        if (!next) setShowAddFeedDialog(false);
      }}
      title={t('rss.addTitle')}
      footer={
        <>
          <Button variant="glass" onClick={() => setShowAddFeedDialog(false)}>
            {t('common.cancel')}
          </Button>
          <Button variant="filled" loading={isAdding} disabled={!url.trim()} onClick={handleAdd}>
            {t('rss.subscribe')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <label className="block text-caption font-medium text-[var(--color-text-secondary)] mb-1.5">
            {t('rss.feedUrl')}
          </label>
          <Input
            type="url"
            value={url}
            onValueChange={(next) => {
              setUrl(next);
              setError('');
            }}
            placeholder="https://example.com/feed.xml"
            aria-label={t('rss.feedUrl')}
            autoFocus
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
        </div>

        <div>
          <label className="block text-caption font-medium text-[var(--color-text-secondary)] mb-1.5">
            {t('rss.categoryOptional')}
          </label>
          <Combobox
            items={[
              { value: '', label: t('rss.uncategorized') },
              ...categories.map((cat) => ({ value: String(cat.id), label: cat.name })),
            ]}
            value={String(categoryId ?? '')}
            onValueChange={(next) => setCategoryId(next ? Number(next) : null)}
            aria-label={t('rss.categoryOptional')}
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 text-red-500 text-caption">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
