// src/renderer/src/components/CursorRing.tsx
import { useEffect, useRef, useCallback } from 'react';

interface CursorRingProps {
  size?: number;
  borderWidth?: number;
  className?: string;
}

/**
 * 跟随鼠标、带平滑缓动的自定义光标环。
 * 使用 mix-blend-mode: difference 实现自适应对比度。
 * 仅在细指针设备（非触摸）上渲染。
 * 所有 DOM 更新均直接通过 ref 完成 —— 零 React 重渲染。
 */
export default function CursorRing({ size = 32, borderWidth = 1.5, className }: CursorRingProps) {
  const ringRef = useRef<HTMLDivElement>(null);

  // ─── 可变状态 —— 全部存于 ref，绝不触发 React 重渲染 ──
  const pos = useRef({ x: 0, y: 0 });
  const target = useRef({ x: 0, y: 0 });
  const currentScale = useRef(1);
  const targetScale = useRef(1);
  const currentOpacity = useRef(0);
  const rafId = useRef(0);

  // ─── 指针位置跟踪 ───────────────────────────────────────────
  const handleMouseMove = useCallback((e: MouseEvent) => {
    target.current.x = e.clientX;
    target.current.y = e.clientY;

    // 首次移动立即吸附，避免光标环从 (0,0) 漂移过来
    if (currentOpacity.current === 0) {
      pos.current.x = e.clientX;
      pos.current.y = e.clientY;
    }
  }, []);

  // ─── 可交互元素检测 ─────────────────────────────────────────
  const INTERACTIVE_SEL =
    'a, button, [role="button"], input, select, textarea, label, [data-cursor-hover]';

  const handleMouseOver = useCallback((e: MouseEvent) => {
    if ((e.target as HTMLElement)?.closest?.(INTERACTIVE_SEL)) {
      targetScale.current = 1.5;
    }
  }, []);

  const handleMouseOut = useCallback((e: MouseEvent) => {
    if ((e.target as HTMLElement)?.closest?.(INTERACTIVE_SEL)) {
      targetScale.current = 1;
    }
  }, []);

  // ─── 动画循环 —— 指数缓动 ───────────────────────────────────
  const EASE_POS = 0.12; // 位置滞后（越小拖尾越长）
  const EASE_SCALE = 0.18; // 缩放滞后（比位置略灵敏）
  const EASE_FADE = 0.08; // 不透明度淡入速度

  // 命名函数表达式：避免回调在初始化时自捕获 `tick`
  const tick = useCallback(
    function tickFrame() {
      const ring = ringRef.current;
      if (!ring) {
        rafId.current = requestAnimationFrame(tickFrame);
        return;
      }

      // ── 位置插值 ──
      pos.current.x += (target.current.x - pos.current.x) * EASE_POS;
      pos.current.y += (target.current.y - pos.current.y) * EASE_POS;

      // ── 缩放插值 ──
      currentScale.current += (targetScale.current - currentScale.current) * EASE_SCALE;
      // 吸附避免亚像素漂移
      if (Math.abs(currentScale.current - targetScale.current) < 0.005) {
        currentScale.current = targetScale.current;
      }

      // ── 不透明度淡入 ──
      if (currentOpacity.current < 1) {
        currentOpacity.current = Math.min(1, currentOpacity.current + EASE_FADE);
        ring.style.opacity = String(currentOpacity.current);
      }

      // ── 组合 transform ──
      const tx = pos.current.x - size / 2;
      const ty = pos.current.y - size / 2;
      ring.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${currentScale.current.toFixed(3)})`;

      rafId.current = requestAnimationFrame(tickFrame);
    },
    [size],
  );

  // ─── 挂载 / 卸载 ────────────────────────────────────────────
  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseover', handleMouseOver, { passive: true });
    window.addEventListener('mouseout', handleMouseOut, { passive: true });
    rafId.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseover', handleMouseOver);
      window.removeEventListener('mouseout', handleMouseOut);
      cancelAnimationFrame(rafId.current);
    };
  }, [handleMouseMove, handleMouseOver, handleMouseOut, tick]);

  // ─── 渲染 ───────────────────────────────────────────────────
  // 必须用内联 <style> 才能写 @media 查询（无法通过 style 属性设置）。
  // 其余部分使用内联样式，避免 class 增删的开销。
  return (
    <>
      <style>{`
        /* 触摸 / 手写笔设备上隐藏 */
        @media (hover: none) {
          .cursor-ring-global { display: none !important; }
        }
      `}</style>

      <div
        ref={ringRef}
        className={`cursor-ring-global${className ? ` ${className}` : ''}`}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: size,
          height: size,
          borderRadius: '50%',
          border: `${borderWidth}px solid white`,
          pointerEvents: 'none',
          zIndex: 9999,
          mixBlendMode: 'difference',
          willChange: 'transform',
          transform: 'translate3d(0,0,0) scale(1)',
          opacity: 0,
          boxSizing: 'border-box',
        }}
        aria-hidden="true"
      />
    </>
  );
}
