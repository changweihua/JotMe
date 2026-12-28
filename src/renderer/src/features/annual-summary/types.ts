/**
 * 年度总结（沙画）渲染层的公共类型
 *
 * 数据口径全部来自 `src/shared/annual.ts` 的 `AnnualSummaryPayload`，
 * 本文件只描述「画面需要什么」以及沙画引擎的运行状态。
 */
import type {
  AnnualKeywordId,
  AnnualKeywordTone,
  AnnualPersonaKey,
} from '../../../../shared/annual';

/** 语言 */
export type AnnualLang = 'zh' | 'en';

/** 画布渐变的一个色标（0–1 位置 + CSS 颜色） */
export type ColorStop = readonly [number, string];

/**
 * 年度沙画调色板：所有 Canvas 绘制（九幕美术、落沙、沙幕、海报）都从这里取色。
 * 两套内置值 LIGHT / DARK 贴合 JotMe 的蓝紫玻璃浅色主题与深色模式，强调色可在运行时按主题色覆盖。
 */
export interface ArtPalette {
  mode: 'light' | 'dark';
  /** 画面底色三点渐变（上 → 中 → 下） */
  bg: [string, string, string];
  /** 左右柔光（CSS 颜色，含透明度） */
  auraA: string;
  auraB: string;
  /** 主文字渐变（大标题、主关键词） */
  accent: ColorStop[];
  /** 二级渐变（副标题、正文强调） */
  accentSoft: ColorStop[];
  /** 三级淡彩（远景、次要装饰） */
  accentFaint: ColorStop[];
  /** 暖色渐变（连续记录高亮、进度对比、峰值标签） */
  warm: ColorStop[];
  /** 分类五色渐变（与 JotMe 分类色一致：蓝 / 紫 / 翠 / 琥珀 / 玫红） */
  cats: ColorStop[][];
  /** 散沙氛围颗粒颜色 */
  scatter: string[];
  /** 亮色细屑（柱顶、丘顶、闪光） */
  speck: string[];
  /** 文字辉光（含透明度） */
  glow: string;
  /** 径向光晕基色（"r,g,b"） */
  glowRgb: string;
  /** 暖色径向光晕基色（"r,g,b"） */
  warmRgb: string;
  /** 分隔线 / 描边 */
  line: string;
  lineSoft: string;
  /** 未激活点（年度日历） */
  dotIdle: string;
  /** 连续记录点低/高强度 RGB */
  dotLow: [number, number, number];
  dotHigh: [number, number, number];
  /** 进度圆环底环 */
  ringTrack: string;
  /** 封面沙丘（后、前两层） */
  dunesCover: [string, string][];
  /** 终章沙丘（后、中、前三层） */
  dunesFinale: [string, string][];
  /** 关键词弧环 / 下划线 */
  arc: string;
  arcSoft: string;
  underline: string;
  /** 关键词光晕与终章辉光 */
  heroGlow: string;
  /** 浮尘 / 擦沙光点颜色（"r,g,b"） */
  moteRgb: string;
  /** 沙屑三档深浅 */
  dust: [number, number, number][];
  /** 擦沙环与环上光点 */
  ring: string;
  ringDot: string;
  /** 关键词幕「沙幕」配色 */
  veil: {
    base: [string, string, string, string];
    /** "r,g,b" 三元组（透明度由引擎按纹理层控制） */
    light: string;
    dark: string;
    grainLight: string;
    grainDark: string;
    /** 中央光晕（含透明度） */
    halo: string;
    edgeRgb: string;
  };
}

/** 画面里的年度关键词（已本地化） */
export interface AnnualKeywordView {
  id: AnnualKeywordId;
  label: string;
  meaning: string;
  tone: AnnualKeywordTone;
  params: Record<string, string | number>;
}

/** 一幕画面在沙画中的种类（用于本地化文案、进度条与可选幕过滤） */
export type ArtKind =
  | 'cover'
  | 'logs'
  | 'months'
  | 'categories'
  | 'streak'
  | 'tasks'
  | 'side'
  | 'keyword'
  | 'finale';

/** 一幕沙画的运行阶段 */
export type ScenePhase = 'idle' | 'raining' | 'ready';

/** 引擎向 React 同步的轻量状态（不随每帧变化） */
export interface EngineViewState {
  /** 当前幕在「已过滤幕列表」中的下标，-1 表示尚未开始 */
  current: number;
  phase: ScenePhase;
  revealed: boolean;
}

/** 引擎向 React 抛出的状态回调 */
export type EngineStateListener = (state: EngineViewState) => void;

/** 一粒沙（目标像素采样结果 + 飞行轨迹参数） */
export interface Grain {
  /** 目标位置（CSS 像素） */
  x: number;
  y: number;
  /** 取自目标画面的颜色（0-255） */
  r: number;
  g: number;
  b: number;
  a: number;
  /** 沙粒绘制尺寸与朝向 */
  rr: number;
  ang: number;
  alpha: number;
  /** 飞行时间轴：delay 后起飞，dur 秒后落定 */
  delay: number;
  dur: number;
  /** 二次贝塞尔轨迹：起点 S、控制点 C、终点即 (x, y) */
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  ox: number;
  oy: number;
  done: boolean;
}

/** 画面尺寸环境（CSS 像素） */
export interface ArtEnv {
  w: number;
  h: number;
  cx: number;
  cy: number;
}

/**
 * 年度展示数据：由 payload 本地化后的画面数据。
 * 与 `AnnualSummaryPayload` 同构，额外的展示名（分类名/关键词/金句/chips）已按语言替换。
 */
export interface AnnualViewData {
  year: number;
  logs: {
    total: number;
    activeDays: number;
    avgPerActiveDay: number;
    deltaPct: number | null;
  };
  monthly: number[];
  peakMonth: number;
  categories: { name: string; share: number; count: number }[];
  tasks: { created: number; completed: number; inProgress: number; rate: number };
  side: { meetings: number; readArticles: number; aiChats: number };
  persona: { keywordKey: AnnualPersonaKey; keyword: string; meaning: string; chips: string[] };
  /** 数据驱动的年度关键词（首枚为人格主关键词；已按语言本地化） */
  keywords: AnnualKeywordView[];
  through: string | null;
}

/** 逐日纹理场景（第 4 幕）需要的年度日历信息 */
export interface YearInfo {
  /** 与年内序号对齐的逐日日志数（闰年 366 天） */
  daily: number[];
  /** 最长连续段起止下标（无连续段时为 0, -1） */
  longestStart: number;
  longestEnd: number;
  /** 单日最多日志数的下标（无记录时为 -1） */
  bestDayI: number;
  /** 展示用数字 */
  activeDays: number;
  longest: number;
  bestLogs: number;
  /** 展示用日期（已本地化，缺省为空串） */
  longestFrom: string;
  longestTo: string;
  bestDayLabel: string;
}

/** 沙画绘制上下文：美术函数通过它读取数据、年份信息与数字格式化 */
export interface ArtContext {
  data: AnnualViewData;
  year: YearInfo;
  fmt: (n: number) => string;
  /** 终章大字（中文「每一步都算数」/ 英文 Every Step Counts） */
  finalePhrase: string;
  /** 语言：用于选择终章字体与字距 */
  lang: AnnualLang;
  /** 当前主题（浅色 / 深色 + 用户强调色）对应的调色板 */
  palette: ArtPalette;
  /** 主题色 token（海报固定浅色基调时复用同一组用户强调色） */
  tokens?: import('./palette').AnnualThemeTokens;
}

/** 一幕沙画的完整定义 */
export interface ArtEntry {
  kind: ArtKind;
  /** 本地化幕名（用于进度条、播报；由引擎调用方通过 `artNames` 另行提供） */
  grainSize: number;
  maxGrains: number;
  seed: number;
  /** 把这一幕的「最终沙画」画到离屏目标画布上 */
  draw: (ctx: CanvasRenderingContext2D, env: ArtEnv) => void;
  /** 根据目标沙粒位置规划落沙轨迹（原地修改 grains） */
  plan: (grains: Grain[], rnd: () => number, env: ArtEnv) => void;
}
