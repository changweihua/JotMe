import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** 浮层相对视口的坐标（fixed 定位） */
export interface PopoverPlacement {
  top: number;
  left: number;
}

export interface UsePopoverOptions {
  /** 是否展开 */
  open: boolean;
  /** 请求关闭；焦点回还由本 hook 负责，这里只负责改 open 状态 */
  onClose: () => void;
  /** 面板宽度（px）；缺省读面板实际宽度 */
  width?: number;
  /** 面板高度（px）；缺省读面板实际高度，用于判断是否需要向上翻转 */
  height?: number;
  /** 水平对齐：start 左缘、end 右缘、center 居中于触发钮 */
  align?: 'start' | 'end' | 'center';
  /** 与触发钮的间距 */
  gap?: number;
  /** 与视口边缘的最小距离 */
  margin?: number;
  /** 页面滚动时关掉（菜单）还是跟随重定位（浮层） */
  onScroll?: 'dismiss' | 'reposition';
  /** Esc 是否阻止冒泡，避免连带关闭嵌套的外层弹窗 */
  stopEscape?: boolean;
  /** 打开后把焦点交给面板内第一个匹配项（CSS 选择器） */
  focusFirst?: string;
}

export interface PopoverHandle {
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  panelRef: React.RefObject<HTMLDivElement | null>;
  /** 计算完成前为 null，消费方据此隐藏面板避免闪到左上角 */
  placement: PopoverPlacement | null;
  /** restoreFocus 为 true 时把焦点还给触发钮 */
  close: (restoreFocus?: boolean) => void;
}

/**
 * 锚定浮层的公共行为：定位（下方空间不足时向上翻转、水平夹在视口内）、
 * 点击外部关闭、滚动/尺寸变化时关闭或重定位、Esc 关闭并回焦、
 * 打开后把焦点交给第一项。
 *
 * 只管行为不管外观，面板仍由调用方用 Portal 渲染，保持各自的玻璃质感与
 * 内容结构（菜单项、表情网格、命令面板各不相同）。
 */
export function usePopover(options: UsePopoverOptions): PopoverHandle {
  const {
    open,
    onClose,
    width,
    height,
    align = 'end',
    gap = 6,
    margin = 8,
    onScroll = 'dismiss',
    stopEscape = false,
    focusFirst,
  } = options;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);

  // 回调存进 ref，避免每次渲染都重新订阅全局事件
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const close = useCallback((restoreFocus = false) => {
    setPlacement(null);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
    onCloseRef.current();
  }, []);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const panelWidth = width ?? panelRef.current?.offsetWidth ?? 0;
    const panelHeight = height ?? panelRef.current?.offsetHeight ?? 0;
    const rawLeft =
      align === 'end'
        ? rect.right - panelWidth
        : align === 'center'
          ? rect.left + rect.width / 2 - panelWidth / 2
          : rect.left;
    const below = rect.bottom + gap;
    const above = rect.top - gap - panelHeight;
    const flip =
      panelHeight > 0 && below + panelHeight > window.innerHeight - margin && above > margin;
    const maxLeft = Math.max(margin, window.innerWidth - panelWidth - margin);
    setPlacement({
      top: Math.max(margin, flip ? above : below),
      left: Math.min(Math.max(rawLeft, margin), maxLeft),
    });
  }, [align, gap, margin, width, height]);

  // 打开后定位，并跟随窗口尺寸变化；滚动行为由 onScroll 决定
  useLayoutEffect(() => {
    if (!open) return;
    place();
    const handleResize = (): void => place();
    const handleScroll = (event: Event): void => {
      // 面板内部的滚动（长菜单、表情网格）不应触发关闭或重定位
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      if (onScroll === 'reposition') place();
      else close(false);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, place, onScroll, close]);

  // 点击面板与触发钮之外关闭
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [open, close]);

  // Esc 关闭并把焦点还给触发钮
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (stopEscape) {
        event.stopPropagation();
        event.preventDefault();
      }
      close(true);
    };
    document.addEventListener('keydown', handleKeyDown, stopEscape);
    return () => document.removeEventListener('keydown', handleKeyDown, stopEscape);
  }, [open, stopEscape, close]);

  // 定位完成后把焦点交给面板内第一项
  useEffect(() => {
    if (!open || !focusFirst || !placement) return;
    panelRef.current?.querySelector<HTMLElement>(focusFirst)?.focus({ preventScroll: true });
  }, [open, focusFirst, placement]);

  return { triggerRef, panelRef, placement, close };
}
