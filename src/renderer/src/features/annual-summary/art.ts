/**
 * 年度总结（沙画）九幕画面
 *
 * 每一幕只负责把「最终的沙画」画到离屏目标画布上（draw），
 * 引擎再把目标像素采样成一粒粒沙，并由 plan 规划落沙轨迹。
 * 数据通过 `runWithArtContext` 注入（模块级同步上下文，避免每个函数层层传参）。
 */
import type { ArtContext, ArtEntry, ArtEnv, Grain } from './types';
import { TAU, clamp, lerp, mulberry32 } from './utils';

/* ---------- 绘制上下文 ---------- */

let activeContext: ArtContext | null = null;

/** 在注入上下文中同步执行 fn（引擎采样 / 海报生成都走这里） */
export function runWithArtContext<T>(context: ArtContext, fn: () => T): T {
  const prev = activeContext;
  activeContext = context;
  try {
    return fn();
  } finally {
    activeContext = prev;
  }
}

function ctx(): ArtContext {
  if (!activeContext) throw new Error('年度沙画绘制上下文未初始化');
  return activeContext;
}

/* ---------- 调色与基础画法 ---------- */

const PAL = {
  serif: '"Bodoni MT","Bodoni 72",Didot,"Playfair Display",Georgia,"Times New Roman",serif',
  kai: '"STKaiti","KaiTi","Kaiti SC","Kaiti TC","Songti SC","Noto Serif SC",serif',
};

export type ColorStop = readonly [number, string];

export const GRAD_BRIGHT: ColorStop[] = [
  [0, '#fff7e8'],
  [0.36, '#f9dbaa'],
  [0.72, '#e5b273'],
  [1, '#c5864f'],
];
const GRAD_WARM: ColorStop[] = [
  [0, '#f7d9a9'],
  [0.5, '#d9a163'],
  [1, '#9d6a40'],
];
const GRAD_DIM: ColorStop[] = [
  [0, '#d8a36c'],
  [0.55, '#a87344'],
  [1, '#6c492e'],
];

/** 纵向渐变（用于数字/沙丘填色） */
export function vgrad(
  c: CanvasRenderingContext2D,
  y0: number,
  y1: number,
  stops: readonly ColorStop[],
): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  for (const [p, color] of stops) g.addColorStop(p, color);
  return g;
}

interface SandTextOptions {
  align?: CanvasTextAlign;
  size?: number;
  glow?: boolean;
  glowBlur?: number;
  glowColor?: string;
}

/** 用落沙渐变画大号文字，并在背后加一层暖色辉光 */
export function sandText(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  stops: readonly ColorStop[],
  opts: SandTextOptions = {},
): void {
  c.save();
  c.font = font;
  c.textAlign = opts.align ?? 'center';
  c.textBaseline = 'middle';
  const size = opts.size ?? 120;
  if (opts.glow !== false) {
    c.save();
    c.filter = `blur(${Math.round(size * (opts.glowBlur ?? 0.09))}px)`;
    c.fillStyle = opts.glowColor ?? 'rgba(255,168,92,.32)';
    c.fillText(text, x, y + size * 0.03);
    c.restore();
  }
  c.fillStyle = vgrad(c, y - size * 0.46, y + size * 0.46, stops);
  c.fillText(text, x, y);
  c.restore();
}

/** 在指定区域撒一些细沙作为氛围 */
export function scatter(
  c: CanvasRenderingContext2D,
  rnd: () => number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  count: number,
  colors: string[],
  minR = 1.1,
  maxR = 2.6,
  alpha = 0.5,
): void {
  for (let i = 0; i < count; i++) {
    const x = x0 + rnd() * (x1 - x0);
    const y = y0 + rnd() * (y1 - y0);
    const r = minR + rnd() * (maxR - minR);
    c.globalAlpha = alpha * (0.35 + rnd() * 0.65);
    c.fillStyle = colors[Math.floor(rnd() * colors.length)];
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
}

/** 圆角矩形路径（带圆角回退） */
export function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: number | number[],
): void {
  c.beginPath();
  if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, radii);
  else c.rect(x, y, w, h);
}

/** 一条横跨画面的沙丘剪影 */
function dunePath(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseY: number,
  amp: number,
  phase: number,
  bottomPad = 24,
): void {
  c.beginPath();
  c.moveTo(-bottomPad, h + bottomPad);
  c.lineTo(-bottomPad, baseY);
  const steps = 32;
  for (let i = 0; i <= steps; i++) {
    const x = -bottomPad + (w + bottomPad * 2) * (i / steps);
    const t = i / steps;
    const y =
      baseY -
      Math.sin(t * Math.PI * 2 * 1.25 + phase) * amp -
      Math.sin(t * Math.PI * 2 * 2.9 + phase * 1.9) * amp * 0.26;
    c.lineTo(x, y);
  }
  c.lineTo(w + bottomPad, h + bottomPad);
  c.closePath();
}

/* ---------- 落沙轨迹模板 ---------- */

interface RainOptions {
  originX?: number;
  originY?: number;
  funnel?: number;
  jitter?: number;
  stagger?: number;
  durMin?: number;
  durRange?: number;
  delayFn?: (g: Grain, rnd: () => number, env: ArtEnv) => number;
}

/** 通用落沙轨迹：从画面上方中间像沙漏一样流下来 */
export function planRain(
  grains: Grain[],
  rnd: () => number,
  env: ArtEnv,
  o: RainOptions = {},
): void {
  const originX = o.originX ?? env.cx;
  const originY = o.originY ?? -24;
  const funnel = o.funnel ?? 0.16;
  const jitter = o.jitter ?? 46;
  const stagger = o.stagger ?? 1.3;
  for (const g of grains) {
    g.delay = o.delayFn ? o.delayFn(g, rnd, env) : rnd() * stagger;
    g.dur = (o.durMin ?? 0.52) + rnd() * (o.durRange ?? 0.5);
    g.sx = originX + (g.x - originX) * funnel + (rnd() - 0.5) * jitter;
    g.sy = originY - rnd() * 18;
    g.cx = (g.sx + g.x) / 2 + (rnd() - 0.5) * 56;
    g.cy = g.sy + (g.y - g.sy) * 0.48;
    g.ox = (rnd() - 0.5) * 1.2;
    g.oy = (rnd() - 0.5) * 1.2;
  }
}

interface ColumnsOptions {
  cols: number;
  left: number;
  right: number;
  baseDelay?: number;
  randDelay?: number;
  jitter?: number;
}

/** 每一列/每一堆各有一道小沙流，从左到右依次落下 */
function planColumns(grains: Grain[], rnd: () => number, env: ArtEnv, o: ColumnsOptions): void {
  const { cols, left, right, baseDelay = 0.07, randDelay = 0.26, jitter = 24 } = o;
  const slot = (right - left) / cols;
  for (const g of grains) {
    const ci = clamp(Math.floor((g.x - left) / slot), 0, cols - 1);
    const centerX = left + slot * (ci + 0.5);
    g.delay = ci * baseDelay + rnd() * randDelay;
    g.dur = 0.5 + rnd() * 0.45;
    g.sx = centerX + (rnd() - 0.5) * jitter;
    g.sy = -20 - rnd() * 24;
    g.cx = g.sx + (rnd() - 0.5) * 30 + (g.x - g.sx) * 0.12;
    g.cy = g.sy + (g.y - g.sy) * 0.44;
    g.ox = (rnd() - 0.5) * 1.2;
    g.oy = (rnd() - 0.5) * 1.2;
  }
}

/* ---------- 小图标（第 6 幕勋章） ---------- */

function drawChatIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const s = r * 0.92;
  c.save();
  const gradA = c.createLinearGradient(x - s, y - s, x + s, y + s);
  gradA.addColorStop(0, '#f6d3a0');
  gradA.addColorStop(1, '#b9804f');
  // 后面的对话气泡
  c.fillStyle = gradA;
  roundRectPath(c, x - 0.52 * s, y - 0.46 * s, 0.74 * s, 0.46 * s, 0.15 * s);
  c.fill();
  c.beginPath();
  c.moveTo(x - 0.36 * s, y - 0.03 * s);
  c.lineTo(x - 0.44 * s, y + 0.2 * s);
  c.lineTo(x - 0.16 * s, y - 0.03 * s);
  c.closePath();
  c.fill();
  // 前面的对话气泡
  const gradB = c.createLinearGradient(x - 0.1 * s, y - 0.05 * s, x + 0.55 * s, y + 0.45 * s);
  gradB.addColorStop(0, '#fff3dc');
  gradB.addColorStop(0.5, '#f7d7a6');
  gradB.addColorStop(1, '#e0aa6d');
  c.fillStyle = gradB;
  roundRectPath(c, x - 0.16 * s, y - 0.07 * s, 0.68 * s, 0.42 * s, 0.15 * s);
  c.fill();
  c.beginPath();
  c.moveTo(x + 0.36 * s, y + 0.33 * s);
  c.lineTo(x + 0.42 * s, y + 0.54 * s);
  c.lineTo(x + 0.18 * s, y + 0.35 * s);
  c.closePath();
  c.fill();
  // 三个对话圆点
  c.fillStyle = 'rgba(74,44,24,.7)';
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(x - 0.01 * s + i * 0.17 * s, y + 0.14 * s, 0.046 * s, 0, TAU);
    c.fill();
  }
  c.restore();
}

function drawBookIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const s = r * 0.86;
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const g = c.createLinearGradient(x, y - r, x, y + r);
  g.addColorStop(0, '#fff0d6');
  g.addColorStop(0.5, '#efc489');
  g.addColorStop(1, '#b9804f');
  c.strokeStyle = g;
  c.lineWidth = r * 0.085;
  // 左页
  c.beginPath();
  c.moveTo(x, y - 0.32 * s);
  c.bezierCurveTo(
    x - 0.2 * s,
    y - 0.48 * s,
    x - 0.46 * s,
    y - 0.46 * s,
    x - 0.64 * s,
    y - 0.34 * s,
  );
  c.lineTo(x - 0.64 * s, y + 0.3 * s);
  c.bezierCurveTo(x - 0.46 * s, y + 0.2 * s, x - 0.2 * s, y + 0.24 * s, x, y + 0.42 * s);
  c.stroke();
  // 右页
  c.beginPath();
  c.moveTo(x, y - 0.32 * s);
  c.bezierCurveTo(
    x + 0.2 * s,
    y - 0.48 * s,
    x + 0.46 * s,
    y - 0.46 * s,
    x + 0.64 * s,
    y - 0.34 * s,
  );
  c.lineTo(x + 0.64 * s, y + 0.3 * s);
  c.bezierCurveTo(x + 0.46 * s, y + 0.2 * s, x + 0.2 * s, y + 0.24 * s, x, y + 0.42 * s);
  c.stroke();
  // 书脊
  c.beginPath();
  c.moveTo(x, y - 0.32 * s);
  c.lineTo(x, y + 0.42 * s);
  c.stroke();
  // 页上的两行字
  c.lineWidth = r * 0.055;
  c.strokeStyle = 'rgba(255,236,208,.62)';
  for (const [side, dy] of [
    [-1, -0.14],
    [-1, 0.04],
    [1, -0.14],
    [1, 0.04],
  ] as const) {
    c.beginPath();
    c.moveTo(x + side * 0.18 * s, y + dy * s);
    c.lineTo(x + side * 0.48 * s, y + (dy - 0.02) * s);
    c.stroke();
  }
  c.restore();
}

function drawStarIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const s = r * 0.9;
  const star = (sx: number, sy: number, R: number, rr: number) => {
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const ang = -Math.PI / 2 + (k * Math.PI) / 4;
      const rad = k % 2 === 0 ? R : rr;
      const px = sx + Math.cos(ang) * rad;
      const py = sy + Math.sin(ang) * rad;
      if (k === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  };
  const g = c.createLinearGradient(x - s, y - s, x + s, y + s);
  g.addColorStop(0, '#fff7e8');
  g.addColorStop(0.45, '#f6d19b');
  g.addColorStop(1, '#cf9257');
  c.save();
  c.fillStyle = g;
  c.filter = 'blur(10px)';
  c.globalAlpha = 0.55;
  star(x - 0.06 * s, y + 0.04 * s, 0.5 * s, 0.12 * s);
  c.fill();
  c.filter = 'none';
  c.globalAlpha = 1;
  star(x - 0.06 * s, y + 0.04 * s, 0.48 * s, 0.115 * s);
  c.fill();
  star(x + 0.42 * s, y - 0.38 * s, 0.21 * s, 0.055 * s);
  c.fill();
  c.beginPath();
  c.arc(x + 0.4 * s, y + 0.38 * s, 0.055 * s, 0, TAU);
  c.fill();
  c.restore();
}

/* ==========================================================================
 * 九幕画面：0 封面 / 1 记录 / 2 节奏 / 3 专注 / 4 坚持 / 5 行动 / 6 另一面 / 7 关键词 / 8 终章
 * ========================================================================== */

/** 第 0 幕 · 封面：落沙成岁 */
const coverArt: ArtEntry = {
  kind: 'cover',
  grainSize: 2.9,
  maxGrains: 26000,
  seed: 101,
  draw(c, { w, h, cx }) {
    const { data } = ctx();
    const rnd = mulberry32(1101);
    const duneTop = h * 0.675;
    // 远近两层沙丘剪影
    dunePath(c, w, h, duneTop + h * 0.05, h * 0.036, 2.1);
    c.fillStyle = vgrad(c, duneTop, h, [
      [0, 'rgba(160,100,58,.34)'],
      [1, 'rgba(70,44,26,.08)'],
    ]);
    c.fill();
    dunePath(c, w, h, duneTop + h * 0.02, h * 0.03, 0.35);
    c.fillStyle = vgrad(c, duneTop, h, [
      [0, 'rgba(214,155,94,.42)'],
      [1, 'rgba(110,70,40,.12)'],
    ]);
    c.fill();
    scatter(
      c,
      rnd,
      w * 0.06,
      h * 0.2,
      w * 0.94,
      h * 0.74,
      260,
      ['#f6d7a5', '#d9a163', '#b88051'],
      1.0,
      2.4,
      0.45,
    );

    // 年份两侧的细线
    const size = Math.min(w * 0.25, h * 0.395, 372);
    const y = h * 0.515;
    const half = Math.min(w * 0.285, size * 1.36);
    c.strokeStyle = 'rgba(242,201,138,.42)';
    c.lineWidth = 2;
    c.lineCap = 'round';
    for (const dir of [-1, 1]) {
      c.beginPath();
      c.moveTo(cx + dir * (half + 26), y + 2);
      c.lineTo(cx + dir * (half + Math.min(w * 0.075, 118)), y + 2);
      c.stroke();
      c.beginPath();
      c.arc(cx + dir * (half + Math.min(w * 0.075, 118) + 14), y + 2, 3, 0, TAU);
      c.fillStyle = 'rgba(242,201,138,.7)';
      c.fill();
    }
    sandText(c, String(data.year), cx, y, `700 ${size}px ${PAL.serif}`, GRAD_BRIGHT, {
      size,
      glowBlur: 0.075,
      glowColor: 'rgba(255,168,92,.34)',
    });
  },
  plan(grains, rnd, env) {
    planRain(grains, rnd, env, { stagger: 1.45, funnel: 0.2, jitter: 54 });
  },
};

/** 第 1 幕 · 记录：全年工作日志总数 */
const logsArt: ArtEntry = {
  kind: 'logs',
  grainSize: 2.85,
  maxGrains: 22000,
  seed: 102,
  draw(c, { w, h, cx }) {
    const { data, fmt } = ctx();
    const rnd = mulberry32(1201);
    const size = Math.min(w * 0.205, h * 0.305, 292);
    const y = h * 0.515;
    // 主数字下方的飞白沙带
    const uy = y + size * 0.6;
    c.save();
    c.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      const half = Math.min(w * 0.2, 300) - k * 34;
      const yy = uy + k * 9;
      c.moveTo(cx - half, yy);
      c.bezierCurveTo(cx - half * 0.35, yy - 5 - k * 2, cx + half * 0.3, yy + 6, cx + half, yy - 2);
      c.strokeStyle = k === 0 ? 'rgba(255,226,184,.78)' : 'rgba(226,170,99,.42)';
      c.lineWidth = k === 0 ? 7 : 4;
      c.stroke();
    }
    c.restore();
    // 数字两侧散沙
    scatter(
      c,
      rnd,
      w * 0.12,
      h * 0.32,
      cx - size * 1.32,
      h * 0.7,
      90,
      ['#f6d7a5', '#d9a163', '#b88051'],
      1.2,
      2.8,
      0.5,
    );
    scatter(
      c,
      rnd,
      cx + size * 1.32,
      h * 0.32,
      w * 0.88,
      h * 0.7,
      90,
      ['#f6d7a5', '#d9a163', '#b88051'],
      1.2,
      2.8,
      0.5,
    );
    sandText(c, fmt(data.logs.total), cx, y, `700 ${size}px ${PAL.serif}`, GRAD_BRIGHT, { size });
  },
  plan(grains, rnd, env) {
    planRain(grains, rnd, env, { stagger: 1.35, funnel: 0.22, jitter: 50 });
  },
};

/** 第 2 幕 · 节奏：十二个月的沙丘 */
const monthsArt: ArtEntry = {
  kind: 'months',
  grainSize: 2.8,
  maxGrains: 22000,
  seed: 103,
  draw(c, { w, h }) {
    const { data } = ctx();
    const rnd = mulberry32(1301);
    const left = w * 0.12;
    const right = w * 0.88;
    const baseY = h * 0.76;
    const maxH = h * 0.42;
    const slot = (right - left) / 12;
    const maxV = Math.max(1, ...data.monthly);
    const bw = Math.min(slot * 0.56, 46);

    // 地平线
    const lineGrad = c.createLinearGradient(left, 0, right, 0);
    lineGrad.addColorStop(0, 'rgba(242,201,138,0)');
    lineGrad.addColorStop(0.12, 'rgba(242,201,138,.38)');
    lineGrad.addColorStop(0.88, 'rgba(242,201,138,.38)');
    lineGrad.addColorStop(1, 'rgba(242,201,138,0)');
    c.strokeStyle = lineGrad;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(left - 26, baseY + 1);
    c.lineTo(right + 26, baseY + 1);
    c.stroke();

    data.monthly.forEach((v, i) => {
      const x = left + slot * (i + 0.5);
      const bh = v > 0 ? Math.max(h * 0.02, (v / maxV) * maxH) : h * 0.008;
      const peak = i === data.peakMonth && v > 0;
      const topR = Math.min(bw * 0.5, bh * 0.45);
      if (peak) {
        c.save();
        c.filter = 'blur(24px)';
        c.fillStyle = 'rgba(255,170,95,.3)';
        c.fillRect(x - bw * 0.62, baseY - bh + 6, bw * 1.24, bh);
        c.restore();
      }
      roundRectPath(c, x - bw / 2, baseY - bh, bw, bh, [topR, topR, 2, 2]);
      c.fillStyle = vgrad(c, baseY - bh, baseY, peak ? GRAD_BRIGHT : GRAD_DIM);
      c.fill();
      // 沙丘顶部的松散沙粒
      scatter(
        c,
        rnd,
        x - bw * 0.56,
        baseY - bh - 16,
        x + bw * 0.56,
        baseY - bh + 10,
        peak ? 26 : 10,
        peak ? ['#fff0d4', '#f3cc93'] : ['#e2aa63', '#b47b4a'],
        1.1,
        2.4,
        peak ? 0.65 : 0.4,
      );
    });
  },
  plan(grains, rnd, env) {
    planColumns(grains, rnd, env, {
      cols: 12,
      left: env.w * 0.12,
      right: env.w * 0.88,
      baseDelay: 0.075,
      randDelay: 0.3,
      jitter: 22,
    });
  },
};

/** 第 3 幕 · 专注：你的时间堆成了这些形状 */
const categoriesArt: ArtEntry = {
  kind: 'categories',
  grainSize: 2.8,
  maxGrains: 22000,
  seed: 104,
  draw(c, { w, h }) {
    const { data } = ctx();
    if (data.categories.length === 0) return;
    const rnd = mulberry32(1401);
    const left = w * 0.14;
    const right = w * 0.86;
    const baseY = h * 0.76;
    const maxH = h * 0.36;
    const slot = (right - left) / 5;
    const maxShare = Math.max(1, data.categories[0].share);
    const hw = slot * 0.4;

    c.strokeStyle = 'rgba(242,201,138,.3)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(left - 30, baseY + 1);
    c.lineTo(right + 30, baseY + 1);
    c.stroke();

    data.categories.slice(0, 5).forEach((cat, i) => {
      const x = left + slot * (i + 0.5);
      const mh = Math.max(h * 0.045, (cat.share / maxShare) * maxH);
      const peak = i === 0;
      const yy = baseY - mh;
      if (peak) {
        c.save();
        c.filter = 'blur(26px)';
        c.fillStyle = 'rgba(255,170,95,.28)';
        c.beginPath();
        c.ellipse(x, yy + mh * 0.35, hw * 0.9, mh * 0.62, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      c.beginPath();
      c.moveTo(x - hw, baseY);
      c.bezierCurveTo(x - hw * 0.94, baseY - mh * 0.68, x - hw * 0.56, yy, x, yy);
      c.bezierCurveTo(x + hw * 0.56, yy, x + hw * 0.94, baseY - mh * 0.68, x + hw, baseY);
      c.closePath();
      c.fillStyle = vgrad(c, yy, baseY, peak ? GRAD_BRIGHT : i < 3 ? GRAD_WARM : GRAD_DIM);
      c.fill();
      // 丘顶被风吹起的散沙
      scatter(
        c,
        rnd,
        x - hw * 0.42,
        yy - 18,
        x + hw * 0.42,
        yy + 14,
        peak ? 34 : 14,
        peak ? ['#fff1d8', '#f5cf98'] : ['#e6b375', '#b98150'],
        1.1,
        2.5,
        peak ? 0.65 : 0.42,
      );
      // 坡面上的细沙纹理
      scatter(
        c,
        rnd,
        x - hw * 0.7,
        yy + 22,
        x + hw * 0.7,
        baseY - 10,
        26,
        ['#fff0d4', '#f2c58b'],
        0.9,
        1.9,
        peak ? 0.28 : 0.14,
      );
    });
  },
  plan(grains, rnd, env) {
    planColumns(grains, rnd, env, {
      cols: 5,
      left: env.w * 0.14,
      right: env.w * 0.86,
      baseDelay: 0.14,
      randDelay: 0.34,
      jitter: 30,
    });
  },
};

/** 第 4 幕 · 坚持：一年的沙粒纹理（366 / 365 个点） */
const streakArt: ArtEntry = {
  kind: 'streak',
  grainSize: 2.7,
  maxGrains: 30000,
  seed: 105,
  draw(c, { w, h, cx }) {
    const { year } = ctx();
    const s = Math.min(w * 0.0174, h * 0.031);
    const cols = 27;
    const rows = 7;
    const blockW = cols * s;
    const gap = h * 0.06;
    const totalH = rows * s * 2 + gap;
    const gx0 = cx - blockW / 2;
    const gy0 = h * 0.53 - totalH / 2;
    const half = 182;

    year.daily.forEach((logs, i) => {
      const blk = i < half ? 0 : 1;
      const bi = i - (blk ? half : 0);
      const col = Math.floor(bi / rows);
      const row = bi % rows;
      const x = gx0 + (col + 0.5) * s;
      const y = gy0 + blk * (rows * s + gap) + (row + 0.5) * s;
      const active = logs > 0;
      if (!active) {
        c.beginPath();
        c.arc(x, y, 3.4, 0, TAU);
        c.fillStyle = 'rgba(160,104,64,.72)';
        c.fill();
        return;
      }
      const intensity = clamp(logs / 12, 0.12, 1);
      const inStreak = i >= year.longestStart && i <= year.longestEnd;
      const r = 5.2 + intensity * 4.2 + (inStreak ? 0.8 : 0);
      if (inStreak) {
        const hg = c.createRadialGradient(x, y, 0, x, y, r * 2.1);
        hg.addColorStop(0, 'rgba(255,214,160,.3)');
        hg.addColorStop(1, 'rgba(255,214,160,0)');
        c.fillStyle = hg;
        c.beginPath();
        c.arc(x, y, r * 2.1, 0, TAU);
        c.fill();
      }
      if (i === year.bestDayI) {
        const hg = c.createRadialGradient(x, y, 0, x, y, r * 3.4);
        hg.addColorStop(0, 'rgba(255,178,104,.65)');
        hg.addColorStop(0.5, 'rgba(255,160,90,.25)');
        hg.addColorStop(1, 'rgba(255,160,90,0)');
        c.fillStyle = hg;
        c.beginPath();
        c.arc(x, y, r * 3.4, 0, TAU);
        c.fill();
      }
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      if (inStreak) {
        c.fillStyle = `rgba(255,232,196,${0.8 + intensity * 0.2})`;
      } else {
        c.fillStyle = `rgba(${Math.round(lerp(196, 242, intensity))},${Math.round(
          lerp(140, 198, intensity),
        )},${Math.round(lerp(90, 134, intensity))},${0.6 + intensity * 0.36})`;
      }
      c.fill();
      if (i === year.bestDayI) {
        c.beginPath();
        c.arc(x, y, r * 0.52, 0, TAU);
        c.fillStyle = '#fff8ec';
        c.fill();
      }
    });
  },
  plan(grains, rnd, env) {
    const s = Math.min(env.w * 0.0174, env.h * 0.031);
    const blockW = 27 * s;
    const gx0 = env.cx - blockW / 2;
    planRain(grains, rnd, env, {
      funnel: 0.5,
      jitter: 26,
      stagger: 0.9,
      durMin: 0.5,
      durRange: 0.45,
      delayFn(g) {
        // 按日期顺序落下：第 i 天的沙粒先到，像把这一年重新走过一遍
        const col = clamp(Math.floor((g.x - gx0) / s), 0, 26);
        const row = clamp(
          Math.floor(
            ((g.y - (env.h * 0.53 - (14 * s + env.h * 0.06) / 2)) % (7 * s + env.h * 0.06)) / s,
          ),
          0,
          6,
        );
        const approxDay = (g.y > env.h * 0.53 ? 182 : 0) + col * 7 + row;
        return clamp(approxDay / 365, 0, 1) * 1.95 + rnd() * 0.22;
      },
    });
  },
};

/** 第 5 幕 · 行动：任务完成率圆环 */
const tasksArt: ArtEntry = {
  kind: 'tasks',
  grainSize: 2.8,
  maxGrains: 20000,
  seed: 106,
  draw(c, { w, h, cx }) {
    const { data } = ctx();
    const rcx = cx;
    const rcy = h * 0.535;
    const R = Math.min(h * 0.19, w * 0.14);
    const lw = R * 0.2;
    const rate = clamp(data.tasks.rate, 0, 100) / 100;
    const a0 = -Math.PI / 2;
    const a1 = a0 + TAU * rate;
    c.save();
    c.lineCap = 'round';
    // 底环（未完成的部分）
    c.lineWidth = lw;
    c.strokeStyle = 'rgba(158,104,64,.36)';
    c.beginPath();
    c.arc(rcx, rcy, R, 0, TAU);
    c.stroke();
    // 进度弧的暖色辉光
    if (rate > 0.002) {
      c.filter = 'blur(18px)';
      c.strokeStyle = 'rgba(255,168,92,.36)';
      c.lineWidth = lw * 0.95;
      c.beginPath();
      c.arc(rcx, rcy, R, a0, a1);
      c.stroke();
      c.filter = 'none';
      // 进度弧
      const lg = c.createLinearGradient(rcx - R, rcy - R, rcx + R, rcy + R);
      lg.addColorStop(0, '#fff4de');
      lg.addColorStop(0.45, '#f2c98a');
      lg.addColorStop(1, '#c98850');
      c.strokeStyle = lg;
      c.lineWidth = lw;
      c.beginPath();
      c.arc(rcx, rcy, R, a0, a1);
      c.stroke();
    }
    c.restore();
    const size = Math.min(R * 0.72, h * 0.14);
    sandText(
      c,
      `${Math.round(data.tasks.rate)}%`,
      rcx,
      rcy + 2,
      `700 ${size}px ${PAL.serif}`,
      GRAD_BRIGHT,
      {
        size,
        glowBlur: 0.1,
      },
    );
  },
  plan(grains, rnd, env) {
    const rcx = env.cx;
    const rcy = env.h * 0.535;
    const R = Math.min(env.h * 0.19, env.w * 0.14);
    const halfBand = R * 0.1 + 8;
    planRain(grains, rnd, env, {
      funnel: 0.1,
      jitter: 38,
      durMin: 0.55,
      durRange: 0.5,
      delayFn(g) {
        const dist = Math.hypot(g.x - rcx, g.y - rcy);
        if (Math.abs(dist - R) <= halfBand) {
          let ang = Math.atan2(g.x - rcx, -(g.y - rcy));
          if (ang < 0) ang += TAU;
          return (ang / TAU) * 1.08 + rnd() * 0.2;
        }
        return 0.55 + rnd() * 0.62;
      },
    });
  },
};

/** 第 6 幕 · 另一面：不止于工作（三枚沙勋章） */
const sideArt: ArtEntry = {
  kind: 'side',
  grainSize: 2.75,
  maxGrains: 22000,
  seed: 107,
  draw(c, { w, h }) {
    const centers = [w * 0.22, w * 0.5, w * 0.78];
    const cy = h * 0.47;
    const r = Math.min(w * 0.068, h * 0.1);
    scatter(
      c,
      mulberry32(1701),
      w * 0.1,
      h * 0.28,
      w * 0.9,
      h * 0.62,
      80,
      ['#f6d7a5', '#d9a163', '#b88051'],
      1,
      2.3,
      0.3,
    );
    centers.forEach((x, i) => {
      const ringGrad = c.createLinearGradient(x - r, cy - r, x + r, cy + r);
      ringGrad.addColorStop(0, 'rgba(255,226,184,.66)');
      ringGrad.addColorStop(0.55, 'rgba(226,170,99,.42)');
      ringGrad.addColorStop(1, 'rgba(140,92,55,.34)');
      c.save();
      c.strokeStyle = ringGrad;
      c.lineWidth = Math.max(6, r * 0.08);
      c.beginPath();
      c.arc(x, cy, r, 0, TAU);
      c.stroke();
      c.restore();
      if (i === 0) drawChatIcon(c, x, cy, r);
      else if (i === 1) drawBookIcon(c, x, cy, r);
      else drawStarIcon(c, x, cy, r);
    });
  },
  plan(grains, rnd, env) {
    const centers = [env.w * 0.22, env.w * 0.5, env.w * 0.78];
    planRain(grains, rnd, env, { funnel: 0.14, jitter: 30, durMin: 0.5, durRange: 0.45 });
    // 三枚勋章各落各的沙流，从左到右依次成形
    for (const g of grains) {
      let gi = 0;
      let bd = Infinity;
      for (let i = 0; i < 3; i++) {
        const d = Math.abs(g.x - centers[i]);
        if (d < bd) {
          bd = d;
          gi = i;
        }
      }
      const c = centers[gi];
      g.delay = gi * 0.24 + rnd() * 0.62;
      g.sx = c + (g.x - c) * 0.2 + (rnd() - 0.5) * 34;
      g.sy = -20 - rnd() * 18;
      g.cx = (g.sx + g.x) / 2 + (rnd() - 0.5) * 34;
      g.cy = g.sy + (g.y - g.sy) * 0.46;
    }
  },
};

/** 第 7 幕 · 年度关键词（沙下显影） */
const keywordArt: ArtEntry = {
  kind: 'keyword',
  grainSize: 2.9,
  maxGrains: 22000,
  seed: 108,
  draw(c, { w, h, cx }) {
    const { data } = ctx();
    const rnd = mulberry32(1801);
    const y = h * 0.475;
    const keyword = data.persona.keyword;
    const chars = Math.max(1, Array.from(keyword).length);
    const base = Math.min(w * 0.152, h * 0.215, 210);
    // 英文关键词更长：按字符数收一点字号，保持和中文三字版相近的视觉宽度
    const size = base * clamp(3.2 / chars, 0.6, 1);
    c.font = `700 ${size}px ${PAL.kai}`;
    const textW = Math.max(size, c.measureText(keyword).width);
    const R = Math.max(size * 1.05, textW * 0.62);

    // 暖色光晕
    const g = c.createRadialGradient(cx, y, 0, cx, y, Math.min(w * 0.3, h * 0.42));
    g.addColorStop(0, 'rgba(255,172,96,.3)');
    g.addColorStop(0.55, 'rgba(255,160,90,.1)');
    g.addColorStop(1, 'rgba(255,160,90,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // 手绘弧环
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(242,201,138,.38)';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(cx, y, R, -Math.PI * 0.9, -Math.PI * 0.16);
    c.stroke();
    c.strokeStyle = 'rgba(226,170,99,.26)';
    c.lineWidth = 4;
    c.beginPath();
    c.arc(cx, y, R, Math.PI * 0.06, Math.PI * 0.36);
    c.stroke();
    c.restore();
    // 关键词
    sandText(c, keyword, cx, y, `700 ${size}px ${PAL.kai}`, GRAD_BRIGHT, {
      size,
      glowBlur: 0.1,
      glowColor: 'rgba(255,170,92,.42)',
    });
    // 飞白下划
    const uy = y + size * 0.62;
    const half = chars <= 3 ? size * 0.84 : textW * 0.48;
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(cx - half, uy);
    c.bezierCurveTo(cx - half * 0.36, uy - 6, cx + half * 0.43, uy + 7, cx + half * 1.05, uy - 3);
    c.strokeStyle = 'rgba(255,226,184,.8)';
    c.lineWidth = 8;
    c.stroke();
    c.restore();
    const sx = Math.max(size * 1.25, textW * 0.62);
    scatter(
      c,
      rnd,
      cx - sx,
      y - size * 0.82,
      cx + sx,
      y + size * 0.98,
      150,
      ['#fff0d4', '#f2c98a', '#c99058'],
      1.1,
      2.6,
      0.5,
    );
  },
  plan(grains, rnd, env) {
    planRain(grains, rnd, env, { stagger: 1.35, funnel: 0.16, jitter: 44 });
  },
};

/** 第 8 幕 · 收束：每一步都算数 */
const finaleArt: ArtEntry = {
  kind: 'finale',
  grainSize: 2.9,
  maxGrains: 28000,
  seed: 109,
  draw(c, { w, h, cx }) {
    const { finalePhrase, lang } = ctx();
    const rnd = mulberry32(1901);
    const size =
      lang === 'en' ? Math.min(w * 0.086, h * 0.14, 128) : Math.min(w * 0.104, h * 0.152, 142);
    const y = h * 0.39;
    const g = c.createRadialGradient(cx, y, 0, cx, y, Math.min(w * 0.34, h * 0.4));
    g.addColorStop(0, 'rgba(255,172,96,.24)');
    g.addColorStop(0.6, 'rgba(255,160,90,.07)');
    g.addColorStop(1, 'rgba(255,160,90,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const fontFamily = lang === 'en' ? PAL.serif : PAL.kai;
    sandText(c, finalePhrase, cx, y, `700 ${size}px ${fontFamily}`, GRAD_BRIGHT, {
      size,
      glowBlur: 0.1,
    });
    // 三层沙丘
    dunePath(c, w, h, h * 0.675, h * 0.03, 0.4);
    c.fillStyle = vgrad(c, h * 0.64, h, [
      [0, 'rgba(196,134,80,.62)'],
      [0.5, 'rgba(130,84,52,.5)'],
      [1, 'rgba(72,46,28,.35)'],
    ]);
    c.fill();
    dunePath(c, w, h, h * 0.735, h * 0.042, 2.25);
    c.fillStyle = vgrad(c, h * 0.69, h, [
      [0, 'rgba(232,172,108,.78)'],
      [0.45, 'rgba(166,108,64,.66)'],
      [1, 'rgba(82,54,34,.55)'],
    ]);
    c.fill();
    dunePath(c, w, h, h * 0.805, h * 0.05, 4.1);
    c.fillStyle = vgrad(c, h * 0.75, h, [
      [0, 'rgba(248,206,148,.86)'],
      [0.4, 'rgba(184,122,72,.8)'],
      [1, 'rgba(74,48,30,.82)'],
    ]);
    c.fill();
    // 沙脊上的飞沙
    scatter(
      c,
      rnd,
      w * 0.04,
      h * 0.56,
      w * 0.96,
      h * 0.76,
      240,
      ['#fff0d4', '#f5cf98', '#e2aa63'],
      1.0,
      2.4,
      0.5,
    );
  },
  plan(grains, rnd, env) {
    planRain(grains, rnd, env, {
      funnel: 0.24,
      jitter: 50,
      durMin: 0.55,
      durRange: 0.55,
      delayFn(g) {
        const up = 1 - clamp(g.y / env.h, 0, 1); // 字先落，沙丘随后
        return up * 0.72 + rnd() * 1.05;
      },
    });
  },
};

/** 全部九幕（顺序即播放顺序） */
export const ANNUAL_ART: ArtEntry[] = [
  coverArt,
  logsArt,
  monthsArt,
  categoriesArt,
  streakArt,
  tasksArt,
  sideArt,
  keywordArt,
  finaleArt,
];

export { PAL, GRAD_BRIGHT as BRIGHT_STOPS };
