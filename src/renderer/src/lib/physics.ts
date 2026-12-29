/**
 * 界面物理工具：橡皮筋阻尼 + 弹簧积分。
 *
 * 参考 Apple 交互物理：
 * - 越界滚动使用橡皮筋阻尼，越拉越沉，手感“有肉感”；
 * - 松手回弹使用半隐式欧拉积分的弹簧，速度连续、可随时打断。
 */

/** 橡皮筋阻尼常数：值越小越难拉动，iOS 常用 0.55 */
export const RUBBER_BAND_CONSTANT = 0.55;

/**
 * 越界回弹弹簧参数。
 * response ≈ 0.39s（2π / √stiffness），阻尼比 ≈ 0.81，回正时带极轻微过冲。
 */
export const RUBBER_BAND_SPRING = {
  stiffness: 260,
  damping: 26,
  mass: 1,
} as const;

export interface SpringOptions {
  stiffness: number;
  damping: number;
  mass?: number;
}

export interface SpringStepResult {
  position: number;
  velocity: number;
}

/**
 * 橡皮筋阻尼映射：把越界输入距离压缩成实际可拖动的位移。
 *
 * 公式：offset = (overshoot * d * c) / (d + c * |overshoot|)
 * - d 为容器可视尺寸（越小越拉不动）
 * - c 为阻尼常数（默认 0.55）
 * - 输出与输入同号，且位移始终被限制在 d 以内
 */
export function rubberBand(
  overshoot: number,
  dimension: number,
  constant: number = RUBBER_BAND_CONSTANT,
): number {
  if (!Number.isFinite(overshoot) || overshoot === 0) return 0;
  const d = Number.isFinite(dimension) && dimension > 0 ? dimension : 1;
  const c = Number.isFinite(constant) && constant > 0 ? constant : 0;
  if (c === 0) return 0;
  return (overshoot * d * c) / (d + c * Math.abs(overshoot));
}

/**
 * 橡皮筋阻尼的反函数：把当前阻尼位移还原为等效累计越界量。
 *
 * 用途：回弹弹簧进行中用户再次向外拖动时，从当前视觉位移继续接续，
 * 避免 raw 归零后从 0 重新计算导致画面跳变。
 * 公式由 offset = (o * d * c) / (d + c * |o|) 反解得：
 * o = (offset * d) / (c * (d - |offset|))，偏移方向与符号保持一致。
 */
export function inverseRubberBand(
  offset: number,
  dimension: number,
  constant: number = RUBBER_BAND_CONSTANT,
): number {
  if (!Number.isFinite(offset) || offset === 0) return 0;
  const d = Number.isFinite(dimension) && dimension > 0 ? dimension : 1;
  const c = Number.isFinite(constant) && constant > 0 ? constant : 0;
  if (c === 0) return 0;
  // 阻尼输出理论上严格小于容器尺寸；夹紧后反解，避免除零式发散
  const magnitude = Math.min(Math.abs(offset), d * 0.999999);
  return (Math.sign(offset) * magnitude * d) / (c * (d - magnitude));
}

/**
 * 弹簧积分推进一步（半隐式欧拉 + 子步长，防止大帧间隔发散）。
 *
 * force = -stiffness * (position - target)
 * accel = (force - damping * velocity) / mass
 * 半隐式欧拉：先更新速度，再用新速度更新位置，能量单调衰减更稳定。
 *
 * @param dt 帧间隔（秒）；会被限制在 1/30s 以内，超大 dt 自动拆分子步
 */
export function springStep(
  position: number,
  velocity: number,
  target: number,
  dt: number,
  options: SpringOptions = RUBBER_BAND_SPRING,
): SpringStepResult {
  if (!Number.isFinite(dt) || dt <= 0) return { position, velocity };

  const stiffness = Number.isFinite(options.stiffness) ? options.stiffness : 0;
  const damping = Number.isFinite(options.damping) ? options.damping : 0;
  const mass = Number.isFinite(options.mass) && (options.mass ?? 0) > 0 ? options.mass! : 1;

  // 限制最大帧间隔并拆分子步，避免切换窗口后回来一帧跳飞
  const clampedDt = Math.min(dt, 1 / 30);
  const maxStep = 1 / 120;
  const steps = Math.max(1, Math.ceil(clampedDt / maxStep));
  const h = clampedDt / steps;

  let p = position;
  let v = velocity;
  for (let i = 0; i < steps; i++) {
    const force = -stiffness * (p - target);
    const acceleration = (force - damping * v) / mass;
    v += acceleration * h;
    p += v * h;
  }
  return { position: p, velocity: v };
}

/** 判断弹簧是否已静止（位置与速度都进入阈值） */
export function isSpringSettled(
  position: number,
  velocity: number,
  target: number = 0,
  positionEpsilon: number = 0.05,
  velocityEpsilon: number = 0.5,
): boolean {
  return Math.abs(position - target) <= positionEpsilon && Math.abs(velocity) <= velocityEpsilon;
}
