import type { ReactNode } from 'react';
import { AnimatedNumber } from '../../components/AnimatedNumber';

export interface StatTileProps {
  label: string;
  /** 数值：传入数字时自动使用动态数字滚动，传入节点时原样渲染 */
  value: number | ReactNode;
  /** value 为数字时保留的小数位数，默认 0 */
  decimals?: number;
  /** value 为数字时是否显示千分位分隔，默认开启 */
  grouping?: boolean;
  /** 数字滚动时长（毫秒） */
  duration?: number;
  /** 首次挂载是否从 0 滚动到目标值，默认开启 */
  animateOnMount?: boolean;
  /** 数值后的单位或补充说明 */
  suffix?: string;
  hint?: ReactNode;
  className?: string;
}

/** 打字模块通用统计小卡片：内容居中，数值完整显示并支持动态数字 */
export function StatTile({
  label,
  value,
  decimals,
  grouping,
  duration,
  animateOnMount,
  suffix,
  hint,
  className,
}: StatTileProps) {
  return (
    <div
      className={`typing-stat-tile flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-inset)] px-2 py-2.5 text-center ${
        className ?? ''
      }`}
    >
      <div className="w-full truncate text-caption text-text-tertiary">{label}</div>
      <div className="flex max-w-full items-baseline justify-center gap-0.5 whitespace-nowrap leading-none">
        <span className="typing-stat-value font-semibold text-text tabular-nums">
          {typeof value === 'number' ? (
            <AnimatedNumber
              value={value}
              decimals={decimals}
              grouping={grouping}
              duration={duration}
              animateOnMount={animateOnMount}
            />
          ) : (
            value
          )}
        </span>
        {suffix ? <span className="shrink-0 text-caption text-text-tertiary">{suffix}</span> : null}
      </div>
      {hint ? <div className="w-full truncate text-caption text-text-tertiary">{hint}</div> : null}
    </div>
  );
}
