import { describe, expect, it } from 'vitest';
import {
  RUBBER_BAND_CONSTANT,
  RUBBER_BAND_SPRING,
  inverseRubberBand,
  isSpringSettled,
  rubberBand,
  springStep,
} from '../../src/renderer/src/lib/physics';

describe('橡皮筋阻尼 rubberBand', () => {
  it('零越界不产生位移', () => {
    expect(rubberBand(0, 800)).toBe(0);
  });

  it('位移与输入同号且关于原点对称', () => {
    expect(rubberBand(100, 800)).toBeGreaterThan(0);
    expect(rubberBand(-100, 800)).toBe(-rubberBand(100, 800));
  });

  it('越界越大位移递增，但始终小于原始越界量', () => {
    let prev = 0;
    for (const overshoot of [20, 80, 200, 600, 2000]) {
      const offset = rubberBand(overshoot, 800);
      expect(offset).toBeGreaterThan(prev);
      expect(offset).toBeLessThan(overshoot);
      prev = offset;
    }
  });

  it('小越界时斜率接近阻尼常数 0.55', () => {
    const slope = rubberBand(1, 800) / 1;
    expect(slope).toBeCloseTo(RUBBER_BAND_CONSTANT, 2);
  });

  it('越界量趋于无穷时位移被容器尺寸封顶', () => {
    expect(rubberBand(1e9, 800)).toBeLessThan(800);
    expect(rubberBand(1e9, 800)).toBeGreaterThan(790);
  });

  it('容器越小越拉不动', () => {
    expect(rubberBand(200, 300)).toBeLessThan(rubberBand(200, 900));
  });

  it('非法参数有安全兜底', () => {
    expect(rubberBand(Number.NaN, 800)).toBe(0);
    expect(rubberBand(100, 0)).toBeGreaterThan(0);
    expect(rubberBand(100, 800, 0)).toBe(0);
  });
});

describe('橡皮筋反函数 inverseRubberBand', () => {
  it('零位移反解为零', () => {
    expect(inverseRubberBand(0, 800)).toBe(0);
  });

  it('与 rubberBand 往返一致且保持符号', () => {
    for (const overshoot of [-1200, -180, -12, 12, 180, 1200]) {
      const offset = rubberBand(overshoot, 800);
      const restored = inverseRubberBand(offset, 800);
      expect(restored).toBeCloseTo(overshoot, 6);
      expect(Math.sign(restored)).toBe(Math.sign(overshoot));
    }
  });

  it('非法参数与边界偏移有安全兜底', () => {
    expect(inverseRubberBand(Number.NaN, 800)).toBe(0);
    expect(inverseRubberBand(100, 800, 0)).toBe(0);
    expect(Number.isFinite(inverseRubberBand(800, 800))).toBe(true);
    expect(inverseRubberBand(100, 0)).toBeGreaterThan(0);
  });
});

describe('弹簧积分 springStep', () => {
  it('帧间隔为 0 时状态不变', () => {
    const result = springStep(12, -40, 0, 0);
    expect(result).toEqual({ position: 12, velocity: -40 });
  });

  it('速度朝向目标且能量逐渐衰减', () => {
    let position = 40;
    let velocity = 0;
    let energy = 0.5 * velocity * velocity + 0.5 * RUBBER_BAND_SPRING.stiffness * position ** 2;
    for (let i = 0; i < 12; i++) {
      const next = springStep(position, velocity, 0, 1 / 60);
      position = next.position;
      velocity = next.velocity;
      const nextEnergy =
        0.5 * velocity * velocity + 0.5 * RUBBER_BAND_SPRING.stiffness * position ** 2;
      expect(nextEnergy).toBeLessThanOrEqual(energy + 1e-6);
      energy = nextEnergy;
    }
  });

  it('最终收敛到目标位置 0', () => {
    let position = 120;
    let velocity = 300;
    for (let i = 0; i < 600; i++) {
      const next = springStep(position, velocity, 0, 1 / 60);
      position = next.position;
      velocity = next.velocity;
    }
    expect(isSpringSettled(position, velocity)).toBe(true);
  });

  it('阻尼比小于 1 时带轻微过冲', () => {
    let position = 30;
    let velocity = 0;
    let min = position;
    for (let i = 0; i < 60; i++) {
      const next = springStep(position, velocity, 0, 1 / 120);
      position = next.position;
      velocity = next.velocity;
      min = Math.min(min, position);
    }
    expect(min).toBeLessThan(0);
  });

  it('超大帧间隔会被限制，不出现数值发散', () => {
    const next = springStep(40, 0, 0, 10);
    expect(Number.isFinite(next.position)).toBe(true);
    expect(Number.isFinite(next.velocity)).toBe(true);
    expect(Math.abs(next.position)).toBeLessThan(1000);
  });
});
