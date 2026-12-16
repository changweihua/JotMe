import { useMemo } from 'react';
import { Flame, Leaf, Snowflake } from 'lucide-react';
import { getSeasonalInfo } from '../lib/solarTerm';
import { useI18n } from '../stores/languageStore';

interface SolarTermPanelProps {
  /** 选中日期：用于计算当前节气、三候与数九/三伏进度 */
  date: Date;
}

/**
 * 节气物候卡：当前节气与三候解释、距下一节气天数，以及数九/三伏进度。
 * 七十二候解释放在数据层，这里只负责选中日期的展示。
 */
export function SolarTermPanel({ date }: SolarTermPanelProps) {
  const { t } = useI18n();
  const info = useMemo(() => getSeasonalInfo(date), [date]);

  return (
    <div className="mt-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-inset)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-caption font-semibold text-amber-600 dark:text-amber-400">
          <Leaf size={12} />
          {t('cal.solarTermPanel')}
        </span>
        <span className="text-caption text-text-tertiary">
          {t('cal.solarTermNext', {
            term: info.nextTerm,
            date: info.nextTermDate,
            n: info.daysToNext,
          })}
        </span>
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-lead font-semibold text-zinc-800 dark:text-zinc-100">
          {info.term}
        </span>
        <span className="text-caption text-zinc-500 dark:text-text-tertiary">
          {t('cal.solarTermDay', { n: info.termDay, hou: info.currentHou.order })}
        </span>
      </div>

      <div className="mt-2 space-y-1">
        {info.hours.map((hou) => (
          <div
            key={hou.order}
            className={`rounded-lg px-2 py-1.5 ${
              hou.current ? 'bg-amber-500/10' : 'bg-transparent'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span
                className={`text-caption font-medium ${
                  hou.current
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-text-tertiary'
                }`}
              >
                {hou.order}
              </span>
              <span
                className={`text-caption font-medium ${
                  hou.current
                    ? 'text-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 dark:text-text-tertiary'
                }`}
              >
                {hou.name}
              </span>
              {hou.current && (
                <span className="ml-auto text-micro font-medium text-amber-600 dark:text-amber-400">
                  {t('cal.solarTermNow')}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-caption leading-relaxed text-zinc-500 dark:text-text-tertiary">
              {hou.desc}
            </p>
          </div>
        ))}
      </div>

      {(info.shuJiu || info.fu) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--color-border)] pt-2 text-caption">
          {info.shuJiu && (
            <span className="inline-flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400">
              <Snowflake size={11} />
              {t('cal.seasonDay', { name: info.shuJiu.name, n: info.shuJiu.day })}
            </span>
          )}
          {info.fu && (
            <span className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">
              <Flame size={11} />
              {t('cal.seasonDay', { name: info.fu.name, n: info.fu.day })}
            </span>
          )}
        </div>
      )}

      {info.shuJiu?.song && (
        <p className="mt-1 text-caption leading-relaxed text-text-tertiary">
          {info.shuJiu.song}
        </p>
      )}
    </div>
  );
}
