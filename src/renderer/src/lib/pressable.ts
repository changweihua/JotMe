import type { KeyboardEvent } from 'react';

/**
 * 给非 <button> 元素补键盘可达性：Enter / Space 触发同一次点击。
 * 用途：卡片式选择、缩略图、上传区等「整块可点」的容器。
 * 同时附带 data-pressable，供全局按压反馈样式匹配（含 reduced-motion 守卫）。
 * 用法：<div {...pressable(() => doSomething(), { pressed: active })} />
 */
export function pressable<T extends HTMLElement = HTMLDivElement>(
  onActivate: () => void,
  options: { pressed?: boolean; label?: string } = {},
): {
  role: 'button';
  tabIndex: number;
  'data-pressable': '';
  'aria-pressed'?: boolean;
  'aria-label'?: string;
  onClick: () => void;
  onKeyDown: (event: KeyboardEvent<T>) => void;
} {
  return {
    role: 'button',
    tabIndex: 0,
    'data-pressable': '',
    'aria-pressed': options.pressed,
    'aria-label': options.label,
    onClick: onActivate,
    onKeyDown: (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onActivate();
      }
    },
  };
}
