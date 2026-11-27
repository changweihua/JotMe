import type { ReactNode } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';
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
          <select
            value={c.reportLanguage}
            onChange={(e) => void c.changeReportLanguage(e.target.value)}
            className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-md text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 surface-input dark:text-zinc-100"
          >
            <option value="中文">中文</option>
            <option value="English">English</option>
          </select>
        </SettingField>
        <SettingField label={t('settings.reportStyle')}>
          <select
            value={c.style}
            onChange={(e) => void c.changeReportStyle(e.target.value)}
            className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-md text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 surface-input dark:text-zinc-100"
          >
            {!styleOptions.includes(c.style) && <option value={c.style}>{c.style}</option>}
            {styleOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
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
            value={c.systemPrompt}
            onChange={(e) => c.changeSystemPrompt(e.target.value)}
            onBlur={() => void c.blurSystemPrompt()}
            rows={8}
            className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 surface-input dark:text-zinc-100 font-mono leading-relaxed resize-y"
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
          value={c.reportTemplate}
          onChange={(e) => c.changeReportTemplate(e.target.value)}
          onBlur={() => void c.blurReportTemplate()}
          rows={10}
          className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-lg text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 surface-input dark:text-zinc-100 font-mono leading-relaxed resize-y"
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
        <p className="text-xs text-zinc-400">{t('settings.ttsUnavailable')}</p>
      ) : (
        <div className="space-y-5">
          <SettingField label={t('settings.ttsVoice')} help={t('settings.ttsVoiceHelp')}>
            <select
              value={c.ttsVoice}
              onChange={(e) => void c.changeTtsVoice(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-600 rounded-md text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/40 surface-input dark:text-zinc-100"
            >
              <option value="">{t('settings.ttsVoiceAuto')}</option>
              {c.ttsVoices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </SettingField>

          <SettingField
            label={
              <span className="flex items-center justify-between w-full">
                <span>{t('settings.ttsVolume')}</span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {c.ttsVolume}%
                </span>
              </span>
            }
          >
            <input
              type="range"
              aria-label={t('settings.ttsVolume')}
              min={TTS_VOLUME_RANGE.min}
              max={TTS_VOLUME_RANGE.max}
              value={c.ttsVolume}
              onChange={(e) =>
                void c.changeTtsRange('tts_volume', c.setTtsVolume, Number(e.target.value))
              }
              className="w-full accent-blue-600"
            />
          </SettingField>

          <SettingField
            label={
              <span className="flex items-center justify-between w-full">
                <span>{t('settings.ttsRate')}</span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  ×{(c.ttsRate / 100).toFixed(1)}
                </span>
              </span>
            }
          >
            <input
              type="range"
              aria-label={t('settings.ttsRate')}
              min={TTS_RATE_RANGE.min}
              max={TTS_RATE_RANGE.max}
              value={c.ttsRate}
              onChange={(e) =>
                void c.changeTtsRange('tts_rate', c.setTtsRate, Number(e.target.value))
              }
              className="w-full accent-blue-600"
            />
          </SettingField>

          <SettingField
            label={
              <span className="flex items-center justify-between w-full">
                <span>{t('settings.ttsPitch')}</span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  ×{(c.ttsPitch / 100).toFixed(1)}
                </span>
              </span>
            }
          >
            <input
              type="range"
              aria-label={t('settings.ttsPitch')}
              min={TTS_PITCH_RANGE.min}
              max={TTS_PITCH_RANGE.max}
              value={c.ttsPitch}
              onChange={(e) =>
                void c.changeTtsRange('tts_pitch', c.setTtsPitch, Number(e.target.value))
              }
              className="w-full accent-blue-600"
            />
          </SettingField>

          <button
            type="button"
            onClick={c.previewTts}
            className="flex items-center gap-2 px-4 py-2 border border-zinc-300 dark:border-zinc-600 text-zinc-600 dark:text-zinc-400 text-sm rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <Volume2 className="w-4 h-4" />
            {t('settings.ttsPreview')}
          </button>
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
