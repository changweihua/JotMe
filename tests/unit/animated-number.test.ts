import { describe, expect, it } from 'vitest';
import { easeOutCubic } from '../../src/renderer/src/hooks/useAnimatedNumber';

describe('useAnimatedNumber 缓动曲线', () => {
  it('端点严格落位：起点 0、终点 1', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
  });

  it('前段速度快于后段，符合缓出直觉', () => {
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875, 5);
    expect(easeOutCubic(0.25)).toBeGreaterThan(0.25);
    expect(easeOutCubic(0.75)).toBeGreaterThan(0.75);
  });

  it('越界进度会被夹紧到 0~1', () => {
    expect(easeOutCubic(-2)).toBe(0);
    expect(easeOutCubic(3)).toBe(1);
  });

  it('全程单调递增', () => {
    let previous = 0;
    for (let i = 1; i <= 20; i++) {
      const current = easeOutCubic(i / 20);
      expect(current).toBeGreaterThanOrEqual(previous);
      previous = current;
    }
  });
});
