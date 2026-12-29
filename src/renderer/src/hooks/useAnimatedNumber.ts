import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * 三次缓出曲线：开场快、尾段舒缓，适合统计数字滚动。
 * @param progress 归一化进度（会被夹紧到 0~1）
 */
export function easeOutCubic(progress: number): number {
  const clamped = Math.min(Math.max(progress, 0), 1);
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * 统计数字滚动动画。
 *
 * 与旧版逐组件复制 useCountUp 相比：
 * - 目标值变化时从「当前显示值」平滑续播，不会跳回 0；
 * - 系统开启「减少动态」或目标归零/无时长时，同步状态直接返回目标值；
 * - 组件卸载会取消尚未执行的 rAF / 延迟定时器。
 *
 * @param target 目标数值
 * @param duration 动画时长（毫秒）
 * @param delay 启动前延迟（毫秒），用于错峰入场
 * @param decimals 保留的小数位数（默认整数，范围 0~6）
 * @param animateOnMount 是否在首次挂载时从 0 滚动到目标值（默认开启；仅初始挂载生效）
 */
export function useAnimatedNumber(
  target: number,
  duration = 900,
  delay = 0,
  decimals = 0,
  animateOnMount = true,
): number {
  const [value, setValue] = useState(() => (animateOnMount ? 0 : target));
  const valueRef = useRef(animateOnMount ? 0 : target);
  const reduceMotion = useReducedMotion();
  const precision = Math.min(Math.max(Math.trunc(decimals) || 0, 0), 6);
  const factor = 10 ** precision;

  useEffect(() => {
    if (reduceMotion || target === 0 || duration <= 0) {
      // 状态与 ref 必须一起落位，避免路径切换后渲染仍停留在旧 value
      valueRef.current = target;
      setValue(target);
      return;
    }

    if (valueRef.current === target) {
      setValue(target);
      return;
    }

    const from = valueRef.current;
    let raf = 0;
    let startTime: number | null = null;

    const tick = (now: number): void => {
      if (startTime === null) startTime = now;
      const progress = Math.min((now - startTime) / duration, 1);
      const raw = from + (target - from) * easeOutCubic(progress);
      const next = Math.round(raw * factor) / factor;
      valueRef.current = next;
      setValue(next);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    let timer: number | undefined;
    const begin = (): void => {
      raf = requestAnimationFrame(tick);
    };

    if (delay > 0) {
      timer = window.setTimeout(begin, delay);
    } else {
      begin();
    }

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [target, duration, delay, reduceMotion, decimals, factor]);

  // target 为 0 或减少动态时直接派生结果，避免首帧出现旧状态
  if (target === 0) return 0;
  if (reduceMotion || duration <= 0) return target;
  return value;
}
