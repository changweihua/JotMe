/**
 * 无限画布的核心几何与交互计算。
 *
 * 这个模块不依赖 React 或 Canvas，只处理坐标变换、视口适配、
 * 节点命中与对齐吸附，方便在页面中复用并单独做单元测试。
 */

/** 节点可选配色数量，对应全局 CSS 变量 --color-cat-1 到 --color-cat-6 */
export const CANVAS_PALETTE_SIZE = 6;

/** 画布缩放范围 */
export const MIN_CANVAS_ZOOM = 0.2;
export const MAX_CANVAS_ZOOM = 3;

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface CanvasSize {
  width: number;
  height: number;
}

export interface CanvasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasCamera {
  /** 世界坐标原点在屏幕上的 X 偏移（像素） */
  x: number;
  /** 世界坐标原点在屏幕上的 Y 偏移（像素） */
  y: number;
  zoom: number;
}

export interface CanvasNode extends CanvasRect {
  id: string;
  label: string;
  /** 调色板索引，取值 0 到 CANVAS_PALETTE_SIZE - 1 */
  color: number;
}

export interface SnapGuide {
  axis: 'x' | 'y';
  /** 对齐线所在的世界坐标 */
  position: number;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuide[];
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, zoom));
}

/** 屏幕坐标（相对画布左上角）转换为世界坐标 */
export function screenToWorld(point: CanvasPoint, camera: CanvasCamera): CanvasPoint {
  const zoom = camera.zoom || 1;
  return {
    x: (point.x - camera.x) / zoom,
    y: (point.y - camera.y) / zoom,
  };
}

/** 世界坐标转换为屏幕坐标 */
export function worldToScreen(point: CanvasPoint, camera: CanvasCamera): CanvasPoint {
  return {
    x: point.x * camera.zoom + camera.x,
    y: point.y * camera.zoom + camera.y,
  };
}

/** 围绕某个屏幕锚点缩放，保持锚点下的世界坐标不变 */
export function zoomAtPoint(
  camera: CanvasCamera,
  anchor: CanvasPoint,
  nextZoom: number,
): CanvasCamera {
  const zoom = clampZoom(nextZoom);
  const world = screenToWorld(anchor, camera);
  return {
    x: anchor.x - world.x * zoom,
    y: anchor.y - world.y * zoom,
    zoom,
  };
}

export function getNodeRect(node: CanvasRect): CanvasRect {
  return {
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
  };
}

/** 计算所有节点的最小包围矩形；空数组返回 null */
export function getNodesBounds(nodes: readonly CanvasNode[]): CanvasRect | null {
  if (nodes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + node.width);
    maxY = Math.max(maxY, node.y + node.height);
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * 计算把全部节点装进视口的相机参数。
 * 留出 padding 边距，最大放大到 1.25 倍避免少量节点被放得过大。
 */
export function fitCameraToNodes(
  nodes: readonly CanvasNode[],
  viewport: CanvasSize,
  padding = 64,
): CanvasCamera | null {
  const bounds = getNodesBounds(nodes);
  if (!bounds || viewport.width <= 0 || viewport.height <= 0) return null;

  const safePadding = Math.max(0, padding);
  const availableWidth = Math.max(1, viewport.width - safePadding * 2);
  const availableHeight = Math.max(1, viewport.height - safePadding * 2);
  const width = Math.max(1, bounds.width);
  const height = Math.max(1, bounds.height);
  const zoom = clampZoom(Math.min(availableWidth / width, availableHeight / height, 1.25));

  return {
    zoom,
    x: (viewport.width - bounds.width * zoom) / 2 - bounds.x * zoom,
    y: (viewport.height - bounds.height * zoom) / 2 - bounds.y * zoom,
  };
}

/** 按绘制顺序从后往前命中测试，返回最上层被命中的节点 */
export function hitTestNodes(nodes: readonly CanvasNode[], point: CanvasPoint): CanvasNode | null {
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (
      point.x >= node.x &&
      point.x <= node.x + node.width &&
      point.y >= node.y &&
      point.y <= node.y + node.height
    ) {
      return node;
    }
  }
  return null;
}

/**
 * 节点对齐吸附。
 *
 * 将移动节点的左/中/右（上/中/下）边缘与其它节点的对应边缘比较，
 * 在阈值内取最近的一条线吸附，并返回需要绘制的对齐参考线。
 */
export function snapNodePosition(
  rect: CanvasRect,
  others: readonly CanvasRect[],
  threshold: number,
): SnapResult {
  const limit = Math.max(0, threshold);
  const movingX = [rect.x, rect.x + rect.width / 2, rect.x + rect.width];
  const movingY = [rect.y, rect.y + rect.height / 2, rect.y + rect.height];
  const targetX: number[] = [];
  const targetY: number[] = [];
  for (const other of others) {
    targetX.push(other.x, other.x + other.width / 2, other.x + other.width);
    targetY.push(other.y, other.y + other.height / 2, other.y + other.height);
  }

  let bestDx: number | null = null;
  let guideX: number | null = null;
  for (const moving of movingX) {
    for (const target of targetX) {
      const delta = target - moving;
      if (Math.abs(delta) <= limit && (bestDx === null || Math.abs(delta) < Math.abs(bestDx))) {
        bestDx = delta;
        guideX = target;
      }
    }
  }

  let bestDy: number | null = null;
  let guideY: number | null = null;
  for (const moving of movingY) {
    for (const target of targetY) {
      const delta = target - moving;
      if (Math.abs(delta) <= limit && (bestDy === null || Math.abs(delta) < Math.abs(bestDy))) {
        bestDy = delta;
        guideY = target;
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (guideX !== null) guides.push({ axis: 'x', position: guideX });
  if (guideY !== null) guides.push({ axis: 'y', position: guideY });

  return {
    x: rect.x + (bestDx ?? 0),
    y: rect.y + (bestDy ?? 0),
    guides,
  };
}

/** 以世界坐标中心点创建节点 */
export function createCanvasNode(
  id: string,
  label: string,
  centerX: number,
  centerY: number,
  color: number,
  width = 220,
  height = 96,
): CanvasNode {
  const paletteColor =
    ((Math.trunc(color) % CANVAS_PALETTE_SIZE) + CANVAS_PALETTE_SIZE) % CANVAS_PALETTE_SIZE;
  return {
    id,
    label,
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
    color: paletteColor,
  };
}
