import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Button, Input, Switch } from 'glisse';
import {
  Check,
  Copy,
  LayoutGrid,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Tooltip } from '../components/common/Tooltip';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import { useI18n } from '../stores/languageStore';
import type { TranslationKey } from '../lib/i18n';
import {
  CANVAS_PALETTE_SIZE,
  clampZoom,
  createCanvasNode,
  fitCameraToNodes,
  getNodeRect,
  hitTestNodes,
  screenToWorld,
  snapNodePosition,
  zoomAtPoint,
  type CanvasCamera,
  type CanvasNode,
  type CanvasSize,
  type SnapGuide,
} from '../lib/infiniteCanvas';
import { drawCanvasScene, readCanvasTheme, type CanvasTheme } from '../lib/canvasRenderer';

const STORAGE_KEY = 'jotme.canvas.v1';
const HISTORY_LIMIT = 60;
const SNAP_PIXELS = 8;

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

interface CanvasSnapshot {
  version: 1;
  nodes: CanvasNode[];
  camera: CanvasCamera;
  snapEnabled: boolean;
}

interface LoadedCanvas {
  snapshot: CanvasSnapshot | null;
  needsFit: boolean;
}

interface EditingState {
  id: string;
  value: string;
}

type GestureState =
  | {
      type: 'pan';
      pointerId: number;
      startX: number;
      startY: number;
      moved: boolean;
      cameraStart: CanvasCamera;
    }
  | {
      type: 'drag';
      pointerId: number;
      startX: number;
      startY: number;
      moved: boolean;
      zoom: number;
      snapshot: CanvasNode[];
      origins: Map<string, { x: number; y: number }>;
      singleId: string | null;
    };

let nodeSequence = 0;

function makeNodeId(): string {
  nodeSequence += 1;
  return `canvas-node-${Date.now().toString(36)}-${nodeSequence}`;
}

function createSeedNodes(t: Translate): CanvasNode[] {
  return [
    {
      id: 'seed-ideas',
      label: t('canvas.seedIdeas'),
      x: -380,
      y: -250,
      width: 230,
      height: 96,
      color: 0,
    },
    {
      id: 'seed-scope',
      label: t('canvas.seedScope'),
      x: -90,
      y: -280,
      width: 250,
      height: 108,
      color: 1,
    },
    {
      id: 'seed-sketch',
      label: t('canvas.seedSketch'),
      x: 220,
      y: -232,
      width: 220,
      height: 96,
      color: 5,
    },
    {
      id: 'seed-visual',
      label: t('canvas.seedVisual'),
      x: -340,
      y: -82,
      width: 240,
      height: 100,
      color: 2,
    },
    {
      id: 'seed-build',
      label: t('canvas.seedBuild'),
      x: -40,
      y: -96,
      width: 260,
      height: 112,
      color: 3,
    },
    {
      id: 'seed-launch',
      label: t('canvas.seedLaunch'),
      x: 280,
      y: -36,
      width: 230,
      height: 96,
      color: 4,
    },
  ];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function loadSavedCanvas(): LoadedCanvas {
  if (typeof window === 'undefined') return { snapshot: null, needsFit: true };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { snapshot: null, needsFit: true };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { snapshot: null, needsFit: true };
    const data = parsed as Record<string, unknown>;
    if (!Array.isArray(data.nodes)) return { snapshot: null, needsFit: true };

    const nodes: CanvasNode[] = [];
    for (const rawNode of data.nodes) {
      if (!rawNode || typeof rawNode !== 'object') continue;
      const item = rawNode as Record<string, unknown>;
      if (typeof item.id !== 'string' || typeof item.label !== 'string') continue;
      if (!isFiniteNumber(item.x) || !isFiniteNumber(item.y)) continue;
      const width = isFiniteNumber(item.width) ? Math.max(92, item.width) : 220;
      const height = isFiniteNumber(item.height) ? Math.max(60, item.height) : 96;
      const rawColor = isFiniteNumber(item.color) ? Math.trunc(item.color) : 0;
      const color = ((rawColor % CANVAS_PALETTE_SIZE) + CANVAS_PALETTE_SIZE) % CANVAS_PALETTE_SIZE;
      nodes.push({
        id: item.id,
        label: item.label,
        x: item.x,
        y: item.y,
        width,
        height,
        color,
      });
    }
    // 存档里原本有节点，但全部校验失败时回退到初始种子，避免用户看到画布被清空
    if (data.nodes.length > 0 && nodes.length === 0) return { snapshot: null, needsFit: true };

    const rawCamera =
      data.camera && typeof data.camera === 'object'
        ? (data.camera as Record<string, unknown>)
        : null;
    const hasValidCamera =
      rawCamera !== null &&
      isFiniteNumber(rawCamera.x) &&
      isFiniteNumber(rawCamera.y) &&
      isFiniteNumber(rawCamera.zoom);
    const camera: CanvasCamera = hasValidCamera
      ? {
          x: rawCamera.x as number,
          y: rawCamera.y as number,
          zoom: clampZoom(rawCamera.zoom as number),
        }
      : { x: 0, y: 0, zoom: 1 };

    return {
      snapshot: {
        version: 1,
        nodes,
        camera,
        snapEnabled: typeof data.snapEnabled === 'boolean' ? data.snapEnabled : true,
      },
      needsFit: !hasValidCamera,
    };
  } catch {
    return { snapshot: null, needsFit: true };
  }
}

function guidesEqual(a: readonly SnapGuide[], b: readonly SnapGuide[]): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index].axis !== b[index].axis || a[index].position !== b[index].position) return false;
  }
  return true;
}

/** 检查器文字输入：组件按「节点 id + 当前文字」作为 key 重新挂载，无需额外同步草稿 */
function NodeLabelInput({
  label,
  ariaLabel,
  placeholder,
  onCommit,
}: {
  label: string;
  ariaLabel: string;
  placeholder: string;
  onCommit: (nextLabel: string) => void;
}) {
  const [value, setValue] = useState(label);

  const commit = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setValue(label);
      return;
    }
    if (trimmed !== label) onCommit(trimmed);
  };

  return (
    <Input
      value={value}
      onValueChange={setValue}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          setValue(label);
          event.currentTarget.blur();
        }
      }}
      maxLength={120}
      aria-label={ariaLabel}
      placeholder={placeholder}
    />
  );
}

export default function CanvasPage() {
  const { t } = useI18n();
  const setInspectorScrollNode = useRubberBandScroll();
  const setNodeListScrollNode = useRubberBandScroll();
  const [loaded] = useState<LoadedCanvas>(() => loadSavedCanvas());
  const initialData = loaded.snapshot;

  const [nodes, setNodes] = useState<CanvasNode[]>(() => initialData?.nodes ?? createSeedNodes(t));
  const [camera, setCamera] = useState<CanvasCamera>(
    () => initialData?.camera ?? { x: 0, y: 0, zoom: 1 },
  );
  const [size, setSize] = useState<CanvasSize>({ width: 0, height: 0 });
  const [theme, setTheme] = useState<CanvasTheme>(() => readCanvasTheme());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(initialData?.snapEnabled ?? true);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [gestureType, setGestureType] = useState<'idle' | 'pan' | 'drag'>('idle');
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
  const [historyAvailability, setHistoryAvailability] = useState({
    canUndo: false,
    canRedo: false,
  });

  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const gestureRef = useRef<GestureState | null>(null);
  const historyRef = useRef<{ past: CanvasNode[][]; future: CanvasNode[][] }>({
    past: [],
    future: [],
  });
  const needsInitialFitRef = useRef(initialData === null || loaded.needsFit);
  const nextColorRef = useRef(initialData ? initialData.nodes.length : 6);

  const nodesRef = useRef(nodes);
  const cameraRef = useRef(camera);
  const sizeRef = useRef(size);
  const selectedIdsRef = useRef(selectedIds);
  const editingRef = useRef(editing);
  const snapEnabledRef = useRef(snapEnabled);

  // 状态提交后同步给事件处理函数使用的 ref
  useLayoutEffect(() => {
    nodesRef.current = nodes;
    cameraRef.current = camera;
    sizeRef.current = size;
    selectedIdsRef.current = selectedIds;
    editingRef.current = editing;
    snapEnabledRef.current = snapEnabled;
  }, [camera, editing, nodes, selectedIds, size, snapEnabled]);

  const editingId = editing?.id ?? null;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const singleSelected =
    selectedIds.length === 1 ? (nodes.find((node) => node.id === selectedIds[0]) ?? null) : null;
  const editingNode = editing ? (nodes.find((node) => node.id === editing.id) ?? null) : null;

  const { canUndo, canRedo } = historyAvailability;

  /** 把撤销栈当前可用状态同步给工具栏按钮 */
  const publishHistoryAvailability = useCallback(() => {
    setHistoryAvailability({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }, []);

  /** 写入节点并压入撤销栈；不修改节点时跳过 */
  const commitNodes = useCallback(
    (updater: CanvasNode[] | ((previous: CanvasNode[]) => CanvasNode[])) => {
      const previous = nodesRef.current;
      const next =
        typeof updater === 'function'
          ? (updater as (previous: CanvasNode[]) => CanvasNode[])(previous)
          : updater;
      if (next === previous) return;
      nodesRef.current = next;
      setNodes(next);
      historyRef.current = {
        past: [...historyRef.current.past, previous].slice(-HISTORY_LIMIT),
        future: [],
      };
      publishHistoryAvailability();
    },
    [publishHistoryAvailability],
  );

  const applyCamera = useCallback((next: CanvasCamera) => {
    cameraRef.current = next;
    setCamera(next);
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      const current = cameraRef.current;
      const viewport = sizeRef.current;
      applyCamera(
        zoomAtPoint(
          current,
          { x: viewport.width / 2, y: viewport.height / 2 },
          current.zoom * factor,
        ),
      );
    },
    [applyCamera],
  );

  const resetZoom = useCallback(() => {
    const current = cameraRef.current;
    const viewport = sizeRef.current;
    applyCamera(zoomAtPoint(current, { x: viewport.width / 2, y: viewport.height / 2 }, 1));
  }, [applyCamera]);

  const undo = useCallback(() => {
    const history = historyRef.current;
    if (history.past.length === 0) return;
    const previous = history.past[history.past.length - 1];
    const current = nodesRef.current;
    historyRef.current = {
      past: history.past.slice(0, -1),
      future: [current, ...history.future],
    };
    nodesRef.current = previous;
    setNodes(previous);
    setSelectedIds((ids) => ids.filter((id) => previous.some((node) => node.id === id)));
    setEditing(null);
    setGuides([]);
    publishHistoryAvailability();
  }, [publishHistoryAvailability]);

  const redo = useCallback(() => {
    const history = historyRef.current;
    if (history.future.length === 0) return;
    const next = history.future[0];
    const current = nodesRef.current;
    historyRef.current = {
      past: [...history.past, current].slice(-HISTORY_LIMIT),
      future: history.future.slice(1),
    };
    nodesRef.current = next;
    setNodes(next);
    setSelectedIds((ids) => ids.filter((id) => next.some((node) => node.id === id)));
    setEditing(null);
    setGuides([]);
    publishHistoryAvailability();
  }, [publishHistoryAvailability]);

  const deleteSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    commitNodes((previous) => previous.filter((node) => !idSet.has(node.id)));
    setSelectedIds([]);
    setGuides([]);
    if (editingRef.current && idSet.has(editingRef.current.id)) {
      editingRef.current = null;
      setEditing(null);
    }
  }, [commitNodes]);

  const duplicateSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const copies: CanvasNode[] = [];
    const newIds: string[] = [];
    for (const node of nodesRef.current) {
      if (!idSet.has(node.id)) continue;
      const id = makeNodeId();
      copies.push({
        ...node,
        id,
        x: node.x + 32,
        y: node.y + 32,
        label: t('canvas.copyLabel', { label: node.label || t('canvas.unnamedNode') }),
      });
      newIds.push(id);
    }
    if (copies.length === 0) return;
    commitNodes((previous) => [...previous, ...copies]);
    setSelectedIds(newIds);
    setGuides([]);
  }, [commitNodes, t]);

  const arrangeNodes = useCallback(() => {
    const current = nodesRef.current;
    if (current.length === 0) return;
    const gap = 28;
    const maxWidth = Math.max(...current.map((node) => node.width));
    const maxHeight = Math.max(...current.map((node) => node.height));
    const columns = Math.ceil(Math.sqrt(current.length));
    const rows = Math.ceil(current.length / columns);
    const totalWidth = columns * maxWidth + (columns - 1) * gap;
    const totalHeight = rows * maxHeight + (rows - 1) * gap;
    const arranged = current.map((node, index) => ({
      ...node,
      x: (index % columns) * (maxWidth + gap) - totalWidth / 2,
      y: Math.floor(index / columns) * (maxHeight + gap) - totalHeight / 2,
    }));
    commitNodes(arranged);
    const fitted = fitCameraToNodes(arranged, sizeRef.current, 64);
    if (fitted) applyCamera(fitted);
  }, [applyCamera, commitNodes]);

  const fitView = useCallback(() => {
    const fitted = fitCameraToNodes(nodesRef.current, sizeRef.current, 64);
    if (fitted) applyCamera(fitted);
  }, [applyCamera]);

  const beginEditing = useCallback((node: CanvasNode) => {
    setSelectedIds([node.id]);
    setGuides([]);
    setEditing({ id: node.id, value: node.label });
  }, []);

  const commitEditing = useCallback(() => {
    const current = editingRef.current;
    if (!current) return;
    const trimmed = current.value.trim();
    editingRef.current = null;
    setEditing(null);
    const node = nodesRef.current.find((item) => item.id === current.id);
    if (!node) return;
    const nextLabel = trimmed || t('canvas.unnamedNode');
    if (nextLabel !== node.label) {
      commitNodes((previous) =>
        previous.map((item) => (item.id === current.id ? { ...item, label: nextLabel } : item)),
      );
    }
  }, [commitNodes, t]);

  const cancelEditing = useCallback(() => {
    editingRef.current = null;
    setEditing(null);
  }, []);

  // 主题切换时重新读取 CSS 颜色
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setTheme(readCanvasTheme());
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-accent'],
    });
    return () => observer.disconnect();
  }, []);

  // 监听画布容器尺寸变化（HMR / 布局切换后也强制按实际尺寸重新同步）
  useEffect(() => {
    const element = surfaceRef.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      const width = Math.max(0, Math.round(rect.width));
      const height = Math.max(0, Math.round(rect.height));
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    // 等首帧样式与布局稳定后再校准一次，避免开发态热更新期间量到旧尺寸
    const frame = window.requestAnimationFrame(update);
    const settleTimer = window.setTimeout(update, 200);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
    };
  }, []);

  // 首次拿到尺寸后适配初始视图
  useEffect(() => {
    if (hydrated || size.width <= 1 || size.height <= 1) return;
    if (needsInitialFitRef.current) {
      const fitted = fitCameraToNodes(nodesRef.current, size, 64);
      if (fitted) {
        cameraRef.current = fitted;
        setCamera(fitted);
      }
      needsInitialFitRef.current = false;
    }
    setHydrated(true);
  }, [hydrated, size]);

  // 防抖自动保存节点、相机与吸附开关
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      const snapshot: CanvasSnapshot = { version: 1, nodes, camera, snapEnabled };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // 本地存储不可用时静默跳过，画布仍可继续使用
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [camera, hydrated, nodes, snapEnabled]);

  // 绘制到 Canvas
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // 始终以画布实际 CSS 尺寸绘制，避免布局/热更新后沿用过期的测量尺寸导致位图被拉伸
    const rect = canvas.getBoundingClientRect();
    const viewport = {
      width: Math.max(0, Math.round(rect.width)),
      height: Math.max(0, Math.round(rect.height)),
    };
    if (viewport.width <= 0 || viewport.height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(viewport.width * dpr));
    const pixelHeight = Math.max(1, Math.round(viewport.height * dpr));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCanvasScene(ctx, {
      viewport,
      camera,
      nodes,
      theme,
      selectedIds,
      editingId,
      guides,
    });
  }, [camera, editingId, guides, nodes, selectedIds, size, theme]);

  // 滚轮平移 / Ctrl(⌘) + 滚轮以指针为锚点缩放
  useEffect(() => {
    const element = surfaceRef.current;
    if (!element) return;
    const handleWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-canvas-ui], [data-canvas-editor]')) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const current = cameraRef.current;
      if (event.ctrlKey || event.metaKey) {
        const factor = Math.exp(-event.deltaY * 0.0015);
        applyCamera(zoomAtPoint(current, anchor, current.zoom * factor));
        return;
      }
      const viewport = sizeRef.current;
      const unit =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? Math.max(viewport.height, 1) : 1;
      applyCamera({
        ...current,
        x: current.x - event.deltaX * unit,
        y: current.y - event.deltaY * unit,
      });
    };
    element.addEventListener('wheel', handleWheel, { passive: false });
    return () => element.removeEventListener('wheel', handleWheel);
  }, [applyCamera]);

  // 拖拽 / 平移手势在 window 上跟踪，指针移出画布仍能连续更新
  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;

      if (gesture.type === 'pan') {
        if (!gesture.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
        gesture.moved = true;
        applyCamera({
          x: gesture.cameraStart.x + dx,
          y: gesture.cameraStart.y + dy,
          zoom: gesture.cameraStart.zoom,
        });
        return;
      }

      if (!gesture.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      gesture.moved = true;
      const dxWorld = dx / gesture.zoom;
      const dyWorld = dy / gesture.zoom;
      let nextGuides: SnapGuide[] = [];
      let nextNodes: CanvasNode[];

      if (gesture.singleId && snapEnabledRef.current) {
        const single = gesture.snapshot.find((node) => node.id === gesture.singleId);
        const origin = gesture.origins.get(gesture.singleId);
        if (single && origin) {
          const candidate = {
            x: origin.x + dxWorld,
            y: origin.y + dyWorld,
            width: single.width,
            height: single.height,
          };
          const others = gesture.snapshot
            .filter((node) => node.id !== gesture.singleId)
            .map(getNodeRect);
          const snapped = snapNodePosition(candidate, others, SNAP_PIXELS / gesture.zoom);
          nextGuides = snapped.guides;
          nextNodes = gesture.snapshot.map((node) =>
            node.id === gesture.singleId ? { ...node, x: snapped.x, y: snapped.y } : node,
          );
        } else {
          nextNodes = gesture.snapshot;
        }
      } else {
        nextNodes = gesture.snapshot.map((node) => {
          const origin = gesture.origins.get(node.id);
          return origin ? { ...node, x: origin.x + dxWorld, y: origin.y + dyWorld } : node;
        });
      }

      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      setGuides((previous) => (guidesEqual(previous, nextGuides) ? previous : nextGuides));
    };

    const finishGesture = (event: PointerEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      if (gesture.type === 'drag' && gesture.moved) {
        historyRef.current = {
          past: [...historyRef.current.past, gesture.snapshot].slice(-HISTORY_LIMIT),
          future: [],
        };
        publishHistoryAvailability();
      }
      gestureRef.current = null;
      setGestureType('idle');
      setGuides([]);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishGesture);
    window.addEventListener('pointercancel', finishGesture);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishGesture);
      window.removeEventListener('pointercancel', finishGesture);
    };
  }, [applyCamera, publishHistoryAvailability]);

  // 键盘快捷键
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[data-canvas-editor]')
        ) {
          return;
        }
        if (
          (event.key === 'Enter' || event.key === ' ') &&
          target.closest('button, a, [role="button"]')
        ) {
          return;
        }
      }
      if (editingRef.current) return;

      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (modifier && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (modifier && key === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (modifier && (event.key === '=' || event.key === '+')) {
        event.preventDefault();
        zoomBy(1.2);
        return;
      }
      if (modifier && event.key === '-') {
        event.preventDefault();
        zoomBy(1 / 1.2);
        return;
      }
      if (modifier && event.key === '0') {
        event.preventDefault();
        resetZoom();
        return;
      }
      if (modifier || event.altKey) return;

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedIdsRef.current.length === 0) return;
        event.preventDefault();
        deleteSelected();
        return;
      }
      if (event.key === 'Escape') {
        if (selectedIdsRef.current.length === 0) return;
        setSelectedIds([]);
        setGuides([]);
        return;
      }
      if (event.key === 'Enter') {
        const ids = selectedIdsRef.current;
        if (ids.length !== 1) return;
        const node = nodesRef.current.find((item) => item.id === ids[0]);
        if (!node) return;
        event.preventDefault();
        beginEditing(node);
        return;
      }
      if (event.key.startsWith('Arrow')) {
        const ids = selectedIdsRef.current;
        if (ids.length === 0) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const delta =
          event.key === 'ArrowLeft'
            ? { x: -step, y: 0 }
            : event.key === 'ArrowRight'
              ? { x: step, y: 0 }
              : event.key === 'ArrowUp'
                ? { x: 0, y: -step }
                : { x: 0, y: step };
        const idSet = new Set(ids);
        commitNodes((previous) =>
          previous.map((node) =>
            idSet.has(node.id) ? { ...node, x: node.x + delta.x, y: node.y + delta.y } : node,
          ),
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [beginEditing, commitNodes, deleteSelected, redo, resetZoom, undo, zoomBy]);

  // 节点文字编辑框出现时自动聚焦并全选
  useEffect(() => {
    if (!editingId) return;
    const input = inlineInputRef.current;
    if (!input) return;
    input.focus();
    input.select();
  }, [editingId]);

  const addNodeAtViewportCenter = () => {
    if (editingRef.current) commitEditing();
    const viewport = sizeRef.current;
    const world = screenToWorld(
      { x: viewport.width / 2, y: viewport.height / 2 },
      cameraRef.current,
    );
    const id = makeNodeId();
    const color = nextColorRef.current % CANVAS_PALETTE_SIZE;
    nextColorRef.current += 1;
    const label = t('canvas.newNodeLabel');
    const node = createCanvasNode(id, label, world.x, world.y, color);
    commitNodes((previous) => [...previous, node]);
    setSelectedIds([id]);
    setGuides([]);
    setEditing({ id, value: label });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    if (editingRef.current) commitEditing();
    const element = surfaceRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const world = screenToWorld(point, cameraRef.current);

    if (event.button === 0) {
      const hit = hitTestNodes(nodesRef.current, world);
      if (hit) {
        const additive = event.shiftKey || event.ctrlKey || event.metaKey;
        if (additive) {
          const exists = selectedIdsRef.current.includes(hit.id);
          const nextIds = exists
            ? selectedIdsRef.current.filter((id) => id !== hit.id)
            : [...selectedIdsRef.current, hit.id];
          selectedIdsRef.current = nextIds;
          setSelectedIds(nextIds);
          return;
        }

        const wasSelected = selectedIdsRef.current.includes(hit.id);
        const ids =
          wasSelected && selectedIdsRef.current.length > 1 ? selectedIdsRef.current : [hit.id];
        if (!wasSelected || selectedIdsRef.current.length === 1) {
          selectedIdsRef.current = [hit.id];
          setSelectedIds([hit.id]);
        }

        const origins = new Map<string, { x: number; y: number }>();
        const idSet = new Set(ids);
        for (const node of nodesRef.current) {
          if (idSet.has(node.id)) origins.set(node.id, { x: node.x, y: node.y });
        }
        gestureRef.current = {
          type: 'drag',
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          moved: false,
          zoom: cameraRef.current.zoom,
          snapshot: nodesRef.current,
          origins,
          singleId: ids.length === 1 ? hit.id : null,
        };
        setGestureType('drag');
        setHoverNodeId(null);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // 某些环境不支持指针捕获时忽略，window 监听仍可工作
        }
        return;
      }
      selectedIdsRef.current = [];
      setSelectedIds([]);
    } else {
      event.preventDefault();
    }

    gestureRef.current = {
      type: 'pan',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      cameraStart: cameraRef.current,
    };
    setGestureType('pan');
    setHoverNodeId(null);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 指针捕获不可用时忽略
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (gestureRef.current) return;
    const target = event.target as HTMLElement | null;
    if (target && target.closest('[data-canvas-editor]')) return;
    const element = surfaceRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const world = screenToWorld(
      { x: event.clientX - rect.left, y: event.clientY - rect.top },
      cameraRef.current,
    );
    const hit = hitTestNodes(nodesRef.current, world);
    const nextId = hit?.id ?? null;
    setHoverNodeId((previous) => (previous === nextId ? previous : nextId));
  };

  const handlePointerLeave = () => {
    if (!gestureRef.current) setHoverNodeId(null);
  };

  const handleDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target && target.closest('[data-canvas-ui], [data-canvas-editor]')) return;
    if (editingRef.current) commitEditing();
    const element = surfaceRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const world = screenToWorld(point, cameraRef.current);
    const hit = hitTestNodes(nodesRef.current, world);
    if (hit) {
      beginEditing(hit);
      return;
    }

    const id = makeNodeId();
    const color = nextColorRef.current % CANVAS_PALETTE_SIZE;
    nextColorRef.current += 1;
    const label = t('canvas.newNodeLabel');
    const node = createCanvasNode(id, label, world.x, world.y, color);
    commitNodes((previous) => [...previous, node]);
    setSelectedIds([id]);
    setGuides([]);
    setEditing({ id, value: label });
  };

  const revealNode = (node: CanvasNode) => {
    selectedIdsRef.current = [node.id];
    setSelectedIds([node.id]);
    setGuides([]);
    const current = cameraRef.current;
    const viewport = sizeRef.current;
    const screenX = node.x * current.zoom + current.x;
    const screenY = node.y * current.zoom + current.y;
    const screenRight = screenX + node.width * current.zoom;
    const screenBottom = screenY + node.height * current.zoom;
    const outside =
      screenX < 24 ||
      screenY < 24 ||
      screenRight > viewport.width - 24 ||
      screenBottom > viewport.height - 24;
    if (outside) {
      applyCamera({
        ...current,
        x: viewport.width / 2 - (node.x + node.width / 2) * current.zoom,
        y: viewport.height / 2 - (node.y + node.height / 2) * current.zoom,
      });
    }
  };

  let editorStyle: CSSProperties | null = null;
  if (editing && editingNode) {
    const zoom = camera.zoom;
    const sx = editingNode.x * zoom + camera.x;
    const sy = editingNode.y * zoom + camera.y;
    const width = editingNode.width * zoom;
    const height = editingNode.height * zoom;
    const paddingX = Math.max(10, 18 * zoom);
    const paddingY = Math.max(8, 14 * zoom);
    const barWidth = Math.max(3, 4 * zoom);
    const left = Math.max(4, sx + paddingX + barWidth + Math.max(8, 12 * zoom));
    const top = sy + paddingY;
    editorStyle = {
      left,
      top,
      width: Math.max(72, sx + width - paddingX - left),
      height: Math.max(28, height - paddingY * 2),
      fontSize: Math.max(12, 15 * zoom),
    };
  }

  const cursor =
    gestureType === 'pan' || gestureType === 'drag' ? 'grabbing' : hoverNodeId ? 'pointer' : 'grab';

  return (
    <div className="flex flex-col h-full px-8 py-4">
      <div className="flex flex-col flex-1 min-h-0 surface-card overflow-hidden">
        <div className="shrink-0 px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-text">{t('canvas.title')}</h1>
            <p className="text-body text-text-tertiary mt-1">{t('canvas.subtitle')}</p>
          </div>
          <span className="shrink-0 rounded-[var(--radius-pill)] surface-inset px-3 py-1.5 text-caption text-text-tertiary">
            {t('canvas.autosave')}
          </span>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-2.5">
          <div className="flex items-center gap-1">
            <Button variant="filled" size="sm" icon={<Plus />} onClick={addNodeAtViewportCenter}>
              {t('canvas.addNode')}
            </Button>
            <span className="mx-1 h-5 w-px bg-[var(--color-border)]" aria-hidden="true" />
            <Tooltip label={t('canvas.arrange')} side="bottom">
              <Button
                variant="glass"
                size="sm"
                icon={<LayoutGrid />}
                aria-label={t('canvas.arrange')}
                disabled={nodes.length === 0}
                onClick={arrangeNodes}
              />
            </Tooltip>
            <Tooltip label={t('canvas.fit')} side="bottom">
              <Button
                variant="glass"
                size="sm"
                icon={<Maximize2 />}
                aria-label={t('canvas.fit')}
                disabled={nodes.length === 0}
                onClick={fitView}
              />
            </Tooltip>
            <span className="mx-1 h-5 w-px bg-[var(--color-border)]" aria-hidden="true" />
            <Tooltip label={t('canvas.undo')} side="bottom">
              <Button
                variant="glass"
                size="sm"
                icon={<Undo2 />}
                aria-label={t('canvas.undo')}
                disabled={!canUndo}
                onClick={undo}
              />
            </Tooltip>
            <Tooltip label={t('canvas.redo')} side="bottom">
              <Button
                variant="glass"
                size="sm"
                icon={<Redo2 />}
                aria-label={t('canvas.redo')}
                disabled={!canRedo}
                onClick={redo}
              />
            </Tooltip>
          </div>

          <div className="flex items-center gap-0.5 rounded-[var(--radius-pill)] surface-inset p-1">
            <Tooltip label={t('canvas.zoomOut')} side="bottom">
              <Button
                variant="glass"
                size="sm"
                icon={<Minus />}
                aria-label={t('canvas.zoomOut')}
                onClick={() => zoomBy(1 / 1.2)}
              />
            </Tooltip>
            <button
              type="button"
              aria-label={t('canvas.resetZoom')}
              onClick={resetZoom}
              className="rounded-[var(--radius-pill)] px-2 py-1 text-caption tabular-nums text-text-secondary transition-colors hover:text-text"
            >
              {Math.round(camera.zoom * 100)}%
            </button>
            <Tooltip label={t('canvas.zoomIn')} side="bottom">
              <Button
                variant="glass"
                size="sm"
                icon={<Plus />}
                aria-label={t('canvas.zoomIn')}
                onClick={() => zoomBy(1.2)}
              />
            </Tooltip>
          </div>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="relative flex-1 min-h-0 overflow-hidden">
            <div
              ref={surfaceRef}
              className="absolute inset-0 select-none touch-none overflow-hidden"
              style={{ cursor }}
              role="application"
              aria-label={t('canvas.boardAria')}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerLeave={handlePointerLeave}
              onDoubleClick={handleDoubleClick}
            >
              <canvas
                ref={canvasRef}
                className="block h-full w-full pointer-events-none"
                aria-hidden="true"
              />

              {editing && editorStyle && (
                <input
                  ref={inlineInputRef}
                  data-canvas-editor="true"
                  type="text"
                  value={editing.value}
                  maxLength={120}
                  spellCheck={false}
                  aria-label={t('canvas.nodeLabel')}
                  placeholder={t('canvas.nodeLabelPlaceholder')}
                  style={editorStyle}
                  className="absolute z-10 rounded-sm border border-[var(--color-blue-500)] bg-[var(--color-surface-input)] px-2 text-text outline-none shadow-md"
                  onChange={(event) => {
                    const value = event.target.value;
                    setEditing((previous) => (previous ? { ...previous, value } : previous));
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                  onBlur={commitEditing}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitEditing();
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      cancelEditing();
                    }
                  }}
                />
              )}
            </div>

            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 hidden justify-center lg:flex">
              <span className="surface-card rounded-[var(--radius-pill)] px-3.5 py-2 text-caption text-text-tertiary">
                {t('canvas.hint')}
              </span>
            </div>
          </div>

          <aside
            aria-label={t('canvas.inspectorAria')}
            className="hidden w-[272px] shrink-0 flex-col border-l border-[var(--color-border)] lg:flex"
          >
            <div
              ref={setInspectorScrollNode}
              className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-body font-semibold text-text">{t('canvas.inspector')}</span>
                <span className="text-caption tabular-nums text-text-tertiary">
                  {t('canvas.nodeCount', { n: nodes.length })}
                </span>
              </div>

              {singleSelected ? (
                <div className="flex flex-col gap-2.5">
                  <span className="text-caption text-text-secondary">
                    {t('canvas.selectedNode')}
                  </span>
                  <NodeLabelInput
                    key={`${singleSelected.id}:${singleSelected.label}`}
                    label={singleSelected.label}
                    ariaLabel={t('canvas.nodeLabel')}
                    placeholder={t('canvas.nodeLabelPlaceholder')}
                    onCommit={(nextLabel) => {
                      commitNodes((previous) =>
                        previous.map((node) =>
                          node.id === singleSelected.id ? { ...node, label: nextLabel } : node,
                        ),
                      );
                    }}
                  />
                  <div>
                    <span className="text-caption text-text-secondary">
                      {t('canvas.nodeColor')}
                    </span>
                    <div className="mt-1.5 flex items-center gap-2">
                      {Array.from({ length: CANVAS_PALETTE_SIZE }, (_, index) => {
                        const active = singleSelected.color === index;
                        return (
                          <button
                            key={index}
                            type="button"
                            aria-label={t('canvas.colorN', { n: index + 1 })}
                            aria-pressed={active}
                            onClick={() => {
                              if (active) return;
                              commitNodes((previous) =>
                                previous.map((node) =>
                                  node.id === singleSelected.id ? { ...node, color: index } : node,
                                ),
                              );
                            }}
                            className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-transform hover:scale-105 ${
                              active ? 'border-[var(--color-text)] scale-105' : 'border-transparent'
                            }`}
                            style={{
                              backgroundColor: theme.palette[index] ?? theme.palette[0],
                            }}
                          >
                            {active && (
                              <Check
                                className="h-3.5 w-3.5"
                                style={{
                                  color: '#ffffff',
                                  filter: 'drop-shadow(0 1px 1px rgba(0, 0, 0, 0.35))',
                                }}
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="glass"
                      size="sm"
                      icon={<Copy />}
                      className="flex-1"
                      onClick={duplicateSelected}
                    >
                      {t('canvas.duplicate')}
                    </Button>
                    <Button
                      variant="glass"
                      size="sm"
                      icon={<Trash2 />}
                      className="flex-1"
                      onClick={deleteSelected}
                    >
                      {t('canvas.delete')}
                    </Button>
                  </div>
                </div>
              ) : selectedIds.length > 1 ? (
                <p className="rounded-[var(--radius-md)] surface-inset p-3 text-caption leading-relaxed text-text-secondary">
                  {t('canvas.multiSelected', { n: selectedIds.length })}
                </p>
              ) : (
                <p className="rounded-[var(--radius-md)] surface-inset p-3 text-caption leading-relaxed text-text-tertiary">
                  {t('canvas.selectHint')}
                </p>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3">
                <span className="text-caption text-text-secondary">{t('canvas.snap')}</span>
                <Switch
                  checked={snapEnabled}
                  onCheckedChange={setSnapEnabled}
                  aria-label={t('canvas.snap')}
                />
              </div>

              <details className="group border-t border-[var(--color-border)] pt-3">
                <summary className="cursor-pointer list-none text-caption font-medium text-text-secondary transition-colors hover:text-text [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="text-[10px] transition-transform group-open:rotate-90"
                      aria-hidden="true"
                    >
                      ▸
                    </span>
                    {t('canvas.tipTitle')}
                  </span>
                </summary>
                <ul className="mt-2 flex flex-col gap-1.5 pl-1 text-caption leading-relaxed text-text-tertiary">
                  <li>{t('canvas.tipPan')}</li>
                  <li>{t('canvas.tipZoom')}</li>
                  <li>{t('canvas.tipSelect')}</li>
                  <li>{t('canvas.tipAdd')}</li>
                  <li>{t('canvas.tipEdit')}</li>
                  <li>{t('canvas.tipDelete')}</li>
                  <li>{t('canvas.tipUndo')}</li>
                </ul>
              </details>

              <div className="border-t border-[var(--color-border)] pt-3">
                <span className="text-caption font-medium text-text-secondary">
                  {t('canvas.nodes')}
                </span>
                <div
                  ref={setNodeListScrollNode}
                  className="mt-2 flex max-h-64 flex-col gap-1 overflow-y-auto pr-1"
                >
                  {nodes.length === 0 ? (
                    <p className="text-caption text-text-tertiary">{t('canvas.emptyList')}</p>
                  ) : (
                    nodes.map((node) => {
                      const selected = selectedSet.has(node.id);
                      return (
                        <button
                          key={node.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => revealNode(node)}
                          className={`flex items-center gap-2 rounded-[var(--radius-md)] px-2 py-1.5 text-left text-caption transition-colors ${
                            selected
                              ? 'bg-[var(--color-blue-500)]/15 text-text'
                              : 'text-text-secondary hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{
                              backgroundColor: theme.palette[node.color] ?? theme.palette[0],
                            }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{node.label || t('canvas.unnamedNode')}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
