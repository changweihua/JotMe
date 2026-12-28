import { useState, type ReactNode } from 'react';
import { Cpu, HardDrive, Hash, FileCode, Play } from 'lucide-react';
import { Button, Input } from 'glisse';
import { SegmentedControl, SegmentedControlFill } from '../components/SegmentedControl';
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
        if (hashMode === 'text') {
          if (!hashInput.trim()) {
            toast.error('Please enter input');
            return;
          }
          invoke('computeHash', hashInput, hashAlgo);
        } else {
          // 文件哈希：路径由主进程弹系统文件对话框收集，渲染层只传算法（防任意文件指纹 oracle）
          invoke('computeFileHash', hashAlgo);
        }
        break;
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      {/* 页头 */}
      <div>
        <h1 className="text-lg font-semibold text-text">.NET Bridge</h1>
        <p className="text-caption text-text-tertiary mt-0.5">{t('dotnet.subtitle')}</p>
      </div>

      {/* Tab bar：自研按压态按钮组 → glisse SegmentedControl（受控） */}
      <SegmentedControlFill
        aria-label={t('dotnet.aria.sections')}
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

      {/* 标签页内容 */}
      <div className="surface-card border border-[var(--color-border)] p-5 space-y-4">
        {/* System Info / Performance — 一键查询 */}
        {(tab === 'system' || tab === 'performance') && (
          <p className="text-body text-text-tertiary">
            {tab === 'system' ? t('dotnet.systemDesc') : t('dotnet.perfDesc')}
          </p>
        )}

        {/* Hash tab — 输入区域 */}
        {tab === 'hash' && (
          <div className="space-y-3">
            {/* text / file 切换：自研按压态按钮组 → glisse SegmentedControl */}
            <SegmentedControl
              aria-label={t('dotnet.aria.hashInputMode')}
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

            {/* 文本哈希用输入框；文件哈希不再收路径——路径由主进程弹系统文件对话框收集（防任意文件指纹 oracle） */}
            {hashMode === 'text' ? (
              <Input
                type="text"
                value={hashInput}
                onValueChange={setHashInput}
                onKeyDown={(e) => e.key === 'Enter' && handleRun()}
                placeholder={t('dotnet.hashTextPlaceholder')}
                aria-label={t('dotnet.textHash')}
              />
            ) : (
              <p className="text-body text-text-tertiary">{t('dotnet.filePickHint')}</p>
            )}

            {/* 算法选择：自研按压态按钮组 → glisse SegmentedControl */}
            <SegmentedControl
              aria-label={t('dotnet.aria.hashAlgorithm')}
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
        <div className="surface-card border border-[var(--color-border)] p-4">
          <p className="text-caption font-medium text-text-tertiary mb-2">Result</p>
          <pre className="text-body text-text whitespace-pre-wrap break-all font-mono bg-[var(--color-surface-inset)] rounded-lg p-3 max-h-64 overflow-auto">
            {result}
          </pre>
        </div>
      )}
    </div>
  );
}

export default DotnetBridgePage;
