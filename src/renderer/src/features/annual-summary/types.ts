/**
 * 年度总结（沙画）渲染层的公共类型
 *
 * 数据口径全部来自 `src/shared/annual.ts` 的 `AnnualSummaryPayload`，
 * 本文件只描述「画面需要什么」以及沙画引擎的运行状态。
 */
import type { AnnualPersonaKey } from '../../../../shared/annual';

/** 语言 */
export type AnnualLang = 'zh' | 'en';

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
