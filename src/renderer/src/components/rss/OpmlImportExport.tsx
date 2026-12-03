import React, { useRef } from 'react';
import { useRssStore } from '@/stores/rssStore';
import { useShallow } from 'zustand/react/shallow';
import { Download, Upload } from 'lucide-react';
import { Button } from 'glisse';

export default function OpmlImportExport() {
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
      <Button
        size="sm"
        icon={<Download />}
        title="导出 OPML"
        aria-label="导出 OPML"
        onClick={handleExport}
      >
        导出
      </Button>
      <Button
        size="sm"
        icon={<Upload />}
        title="导入 OPML"
        aria-label="导入 OPML"
        onClick={() => fileInputRef.current?.click()}
      >
        导入
      </Button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".opml,.xml"
        onChange={handleImport}
        className="hidden"
      />
    </div>
  );
}
