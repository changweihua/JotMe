import { useMemo } from 'react';
import { Flame, Leaf, Snowflake } from 'lucide-react';
import { getSeasonalInfo } from '../lib/solarTerm';

interface SolarTermPanelProps {
  /** 选中日期：用于计算当前节气、三候与数九/三伏进度 */
  date: Date;
}

/**
 * 节气物候卡：当前节气与三候解释、距下一节气天数，以及数九/三伏进度。
 * 七十二候解释放在数据层，这里只负责选中日期的展示。
 */
export function SolarTermPanel({ date }: SolarTermPanelProps) {
  const info = useMemo(() => getSeasonalInfo(date), [date]);

  return (
    <div className="mt-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-inset)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
          <Leaf size={12} />
          节气物候
        </span>
        <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
          距{info.nextTerm} · {info.nextTermDate} · 还有 {info.daysToNext} 天
        </span>
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-[15px] font-semibold text-zinc-800 dark:text-zinc-100">
          {info.term}
        </span>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          第 {info.termDay} 天 · {info.currentHou.order}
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
                className={`text-[10px] font-medium ${
                  hou.current
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                {hou.order}
              </span>
              <span
                className={`text-[11px] font-medium ${
                  hou.current
                    ? 'text-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {hou.name}
              </span>
              {hou.current && (
                <span className="ml-auto text-[9px] font-medium text-amber-600 dark:text-amber-400">
                  当令
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {hou.desc}
            </p>
          </div>
        ))}
      </div>

      {(info.shuJiu || info.fu) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--color-border)] pt-2 text-[11px]">
          {info.shuJiu && (
            <span className="inline-flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400">
              <Snowflake size={11} />
              {info.shuJiu.name}第 {info.shuJiu.day} 天
            </span>
          )}
          {info.fu && (
            <span className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">
              <Flame size={11} />
              {info.fu.name}第 {info.fu.day} 天
            </span>
          )}
        </div>
      )}

      {info.shuJiu?.song && (
        <p className="mt-1 text-[10px] leading-relaxed text-zinc-400 dark:text-zinc-500">
          {info.shuJiu.song}
        </p>
      )}
    </div>
  );
}
