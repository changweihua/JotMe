/**
 * 年度总结（沙画）调色板
 *
 * 两套内置调色板分别贴合 JotMe 的浅色玻璃主题与深色主题：
 * - LIGHT：白底淡蓝紫光晕 + 蓝紫渐变，与「工作台」页面同一套视觉语言；
 * - DARK：深蓝夜空底 + 亮一档的蓝紫渐变。
 * 强调色可在运行时从 `index.css` 的 `--color-blue-*`（随用户主题色重映射）读取覆盖，
 * 分类五色与 JotMe 的蓝 / 紫 / 翠 / 琥珀 / 玫红一致。
 */
import type { AnnualKeywordTone } from '../../../../shared/annual';
import { DEFAULT_FONT_ID, resolveFontStack } from '../../../../shared/typography';
import type { ArtPalette, ColorStop } from './types';

export interface AnnualThemeTokens {
  accent50: string;
  accent100: string;
  accent200: string;
  accent300: string;
  accent400: string;
  accent500: string;
  accent600: string;
  accent700: string;
  violet: string;
  cyan: string;
  emerald: string;
  amber: string;
  rose: string;
}

/** JotMe 默认强调色（晴空蓝）下的 token 兜底值 */
export const DEFAULT_ANNUAL_TOKENS: AnnualThemeTokens = {
  accent50: '#eff6ff',
  accent100: '#dbeafe',
  accent200: '#bfdbfe',
  accent300: '#93c5fd',
  accent400: '#60a5fa',
  accent500: '#3b82f6',
  accent600: '#2563eb',
  accent700: '#1d4ed8',
  violet: '#8b5cf6',
  cyan: '#06b6d4',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
};

/** 从当前 DOM 读取主题色 token（受用户 `data-accent` 主题色影响） */
export function readAnnualThemeTokens(): AnnualThemeTokens {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return DEFAULT_ANNUAL_TOKENS;
  }
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string): string => {
    const value = style.getPropertyValue(name).trim();
    return value || fallback;
  };
  return {
    accent50: read('--color-blue-50', DEFAULT_ANNUAL_TOKENS.accent50),
    accent100: read('--color-blue-100', DEFAULT_ANNUAL_TOKENS.accent100),
    accent200: read('--color-blue-200', DEFAULT_ANNUAL_TOKENS.accent200),
    accent300: read('--color-blue-300', DEFAULT_ANNUAL_TOKENS.accent300),
    accent400: read('--color-blue-400', DEFAULT_ANNUAL_TOKENS.accent400),
    accent500: read('--color-blue-500', DEFAULT_ANNUAL_TOKENS.accent500),
    accent600: read('--color-blue-600', DEFAULT_ANNUAL_TOKENS.accent600),
    accent700: read('--color-blue-700', DEFAULT_ANNUAL_TOKENS.accent700),
    violet: read('--color-violet-500', DEFAULT_ANNUAL_TOKENS.violet),
    cyan: read('--color-cyan-500', DEFAULT_ANNUAL_TOKENS.cyan),
    emerald: read('--color-emerald-500', DEFAULT_ANNUAL_TOKENS.emerald),
    amber: read('--color-amber-500', DEFAULT_ANNUAL_TOKENS.amber),
    rose: read('--color-rose-500', DEFAULT_ANNUAL_TOKENS.rose),
  };
}

/** 当前应用是否为深色主题（`themeStore` 会把 `.dark` 挂在 `<html>` 上） */
export function detectAnnualDarkMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.classList.contains('dark');
}

/**
 * 读取全局界面字体链（跟随设置页的字体偏好）。
 * canvas 不能直接使用 CSS 变量，需要解析为具体的 font-family 字符串。
 */
export function readAnnualFontStack(): string {
  const fallback = resolveFontStack(DEFAULT_FONT_ID);
  if (typeof window === 'undefined' || typeof document === 'undefined') return fallback;
  const style = getComputedStyle(document.documentElement);
  return (
    style.getPropertyValue('--app-font-family').trim() ||
    style.getPropertyValue('--font-sans').trim() ||
    fallback
  );
}

function lightPalette(t: AnnualThemeTokens): ArtPalette {
  return {
    mode: 'light',
    bg: ['#f7faff', '#edf3ff', '#f5f1ff'],
    auraA: 'rgba(96, 165, 250, 0.22)',
    auraB: 'rgba(196, 181, 253, 0.26)',
    accent: [
      [0, t.accent700],
      [0.5, t.accent500],
      [1, t.violet],
    ],
    accentSoft: [
      [0, t.accent400],
      [0.55, '#818cf8'],
      [1, '#a78bfa'],
    ],
    accentFaint: [
      [0, t.accent200],
      [0.55, '#c7d2fe'],
      [1, '#ddd6fe'],
    ],
    warm: [
      [0, '#f59e0b'],
      [0.55, '#f97316'],
      [1, '#fb7185'],
    ],
    cats: [
      [
        [0, '#60a5fa'],
        [0.55, t.accent500],
        [1, t.accent600],
      ],
      [
        [0, '#c4b5fd'],
        [0.55, t.violet],
        [1, '#6d28d9'],
      ],
      [
        [0, '#6ee7b7'],
        [0.55, t.emerald],
        [1, '#047857'],
      ],
      [
        [0, '#fcd34d'],
        [0.55, t.amber],
        [1, '#b45309'],
      ],
      [
        [0, '#fda4af'],
        [0.55, '#fb7185'],
        [1, '#be123c'],
      ],
    ],
    scatter: ['#93c5fd', '#a5b4fc', '#c4b5fd', '#f9a8d4', '#99f6e4'],
    speck: ['#ffffff', '#bfdbfe', '#ddd6fe', '#fde68a'],
    glow: 'rgba(99, 102, 241, 0.26)',
    glowRgb: '99, 102, 241',
    warmRgb: '245, 158, 11',
    line: 'rgba(99, 102, 241, 0.28)',
    lineSoft: 'rgba(99, 102, 241, 0.14)',
    dotIdle: 'rgba(148, 163, 184, 0.42)',
    dotLow: [191, 219, 254],
    dotHigh: [79, 70, 229],
    ringTrack: 'rgba(148, 163, 184, 0.32)',
    dunesCover: [
      ['rgba(147, 197, 253, 0.42)', 'rgba(196, 181, 253, 0.10)'],
      ['rgba(129, 140, 248, 0.46)', 'rgba(196, 181, 253, 0.16)'],
    ],
    dunesFinale: [
      ['rgba(165, 180, 252, 0.42)', 'rgba(196, 181, 253, 0.20)'],
      ['rgba(129, 140, 248, 0.52)', 'rgba(139, 92, 246, 0.32)'],
      ['rgba(96, 165, 250, 0.66)', 'rgba(99, 102, 241, 0.60)'],
    ],
    arc: 'rgba(99, 102, 241, 0.40)',
    arcSoft: 'rgba(139, 92, 246, 0.26)',
    underline: 'rgba(79, 70, 229, 0.72)',
    heroGlow: 'rgba(99, 102, 241, 0.28)',
    moteRgb: '99, 102, 241',
    dust: [
      [147, 197, 253],
      [167, 139, 250],
      [224, 231, 255],
    ],
    ring: 'rgba(79, 70, 229, 0.45)',
    ringDot: 'rgba(79, 70, 229, 0.8)',
    veil: {
      base: ['#e0e7ff', '#dbeafe', '#ede9fe', '#e0e7ff'],
      light: '255,255,255',
      dark: '129,140,248',
      grainLight: '255,255,255',
      grainDark: '99,102,241',
      halo: 'rgba(255,255,255,.5)',
      edgeRgb: '240,245,255',
    },
  };
}

function darkPalette(t: AnnualThemeTokens): ArtPalette {
  return {
    mode: 'dark',
    bg: ['#0d1324', '#111a31', '#15132a'],
    auraA: 'rgba(59, 130, 246, 0.22)',
    auraB: 'rgba(139, 92, 246, 0.24)',
    accent: [
      [0, '#bfdbfe'],
      [0.5, t.accent300],
      [1, '#c4b5fd'],
    ],
    accentSoft: [
      [0, t.accent400],
      [0.55, '#818cf8'],
      [1, '#a78bfa'],
    ],
    accentFaint: [
      [0, '#1e3a8a'],
      [0.55, '#312e81'],
      [1, '#4c1d95'],
    ],
    warm: [
      [0, '#fde68a'],
      [0.55, '#fbbf24'],
      [1, '#fb923c'],
    ],
    cats: [
      [
        [0, '#93c5fd'],
        [0.55, '#60a5fa'],
        [1, '#3b82f6'],
      ],
      [
        [0, '#c4b5fd'],
        [0.55, '#a78bfa'],
        [1, '#8b5cf6'],
      ],
      [
        [0, '#6ee7b7'],
        [0.55, '#34d399'],
        [1, '#10b981'],
      ],
      [
        [0, '#fde68a'],
        [0.55, '#fbbf24'],
        [1, '#f59e0b'],
      ],
      [
        [0, '#fda4af'],
        [0.55, '#fb7185'],
        [1, '#f43f5e'],
      ],
    ],
    scatter: ['#60a5fa', '#818cf8', '#a78bfa', '#f472b6', '#2dd4bf'],
    speck: ['#ffffff', '#bfdbfe', '#ddd6fe', '#fde68a'],
    glow: 'rgba(129, 140, 248, 0.42)',
    glowRgb: '129, 140, 248',
    warmRgb: '251, 191, 36',
    line: 'rgba(148, 163, 184, 0.32)',
    lineSoft: 'rgba(148, 163, 184, 0.16)',
    dotIdle: 'rgba(100, 116, 139, 0.5)',
    dotLow: [59, 130, 246],
    dotHigh: [196, 181, 253],
    ringTrack: 'rgba(100, 116, 139, 0.4)',
    dunesCover: [
      ['rgba(59, 130, 246, 0.36)', 'rgba(30, 41, 99, 0.10)'],
      ['rgba(99, 102, 241, 0.44)', 'rgba(49, 46, 129, 0.16)'],
    ],
    dunesFinale: [
      ['rgba(99, 102, 241, 0.38)', 'rgba(49, 46, 129, 0.18)'],
      ['rgba(79, 70, 229, 0.5)', 'rgba(67, 56, 202, 0.34)'],
      ['rgba(96, 165, 250, 0.56)', 'rgba(79, 70, 229, 0.52)'],
    ],
    arc: 'rgba(147, 197, 253, 0.48)',
    arcSoft: 'rgba(167, 139, 250, 0.3)',
    underline: 'rgba(191, 219, 254, 0.82)',
    heroGlow: 'rgba(129, 140, 248, 0.42)',
    moteRgb: '147, 197, 253',
    dust: [
      [96, 165, 250],
      [167, 139, 250],
      [224, 231, 255],
    ],
    ring: 'rgba(191, 219, 254, 0.5)',
    ringDot: 'rgba(224, 231, 255, 0.85)',
    veil: {
      base: ['#1e2a52', '#263461', '#222a55', '#1a2142'],
      light: '147,197,253',
      dark: '15,23,42',
      grainLight: '191,219,254',
      grainDark: '15,23,42',
      halo: 'rgba(129,140,248,.22)',
      edgeRgb: '11,16,36',
    },
  };
}

/** 生成某主题下的完整调色板（海报固定使用 light，保证分享图与品牌一致） */
export function buildAnnualPalette(
  mode: 'light' | 'dark',
  tokens: AnnualThemeTokens = DEFAULT_ANNUAL_TOKENS,
): ArtPalette {
  return mode === 'dark' ? darkPalette(tokens) : lightPalette(tokens);
}

/** 关键词色板 → 渐变起止色（海报 / 标签用；海报固定浅色） */
export function keywordToneColors(
  tone: AnnualKeywordTone,
  tokens: AnnualThemeTokens = DEFAULT_ANNUAL_TOKENS,
): { from: string; to: string } {
  switch (tone) {
    case 'violet':
      return { from: tokens.violet, to: '#a78bfa' };
    case 'emerald':
      return { from: tokens.emerald, to: '#34d399' };
    case 'amber':
      return { from: tokens.amber, to: '#fbbf24' };
    case 'rose':
      return { from: tokens.rose, to: '#fb7185' };
    default:
      return { from: tokens.accent500, to: tokens.violet };
  }
}
