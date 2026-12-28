/**
 * 年度总结 · 终章海报（1080 × 1920）
 *
 * 纯 canvas 绘制，不依赖 DOM；输出可直接 `toBlob` 下载。
 * 文案与数据分别来自本地化 copy 与整型后的年度模型。
 */
import {
  ANNUAL_ART,
  PAL,
  runWithArtContext,
  sandText,
  scatter,
  roundRectPath,
  GRAD_BRIGHT,
  planRain,
} from './art';
import type { AnnualCopy } from './copy';
import type { AnnualViewModel } from './model';
import type { ArtContext, ArtEnv, Grain } from './types';
import { TAU, clamp, mulberry32 } from './utils';

const PW = 1080;
const PH = 1920;
const UI_FONT = '"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';

export interface PosterInput {
  model: AnnualViewModel;
  copy: AnnualCopy;
  artContext: ArtContext;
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

function stampStaticGrain(p: CanvasRenderingContext2D, g: Grain): void {
  const s = g.rr;
  p.save();
  p.translate(g.x, g.y);
  p.rotate(g.ang);
  p.fillStyle = `rgba(${g.r | 0},${g.g | 0},${g.b | 0},${(g.a * g.alpha).toFixed(3)})`;
  p.fillRect(-s, -s * 0.78, s * 2, s * 1.56);
  p.fillStyle = `rgba(255,246,232,${(0.1 * g.a).toFixed(3)})`;
  p.fillRect(-s * 0.62, -s * 0.66, s * 0.72, s * 0.56);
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
  fade?: number,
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
  if (p) for (const g of grains) stampStaticGrain(p, g);
  return c;
}

/** 海报上的关键词沙书（不含大光晕，光晕直接画在海报底色上） */
function posterKeywordDraw(
  t: CanvasRenderingContext2D,
  { w, h, cx }: ArtEnv,
  ctx: ArtContext,
): void {
  const rnd = mulberry32(8801);
  const keyword = ctx.data.persona.keyword;
  const chars = Math.max(1, Array.from(keyword).length);
  const size = 150 * clamp(3.2 / chars, 0.6, 1);
  const y = h * 0.46;
  t.font = `700 ${size}px ${PAL.kai}`;
  const textW = Math.max(size, t.measureText(keyword).width);
  const rx = Math.max(size * 1.86, textW * 0.64);
  t.save();
  t.lineCap = 'round';
  t.strokeStyle = 'rgba(242,201,138,.42)';
  t.lineWidth = 6;
  t.beginPath();
  t.ellipse(cx, y, rx, size * 0.96, 0, -Math.PI * 0.9, -Math.PI * 0.12);
  t.stroke();
  t.strokeStyle = 'rgba(226,170,99,.28)';
  t.lineWidth = 4;
  t.beginPath();
  t.ellipse(cx, y, rx, size * 0.96, 0, Math.PI * 0.06, Math.PI * 0.34);
  t.stroke();
  t.restore();
  sandText(t, keyword, cx, y, `700 ${size}px ${PAL.kai}`, GRAD_BRIGHT, {
    size,
    glowBlur: 0.1,
    glowColor: 'rgba(255,170,92,.42)',
  });
  const uy = y + size * 0.64;
  const half = chars <= 3 ? size * 1.3 : textW * 0.5;
  t.save();
  t.lineCap = 'round';
  t.beginPath();
  t.moveTo(cx - half, uy);
  t.bezierCurveTo(cx - half * 0.32, uy - 8, cx + half * 0.38, uy + 9, cx + half * 1.03, uy - 4);
  t.strokeStyle = 'rgba(255,226,184,.84)';
  t.lineWidth = 9;
  t.stroke();
  t.restore();
  const sx = Math.max(size * 2, textW * 0.6);
  scatter(
    t,
    rnd,
    cx - sx,
    y - size * 0.86,
    cx + sx,
    y + size * 1.06,
    130,
    ['#fff0d4', '#f2c98a', '#c99058'],
    1.2,
    2.8,
    0.55,
  );
  void w;
}

/** 绘制海报（纯函数式，不触碰模块外状态） */
export function buildPosterCanvas(input: PosterInput): HTMLCanvasElement {
  const { model, copy } = input;
  const { data, yearInfo, fmt } = model;
  return runWithArtContext(input.artContext, () => {
    const c = document.createElement('canvas');
    c.width = PW;
    c.height = PH;
    const p = c.getContext('2d');
    if (!p) throw new Error('无法创建海报画布');
    const rnd = mulberry32(9901);
    const delta = data.logs.deltaPct;
    const top = data.categories.length > 0 ? data.categories[0] : null;
    const pst = copy.poster;

    /* 底色 */
    const bg = p.createLinearGradient(0, 0, 0, PH);
    bg.addColorStop(0, '#1c120b');
    bg.addColorStop(0.42, '#2a1a10');
    bg.addColorStop(1, '#100a07');
    p.fillStyle = bg;
    p.fillRect(0, 0, PW, PH);
    let rg = p.createRadialGradient(PW / 2, 540, 0, PW / 2, 540, 660);
    rg.addColorStop(0, 'rgba(255,168,96,.22)');
    rg.addColorStop(0.6, 'rgba(255,168,96,.06)');
    rg.addColorStop(1, 'rgba(255,168,96,0)');
    p.fillStyle = rg;
    p.fillRect(0, 0, PW, PH);
    rg = p.createRadialGradient(PW / 2, 1360, 0, PW / 2, 1360, 540);
    rg.addColorStop(0, 'rgba(242,201,138,.15)');
    rg.addColorStop(1, 'rgba(242,201,138,0)');
    p.fillStyle = rg;
    p.fillRect(0, 0, PW, PH);
    // 底噪
    for (let k = 0; k < 4200; k++) {
      const x = rnd() * PW;
      const y = rnd() * PH;
      const s = 0.8 + rnd() * 2.2;
      p.fillStyle =
        rnd() > 0.5
          ? `rgba(246,214,165,${(0.02 + rnd() * 0.08).toFixed(3)})`
          : `rgba(0,0,0,${(0.06 + rnd() * 0.12).toFixed(3)})`;
      p.fillRect(x, y, s, s * 0.8);
    }
    // 星尘
    for (let k = 0; k < 170; k++) {
      const x = rnd() * PW;
      const y = rnd() * PH;
      const s = 0.9 + rnd() * 2.6;
      p.fillStyle = `rgba(246,208,150,${(0.12 + rnd() * 0.34).toFixed(3)})`;
      p.beginPath();
      p.arc(x, y, s * 0.6, 0, TAU);
      p.fill();
    }
    // 暗角
    const vg = p.createRadialGradient(PW / 2, PH / 2, 430, PW / 2, PH / 2, 1120);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.42)');
    p.fillStyle = vg;
    p.fillRect(0, 0, PW, PH);

    /* 外框 */
    p.save();
    p.strokeStyle = 'rgba(255,226,184,.18)';
    p.lineWidth = 2;
    roundRectPath(p, 34, 34, PW - 68, PH - 68, 30);
    p.stroke();
    p.restore();

    /* 页眉 */
    p.fillStyle = '#e8bd82';
    p.font = `500 26px ${UI_FONT}`;
    drawFitted(p, pst.kicker(data.year), PW / 2, 108, `500 26px ${UI_FONT}`, 7, 920);
    // 标题
    const tg = p.createLinearGradient(0, 130, 0, 236);
    tg.addColorStop(0, '#fff4e0');
    tg.addColorStop(0.5, '#f4d19c');
    tg.addColorStop(1, '#dba468');
    p.fillStyle = tg;
    const titleFont = model.lang === 'en' ? `700 96px ${PAL.serif}` : `700 106px ${PAL.kai}`;
    drawFitted(p, pst.title, PW / 2, 224, titleFont, model.lang === 'en' ? 6 : 10, 940);
    p.fillStyle = '#e0c8a5';
    drawFitted(
      p,
      pst.subtitle,
      PW / 2,
      282,
      `400 ${model.lang === 'en' ? 22 : 25}px ${UI_FONT}`,
      model.lang === 'en' ? 1.5 : 4,
      940,
    );

    /* 年份沙画 */
    const coverArt = ANNUAL_ART.find((a) => a.kind === 'cover') ?? ANNUAL_ART[0];
    const yearC = staticFromDraw(
      (t, env) => coverArt.draw(t, env),
      920,
      500,
      2.5,
      32000,
      5101,
      0.9,
    );
    p.drawImage(yearC, 80, 300);

    /* 分隔线 */
    const line = (y: number) => {
      const lg = p.createLinearGradient(100, 0, PW - 100, 0);
      lg.addColorStop(0, 'rgba(255,226,184,0)');
      lg.addColorStop(0.2, 'rgba(255,226,184,.26)');
      lg.addColorStop(0.8, 'rgba(255,226,184,.26)');
      lg.addColorStop(1, 'rgba(255,226,184,0)');
      p.fillStyle = lg;
      p.fillRect(100, y, PW - 200, 1.5);
    };
    line(838);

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
      { num: 924, lab: 964 },
      { num: 1038, lab: 1078 },
    ];
    for (let i = 0; i < 6; i++) {
      const x = colX[i % 3];
      const r = rows[Math.floor(i / 3)];
      p.fillStyle = '#f6d9a8';
      p.textAlign = 'center';
      p.textBaseline = 'alphabetic';
      p.font = `600 56px ${PAL.serif}`;
      p.fillText(values[i], x, r.num);
      p.fillStyle = '#c9ad86';
      drawFitted(p, labels[i] ?? '', x, r.lab, `400 22px ${UI_FONT}`, 2, 300);
    }
    // 竖向细分隔
    p.fillStyle = 'rgba(255,226,184,.12)';
    for (const x of [380, 700]) p.fillRect(x, 884, 1.5, 226);
    line(1142);

    /* 年度关键词 */
    p.fillStyle = '#e8bd82';
    drawFitted(p, pst.keywordLabel, PW / 2, 1198, `500 23px ${UI_FONT}`, 8, 920);
    const kg = p.createRadialGradient(PW / 2, 1362, 0, PW / 2, 1362, 380);
    kg.addColorStop(0, 'rgba(255,172,96,.24)');
    kg.addColorStop(0.6, 'rgba(255,172,96,.07)');
    kg.addColorStop(1, 'rgba(255,172,96,0)');
    p.fillStyle = kg;
    p.fillRect(0, 1180, PW, 420);
    const kwC = staticFromDraw(
      (t, env) => posterKeywordDraw(t, env, input.artContext),
      920,
      330,
      2.5,
      22000,
      5202,
    );
    p.drawImage(kwC, 80, 1208);
    p.fillStyle = '#fbeed9';
    drawFitted(
      p,
      pst.meaningEnvelope(data.persona.meaning),
      PW / 2,
      1602,
      `600 ${model.lang === 'en' ? 30 : 34}px ${PAL.serif}`,
      model.lang === 'en' ? 1 : 4,
      940,
    );
    p.fillStyle = '#c9ad86';
    drawFitted(
      p,
      data.persona.chips.join(pst.chipSeparator),
      PW / 2,
      1652,
      `400 22px ${UI_FONT}`,
      2,
      940,
    );
    line(1700);

    /* 页脚 */
    p.fillStyle = '#f6d9a8';
    drawFitted(
      p,
      pst.footerBig,
      PW / 2,
      1782,
      model.lang === 'en' ? `700 50px ${PAL.serif}` : `700 54px ${PAL.kai}`,
      model.lang === 'en' ? 4 : 8,
      920,
    );
    p.fillStyle = '#a9906f';
    drawFitted(
      p,
      pst.footerSmall({
        total: fmt(data.logs.total),
        activeDays: data.logs.activeDays,
        completed: data.tasks.completed,
      }),
      PW / 2,
      1828,
      `400 ${model.lang === 'en' ? 19 : 20}px ${UI_FONT}`,
      1.5,
      940,
    );
    p.fillStyle = 'rgba(232,189,130,.75)';
    drawFitted(p, pst.footerBrand(data.year, delta), PW / 2, 1866, `500 18px ${UI_FONT}`, 6, 940);

    return c;
  });
}
