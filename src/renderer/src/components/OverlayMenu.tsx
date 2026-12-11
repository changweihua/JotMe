import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, type MenuEntry } from 'glisse';
import { MoreHorizontal } from 'lucide-react';

/** 菜单卡片宽度，与 glisse `.lg-menu-card` 的 200px 保持一致 */
const CARD_WIDTH = 200;
/** 卡片与触发钮之间的间距 */
const GAP = 6;
/** 卡片与视口边缘的最小距离 */
const MARGIN = 8;

interface OverlayMenuProps {
  /** 为触发钮与菜单提供无障碍名称 */
  'aria-label': string;
  items: MenuEntry[];
  /** 触发钮图标，缺省为省略号 */
  icon?: ReactNode;
  /** 触发钮文字；仅给图标按钮留空（纯图标形态） */
  label?: ReactNode;
  /** 菜单与触发钮哪条边对齐：end 为右缘，start 为左缘 */
  align?: 'start' | 'end';
  className?: string;
}

interface Placement {
  top: number;
  left: number;
}

/**
 * 与 glisse `Menu` 外观一致的弹出菜单，但通过 Portal 渲染到 `document.body`，
 * 并用 fixed 定位跟随触发钮。
 *
 * glisse 自带的 Menu 是触发钮旁的绝对定位卡片，会被祖先的 overflow 裁剪、
 * 或被后绘制的兄弟节点盖住（日志列表就是这种结构）。挂到 body 后菜单不再
 * 受页面布局影响，永远绘制在内容之上。
 */
export function OverlayMenu({
  items,
  icon,
  label: text,
  align = 'end',
  className,
  ...rest
}: OverlayMenuProps) {
  const label = rest['aria-label'];
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setPlacement(null);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  // 打开后按触发钮位置计算 fixed 坐标：下方空间不足时翻到上方，并夹在视口内
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const card = cardRef.current;
    if (!trigger || !card) return;
    const rect = trigger.getBoundingClientRect();
    const height = card.offsetHeight;
    const below = rect.bottom + GAP;
    const above = rect.top - GAP - height;
    const flip = below + height > window.innerHeight - MARGIN && above > MARGIN;
    const rawLeft = align === 'end' ? rect.right - CARD_WIDTH : rect.left;
    const left = Math.min(Math.max(rawLeft, MARGIN), window.innerWidth - CARD_WIDTH - MARGIN);
    setPlacement({ top: flip ? above : below, left });
  }, [open, align]);

  // 菜单打开时：点击外部、滚动、窗口尺寸变化都关闭菜单
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (cardRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onDismiss = () => close(false);
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onDismiss, true);
    window.addEventListener('resize', onDismiss);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onDismiss, true);
      window.removeEventListener('resize', onDismiss);
    };
  }, [open, close]);

  // 键盘操作：Esc 关闭并回到触发钮，方向键 / Home / End 在选项间移动
  useEffect(() => {
    if (!open) return;
    const rows = () => [
      ...(cardRef.current?.querySelectorAll<HTMLButtonElement>('.lg-menu-item:not(:disabled)') ??
        []),
    ];
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
        return;
      }
      if (event.key === 'Tab') {
        close(false);
        return;
      }
      const movable = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
      if (!movable.includes(event.key)) return;
      const list = rows();
      if (list.length === 0) return;
      event.preventDefault();
      const current = list.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? list.length - 1
            : event.key === 'ArrowDown'
              ? (current + 1) % list.length
              : (current - 1 + list.length) % list.length;
      list[next].focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  // 定位完成后把焦点交给第一个选项
  useEffect(() => {
    if (!open || !placement) return;
    const first = cardRef.current?.querySelector<HTMLButtonElement>('.lg-menu-item:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, [open, placement]);

  const hasIcons = items.some(
    (item) => item !== 'separator' && item.icon !== null && item.icon !== undefined,
  );
  // 带文字时按文字按钮渲染：glisse Button 在 icon 非空时按 icon-only 布局，
  // 再给 children 会让文字溢出圆形按钮外（日程页「新增」就踩了这个坑）。
  const hasText = text !== undefined && text !== null && text !== false;

  return (
    <div className={`lg-menu ${className ?? ''}`.trim()} data-trigger={hasText ? 'label' : 'icon'}>
      <Button
        ref={triggerRef}
        icon={hasText ? undefined : (icon ?? <MoreHorizontal />)}
        aria-label={label}
        title={hasText ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close(false) : setOpen(true))}
      >
        {text}
      </Button>
      {open &&
        createPortal(
          <div
            ref={cardRef}
            role="menu"
            aria-label={label}
            className="lg-menu-card overlay-menu-card"
            data-align={align}
            style={{
              position: 'fixed',
              top: placement?.top ?? 0,
              left: placement?.left ?? 0,
              right: 'auto',
              zIndex: 90,
              visibility: placement ? 'visible' : 'hidden',
            }}
          >
            <span className="lg-glass lg-menu-surface" aria-hidden="true" />
            <div role="none" className="lg-menu-content">
              {items.map((item, index) =>
                item === 'separator' ? (
                  <div key={`sep-${index}`} role="separator" className="lg-menu-separator" />
                ) : (
                  <button
                    key={index}
                    type="button"
                    role="menuitem"
                    className="lg-menu-item"
                    data-destructive={item.destructive ? '' : undefined}
                    disabled={item.disabled}
                    onClick={() => {
                      item.onSelect?.();
                      close(true);
                    }}
                  >
                    {hasIcons && (
                      <span className="lg-menu-icon" aria-hidden="true">
                        {item.icon}
                      </span>
                    )}
                    {item.label}
                  </button>
                ),
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
