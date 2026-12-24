import { describe, expect, it, vi } from 'vitest';
import { canUseViewTransition } from '../../src/renderer/src/lib/viewTransition';

function setStartViewTransition(value: unknown): void {
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value,
  });
}

describe('View Transition 可用性判定', () => {
  it('不支持 API 时返回 false', () => {
    setStartViewTransition(undefined);
    expect(canUseViewTransition()).toBe(false);
  });

  it('支持 API 且未开启减少动态时返回 true', () => {
    setStartViewTransition(vi.fn());
    expect(canUseViewTransition()).toBe(true);
  });

  it('用户偏好减少动态时返回 false', () => {
    setStartViewTransition(vi.fn());
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);
    expect(canUseViewTransition()).toBe(false);
  });

  it('页面隐藏时返回 false', () => {
    setStartViewTransition(vi.fn());
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    try {
      expect(canUseViewTransition()).toBe(false);
    } finally {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      });
    }
  });
});
