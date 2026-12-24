// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  CANVAS_PALETTE_SIZE,
  MAX_CANVAS_ZOOM,
  MIN_CANVAS_ZOOM,
  clampZoom,
  createCanvasNode,
  fitCameraToNodes,
  getNodesBounds,
  hitTestNodes,
  screenToWorld,
  snapNodePosition,
  worldToScreen,
  zoomAtPoint,
  type CanvasCamera,
  type CanvasNode,
} from '../../src/renderer/src/lib/infiniteCanvas';

function makeNode(overrides: Partial<CanvasNode> & Pick<CanvasNode, 'id'>): CanvasNode {
  return {
    id: overrides.id,
    label: overrides.label ?? overrides.id,
    x: overrides.x ?? 0,
    y: overrides.y ?? 0,
    width: overrides.width ?? 100,
    height: overrides.height ?? 60,
    color: overrides.color ?? 0,
  };
}

describe('无限画布几何计算', () => {
  it('屏幕坐标与世界坐标可以互相转换', () => {
    const camera: CanvasCamera = { x: 120, y: -40, zoom: 2 };
    const world = screenToWorld({ x: 320, y: 160 }, camera);
    expect(world).toEqual({ x: 100, y: 100 });
    expect(worldToScreen(world, camera)).toEqual({ x: 320, y: 160 });
  });

  it('缩放时限制在最小与最大值之间', () => {
    expect(clampZoom(0.01)).toBe(MIN_CANVAS_ZOOM);
    expect(clampZoom(99)).toBe(MAX_CANVAS_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('围绕指针缩放时锚点下的世界坐标不变', () => {
    const camera: CanvasCamera = { x: 30, y: 20, zoom: 1 };
    const anchor = { x: 240, y: 180 };
    const before = screenToWorld(anchor, camera);
    const next = zoomAtPoint(camera, anchor, 2.5);
    const after = screenToWorld(anchor, next);

    expect(next.zoom).toBe(2.5);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it('缩放超过上限时会钳制并对齐锚点', () => {
    const camera: CanvasCamera = { x: 0, y: 0, zoom: 1 };
    const next = zoomAtPoint(camera, { x: 100, y: 50 }, 10);
    expect(next.zoom).toBe(MAX_CANVAS_ZOOM);
    expect(screenToWorld({ x: 100, y: 50 }, next)).toEqual({ x: 100, y: 50 });
  });

  it('包围矩形与视口适配能居中显示全部节点', () => {
    const nodes = [
      makeNode({ id: 'a', x: -100, y: -50, width: 100, height: 60 }),
      makeNode({ id: 'b', x: 100, y: 50, width: 200, height: 120 }),
    ];
    expect(getNodesBounds(nodes)).toEqual({ x: -100, y: -50, width: 400, height: 220 });
    expect(getNodesBounds([])).toBeNull();

    const camera = fitCameraToNodes(nodes, { width: 800, height: 600 }, 50);
    expect(camera).not.toBeNull();
    if (!camera) return;
    expect(camera.zoom).toBeGreaterThan(0);
    expect(camera.zoom).toBeLessThanOrEqual(1.25);

    const topLeft = worldToScreen({ x: -100, y: -50 }, camera);
    const bottomRight = worldToScreen({ x: 300, y: 170 }, camera);
    expect(topLeft.x).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(topLeft.y).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(bottomRight.x).toBeLessThanOrEqual(750 + 1e-6);
    expect(bottomRight.y).toBeLessThanOrEqual(550 + 1e-6);
    expect((topLeft.x + bottomRight.x) / 2).toBeCloseTo(400, 6);
    expect((topLeft.y + bottomRight.y) / 2).toBeCloseTo(300, 6);
  });

  it('空节点或零尺寸视口不会生成相机参数', () => {
    expect(fitCameraToNodes([], { width: 800, height: 600 })).toBeNull();
    expect(
      fitCameraToNodes([makeNode({ id: 'a' })], { width: 0, height: 600 }),
    ).toBeNull();
  });

  it('命中测试返回绘制顺序最上层的节点', () => {
    const bottom = makeNode({ id: 'bottom', x: 0, y: 0 });
    const top = makeNode({ id: 'top', x: 40, y: 20 });
    expect(hitTestNodes([bottom, top], { x: 50, y: 30 })?.id).toBe('top');
    expect(hitTestNodes([bottom, top], { x: 5, y: 5 })?.id).toBe('bottom');
    expect(hitTestNodes([bottom, top], { x: 300, y: 300 })).toBeNull();
  });

  it('移动矩形接近其它节点边缘或中线时吸附并返回参考线', () => {
    const others = [{ x: 200, y: 100, width: 100, height: 60 }];
    // 左边缘距目标左侧 3px，顶边距目标顶边 2px
    const snapped = snapNodePosition(
      { x: 197, y: 102, width: 100, height: 60 },
      others,
      5,
    );
    expect(snapped.x).toBe(200);
    expect(snapped.y).toBe(100);
    expect(snapped.guides).toEqual([
      { axis: 'x', position: 200 },
      { axis: 'y', position: 100 },
    ]);

    // 中心对齐：移动节点中心 x=250、y=130
    const centered = snapNodePosition(
      { x: 203, y: 98, width: 100, height: 60 },
      others,
      3,
    );
    expect(centered.x).toBe(200);
    expect(centered.y).toBe(100);
  });

  it('超出吸附阈值时保持原位且不产生参考线', () => {
    const result = snapNodePosition(
      { x: 0, y: 0, width: 50, height: 50 },
      [{ x: 200, y: 200, width: 100, height: 60 }],
      5,
    );
    expect(result).toEqual({ x: 0, y: 0, guides: [] });
  });

  it('创建节点时按中心定位并归一化颜色索引', () => {
    const node = createCanvasNode('node-1', '新节点', 150, 80, CANVAS_PALETTE_SIZE + 2, 120, 64);
    expect(node).toEqual({
      id: 'node-1',
      label: '新节点',
      x: 90,
      y: 48,
      width: 120,
      height: 64,
      color: 2,
    });

    const negative = createCanvasNode('node-2', '负数颜色', 0, 0, -1);
    expect(negative.color).toBe(CANVAS_PALETTE_SIZE - 1);
    expect(negative.width).toBe(220);
    expect(negative.height).toBe(96);
  });
});
