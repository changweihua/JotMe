import type { CSSProperties } from 'react';
import { SegmentedControl, type SegmentedControlProps } from 'glisse';

/**
 * 占满容器宽度的 SegmentedControl。
 *
 * glisse 无原生撑满支持：标签宽度与选中块位移都由 `--lg-tab-width`（长度值）决定，
 * 百分比会让 thumb 的 translateX 相对自身宽度错位。这里用容器查询单位 `cqw`
 * 把「容器宽 ÷ 项数」直接写进该变量，首帧即正确，无需 ResizeObserver。
 *
 * 外层 div 负责 w-full 与 container-type（`--lg-tab-width` 是自定义属性，
 * CSSProperties 未声明，需 cast）。className 作用于外层容器（布局类名），
 * 其余属性透传给 glisse SegmentedControl。
 */
export function SegmentedControlFill({ items, className, style, ...rest }: SegmentedControlProps) {
  const tabWidth = `calc(100cqw / ${Math.max(items.length, 1)})`;
  return (
    <div
      className={`flg-seg-fill w-full min-w-0 flex ${className ?? ''}`}
      style={{ containerType: 'inline-size' }}
    >
      <SegmentedControl
        items={items}
        style={{ ...style, '--lg-tab-width': tabWidth } as CSSProperties}
        {...rest}
      />
    </div>
  );
}
