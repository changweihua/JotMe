import type { ReactNode } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';
import { Button, Combobox, Slider } from 'glisse';
import { TTS_PITCH_RANGE, TTS_RATE_RANGE, TTS_VOLUME_RANGE } from '../hooks/useTTS';
import { SettingsCard, SettingField, SettingRow, TextAction, Toggle } from './ui';
import type { SettingsController } from './types';

/** 报告偏好：报告语言、风格、系统提示词与输出模板 */
export function ReportModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  const styleOptions = [
    t('settings.styleConcise'),
    t('settings.styleDetailed'),
    t('settings.styleCasual'),
  ];

  return (
    <SettingsCard title={t('settings.navReport')} description={t('settings.descReport')}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <SettingField label={t('settings.reportLanguage')}>
          <Combobox
            value={c.reportLanguage}
            onValueChange={(next) => void c.changeReportLanguage(next ?? '')}
            items={[
              { value: '中文', label: '中文' },
              { value: 'English', label: 'English' },
            ]}
          />
        </SettingField>
        <SettingField label={t('settings.reportStyle')}>
          <Combobox
            value={c.style}
            onValueChange={(next) => void c.changeReportStyle(next ?? '')}
            items={[
              ...(!styleOptions.includes(c.style) ? [{ value: c.style, label: c.style }] : []),
              ...styleOptions.map((option) => ({ value: option, label: option })),
            ]}
          />
        </SettingField>
      </div>

      <div className="mb-4">
        <SettingField
          label={t('settings.systemPrompt')}
          help={t('settings.promptHelp')}
          action={
            <TextAction
              onClick={() => void c.resetSystemPrompt()}
              title={t('settings.restoreDefault')}
            >
              <RotateCcw className="w-3 h-3" />
              {t('settings.restoreDefault')}
            </TextAction>
          }
        >
          <textarea
            aria-label={t('settings.systemPrompt')}
            value={c.systemPrompt}
            onChange={(e) => c.changeSystemPrompt(e.target.value)}
            onBlur={() => void c.blurSystemPrompt()}
            rows={8}
            className="w-full px-3 py-2 min-h-[var(--lg-control-size)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-sm outline-none focus:border-[var(--color-blue-400)] focus:ring-2 focus:ring-[var(--color-blue-100)] dark:focus:ring-[var(--color-blue-900)]/40 surface-input dark:text-zinc-100 font-mono leading-relaxed resize-y"
          />
        </SettingField>
      </div>

      <SettingField
        label={t('settings.reportTemplate')}
        help={t('settings.templateHelp')}
        action={
          <TextAction
            onClick={() => void c.resetReportTemplate()}
            title={t('settings.restoreDefault')}
          >
            <RotateCcw className="w-3 h-3" />
            {t('settings.restoreDefault')}
          </TextAction>
        }
      >
        <textarea
          aria-label={t('settings.reportTemplate')}
          value={c.reportTemplate}
          onChange={(e) => c.changeReportTemplate(e.target.value)}
          onBlur={() => void c.blurReportTemplate()}
          rows={10}
          className="w-full px-3 py-2 min-h-[var(--lg-control-size)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-sm outline-none focus:border-[var(--color-blue-400)] focus:ring-2 focus:ring-[var(--color-blue-100)] dark:focus:ring-[var(--color-blue-900)]/40 surface-input dark:text-zinc-100 font-mono leading-relaxed resize-y"
        />
      </SettingField>
    </SettingsCard>
  );
}

/** 语音播报：音色、音量、语速、音调与试听 */
export function TtsModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  return (
    <SettingsCard title={t('settings.navTts')} description={t('settings.descTts')}>
      {!c.ttsSupported ? (
        <p className="text-xs text-text-tertiary">{t('settings.ttsUnavailable')}</p>
      ) : (
        <div className="space-y-5">
          <SettingField label={t('settings.ttsVoice')} help={t('settings.ttsVoiceHelp')}>
            <Combobox
              value={c.ttsVoice}
              onValueChange={(next) => void c.changeTtsVoice(next ?? '')}
              items={[
                { value: '', label: t('settings.ttsVoiceAuto') },
                ...c.ttsVoices.map((voice) => ({
                  value: voice.voiceURI,
                  label: `${voice.name} (${voice.lang})`,
                })),
              ]}
            />
          </SettingField>

          <SettingField
            label={
              <span className="flex items-center justify-between w-full">
                <span>{t('settings.ttsVolume')}</span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-text-tertiary">
                  {c.ttsVolume}%
                </span>
              </span>
            }
          >
            <Slider
              aria-label={t('settings.ttsVolume')}
              min={TTS_VOLUME_RANGE.min}
              max={TTS_VOLUME_RANGE.max}
              value={c.ttsVolume}
              onValueChange={(v) => void c.changeTtsRange('tts_volume', c.setTtsVolume, v)}
              className="w-full"
            />
          </SettingField>

          <SettingField
            label={
              <span className="flex items-center justify-between w-full">
                <span>{t('settings.ttsRate')}</span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-text-tertiary">
                  ×{(c.ttsRate / 100).toFixed(1)}
                </span>
              </span>
            }
          >
            <Slider
              aria-label={t('settings.ttsRate')}
              min={TTS_RATE_RANGE.min}
              max={TTS_RATE_RANGE.max}
              value={c.ttsRate}
              onValueChange={(v) => void c.changeTtsRange('tts_rate', c.setTtsRate, v)}
              className="w-full"
            />
          </SettingField>

          <SettingField
            label={
              <span className="flex items-center justify-between w-full">
                <span>{t('settings.ttsPitch')}</span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-text-tertiary">
                  ×{(c.ttsPitch / 100).toFixed(1)}
                </span>
              </span>
            }
          >
            <Slider
              aria-label={t('settings.ttsPitch')}
              min={TTS_PITCH_RANGE.min}
              max={TTS_PITCH_RANGE.max}
              value={c.ttsPitch}
              onValueChange={(v) => void c.changeTtsRange('tts_pitch', c.setTtsPitch, v)}
              className="w-full"
            />
          </SettingField>

          <Button variant="glass" onClick={c.previewTts} icon={<Volume2 />}>
            {t('settings.ttsPreview')}
          </Button>
        </div>
      )}
    </SettingsCard>
  );
}

/** 搜索模式：向量语义搜索与文本匹配切换 */
export function SearchModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  return (
    <SettingsCard title={t('settings.navSearch')} description={t('settings.descSearch')}>
      <SettingRow
        title={t('settings.vectorSearch')}
        help={t('settings.vectorSearchHelp')}
        control={
          <Toggle
            checked={c.searchMode === 'vector'}
            onChange={(enabled) => void c.changeSearchMode(enabled ? 'vector' : 'like')}
            label={t('settings.vectorSearch')}
          />
        }
      />
    </SettingsCard>
  );
}
