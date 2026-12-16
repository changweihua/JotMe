import type { ReactNode } from 'react';

/**
 * 提示气泡（Tooltip 原语）
 *
 * 用途：只有图标的控件在鼠标悬停或键盘聚焦时，把它的可访问名称显示出来。
 * 视觉气泡由 CSS 伪元素绘制（见 index.css 的 `.tooltip-host`），
 * 用 span 包裹而不是给按钮本身加伪元素，避免覆盖 glisse 的 `lg-glass::after` 高光层。
 * 气泡本身 aria-hidden：控件的名称仍由 aria-label 提供，避免读屏重复播报。
 */
export function Tooltip({
  label,
  side = 'top',
  className,
  children,
}: {
  label: string;
  side?: 'top' | 'bottom';
  /** 外层 span 的类名：按钮本身是 absolute 定位时，把定位类挪到这里 */
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`tooltip-host inline-flex${className ? ` ${className}` : ''}`}
      data-tooltip={label}
      data-tooltip-side={side}
    >
      {children}
    </span>
  );
}
