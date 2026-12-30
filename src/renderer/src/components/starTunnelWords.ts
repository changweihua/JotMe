/**
 * 星际隧道加载组件的词云生成逻辑。
 *
 * 使用确定性 PRNG + 环形采样 + 拒绝采样布局：
 * - 同一 seed 在每次加载时生成完全一致的关键词位置，避免画面跳变
 * - 关键词分布在中心留白区之外的椭圆环上，向观察者方向 / 屏幕深处穿梭
 * - 位置使用 vw / vh 单位，适配任意窗口宽高比
 */

export interface TunnelKeyword {
  label: string;
  /** 相对视口中心的水平偏移（vw） */
  x: number;
  /** 相对视口中心的垂直偏移（vh） */
  y: number;
  /** 起始景深（px，正值更靠近观察者） */
  z0: number;
  /** 结束景深（px，负值飞向屏幕深处） */
  z1: number;
  /** 该词的不透明度上限 */
  opacity: number;
  /** 单次飞行时长（秒） */
  duration: number;
  /** 负延迟：首帧即处于飞行途中，避免同批出现 */
  delay: number;
  /** 字号（px） */
  size: number;
}

export const TUNNEL_KEYWORD_COUNT = 42;
export const TUNNEL_DEFAULT_SEED = 20250913;

export const TUNNEL_KEYWORDS_ZH = [
  '工作日志',
  '看板',
  '日历',
  '统计',
  '周报',
  '月报',
  '年度总结',
  'AI 对话',
  'OCR',
  'RSS',
  '专注',
  '番茄钟',
  '打字练习',
  '截图选区',
  '时间线',
  '分类占比',
  '连续记录',
  '任务完成',
  '沙画',
  '海报',
  '年度关键词',
  '把日子记成数据',
  '每个完成都算数',
  '这一年的回响',
];

export const TUNNEL_KEYWORDS_EN = [
  'Work Log',
  'Kanban',
  'Calendar',
  'Stats',
  'Weekly',
  'Monthly',
  'Year in Review',
  'AI Chat',
  'OCR',
  'RSS',
  'Focus',
  'Pomodoro',
  'Typing',
  'Capture',
  'Timeline',
  'Categories',
  'Streak',
  'Tasks',
  'Sand Art',
  'Poster',
  'Keywords',
  'Every day counts',
  'A year in data',
  'Echoes of the year',
];

const RING_R_MIN = 20;
const RING_R_MAX = 56;
const RING_X_STRETCH = 1.18;
const RING_Y_STRETCH = 0.88;
const RING_AREA = Math.PI * RING_X_STRETCH * RING_Y_STRETCH * (RING_R_MAX ** 2 - RING_R_MIN ** 2);

interface DraftKeyword extends TunnelKeyword {
  nearness: number;
  weight: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function sampleRingPoint(rnd: () => number): { px: number; py: number } {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const angle = rnd() * Math.PI * 2;
    const radius = RING_R_MIN + Math.sqrt(rnd()) * (RING_R_MAX - RING_R_MIN);
    const px = Math.cos(angle) * radius * RING_X_STRETCH;
    const py = Math.sin(angle) * radius * RING_Y_STRETCH;
    if (Math.hypot(px, py) >= RING_R_MIN) return { px, py };
  }
  return { px: RING_R_MIN * RING_X_STRETCH, py: 0 };
}

function labelWeight(label: string): number {
  return 0.9 + Math.min(label.length, 10) * 0.045;
}

function isTooClose(
  a: DraftKeyword,
  b: DraftKeyword,
  baseMinDistance: number,
  minFactor: number,
): boolean {
  // 靠近观察者的词字号更大，需要更大的间距；长文案也占用更多横向空间
  const avgNearness = (a.nearness + b.nearness) / 2;
  const scale = 0.65 + 0.55 * avgNearness;
  const weight = (a.weight + b.weight) / 2;
  const minDistance = baseMinDistance * minFactor * scale * weight;
  return Math.hypot(a.x - b.x, a.y - b.y) < minDistance;
}

/** 生成一组确定性的隧道关键词布局 */
export function buildTunnelKeywords(
  labels: string[],
  count: number = TUNNEL_KEYWORD_COUNT,
  seed: number = TUNNEL_DEFAULT_SEED,
): TunnelKeyword[] {
  const pool = labels.length > 0 ? labels : TUNNEL_KEYWORDS_ZH;
  const total = Math.max(1, Math.floor(count));
  const rnd = mulberry32(seed + total * 997);
  const baseMinDistance = Math.min(14, Math.max(6, Math.sqrt(RING_AREA / total) * 0.82));

  const drafts: DraftKeyword[] = [];

  for (let index = 0; index < total; index += 1) {
    const label = pool[Math.floor(rnd() * pool.length)];
    const weight = labelWeight(label);
    let placed = false;
    let lastCandidate: DraftKeyword | null = null;

    // 逐轮放宽最小间距，确保一定能摆放出目标数量的关键词
    for (let relax = 0; relax < 36 && !placed; relax += 1) {
      const minFactor = 1 - relax * 0.012;
      const point = sampleRingPoint(rnd);
      const z0 = Math.round(-80 + rnd() * 280);
      const nearness = Math.min(1, Math.max(0, (z0 + 80) / 280));
      const travel = 320 + rnd() * 480;
      const duration = 5.5 + (1 - nearness) * 6 + rnd() * 5;
      const candidate: DraftKeyword = {
        label,
        x: round1(point.px),
        y: round1(point.py),
        z0,
        z1: Math.round(z0 - travel),
        opacity: round2(0.18 + nearness * 0.72 + rnd() * 0.08),
        duration: round2(duration),
        delay: round2(-rnd() * duration),
        size: round1(12.5 + nearness * 5 + rnd() * 2),
        nearness,
        weight,
      };
      lastCandidate = candidate;

      const overlaps = drafts.some((draft) =>
        isTooClose(candidate, draft, baseMinDistance, minFactor),
      );

      if (!overlaps) {
        drafts.push(candidate);
        placed = true;
      }
    }

    if (!placed && lastCandidate) {
      drafts.push(lastCandidate);
    }
  }

  return drafts.map(({ label, x, y, z0, z1, opacity, duration, delay, size }) => ({
    label,
    x,
    y,
    z0,
    z1,
    opacity,
    duration,
    delay,
    size,
  }));
}
