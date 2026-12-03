import { useState, type ReactNode, type CSSProperties } from 'react';
import { Cpu, HardDrive, Hash, FileCode, Play } from 'lucide-react';
import { Button, Input, SegmentedControl } from 'glisse';
import { useToast } from '../components/Toast';
import { useI18n } from '../stores/languageStore';

type TabKey = 'system' | 'performance' | 'hash';

const TABS: { key: TabKey; icon: ReactNode; label: string }[] = [
  { key: 'system', icon: <Cpu className="w-4 h-4" />, label: 'System Info' },
  { key: 'performance', icon: <HardDrive className="w-4 h-4" />, label: 'Performance' },
  { key: 'hash', icon: <Hash className="w-4 h-4" />, label: 'Hash' },
];

const HASH_ALGORITHMS = ['SHA256', 'SHA1', 'SHA384', 'SHA512', 'MD5'];

function DotnetBridgePage(): ReactNode {
  const [tab, setTab] = useState<TabKey>('system');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [hashInput, setHashInput] = useState('');
  const [hashMode, setHashMode] = useState<'text' | 'file'>('text');
  const [hashAlgo, setHashAlgo] = useState('SHA256');
  const toast = useToast();
  const { t } = useI18n();

  const invoke = async (method: string, ...args: unknown[]): Promise<void> => {
    setLoading(true);
    setResult(null);
    try {
      const res = await window.api.dotnet.invoke(method, ...args);
      setResult(String(res));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setResult(`Error: ${msg}`);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRun = (): void => {
    switch (tab) {
      case 'system':
        invoke('getSystemInfo');
        break;
      case 'performance':
        invoke('getPerformanceInfo');
        break;
      case 'hash':
        if (!hashInput.trim()) {
          toast.error('Please enter input');
          return;
        }
        if (hashMode === 'text') {
          invoke('computeHash', hashInput, hashAlgo);
        } else {
          invoke('computeFileHash', hashInput, hashAlgo);
        }
        break;
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-zinc-800 dark:text-zinc-100">.NET Bridge</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">{t('dotnet.subtitle')}</p>
      </div>

      {/* Tab bar：自研按压态按钮组 → glisse SegmentedControl（受控） */}
      <SegmentedControl
        aria-label=".NET Bridge 功能分区"
        style={{ '--lg-tab-width': '112px' } as CSSProperties}
        items={TABS.map((item) => ({
          value: item.key,
          label: (
            <span className="flex items-center gap-2">
              {item.icon}
              {item.label}
            </span>
          ),
        }))}
        value={tab}
        onValueChange={(next) => {
          setTab(next as TabKey);
          setResult(null);
        }}
      />

      {/* Tab content */}
      <div className="surface-card rounded-xl border border-[var(--color-border)] p-5 space-y-4">
        {/* System Info / Performance — 一键查询 */}
        {(tab === 'system' || tab === 'performance') && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {tab === 'system' ? t('dotnet.systemDesc') : t('dotnet.perfDesc')}
          </p>
        )}

        {/* Hash tab — 输入区域 */}
        {tab === 'hash' && (
          <div className="space-y-3">
            {/* text / file 切换：自研按压态按钮组 → glisse SegmentedControl */}
            <SegmentedControl
              aria-label="哈希输入模式"
              items={[
                {
                  value: 'text',
                  label: (
                    <span className="flex items-center justify-center gap-1.5">
                      <Hash className="w-3.5 h-3.5" />
                      {t('dotnet.textHash')}
                    </span>
                  ),
                },
                {
                  value: 'file',
                  label: (
                    <span className="flex items-center justify-center gap-1.5">
                      <FileCode className="w-3.5 h-3.5" />
                      {t('dotnet.fileHash')}
                    </span>
                  ),
                },
              ]}
              value={hashMode}
              onValueChange={(next) => setHashMode(next as 'text' | 'file')}
            />

            {/* 输入框 */}
            <Input
              type="text"
              value={hashInput}
              onValueChange={setHashInput}
              onKeyDown={(e) => e.key === 'Enter' && handleRun()}
              placeholder={
                hashMode === 'text'
                  ? t('dotnet.hashTextPlaceholder')
                  : t('dotnet.hashFilePlaceholder')
              }
            />

            {/* 算法选择：自研按压态按钮组 → glisse SegmentedControl */}
            <SegmentedControl
              aria-label="哈希算法"
              items={HASH_ALGORITHMS.map((algo) => ({ value: algo, label: algo }))}
              value={hashAlgo}
              onValueChange={setHashAlgo}
            />
          </div>
        )}

        {/* Run 按钮（每屏唯一主操作 → variant="filled"，loading 由 glisse 承担） */}
        <Button
          variant="filled"
          className="w-full"
          icon={loading ? undefined : <Play />}
          loading={loading}
          disabled={loading}
          onClick={handleRun}
        >
          {loading ? t('common.loading') : t('dotnet.run')}
        </Button>
      </div>

      {/* 结果 */}
      {result && (
        <div className="surface-card rounded-xl border border-[var(--color-border)] p-4">
          <p className="text-xs font-medium text-zinc-400 dark:text-zinc-500 mb-2">Result</p>
          <pre className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-all font-mono bg-zinc-50 dark:bg-zinc-900 rounded-lg p-3 max-h-64 overflow-auto">
            {result}
          </pre>
        </div>
      )}
    </div>
  );
}

export default DotnetBridgePage;
