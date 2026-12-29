import type { ReactNode } from 'react';

export interface StatTileProps {
  label: string;
  value: ReactNode;
  /** 数值后的单位或补充说明 */
  suffix?: string;
  hint?: ReactNode;
  className?: string;
}

/** 打字模块通用统计小卡片 */
export function StatTile({ label, value, suffix, hint, className }: StatTileProps) {
  return (
    <div
      className={`rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-inset)] px-3 py-2.5 min-w-0 ${
        className ?? ''
      }`}
    >
      <div className="text-caption text-text-tertiary truncate">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1 min-w-0">
        <span className="text-xl font-semibold leading-tight text-text tabular-nums truncate">
          {value}
        </span>
        {suffix ? <span className="text-caption text-text-tertiary shrink-0">{suffix}</span> : null}
      </div>
      {hint ? <div className="mt-0.5 text-caption text-text-tertiary truncate">{hint}</div> : null}
    </div>
  );
}
