import { describe, expect, it } from 'vitest';
import {
  buildTunnelKeywords,
  TUNNEL_KEYWORD_COUNT,
  TUNNEL_KEYWORDS_EN,
  TUNNEL_KEYWORDS_ZH,
} from '../../src/renderer/src/components/starTunnelWords';

describe('星际隧道词云布局', () => {
  it('按指定数量生成关键词，同一种子结果稳定', () => {
    const first = buildTunnelKeywords(TUNNEL_KEYWORDS_ZH, 36, 42);
    const second = buildTunnelKeywords(TUNNEL_KEYWORDS_ZH, 36, 42);
    expect(first).toHaveLength(36);
    expect(second).toEqual(first);
    expect(buildTunnelKeywords(TUNNEL_KEYWORDS_ZH, 36, 43)).not.toEqual(first);
  });

  it('默认生成 42 个关键词并落在环形留白区之外', () => {
    const words = buildTunnelKeywords(TUNNEL_KEYWORDS_ZH);
    expect(words).toHaveLength(TUNNEL_KEYWORD_COUNT);
    for (const word of words) {
      expect(Number.isFinite(word.x)).toBe(true);
      expect(Number.isFinite(word.y)).toBe(true);
      // 椭圆采样上界：|x| ≤ 66.1vw，|y| ≤ 49.3vh；中心留白半径 20
      expect(Math.abs(word.x)).toBeLessThanOrEqual(66.1);
      expect(Math.abs(word.y)).toBeLessThanOrEqual(49.3);
      expect(Math.hypot(word.x, word.y)).toBeGreaterThanOrEqual(19.8);
      expect(word.label).toBeTruthy();
    }
  });

  it('景深、透明度与时长参数处于设计范围', () => {
    const words = buildTunnelKeywords(TUNNEL_KEYWORDS_EN, 42, 7);
    for (const word of words) {
      expect(TUNNEL_KEYWORDS_EN).toContain(word.label);
      expect(word.z0).toBeGreaterThanOrEqual(-80);
      expect(word.z0).toBeLessThanOrEqual(200);
      expect(word.z1).toBeLessThan(word.z0);
      expect(word.opacity).toBeGreaterThanOrEqual(0.18);
      expect(word.opacity).toBeLessThanOrEqual(0.98);
      expect(word.duration).toBeGreaterThanOrEqual(5.5);
      expect(word.duration).toBeLessThanOrEqual(16.5);
      expect(word.delay).toBeLessThanOrEqual(0);
      expect(word.delay).toBeGreaterThanOrEqual(-word.duration);
      expect(word.size).toBeGreaterThanOrEqual(12.5);
      expect(word.size).toBeLessThanOrEqual(19.5);
    }
  });

  it('标签为空时回退到内置中文词库，数量至少为 1', () => {
    const words = buildTunnelKeywords([], 1, 1);
    expect(words).toHaveLength(1);
    expect(TUNNEL_KEYWORDS_ZH).toContain(words[0].label);
  });
});
