import { useCallback, useEffect, useState, type RefObject } from 'react';
import {
  RUBBER_BAND_CONSTANT,
  RUBBER_BAND_SPRING,
  inverseRubberBand,
  isSpringSettled,
  rubberBand,
  springStep,
} from '../lib/physics';

/** 松手判定延迟：滚轮停止约 90ms 后开始回弹 */
const RELEASE_DELAY_MS = 90;
/** 触摸抬起时，距最后一次有效移动超过该时间则不继承速度 */
const TOUCH_VELOCITY_WINDOW_MS = 120;
/** 滚轮 deltaMode=line 时每行的像素估算值 */
const WHEEL_LINE_HEIGHT = 16;
/** 回弹继承速度上限（px/s），避免单次滚轮事件产生夸张过冲 */
const MAX_RELEASE_VELOCITY = 900;
/** 边界判定容差（px） */
const BOUNDARY_TOLERANCE = 0.5;
/** 会驱动容器滚动、需要让位给原生行为的按键 */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

export interface UseRubberBandScrollOptions {
  /** 是否启用，默认 true */
  enabled?: boolean;
  /** 橡皮筋阻尼常数，默认 RUBBER_BAND_CONSTANT */
  constant?: number;
}

/**
 * 给滚动容器接入「橡皮筋阻尼 + 弹簧回弹」：
 * - 顶部继续上滑 / 底部继续下滑时，按阻尼公式直接跟手位移（无过渡）；
 * - 悬停回弹途中再次拉动时，用反函数从当前位移接续为 raw，不跳回原点；
 * - 停止滚轮或触摸抬起后，用弹簧积分把位移拉回 0，并保留松手速度；
 * - 支持滚轮、触摸（含触控笔触发的 Touch Events）与键盘/滚动条兼容：
 *   任意原生滚动或滚动按键都会立即结束越界回弹，不与内容错位叠加；
 * - 平移直接子元素（CSS `translate` 属性），不覆盖子元素原有 `transform`；
 * - 固定/绝对定位子元素、嵌套仍可滚动的子容器不参与，避免误伤悬浮按钮与内部滚动区；
 * - 越界开始与结束时重新收集直接子元素；手势期间 DOM 子节点变化时同步刷新目标；
 * - 尊重 `prefers-reduced-motion: reduce`，用户关闭动态效果时完全不介入。
 */
export function useRubberBandScroll<T extends HTMLElement>(
  ref?: RefObject<T | null>,
  options: UseRubberBandScrollOptions = {},
): (node: T | null) => void {
  const { enabled = true, constant = RUBBER_BAND_CONSTANT } = options;
  const [element, setElement] = useState<T | null>(null);

  // 用回调 ref 跟踪节点：加载态→内容态切换等场景会整体替换滚动容器，
  // 回调 ref 能及时重新绑定监听，同时继续写入外部 ref 供 ScrollToTopButton 等使用。
  const setNode = useCallback(
    (node: T | null) => {
      if (ref) ref.current = node;
      setElement(node);
    },
    [ref],
  );

  useEffect(() => {
    if (!element || !enabled || typeof window === 'undefined') return;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    /** 被平移的子元素及其原始内联 translate（null 表示原本没有） */
    const originals = new Map<HTMLElement, string | null>();
    let targets: HTMLElement[] = [];
    /** 累计越界输入（未阻尼）；顶部向上为正，底部向下为负 */
    let raw = 0;
    /** 当前实际位移（阻尼后）；正数向下、负数向上 */
    let display = 0;
    /** 上一次位移时刻与平滑后的速度 */
    let lastMoveAt = 0;
    let releaseVelocity = 0;
    let releaseTimer = 0;
    let springRaf = 0;
    let springPosition = 0;
    let springVelocity = 0;
    let lastFrameAt = 0;
    /** 当前跟踪的触摸点（同一时间只接管单指） */
    let touchId: number | null = null;
    let touchLastY = 0;
    let lastScrollTop = element.scrollTop;

    const prefersReducedMotion = (): boolean => reducedMotionQuery.matches;

    const stopReleaseTimer = (): void => {
      if (releaseTimer) {
        window.clearTimeout(releaseTimer);
        releaseTimer = 0;
      }
    };

    const stopSpring = (): void => {
      if (springRaf) {
        window.cancelAnimationFrame(springRaf);
        springRaf = 0;
      }
      springPosition = 0;
      springVelocity = 0;
    };

    const restoreNodes = (): void => {
      for (const [node, original] of originals) {
        if (original === null) node.style.removeProperty('translate');
        else node.style.setProperty('translate', original);
      }
      originals.clear();
      targets = [];
    };

    const restoreAll = (): void => {
      restoreNodes();
      display = 0;
    };

    const collectTargets = (): HTMLElement[] => {
      const list: HTMLElement[] = [];
      for (const node of Array.from(element.children)) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.dataset.rubberBand === 'ignore') continue;
        const position = window.getComputedStyle(node).position;
        // 悬浮按钮、快捷入口等脱离文档流的元素不跟随位移
        if (position === 'fixed' || position === 'absolute') continue;
        list.push(node);
      }
      return list;
    };

    const writeNodes = (offset: number): boolean => {
      if (targets.length === 0) targets = collectTargets();
      if (targets.length === 0) return false;
      for (const node of targets) {
        if (!originals.has(node)) {
          const current = node.style.getPropertyValue('translate');
          originals.set(node, current === '' ? null : current);
        }
        node.style.setProperty('translate', `0 ${offset.toFixed(2)}px`);
      }
      return true;
    };

    const applyOffset = (offset: number): void => {
      if (offset === 0) {
        restoreAll();
        return;
      }
      if (!writeNodes(offset)) {
        display = 0;
        return;
      }
      display = offset;
    };

    /** 子节点变化时重新收集目标，保持当前视觉位移连续 */
    const refreshTargets = (): void => {
      if (Math.abs(display) < 1e-6) return;
      const currentOffset = display;
      restoreNodes();
      display = 0;
      if (!writeNodes(currentOffset)) return;
      display = currentOffset;
    };

    /** 立即结束所有运动与越界位移，状态归零 */
    const resetToRest = (): void => {
      stopReleaseTimer();
      stopSpring();
      raw = 0;
      releaseVelocity = 0;
      lastMoveAt = 0;
      applyOffset(0);
    };

    const beginRelease = (initialVelocity: number): void => {
      stopReleaseTimer();
      stopSpring();
      raw = 0;
      releaseVelocity = 0;
      lastMoveAt = 0;
      if (prefersReducedMotion() || Math.abs(display) < 0.05) {
        applyOffset(0);
        return;
      }
      springPosition = display;
      springVelocity = Math.max(
        -MAX_RELEASE_VELOCITY,
        Math.min(MAX_RELEASE_VELOCITY, initialVelocity),
      );
      lastFrameAt = performance.now();

      const tick = (now: number): void => {
        const dt = (now - lastFrameAt) / 1000;
        lastFrameAt = now;
        const next = springStep(springPosition, springVelocity, 0, dt, RUBBER_BAND_SPRING);
        springPosition = next.position;
        springVelocity = next.velocity;
        if (isSpringSettled(springPosition, springVelocity, 0, 0.1, 3)) {
          springRaf = 0;
          springPosition = 0;
          springVelocity = 0;
          applyOffset(0);
          return;
        }
        applyOffset(springPosition);
        springRaf = window.requestAnimationFrame(tick);
      };
      springRaf = window.requestAnimationFrame(tick);
    };

    const scheduleRelease = (): void => {
      stopReleaseTimer();
      releaseTimer = window.setTimeout(() => {
        releaseTimer = 0;
        beginRelease(releaseVelocity);
      }, RELEASE_DELAY_MS);
    };

    const normalizeWheelDelta = (event: WheelEvent): number => {
      if (event.deltaMode === 1) return event.deltaY * WHEEL_LINE_HEIGHT;
      if (event.deltaMode === 2) return event.deltaY * Math.max(element.clientHeight, 1);
      return event.deltaY;
    };

    const isScrollableY = (node: HTMLElement): boolean => {
      const overflowY = window.getComputedStyle(node).overflowY;
      return (
        (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
        node.scrollHeight > node.clientHeight + BOUNDARY_TOLERANCE
      );
    };

    /** 指针所在的内层滚动容器若还能沿本次方向滚动，则交还给内层 */
    const nestedScrollAhead = (target: EventTarget | null, dy: number): boolean => {
      let node = target instanceof Element ? target : null;
      while (node && node !== element) {
        if (node instanceof HTMLElement && isScrollableY(node)) {
          const max = node.scrollHeight - node.clientHeight;
          const canMove =
            dy > 0
              ? node.scrollTop < max - BOUNDARY_TOLERANCE
              : node.scrollTop > BOUNDARY_TOLERANCE;
          if (canMove) return true;
        }
        node = node.parentElement;
      }
      return false;
    };

    const getBoundaries = (): { atTop: boolean; atBottom: boolean } => ({
      atTop: element.scrollTop <= BOUNDARY_TOLERANCE,
      atBottom:
        element.scrollTop + element.clientHeight >= element.scrollHeight - BOUNDARY_TOLERANCE,
    });

    const canOverscroll = (): boolean =>
      element.scrollHeight > element.clientHeight + BOUNDARY_TOLERANCE;

    const applyGestureOffset = (): void => {
      const nextDisplay = rubberBand(raw, Math.max(element.clientHeight, 1), constant);
      const now = performance.now();
      if (lastMoveAt > 0) {
        const dt = Math.max((now - lastMoveAt) / 1000, 0.001);
        const instant = (nextDisplay - display) / dt;
        // 指数平滑，避免单帧抖动放大松手速度
        releaseVelocity = releaseVelocity * 0.4 + instant * 0.6;
      }
      lastMoveAt = now;
      applyOffset(nextDisplay);
    };

    /**
     * 接管正在进行中的回弹：把当前阻尼位移反解回等效 raw，并按当前边界夹到对应侧，
     * 这样从任意回弹相位重新拉动都不会出现视觉跳变。
     */
    const seedRawFromDisplay = (atTop: boolean, atBottom: boolean): void => {
      if (raw !== 0 || !(springRaf || Math.abs(display) > 0.01)) return;
      stopSpring();
      const seeded = inverseRubberBand(display, Math.max(element.clientHeight, 1), constant);
      if (atTop) raw = Math.max(0, seeded);
      else if (atBottom) raw = Math.min(0, seeded);
      else raw = 0;
    };

    const onWheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (prefersReducedMotion()) return;

      const dy = normalizeWheelDelta(event);
      if (dy === 0) return;
      // 内容不足以滚动时不产生越界回弹，避免整页无意义地晃动
      if (!canOverscroll()) return;
      if (nestedScrollAhead(event.target, dy)) return;

      const { atTop, atBottom } = getBoundaries();
      const outward = (dy < 0 && atTop) || (dy > 0 && atBottom);

      if (!outward) {
        if (raw !== 0) {
          // 正在越界时反向滚动：先抵消当前越界量
          const nextRaw = raw - dy;
          const sameSide = raw > 0 ? nextRaw > 0 : nextRaw < 0;
          event.preventDefault();
          stopReleaseTimer();
          if (!sameSide) {
            beginRelease(0);
            return;
          }
          stopSpring();
          raw = nextRaw;
          applyGestureOffset();
          scheduleRelease();
          return;
        }
        // 回弹途中向内滚动/任意原生滚动：立即收尾，避免位移残留与内容滚动叠加
        if (springRaf || Math.abs(display) > 0.01) resetToRest();
        return;
      }

      // 向外越界：若上一轮回弹还在进行，反解当前位移无缝接续为跟手拉伸
      stopReleaseTimer();
      seedRawFromDisplay(atTop, atBottom);
      const nextRaw = raw - dy;
      if ((atTop && nextRaw <= 0) || (atBottom && nextRaw >= 0)) {
        // 反向滚动越回正常范围时，立即让残留越界位移回弹，同时放行原生滚动
        if (raw !== 0 || Math.abs(display) > 0.01) beginRelease(0);
        return;
      }
      event.preventDefault();
      raw = nextRaw;
      applyGestureOffset();
      scheduleRelease();
    };

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    const releaseTouch = (): void => {
      touchId = null;
      touchLastY = 0;
      const now = performance.now();
      const velocity =
        lastMoveAt > 0 && now - lastMoveAt <= TOUCH_VELOCITY_WINDOW_MS ? releaseVelocity : 0;
      if (raw !== 0 || (!springRaf && Math.abs(display) > 0.01)) beginRelease(velocity);
    };

    const onTouchStart = (event: TouchEvent): void => {
      if (prefersReducedMotion()) return;
      // 多指手势（缩放/双指滚动）不接管，交还给系统
      if (event.touches.length !== 1) {
        if (touchId !== null) {
          touchId = null;
          beginRelease(0);
        }
        return;
      }
      const touch = event.touches[0];
      touchId = touch.identifier;
      touchLastY = touch.clientY;
    };

    const onTouchMove = (event: TouchEvent): void => {
      if (event.defaultPrevented || touchId === null) return;
      if (prefersReducedMotion()) {
        touchId = null;
        return;
      }
      if (event.touches.length > 1) {
        touchId = null;
        beginRelease(0);
        return;
      }
      const touch = findTouch(event.touches, touchId);
      if (!touch) return;
      const currentY = touch.clientY;
      const dy = touchLastY - currentY;
      touchLastY = currentY;
      if (dy === 0) return;
      if (!canOverscroll()) return;
      if (nestedScrollAhead(event.target, dy)) return;

      const { atTop, atBottom } = getBoundaries();
      const outward = (dy < 0 && atTop) || (dy > 0 && atBottom);

      if (!outward) {
        if (raw !== 0) {
          const nextRaw = raw - dy;
          const sameSide = raw > 0 ? nextRaw > 0 : nextRaw < 0;
          event.preventDefault();
          stopReleaseTimer();
          if (!sameSide) {
            resetToRest();
            return;
          }
          stopSpring();
          raw = nextRaw;
          applyGestureOffset();
          return;
        }
        // 回弹残留位移时手指改向内滚动：清掉位移，让后续事件由原生滚动接管
        if (springRaf || Math.abs(display) > 0.01) resetToRest();
        return;
      }

      // 向外拖动：接管回弹中的位移，从当前显示位置连续继续
      event.preventDefault();
      stopReleaseTimer();
      seedRawFromDisplay(atTop, atBottom);
      const nextRaw = raw - dy;
      if ((atTop && nextRaw <= 0) || (atBottom && nextRaw >= 0)) {
        if (raw !== 0 || Math.abs(display) > 0.01) beginRelease(0);
        return;
      }
      raw = nextRaw;
      applyGestureOffset();
    };

    const onTouchEnd = (event: TouchEvent): void => {
      if (touchId === null) return;
      // touchcancel 的 changedTouches 可能不含目标点，直接视为手势结束
      if (event.type !== 'touchcancel' && !findTouch(event.changedTouches, touchId)) return;
      releaseTouch();
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!SCROLL_KEYS.has(event.key)) return;
      if (raw === 0 && display === 0 && !springRaf && !releaseTimer) return;
      touchId = null;
      resetToRest();
    };

    const onScroll = (): void => {
      const nextScrollTop = element.scrollTop;
      if (Math.abs(nextScrollTop - lastScrollTop) < BOUNDARY_TOLERANCE) return;
      lastScrollTop = nextScrollTop;
      // 滚动条拖动、键盘翻页、程序化滚动等任何原生滚动都会立即结束越界状态
      if (raw !== 0 || Math.abs(display) > 0.01 || springRaf || releaseTimer || touchId !== null) {
        touchId = null;
        resetToRest();
      }
    };

    const onReducedMotionChange = (event: MediaQueryListEvent): void => {
      if (!event.matches) return;
      touchId = null;
      resetToRest();
    };

    const mutationObserver = new MutationObserver(() => refreshTargets());
    mutationObserver.observe(element, { childList: true });

    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('touchstart', onTouchStart, { passive: true });
    element.addEventListener('touchmove', onTouchMove, { passive: false });
    element.addEventListener('touchend', onTouchEnd, { passive: true });
    element.addEventListener('touchcancel', onTouchEnd, { passive: true });
    element.addEventListener('keydown', onKeyDown);
    element.addEventListener('scroll', onScroll, { passive: true });
    reducedMotionQuery.addEventListener('change', onReducedMotionChange);

    return () => {
      mutationObserver.disconnect();
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('touchstart', onTouchStart);
      element.removeEventListener('touchmove', onTouchMove);
      element.removeEventListener('touchend', onTouchEnd);
      element.removeEventListener('touchcancel', onTouchEnd);
      element.removeEventListener('keydown', onKeyDown);
      element.removeEventListener('scroll', onScroll);
      reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
      stopReleaseTimer();
      stopSpring();
      restoreAll();
    };
  }, [element, enabled, constant]);

  return setNode;
}
