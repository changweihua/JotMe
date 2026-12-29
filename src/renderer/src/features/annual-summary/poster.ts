/**
 * 年度总结 · 终章海报（1080 × 1920）
 *
 * 纯 canvas 绘制，不依赖 DOM；输出可直接 `toBlob` 下载。
 * 海报固定使用「晴空」浅色调色板（与 JotMe 工作台一致），带关键词胶囊与数据指标。
 */
import {
  ANNUAL_ART,
  PAL,
  runWithArtContext,
  sandText,
  scatter,
  roundRectPath,
  planRain,
} from './art';
import type { AnnualCopy } from './copy';
import type { AnnualViewModel } from './model';
import {
  DEFAULT_ANNUAL_TOKENS,
  buildAnnualPalette,
  keywordToneColors,
  type AnnualThemeTokens,
} from './palette';
import type { ArtContext, ArtEnv, Grain } from './types';
import { TAU, clamp, mulberry32 } from './utils';

const PW = 1080;
const PH = 1920;
const UI_FONT = '"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
const INK = '#1e293b';
const SUB = '#64748b';
const MUTED = '#94a3b8';

export interface PosterInput {
  model: AnnualViewModel;
  copy: AnnualCopy;
  artContext: ArtContext;
  /** 主题色 token（可选，默认晴空蓝） */
  tokens?: AnnualThemeTokens;
}

/** 逐字绘制带字距的居中文本；超过 maxWidth 时自动收紧字距并等比缩字号 */
function drawFitted(
  p: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  font: string,
  spacing: number,
  maxWidth: number,
): void {
  p.save();
  p.font = font;
  p.textBaseline = 'alphabetic';
  p.textAlign = 'left';
  const chars = Array.from(text);
  const sizeMatch = /(\d+(?:\.\d+)?)px/.exec(font);
  const fontSize = sizeMatch ? Number(sizeMatch[1]) : 16;
  let sp = spacing;
  const measure = () => {
    const widths = chars.map((ch) => p.measureText(ch).width);
    const sum = widths.reduce((acc, w) => acc + w, 0);
    const total = sum + sp * Math.max(0, chars.length - 1);
    return { widths, sum, total };
  };
  let m = measure();
  if (m.total > maxWidth && chars.length > 1) {
    sp = Math.max(0, (maxWidth - m.sum) / (chars.length - 1));
    m = measure();
  }
  if (m.total > maxWidth && m.sum > 0) {
    const scale = maxWidth / m.total;
    const next = Math.max(8, Math.round(fontSize * scale * 10) / 10);
    p.font = font.replace(/(\d+(?:\.\d+)?)px/, `${next}px`);
    sp = Math.max(0, sp * scale);
    m = measure();
  }
  let x = cx - m.total / 2;
  chars.forEach((ch, i) => {
    p.fillText(ch, x, y);
    x += m.widths[i] + sp;
  });
  p.restore();
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 像素采样为沙粒（与引擎采样一致，供静态霜化沙画使用） */
function sampleStaticGrains(
  img: ImageData,
  w: number,
  h: number,
  grainSize: number,
  maxGrains: number,
  seed: number,
): Grain[] {
  const tw = img.width;
  const th = img.height;
  const d = img.data;
  const cols = Math.max(1, Math.floor(w / grainSize));
  const rows = Math.max(1, Math.floor(h / grainSize));
  const cw = w / cols;
  const ch = h / rows;
  let list: Grain[] = [];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const ix = Math.min(tw - 1, Math.floor(((col + 0.5) / cols) * tw));
      const iy = Math.min(th - 1, Math.floor(((r + 0.5) / rows) * th));
      const k = (iy * tw + ix) * 4;
      const a = d[k + 3] / 255;
      if (a < 0.2 + Math.random() * 0.24) continue;
      list.push({
        x: (col + 0.5) * cw + (Math.random() - 0.5) * cw * 0.5,
        y: (r + 0.5) * ch + (Math.random() - 0.5) * ch * 0.5,
        r: d[k],
        g: d[k + 1],
        b: d[k + 2],
        a,
        rr: grainSize * 0.4 + Math.random() * grainSize * 0.22,
        ang: Math.random() * TAU,
        alpha: 0.74 + Math.random() * 0.26,
        delay: 0,
        dur: 0.6,
        sx: w / 2,
        sy: -30,
        cx: w / 2,
        cy: h * 0.3,
        ox: 0,
        oy: 0,
        done: false,
      });
    }
  }
  if (list.length > maxGrains) {
    const rnd = mulberry32(seed * 13 + 5);
    for (let k = list.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1));
      const tmp = list[k];
      list[k] = list[j];
      list[j] = tmp;
    }
    list = list.slice(0, maxGrains);
  }
  return list;
}

function stampStaticGrain(p: CanvasRenderingContext2D, g: Grain, light: boolean): void {
  const s = g.rr;
  p.save();
  p.translate(g.x, g.y);
  p.rotate(g.ang);
  p.fillStyle = `rgba(${g.r | 0},${g.g | 0},${g.b | 0},${(g.a * g.alpha).toFixed(3)})`;
  p.fillRect(-s, -s * 0.78, s * 2, s * 1.56);
  if (light) {
    // 浅色底上用白色细粒给沙粒一点晶体高光
    p.fillStyle = `rgba(255,255,255,${(0.22 * g.a).toFixed(3)})`;
    p.fillRect(-s * 0.62, -s * 0.66, s * 0.72, s * 0.56);
  }
  p.restore();
}

/** 把一段绘制函数的结果采样为静态沙画（用于海报） */
function staticFromDraw(
  drawFn: (t: CanvasRenderingContext2D, env: ArtEnv) => void,
  w: number,
  h: number,
  grainSize: number,
  maxGrains: number,
  seed: number,
  fade: number | undefined,
  light: boolean,
): HTMLCanvasElement {
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const t = tmp.getContext('2d', { willReadFrequently: true });
  if (!t) throw new Error('无法创建海报采样画布');
  drawFn(t, { w, h, cx: w / 2, cy: h / 2 });
  const img = t.getImageData(0, 0, w, h);
  const grains = sampleStaticGrains(img, w, h, grainSize, maxGrains, seed);
  if (fade) {
    // 把矩形画布的边缘揉开，避免海报上出现硬边沙块
    const smooth = (v: number) => {
      const u = clamp(v, 0, 1);
      return u * u * (3 - 2 * u);
    };
    for (const g of grains) {
      const fx = Math.min(1, Math.min(g.x, w - g.x) / (w * 0.17));
      const fy = Math.min(1, Math.min(g.y, h - g.y) / (h * 0.24));
      g.a *= fade * smooth(fx) * smooth(fy);
      g.alpha = 1;
    }
  }
  const rnd = mulberry32(seed * 31 + 7);
  planRain(grains, rnd, { w, h, cx: w / 2, cy: h / 2 }, { funnel: 0.2, jitter: 40 });
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const p = c.getContext('2d');
  if (p) for (const g of grains) stampStaticGrain(p, g, light);
  return c;
}

/** 海报上的关键词沙书（主关键词，沙粒化呈现） */
function posterKeywordDraw(
  t: CanvasRenderingContext2D,
  { h, cx }: ArtEnv,
  ctx: ArtContext,
  keyword: string,
  sizeBase: number,
): void {
  const rnd = mulberry32(8801);
  const pal = ctx.palette;
  const chars = Math.max(1, Array.from(keyword).length);
  const size = sizeBase * clamp(3.2 / chars, 0.6, 1);
  const y = h * 0.5;
  t.font = `700 ${size}px ${PAL.kai}`;
  const textW = Math.max(size, t.measureText(keyword).width);
  const rx = Math.max(size * 1.7, textW * 0.62);
  t.save();
  t.lineCap = 'round';
  t.strokeStyle = pal.arc;
  t.lineWidth = 5;
  t.beginPath();
  t.ellipse(cx, y, rx, size * 0.94, 0, -Math.PI * 0.9, -Math.PI * 0.14);
  t.stroke();
  t.strokeStyle = pal.arcSoft;
  t.lineWidth = 4;
  t.beginPath();
  t.ellipse(cx, y, rx, size * 0.94, 0, Math.PI * 0.06, Math.PI * 0.34);
  t.stroke();
  t.restore();
  sandText(t, keyword, cx, y, `700 ${size}px ${PAL.kai}`, pal.accent, {
    size,
    glowBlur: 0.1,
    glowColor: pal.heroGlow,
  });
  const uy = y + size * 0.64;
  const half = chars <= 3 ? size * 1.2 : textW * 0.48;
  t.save();
  t.lineCap = 'round';
  t.beginPath();
  t.moveTo(cx - half, uy);
  t.bezierCurveTo(cx - half * 0.32, uy - 8, cx + half * 0.38, uy + 9, cx + half * 1.03, uy - 4);
  t.strokeStyle = pal.underline;
  t.lineWidth = 8;
  t.stroke();
  t.restore();
  const sx = Math.max(size * 1.8, textW * 0.6);
  scatter(
    t,
    rnd,
    cx - sx,
    y - size * 0.82,
    cx + sx,
    y + size * 1.0,
    110,
    pal.scatter,
    1.2,
    2.8,
    0.5,
  );
}

/** 次级关键词胶囊：按行居中排布（最多两行，超出省略） */
function drawKeywordPills(
  p: CanvasRenderingContext2D,
  labels: string[],
  tones: Array<'accent' | 'violet' | 'emerald' | 'amber' | 'rose'>,
  centerY: number,
  tokens: AnnualThemeTokens,
): void {
  if (labels.length === 0) return;
  const font = `600 24px ${UI_FONT}`;
  p.save();
  p.font = font;
  p.textBaseline = 'middle';
  p.textAlign = 'left';
  const padX = 24;
  const h = 50;
  const gap = 16;
  const maxW = 900;
  const items = labels.map((label, i) => {
    const w = p.measureText(label).width + padX * 2;
    return { label, w, tone: tones[i] ?? 'accent' };
  });
  // 分行
  const rows: (typeof items)[] = [];
  let row: typeof items = [];
  let rowW = 0;
  for (const it of items) {
    const nextW = rowW === 0 ? it.w : rowW + gap + it.w;
    if (nextW > maxW && row.length > 0) {
      rows.push(row);
      row = [it];
      rowW = it.w;
    } else {
      row.push(it);
      rowW = nextW;
    }
  }
  if (row.length > 0) rows.push(row);
  const visible = rows.slice(0, 2);
  visible.forEach((r, rowIdx) => {
    const total = r.reduce((acc, it) => acc + it.w, 0) + gap * (r.length - 1);
    let x = PW / 2 - total / 2;
    const y = centerY + rowIdx * (h + 14);
    for (const it of r) {
      const c = keywordToneColors(it.tone, tokens);
      const [fr, fg, fb] = hexToRgb(c.from);
      roundRectPath(p, x, y - h / 2, it.w, h, h / 2);
      p.fillStyle = `rgba(${fr},${fg},${fb},0.10)`;
      p.fill();
      p.save();
      p.strokeStyle = `rgba(${fr},${fg},${fb},0.32)`;
      p.lineWidth = 1.5;
      p.stroke();
      p.restore();
      p.fillStyle = c.from;
      p.fillText(it.label, x + padX, y + 1);
      x += it.w + gap;
    }
  });
  p.restore();
}

/** 绘制海报（纯函数式，不触碰模块外状态） */
export function buildPosterCanvas(input: PosterInput): HTMLCanvasElement {
  const { model, copy } = input;
  const { data, yearInfo, fmt } = model;
  const tokens = input.tokens ?? input.artContext.tokens ?? DEFAULT_ANNUAL_TOKENS;
  const lightPalette = buildAnnualPalette('light', tokens);
  const posterContext: ArtContext = { ...input.artContext, palette: lightPalette, tokens };
  return runWithArtContext(posterContext, () => {
    const c = document.createElement('canvas');
    c.width = PW;
    c.height = PH;
    const p = c.getContext('2d');
    if (!p) throw new Error('无法创建海报画布');
    const rnd = mulberry32(9901);
    const pal = lightPalette;
    const delta = data.logs.deltaPct;
    const top = data.categories.length > 0 ? data.categories[0] : null;
    const pst = copy.poster;
    const accent = pal.accent[0][1];
    const accentMid = pal.accent[1][1];
    const violet = pal.accent[2][1];

    /* 底色：浅色玻璃感 */
    const bg = p.createLinearGradient(0, 0, PW * 0.35, PH);
    bg.addColorStop(0, pal.bg[0]);
    bg.addColorStop(0.5, pal.bg[1]);
    bg.addColorStop(1, pal.bg[2]);
    p.fillStyle = bg;
    p.fillRect(0, 0, PW, PH);
    let rg = p.createRadialGradient(140, 300, 0, 140, 300, 720);
    rg.addColorStop(0, pal.auraA);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    p.fillStyle = rg;
    p.fillRect(0, 0, PW, PH);
    rg = p.createRadialGradient(980, 1080, 0, 980, 1080, 640);
    rg.addColorStop(0, pal.auraB);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    p.fillStyle = rg;
    p.fillRect(0, 0, PW, PH);
    rg = p.createRadialGradient(160, 1680, 0, 160, 1680, 560);
    rg.addColorStop(0, 'rgba(196,181,253,.22)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    p.fillStyle = rg;
    p.fillRect(0, 0, PW, PH);
    // 细噪点
    for (let k = 0; k < 3800; k++) {
      const x = rnd() * PW;
      const y = rnd() * PH;
      const s = 0.8 + rnd() * 2.2;
      p.fillStyle =
        rnd() > 0.5
          ? `rgba(99,102,241,${(0.02 + rnd() * 0.05).toFixed(3)})`
          : `rgba(255,255,255,${(0.2 + rnd() * 0.35).toFixed(3)})`;
      p.fillRect(x, y, s, s * 0.8);
    }
    // 彩色星尘
    for (let k = 0; k < 150; k++) {
      const x = rnd() * PW;
      const y = rnd() * PH;
      const s = 0.9 + rnd() * 2.4;
      const tone = pal.scatter[Math.floor(rnd() * pal.scatter.length)] ?? '#93c5fd';
      const [sr, sg, sb] = hexToRgb(tone);
      p.fillStyle = `rgba(${sr},${sg},${sb},${(0.2 + rnd() * 0.45).toFixed(3)})`;
      p.beginPath();
      p.arc(x, y, s * 0.6, 0, TAU);
      p.fill();
    }

    /* 玻璃卡片外框 */
    p.save();
    roundRectPath(p, 34, 34, PW - 68, PH - 68, 44);
    p.fillStyle = 'rgba(255,255,255,.5)';
    p.fill();
    p.strokeStyle = 'rgba(255,255,255,.9)';
    p.lineWidth = 2;
    p.stroke();
    roundRectPath(p, 46, 46, PW - 92, PH - 92, 36);
    p.strokeStyle = pal.lineSoft;
    p.lineWidth = 1.5;
    p.stroke();
    p.restore();

    /* 页眉 */
    p.fillStyle = accent;
    p.textAlign = 'center';
    p.textBaseline = 'alphabetic';
    drawFitted(p, pst.kicker(data.year), PW / 2, 106, `600 26px ${UI_FONT}`, 7, 900);
    // 标题：深墨 → 晴空蓝 → 紫
    const tg = p.createLinearGradient(0, 130, 0, 232);
    tg.addColorStop(0, '#1e293b');
    tg.addColorStop(0.5, accent);
    tg.addColorStop(1, violet);
    p.fillStyle = tg;
    const titleFont = model.lang === 'en' ? `700 96px ${PAL.serif}` : `700 104px ${PAL.kai}`;
    drawFitted(p, pst.title, PW / 2, 220, titleFont, model.lang === 'en' ? 6 : 10, 920);
    p.fillStyle = SUB;
    drawFitted(
      p,
      pst.subtitle,
      PW / 2,
      276,
      `400 ${model.lang === 'en' ? 22 : 25}px ${UI_FONT}`,
      model.lang === 'en' ? 1.5 : 4,
      920,
    );

    /* 年份沙画（浅色沙粒） */
    const coverArt = ANNUAL_ART.find((a) => a.kind === 'cover') ?? ANNUAL_ART[0];
    const yearC = staticFromDraw(
      (t, env) => coverArt.draw(t, env),
      920,
      480,
      2.5,
      32000,
      5101,
      0.95,
      true,
    );
    p.drawImage(yearC, 80, 286);

    /* 分隔线 */
    const line = (y: number) => {
      const lg = p.createLinearGradient(100, 0, PW - 100, 0);
      lg.addColorStop(0, 'rgba(99,102,241,0)');
      lg.addColorStop(0.2, pal.line);
      lg.addColorStop(0.8, pal.line);
      lg.addColorStop(1, 'rgba(99,102,241,0)');
      p.fillStyle = lg;
      p.fillRect(100, y, PW - 200, 1.5);
      return lg;
    };
    line(796);

    /* 数据格：2 行 × 3 列 */
    const labels = pst.metrics({ top });
    const values = [
      fmt(data.logs.total),
      String(data.logs.activeDays),
      String(yearInfo.longest),
      String(data.tasks.completed),
      `${Math.round(data.tasks.rate)}%`,
      top ? `${top.share}%` : '—',
    ];
    const colX = [220, 540, 860];
    const rows = [
      { num: 884, lab: 926 },
      { num: 982, lab: 1024 },
    ];
    p.textAlign = 'center';
    p.textBaseline = 'alphabetic';
    for (let i = 0; i < 6; i++) {
      const x = colX[i % 3];
      const r = rows[Math.floor(i / 3)];
      const catStops = pal.cats[i % pal.cats.length] ?? pal.accent;
      p.fillStyle = catStops[1]?.[1] ?? accentMid;
      p.font = `700 58px ${PAL.serif}`;
      p.fillText(values[i], x, r.num);
      p.fillStyle = SUB;
      drawFitted(p, labels[i] ?? '', x, r.lab, `400 22px ${UI_FONT}`, 2, 300);
    }
    p.fillStyle = pal.lineSoft;
    for (const x of [380, 700]) p.fillRect(x, 842, 1.5, 216);
    line(1086);

    /* 年度关键词（主关键词 + 释义 + 次级关键词胶囊 + 人物标签） */
    const primary = data.keywords[0];
    const primaryLabel = primary?.label ?? data.persona.keyword;
    const primaryMeaning = primary?.meaning ?? data.persona.meaning;
    const secondary = data.keywords.slice(1);
    p.fillStyle = accent;
    drawFitted(p, pst.keywordLabel, PW / 2, 1132, `600 23px ${UI_FONT}`, 8, 900);
    const kg = p.createRadialGradient(PW / 2, 1240, 0, PW / 2, 1240, 360);
    kg.addColorStop(0, pal.heroGlow);
    kg.addColorStop(0.6, 'rgba(129,140,248,.08)');
    kg.addColorStop(1, 'rgba(129,140,248,0)');
    p.fillStyle = kg;
    p.fillRect(120, 1100, PW - 240, 320);
    const kwC = staticFromDraw(
      (t, env) => posterKeywordDraw(t, env, posterContext, primaryLabel, 124),
      920,
      250,
      2.5,
      20000,
      5202,
      undefined,
      true,
    );
    p.drawImage(kwC, 80, 1142);
    p.fillStyle = INK;
    drawFitted(
      p,
      pst.meaningEnvelope(primaryMeaning),
      PW / 2,
      1448,
      `600 ${model.lang === 'en' ? 29 : 33}px ${PAL.serif}`,
      model.lang === 'en' ? 1 : 4,
      900,
    );
    if (secondary.length > 0) {
      const labels2 = secondary.map((k) => k.label);
      const tones2 = secondary.map((k) => k.tone);
      drawKeywordPills(p, labels2, tones2, 1508, tokens);
    }
    p.fillStyle = MUTED;
    drawFitted(
      p,
      data.persona.chips.join(pst.chipSeparator),
      PW / 2,
      secondary.length > 0 ? 1612 : 1500,
      `500 22px ${UI_FONT}`,
      2,
      900,
    );
    line(1652);

    /* 页脚 */
    const fg = p.createLinearGradient(0, 1700, 0, 1770);
    fg.addColorStop(0, '#1e293b');
    fg.addColorStop(1, accent);
    p.fillStyle = fg;
    drawFitted(
      p,
      pst.footerBig,
      PW / 2,
      1742,
      model.lang === 'en' ? `700 50px ${PAL.serif}` : `700 54px ${PAL.kai}`,
      model.lang === 'en' ? 4 : 8,
      900,
    );
    p.fillStyle = SUB;
    drawFitted(
      p,
      pst.footerSmall({
        total: fmt(data.logs.total),
        activeDays: data.logs.activeDays,
        completed: data.tasks.completed,
      }),
      PW / 2,
      1794,
      `400 ${model.lang === 'en' ? 19 : 20}px ${UI_FONT}`,
      1.5,
      920,
    );
    p.fillStyle = accent;
    p.globalAlpha = 0.75;
    drawFitted(p, pst.footerBrand(data.year, delta), PW / 2, 1840, `600 18px ${UI_FONT}`, 6, 920);
    p.globalAlpha = 1;

    return c;
  });
}
