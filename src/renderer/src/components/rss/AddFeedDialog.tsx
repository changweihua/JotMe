import React, { useState } from 'react';
import { useRssStore } from '@/stores/rssStore';
import { useShallow } from 'zustand/react/shallow';
import { AlertCircle } from 'lucide-react';
import { Button, Combobox, Input, Modal } from 'glisse';

export default function AddFeedDialog() {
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
      setError(e?.message ?? '添加订阅失败');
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
      title="添加订阅源"
      footer={
        <>
          <Button variant="glass" onClick={() => setShowAddFeedDialog(false)}>
            取消
          </Button>
          <Button variant="filled" loading={isAdding} disabled={!url.trim()} onClick={handleAdd}>
            订阅
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
            订阅地址
          </label>
          <Input
            type="url"
            value={url}
            onValueChange={(next) => {
              setUrl(next);
              setError('');
            }}
            placeholder="https://example.com/feed.xml"
            autoFocus
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1.5">
            分类（可选）
          </label>
          <Combobox
            items={[
              { value: '', label: '未分类' },
              ...categories.map((cat) => ({ value: String(cat.id), label: cat.name })),
            ]}
            value={String(categoryId ?? '')}
            onValueChange={(next) => setCategoryId(next ? Number(next) : null)}
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 text-red-500 text-xs">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
