/**
 * 品牌图标唯一生成与校验入口（sharp/libvips 矢量渲染，透明底，禁止 ImageMagick 渲染 SVG）
 *
 * 唯一视觉规格源：src/shared/brand.ts
 *
 * 生成模式（默认）：npm run icons:gen
 *   1. 矢量源：icon.svg / tray-icon.svg / tray-icon-template.svg / logo/*.svg / public/favicon.svg
 *   2. 应用图标：icon.png(1024) + icon.ico(10 档直渲) + icon.icns(10 块含 Retina，macOS 安全边距)
 *   3. Logo：logo-square.png(800) / logo-horizontal.png(1600×600) / logo-wordmark.png(1600×470) / wordmark.png
 *   4. 托盘：彩色 tray-icon(.png + 8 档 @Nx) 与 macOS 模板 tray-iconTemplate(.png + 8 档 @Nx)
 *   5. 右键菜单：menu-{new-log,new-task,show,quit}.png + @2x（同时并入本脚本，杜绝旧脚本覆盖）
 *   6. NSIS 安装器：installerHeader / installerSidebar / uninstallerSidebar 的 PNG 与 24 位 BMP
 *   7. 内嵌同步：resources/splash.html 三字锁定 SVG、RadialMenu.tsx 的 ICON_SVG base64
 *   8. 总览验收图：docs/brand-icon-sheet.png
 *
 * 校验模式：npm run icons:check（只校验不写入，CI 使用）
 *   - PNG 圆角透明、内容非空；菜单与模板图标边缘一圈无 alpha=255 实底
 *   - ICO 10 档结构与实际像素尺寸对表；ICNS 10 块类型、长度与像素尺寸对表
 *   - BMP 文件头尺寸/24 位深/底栏品牌蓝紫校验；SVG 关键品牌色校验；内嵌同步哈希校验
 */

import sharp, { type OverlayOptions } from 'sharp';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import {
  BRAND_COLORS,
  buildAppIconSvg,
  buildInstallerHeaderSvg,
  buildInstallerSidebarSvg,
  buildLogoHorizontalSvg,
  buildLogoSquareSvg,
  buildLogoWordmarkSvg,
  buildMenuIconSvg,
  buildSplashLockupSvg,
  buildTrayColorSvg,
  buildTrayTemplateSvg,
  buildWordmarkCanvasSvg,
  type MenuIconKind,
} from '../src/shared/brand';

const ROOT = process.cwd();
const RES = path.join(ROOT, 'resources');
const BUILD = path.join(ROOT, 'build');
const LOGO_DIR = path.join(RES, 'logo');

const CORNER_ALPHA_TOLERANCE = 64;

/** ICO 10 档（Windows 资源管理器/任务栏/安装器全覆盖） */
const ICO_SIZES = [256, 192, 128, 96, 64, 48, 40, 32, 24, 16];

/**
 * ICNS 10 块（含 Retina @2x 块）：
 * icp4=16、icp5=32、ic11=16@2x(32px)、ic12=32@2x(64px)、ic07=128、ic13=128@2x(256px)、
 * ic08=256、ic14=256@2x(512px)、ic09=512、ic10=512@2x(1024px)
 */
const ICNS_CHUNKS: ReadonlyArray<readonly [string, number]> = [
  ['icp4', 16],
  ['icp5', 32],
  ['ic11', 32],
  ['ic12', 64],
  ['ic07', 128],
  ['ic13', 256],
  ['ic08', 256],
  ['ic14', 512],
  ['ic09', 512],
  ['ic10', 1024],
];

/** macOS 图标在 1024 画布内缩进 96px（内部 832×832 圆角块，贴近 Apple HIG 824 网格） */
const MAC_ICON_INSET = 96;

/** Electron 托盘 HiDPI 变体表 */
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

const TRAY_TEMPLATE_VARIANTS: ReadonlyArray<readonly [string, number]> = TRAY_VARIANTS.map(
  ([file, px]) => [file.replace('tray-icon', 'tray-iconTemplate'), px] as const,
);

const MENU_KINDS: ReadonlyArray<{ kind: MenuIconKind; base: string }> = [
  { kind: 'new-log', base: 'menu-new-log' },
  { kind: 'new-task', base: 'menu-new-task' },
  { kind: 'show', base: 'menu-show' },
  { kind: 'quit', base: 'menu-quit' },
];

const CORNER_ONLY_PNGS = [
  'icon.png',
  'tray-icon.png',
  ...TRAY_VARIANTS.slice(1).map(([f]) => f),
  'logo/logo-square.png',
  'logo/logo-horizontal.png',
  'logo/logo-wordmark.png',
  'wordmark.png',
];

const BMP_SPECS: ReadonlyArray<{ name: string; width: number; height: number }> = [
  { name: 'installerSidebar', width: 164, height: 314 },
  { name: 'uninstallerSidebar', width: 164, height: 314 },
  { name: 'installerHeader', width: 150, height: 57 },
];

// ============================================================
// 基础工具
// ============================================================

/** 将 SVG 根节点 width/height 改为精确目标像素，保持 viewBox 不变，librsvg 内部直接矢量光栅化 */
function svgWithPixelSize(svg: string, width: number, height: number): string {
  return svg.replace(
    /<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/,
    `<svg$1 width="${width}" height="${height}"`,
  );
}

async function renderAtPixelSize(svg: string, width: number, height: number): Promise<Buffer> {
  const sized = svgWithPixelSize(svg, width, height);
  return sharp(Buffer.from(sized), { density: 72 }).ensureAlpha().png().toBuffer();
}

function sha256Short(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}

/** 24 位无压缩 BMP（BITMAPINFOHEADER 54 字节头 + BGR 自下而上像素行，NSIS 直接可用） */
function encodeBmp24(rgba: Buffer, width: number, height: number): Buffer {
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowSize * height;
  const out = Buffer.alloc(54 + pixelBytes, 0);
  out.write('BM', 0, 'ascii');
  out.writeUInt32LE(out.length, 2);
  out.writeUInt32LE(54, 10);
  out.writeUInt32LE(40, 14);
  out.writeInt32LE(width, 18);
  out.writeInt32LE(height, 22);
  out.writeUInt16LE(1, 26);
  out.writeUInt16LE(24, 28);
  out.writeUInt32LE(0, 30);
  out.writeUInt32LE(pixelBytes, 34);
  out.writeInt32LE(2835, 38);
  out.writeInt32LE(2835, 42);
  for (let y = 0; y < height; y++) {
    const src = (height - 1 - y) * width * 4;
    const dst = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const s = src + x * 4;
      const d = dst + x * 3;
      out[d] = rgba[s + 2];
      out[d + 1] = rgba[s + 1];
      out[d + 2] = rgba[s];
    }
  }
  return out;
}

function buildIco(pngs: ReadonlyArray<{ size: number; buf: Buffer }>): Buffer {
  const dir = Buffer.alloc(6);
  dir.writeUInt16LE(0, 0);
  dir.writeUInt16LE(1, 2);
  dir.writeUInt16LE(pngs.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, buf } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += buf.length;
  }
  return Buffer.concat([dir, ...entries, ...pngs.map((p) => p.buf)]);
}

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

// ============================================================
// 内嵌消费者同步
// ============================================================

const SPLASH_START = '<!-- brand-lockup:start -->';
const SPLASH_END = '<!-- brand-lockup:end -->';

function splashLockupWithHash(): string {
  const svg = buildSplashLockupSvg();
  const hash = sha256Short(svg);
  return svg.replace('<svg ', `<svg data-brand-hash="${hash}" `);
}

function syncSplashHtml(write: boolean): boolean {
  const file = path.join(RES, 'splash.html');
  const html = readFileSync(file, 'utf8');
  const expectedHash = sha256Short(buildSplashLockupSvg());
  if (write) {
    const block = `${SPLASH_START}\n${splashLockupWithHash()}\n${SPLASH_END}`;
    if (!html.includes(SPLASH_START) || !html.includes(SPLASH_END)) {
      throw new Error('splash.html 缺少 brand-lockup:start/end 标记，无法同步内嵌品牌锁定');
    }
    const next = html.replace(
      new RegExp(
        `${SPLASH_START.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${SPLASH_END.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
      ),
      block,
    );
    writeFileSync(file, next, 'utf8');
    return true;
  }
  return html.includes(`data-brand-hash="${expectedHash}"`) && html.includes(SPLASH_START);
}

function radialIconDataUrl(): string {
  const svg = buildAppIconSvg({ size: 1024, variant: 'full' });
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function syncRadialMenu(write: boolean): boolean {
  const file = path.join(ROOT, 'src/renderer/src/components/RadialMenu.tsx');
  const source = readFileSync(file, 'utf8');
  const expectedLine = `const ICON_SVG = \`${radialIconDataUrl()}\`;`;
  const pattern = /const ICON_SVG = `[^`]*`;/;
  if (!pattern.test(source)) {
    throw new Error('RadialMenu.tsx 未找到 const ICON_SVG 模板字符串');
  }
  if (write) {
    writeFileSync(file, source.replace(pattern, expectedLine), 'utf8');
    return true;
  }
  return source.includes(expectedLine);
}

// ============================================================
// 生成
// ============================================================

async function renderPngToFile(svg: string, w: number, h: number, outPath: string): Promise<void> {
  await renderAtPixelSize(svg, w, h).then((buf) => sharp(buf).png().toFile(outPath));
}

async function generateAll(): Promise<void> {
  // 1. 矢量源文件（全部由共享规格导出）
  writeFileSync(path.join(RES, 'icon.svg'), buildAppIconSvg({ size: 1024 }) + '\n', 'utf8');
  writeFileSync(path.join(RES, 'tray-icon.svg'), buildTrayColorSvg(32) + '\n', 'utf8');
  writeFileSync(path.join(RES, 'tray-icon-template.svg'), buildTrayTemplateSvg(32) + '\n', 'utf8');
  writeFileSync(path.join(LOGO_DIR, 'logo-square.svg'), buildLogoSquareSvg() + '\n', 'utf8');
  writeFileSync(
    path.join(LOGO_DIR, 'logo-horizontal.svg'),
    buildLogoHorizontalSvg() + '\n',
    'utf8',
  );
  writeFileSync(path.join(LOGO_DIR, 'logo-wordmark.svg'), buildLogoWordmarkSvg() + '\n', 'utf8');
  writeFileSync(
    path.join(ROOT, 'public/favicon.svg'),
    buildAppIconSvg({ size: 64, variant: 'glyph' }) + '\n',
    'utf8',
  );

  // 2. 主图标：PNG + 10 档 ICO + 10 块 ICNS（每档直接矢量光栅化，不从 1024 位图硬缩）
  await renderPngToFile(buildAppIconSvg({ size: 1024 }), 1024, 1024, path.join(RES, 'icon.png'));

  const icoPngs: { size: number; buf: Buffer }[] = [];
  for (const size of ICO_SIZES) {
    icoPngs.push({ size, buf: await renderAtPixelSize(buildAppIconSvg({ size }), size, size) });
  }
  writeFileSync(path.join(RES, 'icon.ico'), buildIco(icoPngs));

  const icnsChunks: [string, Buffer][] = [];
  for (const [type, size] of ICNS_CHUNKS) {
    icnsChunks.push([
      type,
      await renderAtPixelSize(buildAppIconSvg({ size, inset: MAC_ICON_INSET }), size, size),
    ]);
  }
  writeFileSync(path.join(RES, 'icon.icns'), buildIcns(icnsChunks));

  // 3. Logo 位图（保持原生比例，不拉伸）
  await renderPngToFile(buildLogoSquareSvg(), 800, 800, path.join(LOGO_DIR, 'logo-square.png'));
  await renderPngToFile(
    buildLogoHorizontalSvg(),
    1600,
    600,
    path.join(LOGO_DIR, 'logo-horizontal.png'),
  );
  await renderPngToFile(
    buildLogoWordmarkSvg(),
    1600,
    470,
    path.join(LOGO_DIR, 'logo-wordmark.png'),
  );
  await renderPngToFile(buildWordmarkCanvasSvg(), 1408, 768, path.join(RES, 'wordmark.png'));

  // 4. 托盘：彩色（Win/Linux）+ 纯 alpha 模板（macOS）
  for (const [file, px] of TRAY_VARIANTS) {
    await renderPngToFile(buildTrayColorSvg(px), px, px, path.join(RES, file));
  }
  for (const [file, px] of TRAY_TEMPLATE_VARIANTS) {
    await renderPngToFile(buildTrayTemplateSvg(px), px, px, path.join(RES, file));
  }

  // 5. 右键菜单图标（16 + 32）
  for (const { kind, base } of MENU_KINDS) {
    const svg = buildMenuIconSvg(kind);
    await renderPngToFile(svg, 16, 16, path.join(RES, `${base}.png`));
    await renderPngToFile(svg, 32, 32, path.join(RES, `${base}@2x.png`));
  }

  // 6. NSIS 安装/卸载素材（PNG + 24 位 BMP，无需 Python Pillow）
  const installerSources: ReadonlyArray<{ name: string; svg: string; w: number; h: number }> = [
    {
      name: 'installerSidebar',
      svg: buildInstallerSidebarSvg('install'),
      w: 164,
      h: 314,
    },
    {
      name: 'uninstallerSidebar',
      svg: buildInstallerSidebarSvg('uninstall'),
      w: 164,
      h: 314,
    },
    { name: 'installerHeader', svg: buildInstallerHeaderSvg(), w: 150, h: 57 },
  ];
  for (const item of installerSources) {
    // 安装器文字尺寸较小，4 倍超采样后 Lanczos3 缩小，边缘更平滑
    const superRes = await renderAtPixelSize(item.svg, item.w * 4, item.h * 4);
    const png = await sharp(superRes)
      .resize(item.w, item.h, { kernel: 'lanczos3' })
      .png()
      .toBuffer();
    writeFileSync(path.join(BUILD, `${item.name}.png`), png);
    const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    writeFileSync(path.join(BUILD, `${item.name}.bmp`), encodeBmp24(data, item.w, item.h));
  }

  // 7. 内嵌同步
  syncSplashHtml(true);
  syncRadialMenu(true);

  // 8. 总览预览图
  await generatePreviewSheet();
}

async function generatePreviewSheet(): Promise<void> {
  const W = 1600;
  const H = 1240;
  const composites: OverlayOptions[] = [];
  const addPng = (buf: Buffer, left: number, top: number): void => {
    composites.push({ input: buf, left, top });
  };
  const label = (
    text: string,
    left: number,
    baselineY: number,
    size = 14,
    color = '#4B536E',
    weight = 500,
  ): void => {
    const width = Math.max(80, W - left - 8);
    const height = Math.ceil(size * 1.5);
    const safeText = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    composites.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="0" y="${Math.round(size * 1.15)}" font-family="Microsoft YaHei UI, Segoe UI, sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}">${safeText}</text></svg>`,
      ),
      left,
      top: baselineY - Math.round(size * 1.15),
    });
  };
  const card = (x: number, y: number, w: number, h: number): void => {
    composites.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="14" fill="#FFFFFF" stroke="#E3E7F2"/></svg>`,
      ),
      left: x,
      top: y,
    });
  };

  // 顶部标题 + 色板
  label('记了么 / JotMe · 统一品牌图标体系', 24, 40, 26, '#23294A', 700);
  label(
    '双尺寸策略：三字隶书用于大字标位；单字「记」用于图标位（≥64px 带青红脉搏，<64px 加粗放大）',
    24,
    70,
    14,
    '#68708F',
  );
  const swatches = [
    [BRAND_COLORS.gradientStart, '起 #4A8BFF'],
    [BRAND_COLORS.gradientEnd, '止 #6D3CF2'],
    [BRAND_COLORS.cyan, '青 #22D3EE'],
    [BRAND_COLORS.rose, '红 #FF4D6D'],
    [BRAND_COLORS.ink, '墨 #2E3357'],
  ] as const;
  swatches.forEach(([color, text], i) => {
    const x = 1056 + i * 106;
    composites.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="46"><rect width="24" height="24" rx="6" fill="${color}"/><text x="0" y="40" font-family="Segoe UI, sans-serif" font-size="11" fill="#3B4266">${text}</text></svg>`,
      ),
      left: x,
      top: 18,
    });
  });

  // Row 1：标准尺寸 / macOS 安全区 / 小尺寸档位
  card(16, 96, 520, 360);
  label('应用图标标准档（ICO / Linux PNG）', 32, 126, 15, '#2E3357', 700);
  addPng(await renderAtPixelSize(buildAppIconSvg({ size: 256 }), 256, 256), 36, 142);
  addPng(await renderAtPixelSize(buildAppIconSvg({ size: 128 }), 128, 128), 320, 142);
  addPng(await renderAtPixelSize(buildAppIconSvg({ size: 64 }), 64, 64), 320, 294);

  card(552, 96, 380, 360);
  label('macOS ICNS 专用安全边距', 568, 126, 15, '#2E3357', 700);
  addPng(
    await renderAtPixelSize(buildAppIconSvg({ size: 256, inset: MAC_ICON_INSET }), 256, 256),
    614,
    142,
  );
  label('内部圆角块 832×832，留出透明呼吸边', 592, 432, 12, '#68708F');

  card(948, 96, 636, 360);
  label('小尺寸档位（左 1:1 原尺寸 / 下整数倍像素放大）', 964, 126, 15, '#2E3357', 700);
  const smallSpecs = [
    [48, 2],
    [32, 3],
    [24, 4],
    [16, 6],
  ] as const;
  await Promise.all(
    smallSpecs.map(async ([sz, mult], i) => {
      const x = 980 + i * 150;
      const small = await renderAtPixelSize(buildAppIconSvg({ size: sz }), sz, sz);
      addPng(small, x + 12, 156);
      addPng(
        await sharp(small)
          .resize(sz * mult, sz * mult, { kernel: 'nearest' })
          .png()
          .toBuffer(),
        x,
        204,
      );
      label(`${sz}px（${mult}x 放大）`, x, 336, 12, '#68708F');
    }),
  );

  // Row 2：托盘与菜单
  card(16, 472, 1568, 300);
  label('Windows / Linux 彩色托盘', 36, 506, 15, '#2E3357', 700);
  composites.push({
    input: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="76"><rect width="240" height="32" rx="8" fill="#202634"/><rect y="44" width="240" height="32" rx="8" fill="#F4F6FB" stroke="#DDE2F0"/></svg>',
    ),
    left: 40,
    top: 524,
  });
  const tray16 = await renderAtPixelSize(buildTrayColorSvg(16), 16, 16);
  addPng(tray16, 56, 532);
  addPng(tray16, 56, 576);
  addPng(await renderAtPixelSize(buildTrayColorSvg(48), 48, 48), 308, 538);
  label('彩色满画布（1:1 与 48px 展示）', 36, 744, 12, '#68708F');

  label('macOS 纯 alpha 模板托盘（模拟菜单栏自动反色）', 380, 506, 15, '#2E3357', 700);
  composites.push({
    input: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="76"><rect width="240" height="32" rx="8" fill="#1E2433"/><rect y="44" width="240" height="32" rx="8" fill="#FFFFFF" stroke="#DDE2F0"/></svg>',
    ),
    left: 384,
    top: 524,
  });
  const t32 = await renderAtPixelSize(buildTrayTemplateSvg(32), 32, 32);
  for (const [dy, fill] of [
    [0, '#FFFFFF'],
    [44, '#111827'],
  ] as const) {
    const tinted = await sharp(t32)
      .ensureAlpha()
      .composite([
        {
          input: Buffer.from(
            `<svg width="32" height="32"><rect width="32" height="32" fill="${fill}"/></svg>`,
          ),
          blend: 'in',
        },
      ])
      .png()
      .toBuffer();
    addPng(await sharp(tinted).resize(18, 18).png().toBuffer(), 400, 531 + dy);
    addPng(tinted, 436, 524 + dy);
  }
  label('修复前模板会把蓝底+白字整块涂成实心方块', 380, 744, 12, '#68708F');

  label('托盘右键菜单图标（16px / 32px / 4x 像素放大）', 760, 506, 15, '#2E3357', 700);
  const menuLabels = ['新建日志', '新建任务', '显示应用', '退出'];
  for (const [i, { kind }] of MENU_KINDS.entries()) {
    const svg = buildMenuIconSvg(kind);
    const m16 = await renderAtPixelSize(svg, 16, 16);
    const m32 = await renderAtPixelSize(svg, 32, 32);
    const x = 780 + i * 195;
    addPng(m16, x, 548);
    addPng(m32, x + 28, 540);
    addPng(await sharp(m16).resize(64, 64, { kernel: 'nearest' }).png().toBuffer(), x + 82, 524);
    label(menuLabels[i] ?? '', x, 646, 13, '#4E5580', 600);
  }

  // Row 3：Logo 与安装器素材
  card(16, 788, 860, 436);
  label(
    '大尺寸品牌位：三字隶书「记了么」+ 双拍青红脉搏（纯矢量轮廓，零字体依赖）',
    32,
    822,
    15,
    '#2E3357',
    700,
  );
  addPng(await renderAtPixelSize(buildLogoHorizontalSvg(), 560, 210), 40, 842);
  addPng(await renderAtPixelSize(buildLogoWordmarkSvg(), 520, 152), 40, 1062);
  addPng(await renderAtPixelSize(buildLogoSquareSvg(), 166, 166), 668, 842);
  composites.push({
    input: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="184" height="64"><rect width="184" height="64" rx="10" fill="#2E3357"/></svg>',
    ),
    left: 659,
    top: 1030,
  });
  addPng(await renderAtPixelSize(buildLogoWordmarkSvg('#FFFFFF'), 168, 49), 667, 1038);
  label('方形三字 Logo（头像/社交）', 650, 1132, 12, '#68708F');
  label('白字反白版用于深色背景', 650, 1156, 12, '#68708F');

  card(892, 788, 692, 436);
  label('NSIS 安装 / 卸载素材（24 位 BMP 与 PNG 同源生成）', 908, 822, 15, '#2E3357', 700);
  addPng(readFileSync(path.join(BUILD, 'installerSidebar.png')), 920, 848);
  addPng(readFileSync(path.join(BUILD, 'uninstallerSidebar.png')), 1112, 848);
  const headerPng = readFileSync(path.join(BUILD, 'installerHeader.png'));
  addPng(
    await sharp(headerPng).resize(300, 114, { kernel: 'lanczos3' }).png().toBuffer(),
    1312,
    848,
  );
  addPng(headerPng, 1312, 986);
  label('安装侧栏', 920, 1186, 12, '#68708F');
  label('卸载侧栏', 1112, 1186, 12, '#68708F');
  label('头图 2x 预览', 1312, 978, 11, '#68708F');
  label('头图 1:1', 1312, 1064, 11, '#68708F');

  await sharp({ create: { width: W, height: H, channels: 4, background: '#F2F4FA' } })
    .composite(composites)
    .png()
    .toFile(path.join(ROOT, 'docs/brand-icon-sheet.png'));
}

// ============================================================
// 校验
// ============================================================

interface CheckError {
  file: string;
  detail: string;
}

function cornerAlphas(data: Buffer, w: number, h: number, channels: number): number[] {
  return [
    data[3],
    data[(w - 1) * channels + 3],
    data[(h - 1) * w * channels + 3],
    data[((h - 1) * w + (w - 1)) * channels + 3],
  ];
}

async function checkPngBuffer(
  file: string,
  buf: Buffer,
  expectedW: number,
  expectedH: number,
  strictEdge: boolean,
  errors: CheckError[],
): Promise<void> {
  try {
    const { data, info } = await sharp(buf)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width: w, height: h, channels } = info;
    if (w !== expectedW || h !== expectedH) {
      errors.push({ file, detail: `尺寸 ${w}x${h}，应为 ${expectedW}x${expectedH}` });
      return;
    }
    const corners = cornerAlphas(data, w, h, channels);
    corners.forEach((a, idx) => {
      if (a > CORNER_ALPHA_TOLERANCE)
        errors.push({
          file,
          detail: `第 ${idx + 1} 角 alpha=${a}，超过阈值 ${CORNER_ALPHA_TOLERANCE}（疑似白底）`,
        });
    });
    if (strictEdge) {
      let opaque = 0;
      for (let x = 0; x < w; x++) {
        if (data[x * channels + 3] === 255) opaque++;
        if (data[((h - 1) * w + x) * channels + 3] === 255) opaque++;
      }
      for (let y = 0; y < h; y++) {
        if (data[y * w * channels + 3] === 255) opaque++;
        if (data[(y * w + (w - 1)) * channels + 3] === 255) opaque++;
      }
      if (opaque > 0)
        errors.push({ file, detail: `边缘一圈有 ${opaque} 个 alpha=255 像素，应全透明` });
    }
    let nonZero = 0;
    for (let i = 3; i < data.length; i += channels) {
      if (data[i] > 0) nonZero++;
    }
    if (nonZero < w * h * 0.02)
      errors.push({
        file,
        detail: `非透明像素占比 ${((nonZero / (w * h)) * 100).toFixed(1)}% 过低，疑似空图`,
      });
  } catch (e) {
    errors.push({ file, detail: `PNG 解码失败：${(e as Error).message}` });
  }
}

async function checkPngFile(
  relPath: string,
  expectedW: number,
  expectedH: number,
  strictEdge: boolean,
  errors: CheckError[],
): Promise<void> {
  const file = path.join(RES, relPath);
  if (!existsSync(file)) {
    errors.push({ file, detail: '文件不存在' });
    return;
  }
  await checkPngBuffer(relPath, readFileSync(file), expectedW, expectedH, strictEdge, errors);
}

async function checkIco(file: string, errors: CheckError[]): Promise<void> {
  if (!existsSync(file)) {
    errors.push({ file, detail: '文件不存在' });
    return;
  }
  const b = readFileSync(file);
  if (b.length < 6 || b.readUInt16LE(0) !== 0 || b.readUInt16LE(2) !== 1)
    errors.push({ file, detail: 'ICO 文件头非法（保留位/type 异常）' });
  const count = b.readUInt16LE(4);
  if (count !== ICO_SIZES.length)
    errors.push({ file, detail: `ICO 条目数 ${count}，应为 ${ICO_SIZES.length}` });
  let offset = 6 + 16 * count;
  for (let i = 0; i < count && i < ICO_SIZES.length; i++) {
    const o = 6 + 16 * i;
    const entrySize = b[o] === 0 ? 256 : b[o];
    const expected = ICO_SIZES[i];
    if (entrySize !== expected)
      errors.push({ file, detail: `第 ${i + 1} 档尺寸 ${entrySize}，应为 ${expected}` });
    const len = b.readUInt32LE(o + 8);
    if (offset + len > b.length) {
      errors.push({ file, detail: `第 ${expected}px 条目越界` });
      break;
    }
    await checkPngBuffer(
      `${path.basename(file)}#${expected}px`,
      b.subarray(offset, offset + len),
      expected,
      expected,
      false,
      errors,
    );
    offset += len;
  }
}

async function checkIcns(file: string, errors: CheckError[]): Promise<void> {
  if (!existsSync(file)) {
    errors.push({ file, detail: '文件不存在' });
    return;
  }
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'icns') errors.push({ file, detail: 'ICNS magic 错误' });
  if (b.readUInt32BE(4) !== b.length)
    errors.push({ file, detail: `ICNS 头长度 ${b.readUInt32BE(4)} 与实际 ${b.length} 不符` });
  const found: { type: string; size: number; png: Buffer }[] = [];
  let o = 8;
  while (o + 8 <= b.length) {
    const type = b.toString('ascii', o, o + 4);
    const len = b.readUInt32BE(o + 4);
    if (len < 8 || o + len > b.length) {
      errors.push({ file, detail: `ICNS 分块 ${type} 长度异常` });
      break;
    }
    const png = b.subarray(o + 8, o + len);
    const meta = await sharp(png)
      .metadata()
      .catch(() => null);
    found.push({ type, size: meta?.width ?? 0, png });
    o += len;
  }
  if (found.map((f) => f.type).join(',') !== ICNS_CHUNKS.map(([t]) => t).join(','))
    errors.push({ file, detail: `ICNS 分块类型 [${found.map((f) => f.type)}] 与预期不符` });
  for (let i = 0; i < Math.min(found.length, ICNS_CHUNKS.length); i++) {
    const expectedSize = ICNS_CHUNKS[i][1];
    await checkPngBuffer(
      `${path.basename(file)}#${found[i].type}`,
      found[i].png,
      expectedSize,
      expectedSize,
      false,
      errors,
    );
  }
}

function checkBmp(
  spec: { name: string; width: number; height: number },
  errors: CheckError[],
): void {
  const file = path.join(BUILD, `${spec.name}.bmp`);
  if (!existsSync(file)) {
    errors.push({ file, detail: 'BMP 文件不存在' });
    return;
  }
  const b = readFileSync(file);
  const w = b.readInt32LE(18);
  const h = b.readInt32LE(22);
  const bpp = b.readUInt16LE(28);
  const compression = b.readUInt32LE(30);
  if (
    b.toString('ascii', 0, 2) !== 'BM' ||
    w !== spec.width ||
    h !== spec.height ||
    bpp !== 24 ||
    compression !== 0
  ) {
    errors.push({
      file,
      detail: `BMP 参数异常：${w}x${h}, bpp=${bpp}, compression=${compression}`,
    });
    return;
  }
  // 校验侧栏底部品牌蓝紫渐变条（蓝通道 B 必须显著大于红通道 R），同时验证 BGR 通道顺序
  if (spec.name !== 'installerHeader') {
    const rowSize = Math.ceil((spec.width * 3) / 4) * 4;
    const bottomRowStart = 54 + rowSize * (spec.height - 1 - 310);
    const px = bottomRowStart + 80 * 3;
    const blue = b[px];
    const red = b[px + 2];
    if (blue < 180 || blue - red < 40)
      errors.push({ file, detail: `底部品牌渐变条颜色异常（B=${blue}, R=${red}）` });
  }
}

async function validateAll(): Promise<CheckError[]> {
  const errors: CheckError[] = [];
  for (const rel of CORNER_ONLY_PNGS) {
    // wordmark 是透明底字标，只要求角透明与内容非空
    const expected: Record<string, [number, number]> = {
      'icon.png': [1024, 1024],
      'logo/logo-square.png': [800, 800],
      'logo/logo-horizontal.png': [1600, 600],
      'logo/logo-wordmark.png': [1600, 470],
      'wordmark.png': [1408, 768],
    };
    const sizeMap: Record<string, number> = Object.fromEntries(
      TRAY_VARIANTS.map(([f, px]) => [f, px]),
    );
    const dims = expected[rel] ?? [sizeMap[rel], sizeMap[rel]];
    await checkPngFile(rel, dims[0], dims[1], false, errors);
  }
  for (const [file, px] of TRAY_TEMPLATE_VARIANTS) {
    await checkPngFile(file, px, px, true, errors);
  }
  for (const { base } of MENU_KINDS) {
    await checkPngFile(`${base}.png`, 16, 16, true, errors);
    await checkPngFile(`${base}@2x.png`, 32, 32, true, errors);
  }
  await checkIco(path.join(RES, 'icon.ico'), errors);
  await checkIcns(path.join(RES, 'icon.icns'), errors);
  for (const spec of BMP_SPECS) checkBmp(spec, errors);

  // 内嵌同步与源文件品牌色检查
  if (!syncSplashHtml(false))
    errors.push({
      file: path.join(RES, 'splash.html'),
      detail: '内嵌品牌锁定 SVG 与规格源不同步，请运行 npm run icons:gen',
    });
  if (!syncRadialMenu(false))
    errors.push({
      file: path.join(ROOT, 'src/renderer/src/components/RadialMenu.tsx'),
      detail: 'ICON_SVG 与主图标规格源不同步，请运行 npm run icons:gen',
    });
  const iconSvg = readFileSync(path.join(RES, 'icon.svg'), 'utf8');
  if (!iconSvg.includes(BRAND_COLORS.gradientStart) || !iconSvg.includes(BRAND_COLORS.gradientEnd))
    errors.push({
      file: path.join(RES, 'icon.svg'),
      detail: '主图标 SVG 未使用当前品牌渐变，需重新生成',
    });

  return errors;
}

async function main(): Promise<void> {
  const checkOnly = process.argv.includes('--check-only');
  if (!checkOnly) {
    console.log('📌 生成全套品牌图标与安装器素材（唯一规格源 src/shared/brand.ts）...');
    await generateAll();
    console.log('✅ 生成与内嵌同步完毕');
  }
  console.log('🔍 校验图标资产...');
  const errors = await validateAll();
  if (errors.length > 0) {
    console.error(`❌ 校验失败，共 ${errors.length} 处：`);
    for (const e of errors) console.error(`  - ${path.relative(ROOT, e.file)}：${e.detail}`);
    process.exit(1);
  }
  console.log(
    `✅ 全部通过（主图标 PNG/ICO 10 档/ICNS 10 块、Logo 4 张、托盘彩色+模板各 ${TRAY_VARIANTS.length} 档、菜单 8 张、BMP ${BMP_SPECS.length} 张、内嵌同步 2 处）`,
  );
}

main().catch((err) => {
  console.error('❌ 执行失败：', err);
  process.exit(1);
});
