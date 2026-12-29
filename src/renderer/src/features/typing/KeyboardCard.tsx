import { Keyboard as KeyboardIcon } from 'lucide-react';
import { SegmentedControl } from '../../components/SegmentedControl';
import { useI18n } from '../../stores/languageStore';
import type { KeyboardThemePreference, KeyHint } from './engine';
import { FINGER_COLORS } from './engine';
import type { KbTheme } from './VirtualKeyboard';
import { VirtualKeyboard } from './VirtualKeyboard';

export interface KeyboardCardProps {
  /** 当前主题（已把 auto 解析为具体主题） */
  theme: KbTheme;
  /** 用户在界面上的主题偏好 */
  themePreference: KeyboardThemePreference;
  onThemePreferenceChange: (preference: KeyboardThemePreference) => void;
  /** 下一键提示 */
  hint: KeyHint | null;
  /** 下一键对应的原始字符 */
  hintChar: string | null;
}

/** 虚拟键盘卡片：标题、主题切换、下一键指法提示 + 键盘与手势 */
export function KeyboardCard({
  theme,
  themePreference,
  onThemePreferenceChange,
  hint,
  hintChar,
}: KeyboardCardProps) {
  const { t } = useI18n();

  const themeItems = [
    { value: 'auto', label: t('typing.kbTheme.auto') },
    { value: 'colorful', label: t('typing.kbTheme.colorful') },
    { value: 'dark', label: t('typing.kbTheme.dark') },
  ];

  const renderKeyLabel = (): string => {
    if (hintChar === null) return '';
    if (hintChar === ' ') return t('typing.keySpace');
    if (hintChar === '\n') return t('typing.keyEnter');
    return hintChar;
  };

  return (
    <section className="surface-card flex min-h-0 min-w-0 flex-col rounded-[var(--radius-lg)] border border-[var(--color-border)] p-4 md:p-5">
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-2 text-body font-medium text-text">
            <KeyboardIcon className="w-4 h-4 text-text-secondary" />
            {t('typing.kbTitle')}
          </span>
          {hint && hintChar !== null ? (
            <span className="typing-hint-pill inline-flex items-center gap-2 rounded-full bg-[var(--color-surface-inset)] border border-[var(--color-border)] px-3 py-1 text-caption text-text-secondary">
              <span
                className="inline-block w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: FINGER_COLORS[hint.finger] }}
              />
              <span>{t(`typing.finger.${hint.finger}`)}</span>
              <span className="text-text-tertiary">·</span>
              <span className="inline-flex items-center gap-1">
                {hint.shift && hint.shiftKey ? (
                  <kbd className="typing-kbd">
                    {hint.shiftKey === 'shift-left'
                      ? t('typing.shiftLeft')
                      : t('typing.shiftRight')}
                  </kbd>
                ) : null}
                <kbd className="typing-kbd">{renderKeyLabel()}</kbd>
              </span>
            </span>
          ) : (
            <span className="text-caption text-text-tertiary">{t('typing.kbWaiting')}</span>
          )}
        </div>
        <SegmentedControl
          size="sm"
          items={themeItems}
          value={themePreference}
          onValueChange={(value) => onThemePreferenceChange(value as KeyboardThemePreference)}
        />
      </div>
      <div className="typing-kb-wrap flex min-h-0 flex-1 items-center justify-center">
        <VirtualKeyboard hintKeys={hint ? hint.keys : null} theme={theme} />
      </div>
    </section>
  );
}
