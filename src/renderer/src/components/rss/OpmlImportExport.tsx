import React, { useRef } from 'react';
import { useRssStore } from '@/stores/rssStore';
import { useShallow } from 'zustand/react/shallow';
import { Download, Upload } from 'lucide-react';
import { Button } from 'glisse';
import { useI18n } from '@/stores/languageStore';

export default function OpmlImportExport() {
  const { t } = useI18n();
  const { exportOpml, importOpml } = useRssStore(
    useShallow((s) => ({ exportOpml: s.exportOpml, importOpml: s.importOpml })),
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    const xml = await exportOpml();
    const blob = new Blob([xml], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jotme-feeds.opml';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importOpml(text);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="flex items-center gap-1.5">
      <Button icon={<Download />} aria-label={t('rss.exportOpml')} onClick={handleExport}>
        {t('rss.export')}
      </Button>
      <Button
        icon={<Upload />}
        aria-label={t('rss.importOpml')}
        onClick={() => fileInputRef.current?.click()}
      >
        {t('rss.import')}
      </Button>
      <input
        ref={fileInputRef}
        type="file"
        aria-label={t('rss.chooseOpml')}
        accept=".opml,.xml"
        onChange={handleImport}
        className="hidden"
      />
    </div>
  );
}
