import type { ReactNode } from 'react';
import { Ban, Droplets, Layers, Monitor, Moon, PanelTop, Sun } from 'lucide-react';
import { Button, Combobox, SegmentedControl } from 'glisse';
import { ACCENTS, type ControlSize, type Theme } from '../stores/themeStore';
import { FONT_PRESETS, FONT_SIZES, resolveFontStack } from '../../../shared/typography';
import type { AppLanguage, TranslationKey } from '../lib/i18n';
import { SettingsCard, SettingField, SettingRow, Toggle } from './ui';
import type { SettingsController } from './types';

/** 外观：界面语言、主题、强调色、窗口材质与字体 */
export function AppearanceModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  const themeOptions = [
    { value: 'light' as Theme, label: t('settings.themeLight'), Icon: Sun, color: 'bg-amber-400' },
    { value: 'dark' as Theme, label: t('settings.themeDark'), Icon: Moon, color: 'bg-zinc-700' },
    {
      value: 'system' as Theme,
      label: t('settings.themeSystem'),
      Icon: Monitor,
      color: 'bg-gradient-to-r from-amber-400 to-zinc-700',
    },
  ];
  const materialOptions = [
    {
      // 系统自动：让 DWM 按窗口类型选择材质（Win11 22H2+ 默认 mica）
      value: 'auto',
      label: t('settings.materialAuto'),
      Icon: Monitor,
      color: 'bg-sky-400',
    },
    {
      value: 'mica',
      label: t('settings.materialMica'),
      Icon: Layers,
      color: 'bg-[var(--color-blue-400)]',
    },
    {
      value: 'tabbed',
      label: t('settings.materialTabbed'),
      Icon: PanelTop,
      color: 'bg-indigo-400',
    },
    {
      value: 'acrylic',
      label: t('settings.materialAcrylic'),
      Icon: Droplets,
      color: 'bg-cyan-400',
    },
    {
      // 降级项：GPU 合成异常（electron #40515）时关掉系统材质
      value: 'none',
      label: t('settings.materialNone'),
      Icon: Ban,
      color: 'bg-zinc-400',
    },
  ] as const;

  return (
    <SettingsCard title={t('settings.navAppearance')} description={t('settings.descAppearance')}>
      <div className="space-y-5">
        <SettingField label={t('settings.language')} help={t('settings.languageHelp')}>
          <Combobox
            value={c.appLanguage}
            onValueChange={(next) => void c.changeAppLanguage(next as AppLanguage)}
            items={[
              { value: 'system', label: t('settings.languageSystem') },
              { value: 'zh', label: t('settings.languageZh') },
              { value: 'en', label: t('settings.languageEn') },
            ]}
          />
        </SettingField>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingField label={t('settings.theme')} help={t('settings.themeHelp')}>
            <div className="flex flex-wrap gap-2">
              {themeOptions.map(({ value, label, Icon, color }) => (
                <button
                  key={value}
                  type="button"
                  data-testid={`theme-${value}`}
                  aria-pressed={c.theme === value}
                  onClick={(e) =>
                    void c.changeTheme(
                      value,
                      e.detail > 0 ? { x: e.clientX, y: e.clientY } : undefined,
                    )
                  }
                  className={`flex items-center gap-1.5 px-3 min-h-[var(--lg-control-size)] text-sm rounded-md border transition-colors ${
                    c.theme === value
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border-[var(--color-border)] text-zinc-600 dark:text-zinc-400 hover:bg-[var(--color-surface-inset)]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${color} ${c.theme === value ? 'ring-2 ring-white dark:ring-zinc-900 ring-offset-1' : ''}`}
                  />
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </SettingField>
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingField label={t('settings.accent')} help={t('settings.accentHelp')}>
            <div className="flex gap-2.5 flex-wrap">
              {ACCENTS.map(({ id, color, labelKey }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => void c.changeAccent(id)}
                  title={t(labelKey)}
                  aria-label={t(labelKey)}
                  aria-pressed={c.accent === id}
                  className={`w-[var(--lg-control-size)] h-[var(--lg-control-size)] rounded-full transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-blue-400)] focus-visible:ring-offset-2 ${
                    c.accent === id
                      ? 'ring-2 ring-[var(--color-blue-600)] dark:ring-[var(--color-blue-400)] ring-offset-2 ring-offset-white dark:ring-offset-zinc-900 scale-110'
                      : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </SettingField>
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingField label={t('settings.controlSize')} help={t('settings.controlSizeHelp')}>
            <SegmentedControl
              aria-label={t('settings.controlSize')}
              items={[
                { value: 'compact', label: t('settings.controlSizeCompact') },
                { value: 'standard', label: t('settings.controlSizeStandard') },
                { value: 'spacious', label: t('settings.controlSizeSpacious') },
              ]}
              value={c.controlSize}
              onValueChange={(next) => void c.changeControlSize(next as ControlSize)}
            />
          </SettingField>
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingField label={t('settings.material')} help={t('settings.materialHelp')}>
            <div className="flex flex-wrap gap-2">
              {materialOptions.map(({ value, label, Icon, color }) => {
                // 选中态跟随预览值（预览优先），无预览时回落到已保存值
                const isSelected = (c.previewMaterial ?? c.material) === value;
                const isPreviewing = c.previewMaterial !== null && c.previewMaterial === value;
                const isSavedInPreview =
                  c.previewMaterial !== null &&
                  c.previewMaterial !== c.material &&
                  c.material === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => c.previewWindowMaterial(value)}
                    className={`relative flex items-center gap-1.5 px-3 min-h-[var(--lg-control-size)] text-sm rounded-md border transition-colors ${
                      isPreviewing
                        ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-500 dark:bg-amber-500/10 dark:text-amber-400'
                        : isSelected
                          ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                          : isSavedInPreview
                            ? 'border-zinc-400 dark:border-zinc-500 text-zinc-600 dark:text-zinc-300'
                            : 'border-[var(--color-border)] text-zinc-600 dark:text-zinc-400 hover:bg-[var(--color-surface-inset)]'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${color} ${isSelected && !isPreviewing ? 'ring-2 ring-white dark:ring-zinc-900 ring-offset-1' : ''}`}
                    />
                    <Icon className="w-4 h-4" />
                    {label}
                    {isPreviewing && (
                      <span className="absolute -top-2 -right-1.5 px-1 py-0.5 text-[10px] leading-none rounded bg-amber-500 text-white dark:bg-amber-500">
                        {t('settings.materialPreviewing')}
                      </span>
                    )}
                    {isSavedInPreview && (
                      <span className="absolute -top-2 -right-1.5 px-1 py-0.5 text-[10px] leading-none rounded bg-zinc-500 text-white dark:bg-zinc-400 dark:text-zinc-900">
                        {t('settings.materialSavedBadge')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {c.previewMaterial !== null && c.previewMaterial !== c.material && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  {t('settings.materialPreviewHint')}
                </p>
                <div className="ml-auto flex items-center gap-2">
                  <Button size="sm" variant="glass" onClick={c.cancelMaterialPreview}>
                    {t('settings.materialCancel')}
                  </Button>
                  <Button size="sm" variant="filled" onClick={() => void c.applyMaterialPreview()}>
                    {t('settings.materialApply')}
                  </Button>
                </div>
              </div>
            )}
          </SettingField>
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingField
            label={t('settings.fontFamily')}
            help={t('settings.fontFamilyHelp')}
            htmlFor="app-font-family"
          >
            <div className="flex flex-wrap items-center gap-3">
              <Combobox
                id="app-font-family"
                value={c.fontId}
                onValueChange={(next) => c.changeFontFamily(next ?? '')}
                items={FONT_PRESETS.map((preset) => ({ value: preset.id, label: preset.label }))}
              />
              <span
                className="px-3 min-h-[var(--lg-control-size)] rounded-md border border-dashed border-[var(--color-border)] text-zinc-600 dark:text-zinc-300"
                style={{ fontFamily: resolveFontStack(c.fontId) }}
              >
                {t('settings.fontPreview')}
              </span>
            </div>
            <div className="mt-3 p-3 rounded-md bg-[var(--color-surface-inset)] border border-[var(--color-border)]">
              <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                {t('settings.fontLicenseNotice')}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    window.open(
                      'https://hyperos.mi.com/font-download/MiSans%E5%AD%97%E4%BD%93%E7%9F%A5%E8%AF%86%E4%BA%A7%E6%9D%83%E8%AE%B8%E5%8F%AF%E5%8D%8F%E8%AE%AE.pdf',
                      '_blank',
                    )
                  }
                  className="text-xs font-medium text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)] hover:underline"
                >
                  {t('settings.fontLicenseAgreement')}
                </button>
                <button
                  type="button"
                  onClick={() => window.open('https://hyperos.mi.com/font', '_blank')}
                  className="text-xs font-medium text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)] hover:underline"
                >
                  {t('settings.fontLicenseDownload')}
                </button>
              </div>
            </div>
          </SettingField>
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingField label={t('settings.fontSize')} help={t('settings.fontSizeHelp')}>
            <SegmentedControl
              aria-label={t('settings.fontSize')}
              items={FONT_SIZES.map((size) => ({
                value: String(size),
                label: <span style={{ fontSize: `${size}px` }}>{size}</span>,
              }))}
              value={String(c.fontSize)}
              onValueChange={(next) => c.changeFontSize(Number(next) as 11 | 12 | 13 | 14 | 16)}
            />
          </SettingField>
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingRow
            title={t('settings.aiFab')}
            help={t('settings.aiFabHelp')}
            control={
              <Toggle
                checked={c.aiFabEnabled}
                onChange={() => void c.toggleAiFab()}
                label={t('settings.aiFab')}
              />
            }
          />
        </div>
      </div>
    </SettingsCard>
  );
}

/** 启动与行为：开机启动、关闭行为、会议提醒与每日摘要 */
export function StartupModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  const leadOptions: { value: string; labelKey: TranslationKey }[] = [
    { value: '5', labelKey: 'settings.reminderLead5' },
    { value: '10', labelKey: 'settings.reminderLead10' },
    { value: '15', labelKey: 'settings.reminderLead15' },
    { value: '30', labelKey: 'settings.reminderLead30' },
  ];
  return (
    <SettingsCard title={t('settings.navStartup')} description={t('settings.descStartup')}>
      <div className="space-y-4">
        <SettingRow
          title={t('settings.autoLaunch')}
          help={t('settings.autoLaunchHelp')}
          control={
            c.loadingAutoLaunch ? (
              <div className="w-11 h-6 bg-zinc-200 dark:bg-zinc-700 rounded-full animate-pulse" />
            ) : (
              <Toggle
                checked={c.autoLaunch}
                onChange={() => void c.toggleAutoLaunch()}
                label={t('settings.autoLaunch')}
              />
            )
          }
        />
        <p className="text-xs text-zinc-400 -mt-2">{t('settings.autoLaunchHint')}</p>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingRow
            title={t('settings.closeAction')}
            help={t('settings.closeActionHelp')}
            control={
              <SegmentedControl
                aria-label={t('settings.closeAction')}
                items={[
                  { value: 'minimize', label: t('settings.closeMinimize') },
                  { value: 'quit', label: t('settings.closeQuit') },
                ]}
                value={c.closeAction}
                onValueChange={(next) => void c.changeCloseAction(next as typeof c.closeAction)}
              />
            }
          />
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingRow
            title={t('settings.reminder')}
            help={t('settings.reminderHelp')}
            control={
              <div className="flex items-center gap-3">
                <Combobox
                  value={c.reminderLead}
                  onValueChange={(next) => void c.changeReminderLead(next ?? '')}
                  disabled={!c.reminderEnabled}
                  aria-label={t('settings.reminderLeadLabel')}
                  items={leadOptions.map((option) => ({
                    value: option.value,
                    label: t(option.labelKey),
                  }))}
                />
                <Toggle
                  checked={c.reminderEnabled}
                  onChange={() => void c.toggleReminder()}
                  label={t('settings.reminder')}
                />
              </div>
            }
          />
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingRow
            title={t('settings.dailySummary')}
            help={t('settings.dailySummaryHelp')}
            control={
              <Toggle
                checked={c.dailySummaryEnabled}
                onChange={() => void c.toggleDailySummary()}
                label={t('settings.dailySummary')}
              />
            }
          />
        </div>

        <div className="pt-4 border-t border-zinc-200/60 dark:border-zinc-700/50">
          <SettingRow
            title={t('settings.calendarLogByTag')}
            help={t('settings.calendarLogByTagHelp')}
            control={
              <Toggle
                checked={c.calendarLogByTag}
                onChange={() => void c.toggleCalendarLogByTag()}
                label={t('settings.calendarLogByTag')}
              />
            }
          />
        </div>
      </div>
    </SettingsCard>
  );
}
