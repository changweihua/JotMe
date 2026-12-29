import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { Switch } from 'glisse';
import { SegmentedControl } from '../../components/SegmentedControl';
import { useI18n } from '../../stores/languageStore';
import { PracticePanel } from './PracticePanel';
import { TypingGame } from './TypingGame';
import {
  isBetterRecord,
  loadTypingPrefs,
  loadTypingRecords,
  saveTypingPrefs,
  saveTypingRecords,
  type KeyboardThemePreference,
  type TypingMode,
  type TypingPrefs,
  type TypingRecord,
  type TypingRecordMap,
  type TypingStats,
} from './engine';
import type { KbTheme } from './VirtualKeyboard';
import './typing.css';

/** 监听应用主题（html.dark），用于虚拟键盘「跟随主题」 */
function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(() =>
    typeof document === 'undefined' ? false : document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

/** 打字游戏页面：指法练习 / 单词 / 文章 / 速度测试 / 单词陨落 */
export function TypingPage() {
  const { t } = useI18n();
  const isDark = useIsDarkTheme();
  const [mode, setMode] = useState<TypingMode>('lesson');
  const [prefs, setPrefs] = useState<TypingPrefs>(() => loadTypingPrefs());
  const [records, setRecords] = useState<TypingRecordMap>(() => loadTypingRecords());
  const recordsRef = useRef(records);

  const updatePrefs = useCallback((patch: Partial<TypingPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveTypingPrefs(next);
      return next;
    });
  }, []);

  const handleKeyboardThemeChange = useCallback(
    (keyboardTheme: KeyboardThemePreference) => updatePrefs({ keyboardTheme }),
    [updatePrefs],
  );

  const saveRecord = useCallback(
    (recordKey: string, stats: TypingStats, score?: number): boolean => {
      const prev = recordsRef.current[recordKey];
      const candidate: TypingRecord = {
        wpm: stats.wpm,
        cpm: stats.cpm,
        accuracy: stats.accuracy,
        ...(score !== undefined ? { score } : {}),
        at: Date.now(),
      };
      if (!isBetterRecord(prev, candidate)) return false;
      const next = { ...recordsRef.current, [recordKey]: candidate };
      recordsRef.current = next;
      saveTypingRecords(next);
      setRecords(next);
      return true;
    },
    [],
  );

  const kbTheme: KbTheme = useMemo(() => {
    if (prefs.keyboardTheme === 'auto') return isDark ? 'dark' : 'colorful';
    return prefs.keyboardTheme;
  }, [prefs.keyboardTheme, isDark]);

  const modeItems = useMemo(
    () => [
      { value: 'lesson', label: t('typing.mode.lesson') },
      { value: 'words', label: t('typing.mode.words') },
      { value: 'article', label: t('typing.mode.article') },
      { value: 'test', label: t('typing.mode.test') },
      { value: 'game', label: t('typing.mode.game') },
    ],
    [t],
  );

  return (
    <div className="typing-root h-full overflow-y-auto">
      <div className="flex min-h-full w-full flex-col gap-4 px-8 py-4 text-text">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-inset)]">
              <Keyboard className="h-5 w-5 text-text" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-text">{t('typing.title')}</h1>
              <p className="mt-0.5 text-body text-text-tertiary">{t('typing.subtitle')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center gap-2 text-caption text-text-secondary">
              <Switch
                checked={prefs.sound}
                onCheckedChange={(checked) => updatePrefs({ sound: checked })}
                aria-label={t('typing.sound')}
              />
              <span>{t('typing.sound')}</span>
            </div>
            <div className="inline-flex items-center gap-2 text-caption text-text-secondary">
              <Switch
                checked={prefs.showKeyboard}
                onCheckedChange={(checked) => updatePrefs({ showKeyboard: checked })}
                aria-label={t('typing.virtualKeyboard')}
              />
              <span>{t('typing.virtualKeyboard')}</span>
            </div>
          </div>
        </header>

        <div className="flex shrink-0 flex-wrap items-center gap-3 overflow-x-auto pb-1">
          <SegmentedControl
            items={modeItems}
            value={mode}
            onValueChange={(value) => {
              setMode(value as TypingMode);
              (document.activeElement as HTMLElement | null)?.blur?.();
            }}
          />
        </div>

        {mode === 'game' ? (
          <TypingGame
            prefs={prefs}
            kbTheme={kbTheme}
            onKeyboardThemeChange={handleKeyboardThemeChange}
            records={records}
            saveRecord={saveRecord}
          />
        ) : (
          <PracticePanel
            key={mode}
            mode={mode}
            prefs={prefs}
            kbTheme={kbTheme}
            onKeyboardThemeChange={handleKeyboardThemeChange}
            records={records}
            saveRecord={saveRecord}
          />
        )}
      </div>
    </div>
  );
}

export default TypingPage;
