/**
 * 记了么 / JotMe 品牌视觉与图标唯一规格源（纯数据 + 纯 SVG 字符串构造函数）。
 *
 * 被以下位置共同引用，禁止在各文件内手抄路径或色值导致漂移：
 * - scripts/gen-brand-icons.ts：生成 SVG、PNG、ICO、ICNS、托盘、菜单、安装器与预览图
 * - src/renderer/src/components/icons/BrandIcons.tsx：BrandLogo 与品牌色板
 * - src/renderer/src/components/RadialMenu.tsx（由生成脚本写入 base64）与 resources/splash.html（内嵌 SVG）
 *
 * 双尺寸策略：
 * - 大尺寸品牌位（README、横版 Logo、启动屏、安装侧栏、wordmark）：三字隶书「记了么」+ 青红脉搏
 * - 小尺寸应用位（应用图标、托盘、安装头图）：单字隶书「记」
 *   - ≥64px：「记」+ 青红硬切短脉搏
 *   - <64px：加粗光学放大的纯「记」（不塞亚像素脉搏线）
 * - macOS 菜单栏托盘：纯 alpha 模板图标（黑色路径 + 透明底，setTemplateImage(true) 只读 alpha）
 */

export const BRAND_COLORS = {
  gradientStart: '#4A8BFF',
  gradientEnd: '#6D3CF2',
  cyan: '#22D3EE',
  cyanSoft: '#A5F3FC',
  cyanDeep: '#0891B2',
  rose: '#FF4D6D',
  roseSoft: '#FFB3C7',
  ink: '#2E3357',
  inkSecondary: '#4E5580',
  indigo: '#4F6BF0',
  violet: '#7D53F5',
  slate: '#8C96B8',
  slateLight: '#D5DBEE',
  slateMuted: '#A8B1CD',
  onBlue: '#EEF2FF',
  onBlueDim: '#C7D2FE',
  menuInk: '#4F6BF0',
} as const;

/** 隶书「记」原始轮廓（阿里妈妈刀隶体，OFL 1.1） */
export const JI_PATH =
  'M756-633Q770-638 780-642Q790-646 794-647Q795-647 786-546Q784-512 782-495Q775-423 770.50-382Q766-341 764-340Q762-337 732-336Q702-335 640-335L520-335L519-317Q519-274 524-234Q525-215 527.50-203Q530-191 533.50-186Q537-181 549-171Q568-155 581-148Q602-138 651.50-130Q701-122 762-120L814-119L833-126Q853-133 863-140Q879-150 902-166Q925-182 942-195L954-204L954-195Q957-168 933-109.50Q909-51 884-23Q874-13 863-8Q852-3 836-3Q818-3 792-8.50Q766-14 718-26L615-53Q554-69 526.50-80Q499-91 483-107Q465-125 458-150.50Q451-176 447-232Q445-276 436-346Q429-417 430-417Q442-416 455-413Q469-410 481.50-409Q494-408 517-408L580-408L634-410Q685-412 686-412Q688-413 690-415Q692-417 693-420Q695-431 698.50-453.50Q702-476 704-501L705-519L662-518Q634-515 573-515Q566-514 552-514L508-513Q493-513 488.50-514Q484-515 483-518Q481-523 474.50-558Q468-593 466-606L477-604Q488-600 510.50-597.50Q533-595 558-595Q617-595 659.50-603.50Q702-612 756-633M322-640Q344-646 344-642Q344-638 320-578Q296-518 291-510Q284-500 280-500Q276-500 261-512Q256-515 215-548Q204-559 192-568Q185-573 176-582Q155-598 166-598Q168-598 200-606Q234-616 279-628Q294-633 322-640M273-455Q336-465 336-461L333-449Q328-430 312.50-341Q297-252 292-207Q291-195 291-189Q291-183 293-182Q296-178 307-181Q318-184 362-202L404-218Q405-215 378-177Q361-151 352.50-140.50Q344-130 329-118Q293-86 262-63Q231-40 226-40Q219-40 200-68Q181-96 168-126Q166-130 162.50-140Q159-150 158.50-153.50Q158-157 159-158Q160-160 185-162Q204-164 209-165.50Q214-167 215-173Q215-181 237-329Q244-371 244-382Q244-386 239-386.50Q234-387 222-386Q158-381 144-375Q137-370 134-370L128-387Q118-414 113-423Q105-442 105-446Q105-447 168-449Q228-450 273-455';

const LIAO_PATH =
  'M747-647L796-663Q809-668 822-670L817-650Q815-643 810.50-627Q806-611 799-586Q780-517 766-485Q752-453 725-418Q706-392 675-358Q644-324 640-324Q638-324 637.50-321.50Q637-319 637-312Q637-289 641-197Q644-128 644-95Q644-63 641-49Q638-35 631-27Q626-20 614-17Q602-14 549-6Q513 0 479 3Q445 6 388 10L365 12Q238 19 229 21L224 21Q221 21 219.50 19.50Q218 18 216 14Q211 2 194-71Q177-144 179-144Q182-144 198-135Q228-120 265-107Q302-94 327-89Q345-87 386-87Q456-87 489-90Q515-93 527-98.50Q539-104 543.50-117.50Q548-131 551-161Q552-174 552-226Q552-329 549-345L546-354L565-368Q584-381 597-394Q610-407 629-429Q651-457 673.50-493.50Q696-530 696-539Q696-541 692-542Q688-543 680-543L648-542Q523-537 337-512L265-502Q261-501 257.50-509Q254-517 241-560L223-618L232-620Q233-620 265-615Q307-606 414-606Q488-606 544-610Q668-619 747-647';

const ME_PATH =
  'M480-683L482-698L529-659Q548-645 560.50-635Q573-625 576-621Q576-618 558-588.50Q540-559 529-546Q517-528 485-494Q402-404 330-356Q298-335 247-310.50Q196-286 188-288Q187-288 181-303Q176-321 134-399Q129-407 127-413Q125-419 127-418Q142-412 179-412Q220-412 250.50-418.50Q281-425 312-441Q335-451 350-462Q365-473 386-494Q417-526 435.50-557Q454-588 467-634Q478-672 480-683M520-359L547-412Q564-445 569.50-454Q575-463 581-463Q585-463 599-455Q611-450 630.50-438Q650-426 658-420Q656-416 648.50-406.50Q641-397 630-384Q615-367 571-315Q518-253 474.50-190.50Q431-128 431-116Q431-109 438.50-106.50Q446-104 478-102Q522-100 544-100Q602-100 649-105Q686-108 706-110.50Q726-113 726-116L714-143Q708-153 697-180Q693-192 690-195Q689-198 692-200Q710-207 731-215.50Q752-224 766-230Q784-239 788-239Q791-239 792-234Q793-229 794-227Q796-216 817.50-152.50Q839-89 850-60Q857-39 868-17Q874-4 874.50-0.50Q875 3 872 6Q868 8 828.50 28.50Q789 49 786 49Q785 49 776 26L769 2L601 1L574 1Q501 1 457.50 0Q414-1 395-4Q321-13 316-18Q314-20 305.50-81.50Q297-143 299-144L317-141Q331-138 337-138Q343-138 347-140.50Q351-143 358-150L444-261';

/** 字形包围盒（实测 alpha>128）：记 x=105..953、y=-647..-4 */
const JI_BOX = { x: 105, y: -647, w: 848, h: 643, cx: 529, cy: -325.5 } as const;

/** 三字横向排布的水平步进（与原始字体度量一致） */
const WORDMARK_OFFSETS = [0, 1060, 2120] as const;
const WORDMARK_BOX = { minX: 105, maxX: 2994, minY: -698, maxY: 48 } as const;

/** 应用图标圆角比例（边长的 21%），所有方形品牌底座统一 */
export const ICON_CORNER_RATIO = 0.21;
const ICON_CORNER_RX = 1024 * ICON_CORNER_RATIO;

export type IconVariant = 'full' | 'glyph';

export interface AppIconSvgOptions {
  /** 输出像素尺寸（写入 width/height 属性），默认 1024 */
  size?: number;
  /** 显式指定构图档位；不传则按 size 自动选择（≥64 full，<64 glyph） */
  variant?: IconVariant;
  /** 画布透明安全边距（macOS 用 96，对应内部 832×832 圆角块） */
  inset?: number;
  /** 唯一渐变 ID 前缀，避免同页多个 SVG 冲突 */
  gradientId?: string;
  /** 附加在根 <svg> 上的自定义属性字符串（如 data-brand-hash） */
  extraAttrs?: string;
}

/** 「记」字形平移缩放：使字形视觉中心精确落在 (cx, cy) */
export function jiGlyphTransform(scale: number, cx: number, cy: number): string {
  const tx = cx - JI_BOX.cx * scale;
  const ty = cy - JI_BOX.cy * scale;
  return `translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${scale})`;
}

/** 按像素尺寸返回小图标字形参数：越小越放大加粗 */
export function glyphTierParams(size: number): { scale: number; strokeWidth: number } {
  if (size <= 16) return { scale: 1.02, strokeWidth: 28 };
  if (size <= 24) return { scale: 1.0, strokeWidth: 22 };
  if (size <= 32) return { scale: 0.97, strokeWidth: 15 };
  if (size <= 48) return { scale: 0.93, strokeWidth: 10 };
  return { scale: 0.9, strokeWidth: 6 };
}

/** 主图标青红硬切短脉搏（切点落在 y=788 水平中线段 x=512，避免尖角圆帽重叠成十字） */
export const APP_PULSE_CYAN_D = 'M 264 788 H 380 L 416 754 L 452 820 L 488 788 H 512';
export const APP_PULSE_ROSE_D = 'M 512 788 H 536 L 572 754 L 608 820 L 644 788 H 760';

export function brandBgGradientDef(id: string, x2 = 1024, y2 = 1024): string {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${BRAND_COLORS.gradientStart}"/><stop offset="1" stop-color="${BRAND_COLORS.gradientEnd}"/></linearGradient>`;
}

/** 应用主图标内部元素（1024 坐标系），供 React BrandLogo 与 SVG 生成器共用 */
export function appIconInnerMarkup(gradientId: string, variant: IconVariant, size = 1024): string {
  const parts: string[] = [];
  parts.push(
    `<rect width="1024" height="1024" rx="${ICON_CORNER_RX.toFixed(2)}" fill="url(#${gradientId})"/>`,
  );
  if (variant === 'full') {
    const scale = 0.84;
    parts.push(
      `<g transform="${jiGlyphTransform(scale, 512, 398)}"><path d="${JI_PATH}" fill="#FFFFFF"/></g>`,
    );
    parts.push(
      `<path d="${APP_PULSE_CYAN_D}" fill="none" stroke="${BRAND_COLORS.cyan}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
    parts.push(
      `<path d="${APP_PULSE_ROSE_D}" fill="none" stroke="${BRAND_COLORS.rose}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  } else {
    const { scale, strokeWidth } = glyphTierParams(size);
    parts.push(
      `<g transform="${jiGlyphTransform(scale, 512, 512)}"><path d="${JI_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="${strokeWidth}" stroke-linejoin="round"/></g>`,
    );
  }
  return parts.join('');
}

export function resolveIconVariant(size: number, variant?: IconVariant): IconVariant {
  return variant ?? (size >= 64 ? 'full' : 'glyph');
}

export function buildAppIconSvg(options: AppIconSvgOptions = {}): string {
  const size = options.size ?? 1024;
  const inset = options.inset ?? 0;
  const variant = resolveIconVariant(size, options.variant);
  const gradientId = options.gradientId ?? 'jotme-bg';
  const inner = `<defs>${brandBgGradientDef(gradientId)}</defs>${appIconInnerMarkup(gradientId, variant, size)}`;
  const body =
    inset > 0
      ? `<g transform="translate(${inset},${inset}) scale(${((1024 - inset * 2) / 1024).toFixed(6)})">${inner}</g>`
      : inner;
  const extra = options.extraAttrs ? ` ${options.extraAttrs}` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"${extra}>${body}</svg>`;
}

/** 三字隶书字标组：在 (cx, cy) 处放置视觉宽度为 width 的三字组合 */
export function wordmarkGlyphsMarkup(cx: number, cy: number, width: number, fill: string): string {
  const boxW = WORDMARK_BOX.maxX - WORDMARK_BOX.minX;
  const boxCx = (WORDMARK_BOX.minX + WORDMARK_BOX.maxX) / 2;
  const boxCy = (WORDMARK_BOX.minY + WORDMARK_BOX.maxY) / 2;
  const scale = width / boxW;
  const tx = cx - boxCx * scale;
  const ty = cy - boxCy * scale;
  const paths = WORDMARK_OFFSETS.map(
    (dx, i) =>
      `<g transform="translate(${dx},0)"><path d="${[JI_PATH, LIAO_PATH, ME_PATH][i]}" fill="${fill}"/></g>`,
  ).join('');
  return `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${scale.toFixed(6)})">${paths}</g>`;
}

/** JOTME 矢量字母（描边轮廓，零字体依赖，跨平台渲染一致） */
const JOTME_STROKES = [
  'M 54 8 V 68 C 54 86 42 94 27 94 C 14 94 6 88 5 76',
  'M 32 7 C 14 7 7 24 7 50 C 7 76 14 93 32 93 C 50 93 57 76 57 50 C 57 24 50 7 32 7 Z',
  'M 4 14 H 60 M 32 14 V 94',
  'M 8 94 V 8 L 32 54 L 56 8 V 94',
  'M 54 8 H 10 V 92 H 54 M 10 50 H 46',
] as const;

export function jotmeMarkup(cx: number, topY: number, capHeight: number, color: string): string {
  const s = capHeight / 100;
  const visualWidth = (384 + 60) * s;
  const tx = cx - visualWidth / 2;
  const paths = JOTME_STROKES.map(
    (d, i) => `<path d="${d}" transform="translate(${i * 96},0)"/>`,
  ).join('');
  return `<g transform="translate(${tx.toFixed(2)},${topY.toFixed(2)}) scale(${s.toFixed(6)})" fill="none" stroke="${color}" stroke-width="15" stroke-linecap="butt" stroke-linejoin="round">${paths}</g>`;
}

/** 横版双拍脉搏线（左青右红在水平中线段 xMid 处硬切，振幅显式传入避免小尺寸失真） */
function horizontalPulseMarkup(
  x1: number,
  xMid: number,
  x2: number,
  baseline: number,
  strokeWidth: number,
  amplitude: number,
): string {
  const half = xMid - x1;
  const q = (r: number): string => (x1 + half * r).toFixed(1);
  const qr = (r: number): string => (xMid + (x2 - xMid) * r).toFixed(1);
  const up = (baseline - amplitude).toFixed(1);
  const down = (baseline + amplitude).toFixed(1);
  const left = `M ${x1} ${baseline} H ${q(0.25)} L ${q(0.33)} ${up} L ${q(0.41)} ${down} L ${q(0.49)} ${up} L ${q(0.57)} ${baseline} H ${xMid}`;
  const right = `M ${xMid} ${baseline} H ${qr(0.2)} L ${qr(0.31)} ${up} L ${qr(0.42)} ${down} L ${qr(0.53)} ${up} L ${qr(0.64)} ${baseline} H ${x2}`;
  return `<path d="${left}" fill="none" stroke="${BRAND_COLORS.cyan}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/><path d="${right}" fill="none" stroke="${BRAND_COLORS.rose}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** 横版主标：三字隶书 + 双拍脉搏 + JOTME 矢量字母（纯透明底、零字体依赖） */
export function buildLogoHorizontalSvg(): string {
  const width = 2400;
  const height = 900;
  const glyphs = wordmarkGlyphsMarkup(1200, 322, 1860, BRAND_COLORS.ink);
  const pulse = horizontalPulseMarkup(360, 1200, 2040, 650, 18, 72);
  const latin = jotmeMarkup(1200, 748, 76, BRAND_COLORS.inkSecondary);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${glyphs}${pulse}${latin}</svg>`;
}

/** 纯三字隶书字标（用于单色/排版组合） */
export function buildLogoWordmarkSvg(color: string = BRAND_COLORS.ink): string {
  const width = 3200;
  const height = 940;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${wordmarkGlyphsMarkup(1600, 470, 2860, color)}</svg>`;
}

/** 方形三字 Logo（大尺寸头像/品牌备选位） */
export function buildLogoSquareSvg(): string {
  const gradientId = 'jotme-square-bg';
  const glyphs = wordmarkGlyphsMarkup(512, 412, 820, '#FFFFFF');
  const left = `<path d="M 132 676 H 316 L 364 628 L 412 720 L 460 676 H 512" fill="none" stroke="${BRAND_COLORS.cyan}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>`;
  const right = `<path d="M 512 676 H 564 L 612 628 L 660 720 L 708 676 H 892" fill="none" stroke="${BRAND_COLORS.rose}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>${brandBgGradientDef(gradientId)}</defs><rect width="1024" height="1024" rx="${ICON_CORNER_RX.toFixed(2)}" fill="url(#${gradientId})"/>${glyphs}${left}${right}</svg>`;
}

/** 启动屏三字品牌锁定（字标 + 脉搏，替代「单字小图 + 无衬线重复中文名」） */
export function buildSplashLockupSvg(): string {
  const glyphs = wordmarkGlyphsMarkup(600, 158, 960, BRAND_COLORS.ink);
  const pulse = horizontalPulseMarkup(170, 600, 1030, 348, 16, 30);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" width="1200" height="420" role="img" aria-label="记了么">${glyphs}${pulse}</svg>`;
}

/** 彩色托盘源图（Windows / Linux）：满画布圆角块 + 纯「记」，不额外缩白边 */
export function buildTrayColorSvg(size = 16): string {
  return buildAppIconSvg({ size, variant: 'glyph' });
}

/** macOS 模板托盘源图：纯黑 + alpha 通道承载「记」轮廓，背景全透明 */
export function buildTrayTemplateSvg(size = 16): string {
  const scale = size <= 16 ? 0.88 : size <= 24 ? 0.86 : 0.84;
  const stroke = size <= 16 ? 18 : size <= 24 ? 14 : 10;
  const transform = jiGlyphTransform(scale, 512, 512);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><g transform="${transform}"><path d="${JI_PATH}" fill="#000000" stroke="#000000" stroke-width="${stroke}" stroke-linejoin="round"/></g></svg>`;
}

export type MenuIconKind = 'new-log' | 'new-task' | 'show' | 'quit';

/** 托盘右键菜单 16×16 像素网格矢量源（@2x 直接由同一矢量按 32px 渲染） */
export function buildMenuIconSvg(kind: MenuIconKind): string {
  const c = BRAND_COLORS;
  let body = '';
  if (kind === 'new-log') {
    body =
      `<path d="M9 2H4.2A1.2 1.2 0 0 0 3 3.2v9.6A1.2 1.2 0 0 0 4.2 14H7.2" stroke="${c.menuInk}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
      `<path d="M9 2l3 3v2.6M9 2v3h3" stroke="${c.menuInk}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
      `<path d="M5.2 6.8h3.6M5.2 9.4h2.4" stroke="${c.menuInk}" stroke-width="1.35" stroke-linecap="round" opacity="0.7"/>` +
      `<circle cx="11.6" cy="11.6" r="3.8" fill="${c.cyanDeep}"/>` +
      `<path d="M11.6 9.9v3.4M9.9 11.6h3.4" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>`;
  } else if (kind === 'new-task') {
    body =
      `<rect x="1.6" y="1.6" width="9.2" height="9.2" rx="2.1" stroke="${c.menuInk}" stroke-width="1.7" fill="none"/>` +
      `<path d="M3.8 6.2l2 2 3.4-3.6" stroke="${c.cyanDeep}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
      `<circle cx="11.6" cy="11.6" r="3.8" fill="${c.rose}"/>` +
      `<path d="M11.6 9.8v3.6M9.8 11.6h3.6" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round"/>`;
  } else if (kind === 'show') {
    const gid = 'menu-show-bg';
    const scale = 0.0114;
    const tx = 8 - JI_BOX.cx * scale;
    const ty = 8 - JI_BOX.cy * scale;
    body =
      `<defs>${brandBgGradientDef(gid, 16, 16)}</defs>` +
      `<rect x="0.8" y="0.8" width="14.4" height="14.4" rx="3.1" fill="url(#${gid})"/>` +
      `<g transform="translate(${tx.toFixed(3)},${ty.toFixed(3)}) scale(${scale})"><path d="${JI_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="36" stroke-linejoin="round"/></g>`;
  } else {
    body =
      `<path d="M8 1.7v5.4" stroke="${c.rose}" stroke-width="2.1" stroke-linecap="round"/>` +
      `<path d="M4.2 4.3C2.9 5.8 2.3 7.4 2.3 9.1a5.7 5.7 0 1 0 11.4 0c0-1.7-.6-3.3-1.9-4.8" stroke="${c.rose}" stroke-width="1.95" stroke-linecap="round" fill="none"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">${body}</svg>`;
}

/** resources/wordmark.png 源：透明底横版锁定 + 中文标语 */
export function buildWordmarkCanvasSvg(): string {
  const glyphs = wordmarkGlyphsMarkup(704, 268, 1080, BRAND_COLORS.ink);
  const pulse = horizontalPulseMarkup(196, 704, 1212, 526, 14, 44);
  const latin = jotmeMarkup(704, 598, 58, BRAND_COLORS.inkSecondary);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1408" height="768" viewBox="0 0 1408 768">${glyphs}${pulse}${latin}</svg>`;
}

/**
 * NSIS 安装/卸载侧栏（164×314）。
 * 按当前构建机字体渲染中文（Windows 下为 Microsoft YaHei UI），生成后固化为位图，无运行时字体依赖。
 */
export function buildInstallerSidebarSvg(kind: 'install' | 'uninstall'): string {
  const isInstall = kind === 'install';
  const gradientId = isInstall ? 'inst-side-bg' : 'uninst-side-bg';
  const accentId = `${gradientId}-accent`;
  const glowId = `${gradientId}-glow`;
  const glyphs = wordmarkGlyphsMarkup(82, 86, 132, BRAND_COLORS.ink);
  const pulse = horizontalPulseMarkup(22, 82, 142, 126, 2.4, 6);
  const latin = jotmeMarkup(82, 146, 10, BRAND_COLORS.inkSecondary);
  const lines = isInstall
    ? [
        { y: 198, text: '让每一份努力被看见', size: 11, weight: 700, fill: '#343A60' },
        { y: 221, text: '轻松记录 · 智能复盘', size: 9.5, weight: 400, fill: '#6A7192' },
        { y: 243, text: 'AI 工作日志与报告助手', size: 8.5, weight: 400, fill: '#8A90AD' },
      ]
    : [
        { y: 198, text: '感谢一路相伴', size: 11, weight: 700, fill: '#343A60' },
        { y: 221, text: '期待再次相遇', size: 10, weight: 400, fill: '#6A7192' },
        { y: 244, text: '你的记录仍保留在本地', size: 8.5, weight: 400, fill: '#8A90AD' },
      ];
  const texts = lines
    .map(
      (l) =>
        `<text x="82" y="${l.y}" text-anchor="middle" font-family="Microsoft YaHei UI, MiSans, PingFang SC, sans-serif" font-size="${l.size}" font-weight="${l.weight}" fill="${l.fill}">${l.text}</text>`,
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314" viewBox="0 0 164 314">` +
    `<defs>` +
    `<linearGradient id="${gradientId}" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#F4F7FF"/><stop offset="1" stop-color="#ECE9FF"/></linearGradient>` +
    `<linearGradient id="${accentId}" x1="0" y1="0" x2="164" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${BRAND_COLORS.gradientStart}"/><stop offset="1" stop-color="${BRAND_COLORS.gradientEnd}"/></linearGradient>` +
    `<radialGradient id="${glowId}" cx="0.15" cy="0.12" r="0.65"><stop offset="0" stop-color="${BRAND_COLORS.cyan}" stop-opacity="0.22"/><stop offset="1" stop-color="${BRAND_COLORS.cyan}" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<rect width="164" height="314" fill="url(#${gradientId})"/>` +
    `<rect width="164" height="200" fill="url(#${glowId})"/>` +
    `${glyphs}${pulse}${latin}` +
    `<path d="M38 174 H126" stroke="#D7DDF3" stroke-width="1"/>` +
    texts +
    `<rect x="0" y="307" width="164" height="7" fill="url(#${accentId})"/>` +
    `</svg>`
  );
}

/** NSIS 安装头图（150×57）：左侧小尺寸「记」+ 脉搏图标（小尺寸单字策略），右侧产品名 */
export function buildInstallerHeaderSvg(): string {
  const gid = 'inst-head-bg';
  const tileGid = 'inst-head-tile';
  const iconInner = `<defs>${brandBgGradientDef(tileGid, 1024, 1024)}</defs>${appIconInnerMarkup(tileGid, 'full', 1024)}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="57" viewBox="0 0 150 57">` +
    `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F5F7FC"/><stop offset="1" stop-color="#ECEEF7"/></linearGradient></defs>` +
    `<rect width="150" height="57" fill="url(#${gid})"/>` +
    `<g transform="translate(12,12) scale(0.0322265625)">${iconInner}</g>` +
    `<text x="52" y="29" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="#252B4A">JotMe</text>` +
    `<text x="52" y="44" font-family="Microsoft YaHei UI, MiSans, sans-serif" font-size="8.5" fill="#68708F">记了么 · 效率伙伴</text>` +
    `</svg>`
  );
}
