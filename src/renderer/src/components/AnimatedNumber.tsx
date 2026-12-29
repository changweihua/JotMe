import type { ReactNode } from 'react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

/** 数字格式化：固定小数位、可选的千分位分组，异常值按 0 处理 */
export function formatAnimatedNumber(value: number, decimals = 0, grouping = false): string {
  const precision = Math.min(Math.max(Math.trunc(decimals) || 0, 0), 6);
  const finite = Number.isFinite(value) ? value : 0;
  let fixed = finite.toFixed(precision);
  // 避免极小负数四舍五入后出现「-0.0」
  if (Number(fixed) === 0) fixed = (0).toFixed(precision);
  if (!grouping) return fixed;

  const [integer, fraction] = fixed.split('.');
  const negative = integer.startsWith('-');
  const digits = negative ? integer.slice(1) : integer;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${grouped}${fraction !== undefined ? `.${fraction}` : ''}`;
}

export interface AnimatedNumberProps {
  /** 目标数值 */
  value: number;
  /** 保留的小数位数，默认 0 */
  decimals?: number;
  /** 是否使用千分位分隔，默认开启 */
  grouping?: boolean;
  /** 数值变化时的滚动时长（毫秒），默认 520 */
  duration?: number;
  /** 首次挂载是否从 0 滚动到目标值，默认开启 */
  animateOnMount?: boolean;
  className?: string;
}

/**
 * 动态数字组件：基于 useAnimatedNumber 平滑过渡，读屏器始终读取最终值。
 * 适用于统计卡片、结果面板等需要实时刷新数值的场景。
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  grouping = true,
  duration = 520,
  animateOnMount = true,
  className,
}: AnimatedNumberProps): ReactNode {
  const display = useAnimatedNumber(value, duration, 0, decimals, animateOnMount);
  const targetText = formatAnimatedNumber(value, decimals, grouping);

  return (
    <span
      className={`inline-flex items-baseline justify-center tabular-nums ${className ?? ''}`}
      data-animated-number={targetText}
    >
      <span aria-hidden="true">{formatAnimatedNumber(display, decimals, grouping)}</span>
      <span className="sr-only">{targetText}</span>
    </span>
  );
}
