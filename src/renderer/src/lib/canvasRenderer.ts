import {
  CANVAS_PALETTE_SIZE,
  screenToWorld,
  type CanvasCamera,
  type CanvasNode,
  type CanvasSize,
  type SnapGuide,
} from './infiniteCanvas';

/**
 * 无限画布的 2D 绘制层。
 *
 * 负责绘制点阵背景、节点卡片、选中态与对齐参考线。
 * 视觉颜色从全局主题 CSS 变量读取，深浅色切换时由页面重新读取并触发重绘。
 */

export interface CanvasTheme {
  mode: 'light' | 'dark';
  backgroundTop: string;
  backgroundBottom: string;
  dot: string;
  cardFill: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  palette: string[];
}

export interface CanvasScene {
  viewport: CanvasSize;
  camera: CanvasCamera;
  nodes: readonly CanvasNode[];
  theme: CanvasTheme;
  selectedIds: readonly string[];
  editingId?: string | null;
  guides?: readonly SnapGuide[];
}

const FALLBACK_PALETTE = ['#60a5fa', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#22d3ee'];

function readCssVar(styles: CSSStyleDeclaration, name: string, fallback: string): string {
  const value = styles.getPropertyValue(name).trim();
  return value || fallback;
}

/** 从根元素读取当前主题，供 Canvas 绘制使用 */
export function readCanvasTheme(): CanvasTheme {
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const isDark = root.classList.contains('dark');

  const palette = Array.from({ length: CANVAS_PALETTE_SIZE }, (_, index) =>
    readCssVar(styles, `--color-cat-${index + 1}`, FALLBACK_PALETTE[index] ?? '#60a5fa'),
  );

  return {
    mode: isDark ? 'dark' : 'light',
    backgroundTop: isDark ? '#0b0e16' : '#f7f9fd',
    backgroundBottom: isDark ? '#121828' : '#edf2fa',
    dot: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.12)',
    cardFill: readCssVar(
      styles,
      '--color-surface-elevated',
      isDark ? 'rgba(30, 30, 35, 0.8)' : 'rgba(255, 255, 255, 0.6)',
    ),
    border: readCssVar(
      styles,
      '--color-border',
      isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)',
    ),
    text: readCssVar(styles, '--color-text', isDark ? 'rgb(250 250 250)' : 'rgb(9 9 11)'),
    textMuted: readCssVar(
      styles,
      '--color-text-tertiary',
      isDark ? 'rgb(161 161 170)' : 'rgb(113 113 122)',
    ),
    accent: readCssVar(styles, '--color-blue-500', isDark ? '#a855f7' : '#6366f1'),
    palette,
  };
}

function withAlpha(color: string, alpha: number): string {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((char) => char + char)
        .join('');
    }
    if (hex.length === 6) {
      const value = Number.parseInt(hex, 16);
      if (Number.isFinite(value)) {
        const red = (value >> 16) & 255;
        const green = (value >> 8) & 255;
        const blue = value & 255;
        return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
      }
    }
  }
  return color;
}

function fitNodeLabel(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const suffix = '…';
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(text.slice(0, mid) + suffix).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low > 0 ? `${text.slice(0, low)}${suffix}` : suffix;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBackground(ctx: CanvasRenderingContext2D, scene: CanvasScene): void {
  const { viewport, theme, camera } = scene;

  const background = ctx.createLinearGradient(0, 0, viewport.width, viewport.height);
  background.addColorStop(0, theme.backgroundTop);
  background.addColorStop(1, theme.backgroundBottom);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, viewport.width, viewport.height);

  // 自适应点阵：缩小到点距过密时逐级放大网格，避免出现摩尔纹和过多绘制调用
  const baseGrid = 24;
  let grid = baseGrid;
  const minScreenSpacing = 16;
  while (grid * camera.zoom < minScreenSpacing) grid *= 2;

  const topLeft = screenToWorld({ x: 0, y: 0 }, camera);
  const bottomRight = screenToWorld({ x: viewport.width, y: viewport.height }, camera);
  const startX = Math.floor(topLeft.x / grid) * grid;
  const startY = Math.floor(topLeft.y / grid) * grid;
  const radius = theme.mode === 'dark' ? 1.1 : 1;

  ctx.save();
  ctx.fillStyle = theme.dot;
  for (let worldX = startX; worldX <= bottomRight.x; worldX += grid) {
    const screenX = worldX * camera.zoom + camera.x;
    for (let worldY = startY; worldY <= bottomRight.y; worldY += grid) {
      const screenY = worldY * camera.zoom + camera.y;
      ctx.beginPath();
      ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawNode(
  ctx: CanvasRenderingContext2D,
  node: CanvasNode,
  scene: CanvasScene,
  selected: boolean,
): void {
  const { camera, theme, viewport, editingId } = scene;
  const zoom = camera.zoom;
  const sx = node.x * zoom + camera.x;
  const sy = node.y * zoom + camera.y;
  const width = node.width * zoom;
  const height = node.height * zoom;

  // 视口外裁剪
  if (
    sx + width < -40 ||
    sy + height < -40 ||
    sx > viewport.width + 40 ||
    sy > viewport.height + 40
  ) {
    return;
  }

  const radius = Math.max(2, Math.min(14 * zoom, width / 2, height / 2));
  const color = theme.palette[node.color] ?? theme.palette[0] ?? '#60a5fa';

  // 卡片底色与柔和投影
  ctx.save();
  ctx.shadowColor = theme.mode === 'dark' ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = selected ? 22 : 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = theme.cardFill;
  roundedRectPath(ctx, sx, sy, width, height, radius);
  ctx.fill();
  ctx.restore();

  // 节点主题色渐变罩层，让每张卡片有轻微的色彩区分
  const tint = ctx.createLinearGradient(sx, sy, sx + width, sy + height);
  tint.addColorStop(0, withAlpha(color, theme.mode === 'dark' ? 0.24 : 0.18));
  tint.addColorStop(0.55, withAlpha(color, 0.05));
  tint.addColorStop(1, withAlpha(color, 0));
  ctx.save();
  ctx.fillStyle = tint;
  roundedRectPath(ctx, sx, sy, width, height, radius);
  ctx.fill();
  ctx.restore();

  // 左侧色条
  const paddingX = Math.max(10, 18 * zoom);
  const paddingY = Math.max(8, 14 * zoom);
  const barWidth = Math.max(3, 4 * zoom);
  ctx.save();
  ctx.fillStyle = color;
  roundedRectPath(
    ctx,
    sx + paddingX,
    sy + paddingY,
    barWidth,
    Math.max(4, height - paddingY * 2),
    barWidth / 2,
  );
  ctx.fill();
  ctx.restore();

  // 文字
  const textX = sx + paddingX + barWidth + Math.max(8, 12 * zoom);
  const maxTextWidth = sx + width - paddingX - textX;
  if (node.id !== editingId && height >= 34 && maxTextWidth > 24) {
    const labelSize = Math.max(10, 15 * zoom);
    const captionSize = Math.max(8, 11 * zoom);
    const centerY = sy + height / 2;
    const showCaption = height >= 56;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.text;
    ctx.font = `600 ${labelSize}px "Segoe UI", "Microsoft YaHei UI", system-ui, sans-serif`;
    const labelY = showCaption ? centerY - captionSize * 0.65 : centerY;
    const fittedLabel = fitNodeLabel(ctx, node.label, maxTextWidth);
    ctx.fillText(fittedLabel, textX, labelY);

    if (showCaption) {
      ctx.fillStyle = theme.textMuted;
      ctx.font = `500 ${captionSize}px "Segoe UI", "Microsoft YaHei UI", system-ui, sans-serif`;
      ctx.fillText(
        `${Math.round(node.x)}, ${Math.round(node.y)}`,
        textX,
        labelY + labelSize * 0.5 + captionSize * 0.8,
      );
    }
    ctx.restore();
  }

  // 描边与选中高亮
  ctx.save();
  if (selected) {
    ctx.shadowColor = withAlpha(theme.accent, 0.55);
    ctx.shadowBlur = 14;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
  } else {
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
  }
  roundedRectPath(ctx, sx + 0.5, sy + 0.5, width - 1, height - 1, radius);
  ctx.stroke();
  ctx.restore();
}

function drawGuides(ctx: CanvasRenderingContext2D, scene: CanvasScene): void {
  const guides = scene.guides;
  if (!guides || guides.length === 0) return;
  const { camera, viewport } = scene;

  ctx.save();
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 5]);
  for (const guide of guides) {
    ctx.beginPath();
    if (guide.axis === 'x') {
      const x = guide.position * camera.zoom + camera.x;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, viewport.height);
    } else {
      const y = guide.position * camera.zoom + camera.y;
      ctx.moveTo(0, y);
      ctx.lineTo(viewport.width, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 绘制整个画布场景。调用前请先按设备像素比设置好 ctx 的缩放变换，
 * 这里的坐标均为 CSS 像素。
 */
export function drawCanvasScene(ctx: CanvasRenderingContext2D, scene: CanvasScene): void {
  const { viewport, nodes, selectedIds } = scene;
  ctx.clearRect(0, 0, viewport.width, viewport.height);
  drawBackground(ctx, scene);

  const selectedSet = new Set(selectedIds);
  // 选中的节点最后绘制，确保高亮描边和阴影不被相邻卡片遮住
  const ordered = [...nodes].sort(
    (a, b) => Number(selectedSet.has(a.id)) - Number(selectedSet.has(b.id)),
  );
  for (const node of ordered) {
    drawNode(ctx, node, scene, selectedSet.has(node.id));
  }
  drawGuides(ctx, scene);
}
