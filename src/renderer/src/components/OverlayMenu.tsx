import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, type MenuEntry } from 'glisse';
import { MoreHorizontal } from 'lucide-react';
import { Tooltip } from './common/Tooltip';
import { usePopover } from '../lib/usePopover';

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

/**
 * 与 glisse `Menu` 外观一致的弹出菜单，但通过 Portal 渲染到 `document.body`，
 * 并用 fixed 定位跟随触发钮。
 *
 * glisse 自带的 Menu 是触发钮旁的绝对定位卡片，会被祖先的 overflow 裁剪、
 * 或被后绘制的兄弟节点盖住（日志列表就是这种结构）。挂到 body 后菜单不再
 * 受页面布局影响，永远绘制在内容之上。定位与关闭行为由 `usePopover` 统一。
 *
 * ⚠️ glisse 内部类耦合清单（P1-3，升级 glisse 时逐项核对，见 docs/CONTROL-AUDIT.md §7.4）
 * 以下类名均未在 `glisse/dist/index.d.ts` 导出，属私有 DOM/样式，改版可能改名或删除：
 *   - `lg-menu`            外层容器（:110，data-trigger 形态标记的挂载点）
 *   - `lg-menu-card`       菜单卡片（:118，20px 圆角与阴影的来源）
 *   - `lg-glass` / `lg-menu-surface` 玻璃底层（:129，毛玻璃高光面）
 *   - `lg-menu-content`    内容行容器（:130）
 *   - `lg-menu-item`       选项行（:139；同时是键盘导航与 focusFirst 的选择器依赖 :51/:58）
 *   - `lg-menu-icon`       选项图标槽（:148）
 *   - `lg-menu-separator`  分隔线（:133）
 *   - `lg-menu-trigger`    触发钮形态（data-trigger="label" 时的胶囊内边距来自该类的样式约定）
 * 核对方式：升级后在 `node_modules/glisse/dist/styles.css` 与 `index.d.ts` 中 grep 上述类名，
 * 任一缺失即需在本组件内补本地样式或改用上游导出的 API。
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
  const [open, setOpen] = useState(false);
  const { triggerRef, panelRef, placement, close } = usePopover({
    open,
    onClose: () => setOpen(false),
    align,
    gap: GAP,
    margin: MARGIN,
    onScroll: 'dismiss',
    focusFirst: '.lg-menu-item:not(:disabled)',
  });

  // 键盘操作：方向键 / Home / End 在选项间移动，Tab 交出焦点时收起
  useEffect(() => {
    if (!open) return;
    const rows = () => [
      ...(panelRef.current?.querySelectorAll<HTMLButtonElement>('.lg-menu-item:not(:disabled)') ??
        []),
    ];
    const onKeyDown = (event: KeyboardEvent): void => {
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
  }, [open, close, panelRef]);

  const hasIcons = items.some(
    (item) => item !== 'separator' && item.icon !== null && item.icon !== undefined,
  );
  // 带文字时按文字按钮渲染：glisse Button 在 icon 非空时按 icon-only 布局，
  // 再给 children 会让文字溢出圆形按钮外（日程页「新增」就踩了这个坑）。
  const hasText = text !== undefined && text !== null && text !== false;

  const trigger = (
    <Button
      ref={triggerRef}
      // 带文字时：显式给了图标就渲染「图标 + 文字」，没给就保持纯文字胶囊；
      // 不能补默认省略号，否则文字按钮会多出一个无关图标。
      icon={hasText ? icon : (icon ?? <MoreHorizontal />)}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={() => (open ? close(false) : setOpen(true))}
    >
      {text}
    </Button>
  );

  return (
    <div className={`lg-menu ${className ?? ''}`.trim()} data-trigger={hasText ? 'label' : 'icon'}>
      {/* 纯图标触发钮需要一条可见提示；带文字时再提示就是重复 */}
      {hasText ? trigger : <Tooltip label={label}>{trigger}</Tooltip>}
      {open &&
        createPortal(
          <div
            ref={panelRef}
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
