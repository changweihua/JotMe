/**
 * MouseReactiveTitle —— 聚光灯效果的标题组件：流动的彩虹渐变跟随光标。
 * 使用 CSS mask-image 做柔边聚光灯遮罩，并用 requestAnimationFrame 驱动平滑动画。
 *
 * 基于 "MouseReactiveTitle" 模式：HSL 彩虹渐变 + 由鼠标位置驱动的径向渐变遮罩
 * + 随时间旋转色相。
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/* ─── 属性 ──────────────────────────────────────────────────── */

export interface MouseReactiveTitleProps {
  /** 作为标题渲染的文本或元素 */
  children: ReactNode;
  /** 彩虹色相旋转速度倍率（默认：1） */
  timeScale?: number;
  /** 聚光灯半径，单位 px（默认：160） */
  spotlightRadius?: number;
  /** 悬停时彩虹渐变的不透明度（默认：0.88） */
  rainbowAlpha?: number;
  /** 应用到最外层容器的额外 CSS 类名 */
  className?: string;
  /** 应用到最外层容器的额外内联样式 */
  style?: CSSProperties;
}

/* ─── 辅助函数 ─────────────────────────────────────────────────── */

/** 生成绕 HSL 色相环旋转的六段式 linear-gradient。 */
function buildRainbowGradient(hueOffset: number, alpha: number): string {
  const stops = [0, 72, 144, 216, 288, 360]
    .map((offset) => {
      const hue = (hueOffset + offset) % 360;
      return `hsla(${hue}, 88%, 62%, ${alpha})`;
    })
    .join(', ');
  return `linear-gradient(105deg, ${stops})`;
}

/** 生成以 (x, y) 为中心、带柔和衰减的 radial-gradient 遮罩。 */
function buildSpotlightMask(x: number, y: number, radius: number): string {
  return (
    `radial-gradient(circle ${radius}px at ${x}px ${y}px, ` +
    `rgba(0,0,0,1) 0%, ` +
    `rgba(0,0,0,0.78) 32%, ` +
    `rgba(0,0,0,0.45) 58%, ` +
    `rgba(0,0,0,0.15) 78%, ` +
    `transparent 100%)`
  );
}

/* ─── 组件 ───────────────────────────────────────────────────────── */

export function MouseReactiveTitle({
  children,
  timeScale = 1,
  spotlightRadius = 160,
  rainbowAlpha = 0.88,
  className = '',
  style,
}: MouseReactiveTitleProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovering, setIsHovering] = useState(false);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [hueOffset, setHueOffset] = useState(0);

  /* ── 鼠标位置（相对容器）── */
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMouse({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, []);

  /* ── 动画循环：经 rAF 随时间旋转色相 ── */
  useEffect(() => {
    if (!isHovering) return;
    let frameId = 0;
    const tick = (time: number) => {
      setHueOffset((time / 1000) * timeScale * 120);
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [isHovering, timeScale]);

  /* ── 派生的 CSS 字符串（依赖不变则渲染间保持稳定）── */
  const rainbow = useMemo(
    () => buildRainbowGradient(hueOffset, rainbowAlpha),
    [hueOffset, rainbowAlpha],
  );
  const mask = useMemo(
    () => buildSpotlightMask(mouse.x, mouse.y, spotlightRadius),
    [mouse.x, mouse.y, spotlightRadius],
  );

  /* ── 共享的文字层样式 ── */
  const baseTextStyle: CSSProperties = useMemo(
    () => ({
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      color: 'transparent',
    }),
    [],
  );

  return (
    <div
      ref={containerRef}
      className={`relative select-none ${className}`}
      style={style}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onMouseMove={handleMouseMove}
    >
      {/* 第 0 层：基线文字（始终可见，保证布局）*/}
      <div className="relative z-0">{children}</div>

      {/* 第 1 层：文字背后的柔和环境光晕（仅悬停时显示）*/}
      {isHovering && (
        <div
          className="absolute inset-0 z-[1] pointer-events-none"
          aria-hidden
          style={{
            background: `radial-gradient(circle ${spotlightRadius * 1.5}px at ${mouse.x}px ${mouse.y}px, rgba(120,160,255,0.08) 0%, transparent 70%)`,
          }}
        />
      )}

      {/* 第 2 层：被聚光灯遮罩的彩虹文字覆盖层 */}
      {isHovering && (
        <div
          className="absolute inset-0 z-[2] pointer-events-none"
          aria-hidden
          style={{ transform: 'scale(1.008)' }}
        >
          {/* 彩虹文字 */}
          <div
            style={{
              ...baseTextStyle,
              backgroundImage: rainbow,
              maskImage: mask,
              WebkitMaskImage: mask,
            }}
          >
            {children}
          </div>

          {/* 外发光 / 阴影层 */}
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: rainbow,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              color: 'transparent',
              filter: 'blur(6px)',
              opacity: 0.5,
              maskImage: mask,
              WebkitMaskImage: mask,
              transform: 'scale(1.02)',
            }}
          >
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

export default MouseReactiveTitle;
