import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

/**
 * 模态焦点契约（批次 A / H1·H2·H4）：把 Tab 循环限制在容器内（Apple HIG / WCAG 2.4.3）。
 *
 * - 焦点在容器内：Tab 到末个可聚焦元素 → 回到首个（Shift+Tab 反向）；
 * - 焦点在 portal 子浮层（表情选择器等 createPortal 弹层）：React 事件仍会冒泡到
 *   本处理器，但 DOM 上不属于容器 —— 此时不干预，交给该浮层自行处理；
 * - 焦点完全在容器外：不干预（容器级 onKeyDown 收不到事件，背景逃逸由遮罩点击/关闭兜底）。
 *
 * 用法：给 `role="dialog"` 的容器加 onKeyDown={(e) => trapFocusKeyDown(e, panelRef.current)}。
 */
export function trapFocusKeyDown(e: ReactKeyboardEvent, container: HTMLElement | null): void {
  if (e.key !== 'Tab' || !container) return;

  const active = document.activeElement as HTMLElement | null;
  // 焦点不在容器 DOM 内（portal 子浮层或已逃逸）：不抢焦点
  if (!active || !container.contains(active)) return;

  const nodes = Array.from(
    container.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null || el === active);
  if (nodes.length === 0) return;

  const first = nodes[0];
  const last = nodes[nodes.length - 1];

  if (e.shiftKey) {
    if (active === first) {
      e.preventDefault();
      last.focus();
    }
  } else if (active === last) {
    e.preventDefault();
    first.focus();
  }
}
