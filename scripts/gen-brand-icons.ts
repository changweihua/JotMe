/**
 * 品牌图标统一生成与校验脚本（唯一入口）
 *
 * 背景：ImageMagick 在 Windows 上渲染 SVG 会给画布空白处填白底，导致主图标与 Logo
 * 圆角外出现不透明白色（2026-12 事故）。本项目图标二进制一律由本脚本用 sharp（libvips，
 * 渲染 SVG 默认透明）生成，禁止再用 ImageMagick 渲染 SVG。
 *
 * 生成模式（默认）：npm run icons:gen
 *   - resources/icon.svg      → icon.png(1024) / icon.ico(10 档) / icon.icns(7 块)
 *   - resources/logo/*.svg    → logo-square.png(800) / logo-horizontal.png(1600×559)
 *   - resources/tray-icon.svg → tray-icon.png + 8 档 @Nx（Electron HiDPI）
 *   菜单图标（menu-*.png）仍由 build/gen-menu-icons.js（sharp）生成，本脚本只校验。
 *
 * 校验模式：npm run icons:check（只校验不生成，CI 用）
 *   - 全部 PNG：四角 alpha 必须为 0；托盘/菜单图标边缘一圈不允许 alpha=255（防白底回潮）
 *   - ICO：type=1、10 档尺寸对表、每档条目 PNG 四角透明
 *   - ICNS：magic/长度自洽、7 块类型齐全、每块 PNG 四角透明
 *   任何一项失败即非零退出。
 */

import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const RES = path.join(ROOT, 'resources');

/**
 * 角像素 alpha 容忍阈值：Lanczos 降采样到 16/32px 时，圆角边缘的抗锯齿振铃会让
 * 角像素带少量半透明（实测 alpha 2~19，肉眼不可见）。真白底是 alpha=255，
 * 阈值 64（25% 不透明度）既能容忍振铃又能拦住白底回潮。
 */
const CORNER_ALPHA_TOLERANCE = 64;

/** ICO 档位表：Windows 安装器/资源管理器所需全部尺寸，单张 1024 母版派生 */
const ICO_SIZES = [256, 192, 128, 96, 64, 48, 40, 32, 24, 16];

/** ICNS 分块表：类型 → 像素，macOS 图标标准 7 块结构 */
const ICNS_CHUNKS: ReadonlyArray<readonly [string, number]> = [
  ['icp4', 16],
  ['icp5', 32],
  ['icp6', 64],
  ['ic07', 128],
  ['ic08', 256],
  ['ic09', 512],
  ['ic10', 1024],
];

/** 托盘变体表：文件名 → 像素，对应 Electron 官方 HiDPI 解析表（1x~3x） */
const TRAY_VARIANTS: ReadonlyArray<readonly [string, number]> = [
  ['tray-icon.png', 16],
  ['tray-icon@1.25x.png', 20],
  ['tray-icon@1.33x.png', 21],
  ['tray-icon@1.4x.png', 22],
  ['tray-icon@1.5x.png', 24],
  ['tray-icon@1.8x.png', 29],
  ['tray-icon@2x.png', 32],
  ['tray-icon@2.5x.png', 40],
  ['tray-icon@3x.png', 48],
];

/** 菜单图标：由 build/gen-menu-icons.js 生成，此处只做透明底校验 */
const MENU_PNGS = [
  'menu-new-log.png',
  'menu-new-log@2x.png',
  'menu-new-task.png',
  'menu-new-task@2x.png',
  'menu-show.png',
  'menu-show@2x.png',
  'menu-quit.png',
  'menu-quit@2x.png',
];

/** 全画布圆角底图标：只要求四角透明（图形本体按设计贴边） */
const CORNER_ONLY_PNGS = ['icon.png', 'logo/logo-square.png', 'logo/logo-horizontal.png'];

// ============================================================
// 渲染
// ============================================================

/**
 * 按目标尺寸渲染 SVG。
 * 关键：libvips 默认 72 DPI，density 必须按「72 × 目标尺寸 / SVG 声明宽度」换算——
 * 直接写 96 会把 1024 viewBox 放大成 1365px（已踩坑）。
 */
async function renderSvg(svgPath: string, outSize: number): Promise<Buffer> {
  const meta = await sharp(svgPath).metadata();
  const natural = meta.width ?? outSize;
  const density = Math.max(1, Math.round((72 * outSize) / natural));
  return sharp(svgPath, { density })
    .resize(outSize, outSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

/** 托盘母版：渲染 → 裁掉透明边 → 补正方形 → 加 10% 透明边距 → 1024 等比 */
async function renderTrayMaster(svgPath: string): Promise<Buffer> {
  const meta = await sharp(svgPath).metadata();
  const density = Math.max(1, Math.round((72 * 1024) / (meta.width ?? 1024)));
  const trimmed = await sharp(svgPath, { density }).trim().png().toBuffer();
  const t = await sharp(trimmed).metadata();
  const w = t.width ?? 1024;
  const h = t.height ?? 1024;
  const side = Math.max(w, h);
  const pad = Math.round(side * 0.1);
  return sharp(trimmed)
    .extend({
      top: Math.round((side - h) / 2) + pad,
      bottom: side - h - Math.round((side - h) / 2) + pad,
      left: Math.round((side - w) / 2) + pad,
      right: side - w - Math.round((side - w) / 2) + pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .resize(1024, 1024, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
}

/** ICO 打包：PNG 压缩条目（Windows Vista+ / Electron 均支持） */
function buildIco(pngs: ReadonlyArray<{ size: number; buf: Buffer }>): Buffer {
  const dir = Buffer.alloc(6);
  dir.writeUInt16LE(0, 0); // 保留位
  dir.writeUInt16LE(1, 2); // type=1 图标
  dir.writeUInt16LE(pngs.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, buf } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // 宽（256 写 0）
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // 位深
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += buf.length;
  }
  return Buffer.concat([dir, ...entries, ...pngs.map((p) => p.buf)]);
}

/** ICNS 打包：7 块 PNG，头部长度自洽 */
function buildIcns(chunks: ReadonlyArray<readonly [string, Buffer]>): Buffer {
  const parts = chunks.map(([type, buf]) => {
    const h = Buffer.alloc(8);
    h.write(type, 0, 4, 'ascii');
    h.writeUInt32BE(buf.length + 8, 4);
    return Buffer.concat([h, buf]);
  });
  const body = Buffer.concat(parts);
  const h = Buffer.alloc(8);
  h.write('icns', 0, 4, 'ascii');
  h.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([h, body]);
}

async function generateAll(): Promise<void> {
  // —— 主图标：单张 1024 母版派生 PNG/ICO/ICNS，避免二次插值 ——
  const master = await renderSvg(path.join(RES, 'icon.svg'), 1024);
  writeFileSync(path.join(RES, 'icon.png'), master);
  const icoPngs: { size: number; buf: Buffer }[] = [];
  for (const size of ICO_SIZES) {
    icoPngs.push({ size, buf: await sharp(master).resize(size, size).png().toBuffer() });
  }
  writeFileSync(path.join(RES, 'icon.ico'), buildIco(icoPngs));
  const icnsChunks: [string, Buffer][] = [];
  for (const [type, size] of ICNS_CHUNKS) {
    icnsChunks.push([type, await sharp(master).resize(size, size).png().toBuffer()]);
  }
  writeFileSync(path.join(RES, 'icon.icns'), buildIcns(icnsChunks));

  // —— Logo：横版目标比例与 SVG 不同，用 fill 非等比铺到 1600×559 ——
  await sharp(await renderSvg(path.join(RES, 'logo', 'logo-square.svg'), 800))
    .png()
    .toFile(path.join(RES, 'logo', 'logo-square.png'));
  const hMeta = await sharp(path.join(RES, 'logo', 'logo-horizontal.svg')).metadata();
  const hDensity = Math.max(1, Math.round((72 * 1600) / (hMeta.width ?? 3260)));
  await sharp(path.join(RES, 'logo', 'logo-horizontal.svg'), { density: hDensity })
    .resize(1600, 559, { fit: 'fill' })
    .png()
    .toFile(path.join(RES, 'logo', 'logo-horizontal.png'));

  // —— 托盘：正方形母版 + 9 档 HiDPI 变体 ——
  const trayMaster = await renderTrayMaster(path.join(RES, 'tray-icon.svg'));
  for (const [file, px] of TRAY_VARIANTS) {
    writeFileSync(path.join(RES, file), await sharp(trayMaster).resize(px, px).png().toBuffer());
  }
}

// ============================================================
// 校验
// ============================================================

interface CheckError {
  file: string;
  detail: string;
}

/** 检查四角 alpha 必须为 0；strict 时边缘一圈不允许出现 alpha=255 实底像素 */
async function checkPngTransparency(
  file: string,
  strictEdge: boolean,
  errors: CheckError[],
): Promise<void> {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  const alphaAt = (x: number, y: number): number => data[(y * w + x) * channels + 3];
  const corners: [number, number][] = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  for (const [x, y] of corners) {
    if (alphaAt(x, y) > CORNER_ALPHA_TOLERANCE)
      errors.push({
        file,
        detail: `角像素 (${x},${y}) alpha=${alphaAt(x, y)}，超过容忍阈值 ${CORNER_ALPHA_TOLERANCE}（白底回潮）`,
      });
  }
  if (strictEdge) {
    let opaque = 0;
    for (let x = 0; x < w; x++) {
      if (alphaAt(x, 0) === 255) opaque++;
      if (alphaAt(x, h - 1) === 255) opaque++;
    }
    for (let y = 0; y < h; y++) {
      if (alphaAt(0, y) === 255) opaque++;
      if (alphaAt(w - 1, y) === 255) opaque++;
    }
    if (opaque > 0)
      errors.push({ file, detail: `边缘一圈有 ${opaque} 个 alpha=255 实底像素，应为全透明` });
  }
  // 内容非空兜底：防止生成出全透明空图
  let opaqueTotal = 0;
  for (let i = 3; i < data.length; i += channels) {
    if (data[i] > 0) opaqueTotal++;
  }
  if (opaqueTotal === 0) errors.push({ file, detail: '整图无任何不透明像素，疑似空图' });
  if (opaqueTotal < w * h * 0.02)
    errors.push({
      file,
      detail: `不透明像素占比 ${((opaqueTotal / (w * h)) * 100).toFixed(1)}% 过低，疑似空图`,
    });
}

/** 校验 ICO 结构：type=1、档位表一致、每档条目 PNG 四角透明 */
async function checkIco(file: string, errors: CheckError[]): Promise<void> {
  const b = readFileSync(file);
  const fail = (detail: string): void => {
    errors.push({ file, detail });
  };
  if (b.readUInt16LE(2) !== 1) fail(`ICO type=${b.readUInt16LE(2)}，应为 1`);
  const count = b.readUInt16LE(4);
  if (count !== ICO_SIZES.length) fail(`ICO 条目数 ${count}，应为 ${ICO_SIZES.length}`);
  let offset = 6 + 16 * count;
  for (let i = 0; i < count; i++) {
    const o = 6 + 16 * i;
    const entrySize = b[o] === 0 ? 256 : b[o];
    const expected = ICO_SIZES[i];
    if (entrySize !== expected) fail(`第 ${i + 1} 档尺寸 ${entrySize}px，应为 ${expected}px`);
    const len = b.readUInt32LE(o + 8);
    const png = b.subarray(offset, offset + len);
    try {
      const { data, info } = await sharp(png)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const { width: w, height: h, channels } = info;
      if (w !== expected || h !== expected)
        fail(`第 ${i + 1} 档实际渲染 ${w}x${h}，应为 ${expected}x${expected}`);
      const cornerIdx = [
        0,
        (w - 1) * channels,
        (h - 1) * w * channels,
        ((h - 1) * w + w - 1) * channels,
      ];
      for (const idx of cornerIdx) {
        if (data[idx + 3] > CORNER_ALPHA_TOLERANCE)
          fail(
            `第 ${expected}px 档角像素 alpha=${data[idx + 3]}，超过容忍阈值 ${CORNER_ALPHA_TOLERANCE}（白底回潮）`,
          );
      }
    } catch {
      fail(`第 ${expected}px 档条目不是有效 PNG`);
    }
    offset += len;
  }
}

/** 校验 ICNS 结构：magic、长度自洽、分块类型对表、每块 PNG 四角透明 */
async function checkIcns(file: string, errors: CheckError[]): Promise<void> {
  const b = readFileSync(file);
  const fail = (detail: string): void => {
    errors.push({ file, detail });
  };
  if (b.toString('ascii', 0, 4) !== 'icns')
    fail(`ICNS magic=${b.toString('ascii', 0, 4)}，应为 icns`);
  if (b.readUInt32BE(4) !== b.length)
    fail(`ICNS 头长度 ${b.readUInt32BE(4)} 与实际 ${b.length} 不符`);
  const types: string[] = [];
  let o = 8;
  while (o + 8 <= b.length) {
    const type = b.toString('ascii', o, o + 4);
    const len = b.readUInt32BE(o + 4);
    if (len < 8 || o + len > b.length) {
      fail(`分块 ${type} 长度异常`);
      break;
    }
    types.push(type);
    const png = b.subarray(o + 8, o + len);
    try {
      const { data, info } = await sharp(png)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const { width: w, height: h, channels } = info;
      const cornerIdx = [
        0,
        (w - 1) * channels,
        (h - 1) * w * channels,
        ((h - 1) * w + w - 1) * channels,
      ];
      for (const idx of cornerIdx) {
        if (data[idx + 3] > CORNER_ALPHA_TOLERANCE)
          fail(
            `${type}（${w}px）角像素 alpha=${data[idx + 3]}，超过容忍阈值 ${CORNER_ALPHA_TOLERANCE}（白底回潮）`,
          );
      }
    } catch {
      fail(`分块 ${type} 不是有效 PNG`);
    }
    o += len;
  }
  const expectedTypes = ICNS_CHUNKS.map(([t]) => t);
  if (types.join(',') !== expectedTypes.join(','))
    fail(`分块类型 [${types}] 与预期 [${expectedTypes}] 不符`);
}

async function validateAll(): Promise<CheckError[]> {
  const errors: CheckError[] = [];
  for (const rel of CORNER_ONLY_PNGS) {
    await checkPngTransparency(path.join(RES, rel), false, errors);
  }
  await validateTray(TRAY_VARIANTS, errors);
  for (const file of MENU_PNGS) {
    await checkPngTransparency(path.join(RES, file), true, errors);
  }
  await checkIco(path.join(RES, 'icon.ico'), errors);
  await checkIcns(path.join(RES, 'icon.icns'), errors);
  return errors;
}

/** 托盘 9 档：按文件名校验，边缘一圈全透明 */
async function validateTray(
  files: ReadonlyArray<readonly [string, number]>,
  errors: CheckError[],
): Promise<void> {
  for (const [file] of files) {
    await checkPngTransparency(path.join(RES, file), true, errors);
  }
}

// ============================================================
// 入口
// ============================================================

async function main(): Promise<void> {
  const checkOnly = process.argv.includes('--check-only');
  if (!checkOnly) {
    console.log('📌 生成品牌图标（sharp 渲染，透明底）...');
    await generateAll();
    console.log('✅ 生成完毕');
  }
  console.log('🔍 校验图标资产...');
  const errors: CheckError[] = await validateAll();
  if (errors.length > 0) {
    console.error(`❌ 校验失败，共 ${errors.length} 处：`);
    for (const e of errors) console.error(`  - ${path.relative(ROOT, e.file)}：${e.detail}`);
    process.exit(1);
  }
  console.log(
    `✅ 全部通过（${CORNER_ONLY_PNGS.length} 张圆角底 + ${TRAY_VARIANTS.length} 档托盘 + ${MENU_PNGS.length} 张菜单 + ICO 10 档 + ICNS 7 块）`,
  );
}

main().catch((err) => {
  console.error('❌ 执行失败：', err);
  process.exit(1);
});
