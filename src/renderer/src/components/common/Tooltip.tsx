import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * 提示气泡（Tooltip 原语）
 *
 * 用途：只有图标的控件在鼠标悬停或键盘聚焦时，把它的可访问名称显示出来。
 * 气泡渲染到 portal（position: fixed），避免被日志卡片等带 overflow-hidden /
 * 玻璃裁剪的祖先容器遮挡：默认挂 body；若宿主在 glisse Modal（原生 <dialog>，
 * 浏览器顶层 top layer）内则挂进该 dialog，否则气泡会被整个弹窗压在下面。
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
  const hostRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    side: 'top' | 'bottom';
  } | null>(null);
  // 挂载点：显示时（事件/定时器回调内）判定宿主是否在 glisse Modal 的 <dialog>
  // （浏览器顶层 top layer）里，是则挂进 dialog，否则挂 body
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  const show = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const rect = hostRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPortalRoot(hostRef.current?.closest('dialog') ?? document.body);
      setPosition({
        left: rect.left + rect.width / 2,
        top: side === 'top' ? rect.top - 6 : rect.bottom + 6,
        side,
      });
    }, 350);
  }, [side]);

  const hide = useCallback(() => {
    window.clearTimeout(timerRef.current);
    setPosition(null);
  }, []);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  useEffect(() => {
    if (!position) return;
    const dismiss = () => setPosition(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [position]);

  return (
    <span
      ref={hostRef}
      className={`tooltip-host inline-flex${className ? ` ${className}` : ''}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {position &&
        createPortal(
          <span
            className="tooltip-bubble"
            data-side={position.side}
            role="tooltip"
            aria-hidden="true"
            style={{ left: position.left, top: position.top }}
          >
            {label}
          </span>,
          // dialog 的 top layer 压过 body 上的一切 z-index，宿主在弹窗内时挂进 dialog
          portalRoot ?? document.body,
        )}
    </span>
  );
}
