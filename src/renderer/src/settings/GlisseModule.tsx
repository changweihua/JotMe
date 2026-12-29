import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, Slider, Switch } from 'glisse';
import { SegmentedControl } from '../components/SegmentedControl';
import { useGlisseStore, type GlisseSettings } from '../stores/glisseStore';
import { SettingField, SettingsCard } from './ui';
import type { SettingsController } from './types';
import { formatDecimal } from '../lib/format';

/**
 * Glisse 外观模块：玻璃质感、形状交互与侧栏尺寸。
 * 所有配置实时写入 html（glisseStore），持久化于 ui_glisse。
 */
export function GlisseModule({ c }: { c: SettingsController }): ReactNode {
  const { t } = c;
  const settings = useGlisseStore((s) => s.settings);
  const update = useGlisseStore((s) => s.update);
  const reset = useGlisseStore((s) => s.reset);

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard title={t('settings.glisseGlass')} description={t('settings.glisseGlassHelp')}>
        <div className="flex flex-col gap-4">
          <SettingField label={`${t('settings.glisseBlur')}（${settings.blur ?? 16}px）`}>
            <Slider
              min={0}
              max={40}
              step={1}
              value={settings.blur ?? 16}
              onValueChange={(v) => void update({ blur: v })}
              aria-label={t('settings.glisseBlur')}
            />
          </SettingField>
          <SettingField
            label={`${t('settings.glisseRimShine')}（${formatDecimal(settings.rimShine ?? 0.3, 2)}）`}
          >
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={settings.rimShine ?? 0.3}
              onValueChange={(v) => void update({ rimShine: v })}
              aria-label={t('settings.glisseRimShine')}
            />
          </SettingField>
          <SettingField
            label={`${t('settings.glisseDispersion')}（${formatDecimal(settings.dispersion ?? 0.6, 2)}）`}
            help={t('settings.glisseDispersionHelp')}
          >
            <Slider
              min={0}
              max={1}
              step={0.05}
              value={settings.dispersion ?? 0.6}
              onValueChange={(v) => void update({ dispersion: v })}
              aria-label={t('settings.glisseDispersion')}
            />
          </SettingField>
          <SettingField label={`${t('settings.glisseBend')}（${settings.bend ?? 2}）`}>
            <Slider
              min={0}
              max={4}
              step={0.5}
              value={settings.bend ?? 2}
              onValueChange={(v) => void update({ bend: v })}
              aria-label={t('settings.glisseBend')}
            />
          </SettingField>
        </div>
      </SettingsCard>

      <SettingsCard title={t('settings.glisseShape')} description={t('settings.glisseShapeHelp')}>
        <div className="flex flex-col gap-4">
          <SettingField label={t('settings.glisseCornerShape')}>
            <SegmentedControl
              aria-label={t('settings.glisseCornerShape')}
              items={[
                { value: 'round', label: t('settings.glisseCornerRound') },
                { value: 'squircle', label: t('settings.glisseCornerSquircle') },
              ]}
              value={settings.cornerShape}
              onValueChange={(next) =>
                void update({ cornerShape: next as GlisseSettings['cornerShape'] })
              }
            />
          </SettingField>
          <SettingField
            label={t('settings.glisseContinuousCorners')}
            help={t('settings.glisseContinuousCornersHelp')}
          >
            <Switch
              checked={settings.continuousCorners}
              onCheckedChange={(checked) => void update({ continuousCorners: checked })}
              aria-label={t('settings.glisseContinuousCorners')}
            />
          </SettingField>
          <SettingField label={t('settings.glissePressStretch')}>
            <SegmentedControl
              aria-label={t('settings.glissePressStretch')}
              items={[
                { value: 'normal', label: t('settings.glisseStretchFollow') },
                { value: 'none', label: t('settings.glisseStretchFixed') },
              ]}
              value={settings.pressStretch}
              onValueChange={(next) =>
                void update({ pressStretch: next as GlisseSettings['pressStretch'] })
              }
            />
          </SettingField>
          <SettingField
            label={t('settings.glisseRefraction')}
            help={t('settings.glisseRefractionHelp')}
          >
            <Switch
              checked={settings.refraction}
              onCheckedChange={(checked) => void update({ refraction: checked })}
              aria-label={t('settings.glisseRefraction')}
            />
          </SettingField>
        </div>
      </SettingsCard>

      <SettingsCard
        title={t('settings.glisseSidebar')}
        description={t('settings.glisseSidebarHelp')}
      >
        <div className="flex flex-col gap-4">
          <SettingField
            label={`${t('settings.glisseSidebarWidth')}（${settings.sidebarWidth ?? 240}px）`}
          >
            <Slider
              min={200}
              max={320}
              step={4}
              value={settings.sidebarWidth ?? 240}
              onValueChange={(v) => void update({ sidebarWidth: v })}
              aria-label={t('settings.glisseSidebarWidth')}
            />
          </SettingField>
          <SettingField
            label={`${t('settings.glisseSidebarIconWidth')}（${settings.sidebarIconWidth ?? 64}px）`}
          >
            <Slider
              min={40}
              max={96}
              step={4}
              value={settings.sidebarIconWidth ?? 64}
              onValueChange={(v) => void update({ sidebarIconWidth: v })}
              aria-label={t('settings.glisseSidebarIconWidth')}
            />
          </SettingField>
          <SettingField label={t('settings.glisseReset')} help={t('settings.glisseResetHelp')}>
            <Button variant="glass" icon={<RefreshCw />} onClick={() => void reset()}>
              {t('settings.glisseReset')}
            </Button>
          </SettingField>
        </div>
      </SettingsCard>
    </div>
  );
}
