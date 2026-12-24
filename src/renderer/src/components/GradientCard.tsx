import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';

export type GradientCardCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type GradientCardTone = 'brand' | 'sky' | 'mint' | 'warm';

interface GradientCardProps extends HTMLAttributes<HTMLDivElement> {
  /** 渐变 L 形描边与柔光所在的角落 */
  corner?: GradientCardCorner;
  /** 配色 */
  tone?: GradientCardTone;
  /** 卡片圆角，默认读取 --radius-lg */
  radius?: string;
  /** 描边沿边淡出的长度，默认 110px */
  reach?: string;
  children?: ReactNode;
}

/**
 * 渐变边角卡片：在液态玻璃表面上叠加 1px 等长 L 形渐变描边与角落柔光。
 * 描边由遮罩裁出，不改变内容盒尺寸；柔光位于内容层之下，避免遮挡文字。
 */
export function GradientCard({
  corner = 'top-right',
  tone = 'brand',
  radius,
  reach,
  className = '',
  style,
  children,
  ...rest
}: GradientCardProps) {
  const vars: Record<string, string> = {};
  if (radius) vars['--gc-radius'] = radius;
  if (reach) vars['--gc-reach'] = reach;

  return (
    <div
      className={`gradient-card gradient-card--${corner} gradient-card--${tone} ${className}`}
      style={{ ...vars, ...style } as CSSProperties}
      {...rest}
    >
      {children}
    </div>
  );
}
