import type { ComponentType } from 'react';

type RouteModule = { default: ComponentType };

/**
 * 路由懒加载 chunk 注册表。
 *
 * router 的 lazy() 与侧栏悬停/聚焦预取共用同一份动态 import 函数，
 * 确保浏览器/Electron 模块缓存命中同一 chunk，避免重复声明导入路径。
 */
export const ROUTE_CHUNKS = {
  worklog: () => import('../pages/WorkLogPage'),
  kanban: () => import('../pages/KanbanPage'),
  report: () => import('../pages/ReportPage'),
  reports: () => import('../pages/ReportsPage'),
  stats: () => import('../pages/StatsPage'),
  calendar: () => import('../pages/CalendarPage'),
  chat: () => import('../pages/ChatPage'),
  xray: () => import('../pages/XrayProcessor'),
  onnx: () => import('../pages/OnnxPage'),
  rss: () => import('../pages/RssPage'),
  ocr: () => import('../pages/OcrPage'),
  pp: () => import('../pages/OcrPagePP'),
  'fluid-glass': () => import('../pages/FluidGlassPage'),
  interaction: () => import('../pages/InteractionPage'),
  'image-tool': () => import('../pages/ImageToolPage'),
  canvas: () => import('../pages/CanvasPage'),
  dotnet: () => import('../pages/DotnetBridgePage'),
  'model-config': () => import('../pages/ModelConfigPage'),
  'ai-stats': () => import('../pages/AiStatsPage'),
  typing: () => import('../features/typing/TypingPage'),
  settings: () => import('../pages/SettingsPage'),
  'annual-summary': () => import('../features/annual-summary/AnnualSummaryPage'),
} satisfies Record<string, () => Promise<RouteModule>>;

export type RouteChunkKey = keyof typeof ROUTE_CHUNKS;

const prefetchedChunks = new Set<RouteChunkKey>();

/** 从路径（可带查询串/哈希）解析出已注册的路由 chunk 键 */
export function resolveRouteKey(pathOrPathname: string): RouteChunkKey | null {
  const withoutQuery = pathOrPathname.split(/[?#]/)[0] ?? '';
  const segment = withoutQuery.replace(/^\/+|\/+$/g, '').split('/')[0] ?? '';
  if (segment === '' || !Object.prototype.hasOwnProperty.call(ROUTE_CHUNKS, segment)) {
    return null;
  }
  return segment as RouteChunkKey;
}

/**
 * 预取路由对应的页面 chunk：
 * - 同一路由只触发一次动态 import，重复悬停/聚焦直接跳过
 * - 预取失败时移除记录，真正导航或下次悬停仍可重试
 * - 失败静默吞掉，不干扰当前页面
 */
export function prefetchRouteChunk(pathOrPathname: string): void {
  const key = resolveRouteKey(pathOrPathname);
  if (!key || prefetchedChunks.has(key)) return;
  prefetchedChunks.add(key);
  void ROUTE_CHUNKS[key]().catch(() => {
    prefetchedChunks.delete(key);
  });
}
