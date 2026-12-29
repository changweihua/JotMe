import { describe, expect, it } from 'vitest';
import { formatAnimatedNumber } from '../../src/renderer/src/components/AnimatedNumber';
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

describe('AnimatedNumber 数字格式化', () => {
  it('按小数位数补零，不截断 100.0% 这类完整数值', () => {
    expect(formatAnimatedNumber(100, 1)).toBe('100.0');
    expect(formatAnimatedNumber(0, 1)).toBe('0.0');
    expect(formatAnimatedNumber(12.6)).toBe('13');
  });

  it('千分位分组保留正负号与小数部分', () => {
    expect(formatAnimatedNumber(1234567.89, 2, true)).toBe('1,234,567.89');
    expect(formatAnimatedNumber(-1234.5, 1, true)).toBe('-1,234.5');
    expect(formatAnimatedNumber(1234.5, 1, false)).toBe('1234.5');
  });

  it('异常值回退到 0，极小负数不出现负零', () => {
    expect(formatAnimatedNumber(Number.NaN, 1)).toBe('0.0');
    expect(formatAnimatedNumber(Number.POSITIVE_INFINITY, 0)).toBe('0');
    expect(formatAnimatedNumber(-0.01, 1)).toBe('0.0');
  });
});
