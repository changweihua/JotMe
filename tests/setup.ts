import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

/**
 * jsdom 缺少浏览器原生能力：matchMedia / WAAPI / scrollIntoView / visibilityState。
 * 这里提供可被单个测试覆盖的默认实现，避免每个用例重复造轮子。
 * node 环境（主进程纯逻辑测试）没有 window / document，需整块跳过。
 */
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });

  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: 'visible',
  });

  if (typeof Element.prototype.animate !== 'function') {
    Element.prototype.animate = vi.fn(
      () => ({ cancel: () => {}, finished: Promise.resolve() }) as unknown as Animation,
    );
  }
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = vi.fn();
  }

  // jsdom 缺少 ResizeObserver（glisse 等组件挂载时读取元素尺寸会直接抛 ReferenceError）
  if (typeof window.ResizeObserver === 'undefined') {
    class ResizeObserverStub {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    window.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  }

  // jsdom 缺少 WAAPI 构造器（motion-dom 的 createStyleAnimation 直接 new Animation(new KeyframeEffect(...))）
  if (typeof window.KeyframeEffect === 'undefined') {
    window.KeyframeEffect = class KeyframeEffectStub {
      constructor(
        readonly _target?: unknown,
        readonly _keyframes?: unknown,
        readonly _options?: unknown,
      ) {}
      getKeyframes(): unknown[] {
        return [];
      }
      getTiming(): Record<string, unknown> {
        return {};
      }
      getComputedTiming(): Record<string, unknown> {
        return { startTime: 0, endTime: 0, localTime: 0, progress: 0, currentIteration: 0 };
      }
    } as unknown as typeof KeyframeEffect;
  }
  if (typeof window.Animation === 'undefined') {
    class AnimationStub {
      effect: unknown;
      currentTime: number | null = 0;
      startTime: number | null = null;
      playbackRate = 1;
      playState = 'running';
      timeline: unknown = null;
      ready: Promise<unknown>;
      finished: Promise<unknown>;
      onfinish: unknown = null;
      oncancel: unknown = null;
      constructor(effect?: unknown) {
        this.effect = effect ?? null;
        // 永不 settle 的占位：避免测试里出现悬挂的 then 链
        this.ready = new Promise(() => {});
        this.finished = new Promise(() => {});
      }
      play(): void {}
      pause(): void {}
      finish(): void {}
      cancel(): void {
        this.playState = 'idle';
      }
      reverse(): void {}
      commitStyles(): void {}
      updatePlaybackRate(rate: number): void {
        this.playbackRate = rate;
      }
      updateTiming(): void {}
    }
    window.Animation = AnimationStub as unknown as typeof Animation;
  }

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('style');
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: undefined,
    });
    localStorage.clear();
  });
} else {
  afterEach(() => {
    vi.restoreAllMocks();
  });
}
