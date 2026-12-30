import { describe, expect, it } from 'vitest';
import { ROUTE_CHUNKS, resolveRouteKey } from '../../src/renderer/src/lib/routeChunks';

describe('路由 chunk 注册表', () => {
  it('解析常见路径并忽略查询串、哈希与首尾斜杠', () => {
    expect(resolveRouteKey('/worklog')).toBe('worklog');
    expect(resolveRouteKey('worklog')).toBe('worklog');
    expect(resolveRouteKey('//annual-summary/?year=2025#top')).toBe('annual-summary');
    expect(resolveRouteKey('/models/onnx')).toBeNull();
    expect(resolveRouteKey('/unknown')).toBeNull();
    expect(resolveRouteKey('')).toBeNull();
  });

  it('注册的路由与侧栏入口一致，且每个值都是加载函数', () => {
    const keys = Object.keys(ROUTE_CHUNKS);
    expect(keys).toContain('worklog');
    expect(keys).toContain('settings');
    expect(keys).toContain('annual-summary');
    expect(keys).toHaveLength(22);
    for (const loader of Object.values(ROUTE_CHUNKS)) {
      expect(typeof loader).toBe('function');
    }
  });
});
