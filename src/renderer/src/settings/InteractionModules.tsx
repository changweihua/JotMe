import { useRef, useState, type ReactNode } from 'react';
import { Keyboard, Loader2, Plus, Trash2 } from 'lucide-react';
import WidgetIcon from '../components/WidgetIcon';
import { FLOATING_SCALE_RANGE } from '../../../shared/floating-scale';
import type { TouchbarItem } from '../../../shared/touchbar';
import { SettingsCard, SettingField, SettingRow, Segmented, TextAction, Toggle } from './ui';
import type { RadialMenuItem, SettingsController } from './types';

function eventToAccelerator(e: KeyboardEvent): string | null {
  if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return null;
  const parts: string[] = [];
  if (e.metaKey || e.ctrlKey) parts.push('CmdOrCtrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  const keyMap: Record<string, string> = {
    ' ': 'Space',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Escape: 'Escape',
    Enter: 'Return',
    Tab: 'Tab',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
  };
  const key = keyMap[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  parts.push(key);
  if (parts.length < 2) return null;
  return parts.join('+');
}

function ShortcutCapture({
  value,
  onChange,
  capturingLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  capturingLabel: string;
}): ReactNode {
  const [capturing, setCapturing] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      setCapturing(false);
      return;
    }
    const accelerator = eventToAccelerator(e.nativeEvent);
    if (accelerator) {
      onChange(accelerator);
      setCapturing(false);
    }
  };

  return (
    <button
      ref={ref}
      type="button"
      onFocus={() => setCapturing(true)}
      onBlur={() => setCapturing(false)}
      onKeyDown={capturing ? handleKeyDown : undefined}
      className={`flex items-center gap-2 px-3 py-2 border rounded-lg text-sm font-mono transition-all outline-none
        ${
          capturing
            ? 'border-zinc-500 ring-2 ring-blue-500/30 dark:ring-blue-400/30 bg-zinc-50 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
            : 'border-zinc-300 dark:border-zinc-600 surface-input text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 cursor-pointer'
        }`}
    >
      <Keyboard className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
      {capturing ? capturingLabel : value}
    </button>
  );
}

/** 快捷键：可修改的全局快捷键 + 固定快捷键说明 */
export function ShortcutsModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  const fixedShortcuts = [
    [`${c.modifierLabel}+1 / 2 / 3 / 4`, t('settings.navShortcuts')],
    [`${c.modifierLabel}+,`, t('settings.openSettings')],
    ['Tab', t('settings.quickModeShortcut')],
    ['Esc', t('settings.closeShortcut')],
  ];

  return (
    <SettingsCard title={t('settings.navShortcuts')} description={t('settings.descShortcuts')}>
      <p className="text-xs text-zinc-400 mb-4">{t('settings.shortcutsHelp')}</p>
      <div className="space-y-4">
        <SettingField label={t('settings.shortcutLog')}>
          <ShortcutCapture
            value={c.shortcutLog}
            onChange={(value) =>
              void c.changeShortcut('shortcut_quick_log', value, c.setShortcutLog)
            }
            capturingLabel={t('settings.capturingShortcut')}
          />
        </SettingField>
        <SettingField label={t('settings.shortcutTask')}>
          <ShortcutCapture
            value={c.shortcutTask}
            onChange={(value) =>
              void c.changeShortcut('shortcut_quick_task', value, c.setShortcutTask)
            }
            capturingLabel={t('settings.capturingShortcut')}
          />
        </SettingField>
      </div>

      <div className="mt-4 p-3 surface-inset rounded-lg">
        <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-2">
          {t('settings.otherShortcuts')}
        </p>
        <div className="space-y-1">
          {fixedShortcuts.map(([key, description]) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <code className="text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-600 px-1.5 py-0.5 rounded text-zinc-600 dark:text-zinc-400">
                {key}
              </code>
              <span className="text-xs text-zinc-400 text-right">{description}</span>
            </div>
          ))}
        </div>
      </div>
    </SettingsCard>
  );
}

/** 悬浮窗：形态切换、尺寸、径向菜单项与 Touch Bar 项 */
export function WidgetModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  const isWidgetVisible = c.widgetMode === 'touchbar' || c.radialEnabled;

  const renderToggle = (enabled: boolean, onToggle: () => void, label: string): ReactNode => (
    <Toggle checked={enabled} onChange={onToggle} label={label} />
  );

  const renderRadialBuiltins = (): ReactNode => (
    <>
      <p className="text-xs text-zinc-400 mb-2">{t('settings.radialItems')}</p>
      <div className="space-y-1.5">
        {c.radialItems
          .filter((item) => item.type !== 'program')
          .map((item: RadialMenuItem, index) => (
            <div
              key={item.key}
              className="flex items-center justify-between px-3 py-2 surface-inset rounded-lg"
            >
              <div className="flex items-center gap-2 min-w-0">
                {item.icon ? (
                  <img src={item.icon} alt="" className="w-5 h-5 rounded" />
                ) : (
                  <WidgetIcon
                    itemKey={item.key}
                    isProgram={item.type === 'program'}
                    emoji={item.emoji}
                    variant="settings"
                  />
                )}
                <span className="text-sm text-zinc-700 dark:text-zinc-300 truncate">
                  {item.label}
                </span>
                <span className="text-xs text-zinc-400">#{index + 1}</span>
              </div>
              {renderToggle(
                item.enabled,
                () =>
                  void c.saveRadialItems(
                    c.radialItems.map((it) =>
                      it.key === item.key ? { ...it, enabled: !it.enabled } : it,
                    ),
                  ),
                item.label,
              )}
            </div>
          ))}
      </div>
    </>
  );

  const renderTouchbarItems = (): ReactNode => (
    <>
      <p className="text-xs text-zinc-400 mb-2">{t('settings.touchbarItems')}</p>
      <div className="space-y-1.5">
        {c.touchbarItems.map((item: TouchbarItem) => (
          <div
            key={item.key}
            className="flex items-center justify-between px-3 py-2 surface-inset rounded-lg"
          >
            <div className="flex items-center gap-2 min-w-0">
              <WidgetIcon
                itemKey={item.key}
                isProgram={item.type === 'program'}
                emoji={item.emoji}
                variant="settings"
              />
              <span className="text-sm text-zinc-700 dark:text-zinc-300 truncate">
                {item.label}
              </span>
              <span className="text-xs text-zinc-400">
                {item.type === 'system'
                  ? t('settings.itemPinned')
                  : item.type === 'program'
                    ? t('settings.itemProgram')
                    : t('settings.itemPanel')}
              </span>
            </div>
            {renderToggle(
              item.enabled,
              () =>
                void c.saveTouchbarItems(
                  c.touchbarItems.map((it) =>
                    it.key === item.key ? { ...it, enabled: !it.enabled } : it,
                  ),
                ),
              item.label,
            )}
          </div>
        ))}
      </div>
    </>
  );

  return (
    <SettingsCard title={t('settings.navWidget')} description={t('settings.descWidget')}>
      <div className="space-y-5">
        <SettingRow
          title={t('settings.widgetMode')}
          help={t('settings.widgetModeHelp')}
          control={
            <Segmented
              value={c.widgetMode}
              label={t('settings.widgetMode')}
              options={[
                { value: 'radial', label: t('settings.widgetModeRadial') },
                { value: 'touchbar', label: t('settings.widgetModeTouchbar') },
              ]}
              onChange={(value) => void c.changeWidgetMode(value)}
            />
          }
        />

        <SettingField
          label={
            <span className="flex items-center justify-between w-full">
              <span>{t('settings.widgetScale')}</span>
              <span className="flex items-center gap-2">
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {c.floatingScale}%
                </span>
                {c.floatingScale !== FLOATING_SCALE_RANGE.default && (
                  <TextAction
                    onClick={() => void c.changeFloatingScale(FLOATING_SCALE_RANGE.default)}
                    title={t('settings.widgetScaleResetTitle')}
                  >
                    {t('settings.widgetScaleReset')}
                  </TextAction>
                )}
              </span>
            </span>
          }
          help={t('settings.widgetScaleHelp')}
        >
          <input
            type="range"
            aria-label={t('settings.widgetScale')}
            min={FLOATING_SCALE_RANGE.min}
            max={FLOATING_SCALE_RANGE.max}
            step={FLOATING_SCALE_RANGE.step}
            value={c.floatingScale}
            onChange={(e) => void c.changeFloatingScale(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
          {/* 刻度按 value 在 [min,max] 中的真实比例定位，容器左右各内缩半个拇指宽（8px）：
              range 拇指中心可达范围是 [left+8, right-8]，内缩后宽度正好等于该范围。 */}
          <div
            className="relative h-4 mt-0.5 text-[10px] text-zinc-400"
            style={{ marginLeft: 8, marginRight: 8 }}
          >
            <span className="absolute left-0">{FLOATING_SCALE_RANGE.min}%</span>
            <span
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{
                left: `${
                  ((FLOATING_SCALE_RANGE.default - FLOATING_SCALE_RANGE.min) /
                    (FLOATING_SCALE_RANGE.max - FLOATING_SCALE_RANGE.min)) *
                  100
                }%`,
              }}
            >
              {FLOATING_SCALE_RANGE.default}%
            </span>
            <span className="absolute right-0">{FLOATING_SCALE_RANGE.max}%</span>
          </div>
        </SettingField>

        {c.widgetMode === 'radial' && (
          <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
            <SettingRow
              title={t('settings.radialEnabled')}
              help={t('settings.radialEnabledHelp')}
              control={renderToggle(
                c.radialEnabled,
                () => void c.toggleRadialEnabled(!c.radialEnabled),
                t('settings.radialEnabled'),
              )}
            />
          </div>
        )}

        {isWidgetVisible && (
          <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50 grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="min-w-0">
              {c.widgetMode === 'radial' ? renderRadialBuiltins() : renderTouchbarItems()}
            </div>

            <div className="min-w-0">
              <p className="text-xs text-zinc-400 mb-2">{t('settings.customPrograms')}</p>
              <div className="space-y-1.5">
                {c.radialItems
                  .filter((item) => item.type === 'program')
                  .map((item, index) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between px-3 py-2 surface-inset rounded-lg"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {item.icon ? (
                          <img src={item.icon} alt="" className="w-5 h-5 rounded" />
                        ) : (
                          <WidgetIcon
                            itemKey={item.key}
                            isProgram
                            emoji={item.emoji}
                            variant="settings"
                          />
                        )}
                        <span className="text-sm text-zinc-700 dark:text-zinc-300 truncate">
                          {item.label}
                        </span>
                        <span className="text-xs text-zinc-400">
                          #{c.radialItems.filter((i) => i.type !== 'program').length + index + 1}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => c.removeProgram(item.key)}
                          className="p-1 text-zinc-400 hover:text-red-500 transition-colors"
                          title={t('settings.removeProgram')}
                          aria-label={t('settings.removeProgram')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        {renderToggle(
                          item.enabled,
                          () =>
                            void c.saveRadialItems(
                              c.radialItems.map((it) =>
                                it.key === item.key ? { ...it, enabled: !it.enabled } : it,
                              ),
                            ),
                          item.label,
                        )}
                      </div>
                    </div>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => void c.addProgram()}
                disabled={c.addingProgram}
                className="flex items-center gap-2 px-4 py-2 mt-2 rounded-lg border border-dashed border-border hover:border-primary hover:bg-primary/5 transition-colors disabled:opacity-50 w-full"
              >
                {c.addingProgram ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span className="text-sm">
                  {c.addingProgram ? t('settings.addingProgram') : t('settings.addProgram')}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </SettingsCard>
  );
}
