/**
 * 年度总结（沙画）契约与纯计算
 *
 * 主进程负责查库并调用本文件里的纯函数生成 `AnnualSummaryPayload`，
 * 渲染进程通过 `window.api.annual.getSummary()` 拿到同一结构后播放沙画。
 * 本文件不依赖 Electron / 数据库，方便单元测试与复用。
 */
import { z } from 'zod';

// ─── 常量 ────────────────────────────────────────────────────────────────────

/** 年度关键词（人格）枚举，顺序与判定优先级无关，规则见 `pickAnnualPersona` */
export const ANNUAL_PERSONA_KEYS = [
  'deep_worker',
  'runner',
  'all_rounder',
  'doer',
  'recorder',
  'explorer',
  'breaker',
  'blank',
] as const;

export type AnnualPersonaKey = (typeof ANNUAL_PERSONA_KEYS)[number];

/** 关键词的中文规范名（payload.persona.keyword 始终保存中文，英文由渲染层按 key 本地化） */
export const ANNUAL_PERSONA_KEYWORD: Record<AnnualPersonaKey, string> = {
  deep_worker: '深耕者',
  runner: '长跑者',
  all_rounder: '多面手',
  doer: '实干家',
  recorder: '记录者',
  explorer: '探索者',
  breaker: '破局者',
  blank: '留白者',
};

/** 关键词金句（中文规范版；英文由渲染层按 key 本地化） */
export const ANNUAL_PERSONA_MEANING: Record<AnnualPersonaKey, string> = {
  deep_worker: '专注一件事，把它做深',
  runner: '慢一点没关系，你一直在路上',
  all_rounder: '哪一面都认真，哪一面都算数',
  doer: '想做的事，大多有了回音',
  recorder: '日子没有白过，都被你记下了',
  explorer: '问题比答案多，路比地图长',
  breaker: '这一年，你把自己往前推了一大步',
  blank: '沙还没落满，故事才刚开始',
};

/** 无分类日志在 payload 中的 name（其余分类名均为用户输入原文） */
export const ANNUAL_UNCATEGORIZED = '';
/** 超过 5 个分类时，尾部合并为“其他”的保留名 */
export const ANNUAL_OTHER_CATEGORY = '__other__';

/** 最多展示的分类数（含“其他”） */
const MAX_CATEGORIES = 5;

// ─── 日期工具（全部按本机本地时区口径） ──────────────────────────────────────

/** 是否为闰年 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** 某年的总天数（365 / 366） */
export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** 本地日期键 YYYY-MM-DD */
export function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * 解析数据库中混用的时间字符串：
 * - `YYYY-MM-DD`（纯日期）→ 本地零点
 * - `YYYY-MM-DD HH:MM:SS`（SQLite localtime 字符串，无时区后缀）→ 按本地时间解析
 * - 其余（ISO 8601，带 Z 或偏移）→ Date.parse 后再取本地时间
 */
export function parseStoredTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const s = value.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  // 无时区后缀的本地时间字符串（SQLite datetime('now','localtime') / nowLocal()）
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
    const [datePart, timePart] = s.split(/[ T]/);
    const [y, m, d] = datePart.split('-').map(Number);
    const [hh, mm, ss = '0'] = timePart.split(':');
    return new Date(y, m - 1, d, Number(hh), Number(mm), Number(ss));
  }
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? null : new Date(ms);
}

/** 把时间字符串按其本地日期归桶，返回 YYYY-MM-DD 或 null */
export function localDayKeyFromStored(value: string | null | undefined): string | null {
  const date = parseStoredTimestamp(value);
  return date ? localDayKey(date) : null;
}

/** 把时间字符串按其本地年份归桶 */
export function localYearFromStored(value: string | null | undefined): number | null {
  const date = parseStoredTimestamp(value);
  return date ? date.getFullYear() : null;
}

/** 某年某天（0-based 年内序号）对应的本地日期键 */
export function dayIndexToDateKey(year: number, dayIndex: number): string {
  const date = new Date(year, 0, 1 + dayIndex);
  return localDayKey(date);
}

/** 日期键 → 年内 0-based 序号（只接受该年的合法日期键） */
export function dateKeyToDayIndex(year: number, dateKey: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return null;
  const y = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (y !== year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const start = new Date(year, 0, 1);
  const target = new Date(year, month - 1, day);
  if (target.getMonth() !== month - 1 || target.getDate() !== day) return null;
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

/** 0-based 年内序号 → { month: 0..11, day: 1..31 } */
export function dayIndexToMonthDay(year: number, dayIndex: number): { month: number; day: number } {
  const date = new Date(year, 0, 1 + dayIndex);
  return { month: date.getMonth(), day: date.getDate() };
}

/**
 * 默认展示年份（设计文档 9.3）：
 * 1–11 月默认看上一年（完整年度），12 月默认看当年。
 */
export function resolveAnnualYear(now: Date = new Date()): number {
  const year = now.getFullYear();
  return now.getMonth() === 11 ? year : year - 1;
}

// ─── 契约（Zod） ─────────────────────────────────────────────────────────────

/** 数据驱动的“规则关键词”ID（人格关键词之外的年度侧面，最多 4 枚） */
export const ANNUAL_RULE_KEYWORD_IDS = [
  'night_owl',
  'early_bird',
  'weekend_warrior',
  'streak_long',
  'streak_steady',
  'high_output',
  'momentum_up',
  'steady_pace',
  'task_master',
  'knowledge_seeker',
  'meeting_master',
  'ai_power_user',
  'year_beginner',
] as const;
export type AnnualRuleKeywordId = (typeof ANNUAL_RULE_KEYWORD_IDS)[number];

/** 年度关键词全集：人格关键词 + 规则关键词 */
export const ANNUAL_KEYWORD_IDS = [
  ...ANNUAL_PERSONA_KEYS,
  ...ANNUAL_RULE_KEYWORD_IDS,
] as const;
export type AnnualKeywordId = (typeof ANNUAL_KEYWORD_IDS)[number];

/** 关键词色板（对应 CSS data-tone；accent 跟随用户主题色） */
export const ANNUAL_KEYWORD_TONES = ['accent', 'violet', 'emerald', 'amber', 'rose'] as const;
export type AnnualKeywordTone = (typeof ANNUAL_KEYWORD_TONES)[number];

export const AnnualPersonaKeySchema = z.enum(ANNUAL_PERSONA_KEYS);
export const AnnualKeywordIdSchema = z.enum(ANNUAL_KEYWORD_IDS);
export const AnnualKeywordToneSchema = z.enum(ANNUAL_KEYWORD_TONES);

export const AnnualKeywordSchema = z.object({
  id: AnnualKeywordIdSchema,
  /** 规范中文名；英文由渲染层按 id + params 本地化 */
  label: z.string(),
  /** 规范中文释义（含数据） */
  meaning: z.string(),
  tone: AnnualKeywordToneSchema,
  /** 英文模板填充参数（数字或名称） */
  params: z.record(z.string(), z.union([z.string(), z.number()])),
});
export type AnnualKeyword = z.infer<typeof AnnualKeywordSchema>;

export const AnnualCategorySchema = z.object({
  name: z.string(),
  share: z.number(),
  count: z.number(),
});

export const AnnualSummaryPayloadSchema = z.object({
  year: z.number().int(),
  logs: z.object({
    total: z.number().int().nonnegative(),
    activeDays: z.number().int().nonnegative(),
    avgPerActiveDay: z.number().nonnegative(),
    deltaPct: z.number().nullable(),
    prevTotal: z.number().int().nonnegative(),
  }),
  monthly: z.array(z.number().int().nonnegative()).length(12),
  peakMonth: z.number().int().min(0).max(11),
  categories: z.array(AnnualCategorySchema),
  tasks: z.object({
    created: z.number().int().nonnegative(),
    completed: z.number().int().nonnegative(),
    inProgress: z.number().int().nonnegative(),
    rate: z.number().min(0).max(100),
  }),
  side: z.object({
    meetings: z.number().int().nonnegative(),
    readArticles: z.number().int().nonnegative(),
    aiChats: z.number().int().nonnegative(),
  }),
  streak: z.object({
    current: z.number().int().nonnegative(),
    longest: z.number().int().nonnegative(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
  }),
  bestDay: z.object({
    date: z.string().nullable(),
    count: z.number().int().nonnegative(),
  }),
  persona: z.object({
    keywordKey: AnnualPersonaKeySchema,
    keyword: z.string(),
    meaning: z.string(),
    chips: z.array(z.string()),
  }),
  /** 数据驱动的年度关键词（首枚恒为 persona 主关键词，其余为年度侧面，最多 5 枚） */
  keywords: z.array(AnnualKeywordSchema).min(1).max(5),
  /** 当前年度尚未过完时为“截至日期”（本地 YYYY-MM-DD），完整年度为 null */
  through: z.string().nullable().optional(),
  /** 逐日日志数（年内序号对齐），用于第 4 幕点阵精确还原真实分布 */
  daily: z.array(z.number().int().nonnegative()).optional(),
});

export type AnnualCategory = z.infer<typeof AnnualCategorySchema>;
export type AnnualSummaryPayload = z.infer<typeof AnnualSummaryPayloadSchema>;
export type AnnualSummaryLogs = AnnualSummaryPayload['logs'];
export type AnnualSummaryTasks = AnnualSummaryPayload['tasks'];
export type AnnualSummarySide = AnnualSummaryPayload['side'];
export type AnnualSummaryStreak = AnnualSummaryPayload['streak'];

/** IPC `annual:getSummary` 入参 */
export const AnnualGetSummarySchema = z.object({
  /** 目标年份（自然年）；缺省按 resolveAnnualYear(now) */
  year: z.number().int().min(2000).max(2100).optional(),
  /** true 时跳过缓存强制重算 */
  refresh: z.boolean().optional(),
});
export type AnnualGetSummaryInput = z.infer<typeof AnnualGetSummarySchema>;

// ─── 聚合纯函数 ──────────────────────────────────────────────────────────────

export interface AnnualLogRow {
  /** 该条日志落在目标年份内的 0-based 序号（越界会被忽略） */
  dayIndex: number;
  /** 原始分类（空串表示未分类） */
  category: string;
  /** 写入时刻的小时（0–23，本地时区）；缺省时不做时段关键词判定 */
  hour?: number;
}

export interface AnnualTasksInput {
  created: number;
  completed: number;
  inProgress: number;
}

export interface AnnualSideInput {
  meetings: number;
  readArticles: number;
  aiChats: number;
}

export interface AnnualAggregateInput {
  year: number;
  logs: AnnualLogRow[];
  prevTotal: number;
  tasks: AnnualTasksInput;
  side: AnnualSideInput;
  through?: string | null;
}

export interface AnnualPersonaInput {
  totalLogs: number;
  activeDays: number;
  longestStreak: number;
  categories: AnnualCategory[];
  tasksRate: number;
  tasksCompleted: number;
  sideSum: number;
  deltaPct: number | null;
}

export interface AnnualPersonaResult {
  key: AnnualPersonaKey;
  keyword: string;
  meaning: string;
  chips: string[];
}

/** 分类展示名（仅用于主进程生成的规范中文 chips；渲染层会按语言重新本地化） */
function canonicalCategoryName(name: string): string {
  if (name === ANNUAL_UNCATEGORIZED) return '未分类';
  if (name === ANNUAL_OTHER_CATEGORY) return '其他';
  return name;
}

/** 分类聚合：计数降序（同数按名称升序），超过 5 个时保留前 4 并合并为“其他” */
export function aggregateCategories(rows: AnnualLogRow[], total: number): AnnualCategory[] {
  if (total <= 0) return [];
  const counts = new Map<string, number>();
  for (const row of rows) {
    const name = row.category.trim();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0], 'zh-Hans-CN');
  });
  let entries = sorted;
  if (sorted.length > MAX_CATEGORIES) {
    const head = sorted.slice(0, MAX_CATEGORIES - 1);
    const tailCount = sorted.slice(MAX_CATEGORIES - 1).reduce((sum, [, c]) => sum + c, 0);
    entries = [...head, [ANNUAL_OTHER_CATEGORY, tailCount]];
  }
  return entries.map(([name, count]) => ({
    name,
    count,
    share: Math.round((count / total) * 100),
  }));
}

/** 逐日日志数里最长的连续活跃段（并列取最早出现的一段） */
function computeStreak(
  daily: number[],
  year: number,
): { current: number; longest: number; startIndex: number; endIndex: number } {
  let run = 0;
  let runStart = 0;
  let longest = 0;
  let bestStart = -1;
  let bestEnd = -1;
  for (let i = 0; i < daily.length; i++) {
    if (daily[i] > 0) {
      if (run === 0) runStart = i;
      run++;
      if (run > longest) {
        longest = run;
        bestStart = runStart;
        bestEnd = i;
      }
    } else {
      run = 0;
    }
  }
  // 当前连续：从数据末尾（完整年度为 12/31，非完整年度之后的日子已置 0）往前的连续活跃天数
  let current = 0;
  for (let i = daily.length - 1; i >= 0 && daily[i] > 0; i--) current++;
  void year;
  return { current, longest, startIndex: bestStart, endIndex: bestEnd };
}

/** 生成规范中文 chips（3 枚，优先连续、第一分类、完成任务、活跃、阅读等） */
function buildCanonicalChips(input: AnnualPersonaInput): string[] {
  const candidates: string[] = [];
  const top = input.categories[0];
  if (input.longestStreak >= 2) candidates.push(`连续 ${input.longestStreak} 天`);
  if (top && top.count > 0) {
    candidates.push(`${canonicalCategoryName(top.name)} ${top.share}%`);
  }
  if (input.tasksCompleted > 0) candidates.push(`完成 ${input.tasksCompleted} 项任务`);
  if (input.activeDays > 0) candidates.push(`活跃 ${input.activeDays} 天`);
  if (input.sideSum > 0) candidates.push(`工作之外 ${input.sideSum} 次`);
  if (input.totalLogs > 0) candidates.push(`写下 ${input.totalLogs} 条日志`);

  const fallbacks = ['每一步都算数', '日子有迹可循', '继续向前'];
  const chips: string[] = [];
  for (const c of candidates) {
    if (chips.length >= 3) break;
    if (!chips.includes(c)) chips.push(c);
  }
  for (const f of fallbacks) {
    if (chips.length >= 3) break;
    chips.push(f);
  }
  return chips;
}

/**
 * 年度关键词规则版（设计文档 4.4，按优先级取第一个命中，确定性、可解释、零成本）。
 * 留白者兜底。
 */
export function pickAnnualPersona(input: AnnualPersonaInput): AnnualPersonaResult {
  const top = input.categories[0];
  const second = input.categories[1];
  const topShare = top ? top.share : 0;
  const sideSum = input.sideSum;

  let key: AnnualPersonaKey = 'blank';
  if (top && topShare >= 35 && input.longestStreak >= 21) {
    key = 'deep_worker';
  } else if (input.longestStreak >= 30) {
    key = 'runner';
  } else if (
    input.categories.length >= 4 &&
    top &&
    second &&
    Math.abs(topShare - second.share) <= 8
  ) {
    key = 'all_rounder';
  } else if (input.tasksRate >= 80 && input.tasksCompleted >= 100) {
    key = 'doer';
  } else if (input.activeDays >= 200 || input.totalLogs >= 500) {
    key = 'recorder';
  } else if (sideSum >= 200 && input.activeDays < 100) {
    key = 'explorer';
  } else if (input.deltaPct !== null && input.deltaPct >= 30) {
    key = 'breaker';
  }

  return {
    key,
    keyword: ANNUAL_PERSONA_KEYWORD[key],
    meaning: ANNUAL_PERSONA_MEANING[key],
    chips: buildCanonicalChips(input),
  };
}

/** `deriveAnnualKeywords` 的输入：人格结果 + 年度统计的派生切片 */
export interface AnnualKeywordContext {
  persona: AnnualPersonaResult;
  totalLogs: number;
  longestStreak: number;
  deltaPct: number | null;
  prevTotal: number;
  tasksCompleted: number;
  tasksRate: number;
  side: AnnualSideInput;
  /** 深夜（22:00–04:59）日志数 */
  nightLogs: number;
  /** 清晨（05:00–10:59）日志数 */
  earlyLogs: number;
  /** 周末日志数 */
  weekendLogs: number;
}

/**
 * 数据驱动的年度关键词：首枚恒为人格主关键词，其余按规则命中最多补 4 枚。
 * 每枚都带 tone（配色）与 params（英文模板变量），空数据仅返回人格兜底。
 */
export function deriveAnnualKeywords(ctx: AnnualKeywordContext): AnnualKeyword[] {
  const list: AnnualKeyword[] = [
    {
      id: ctx.persona.key,
      label: ctx.persona.keyword,
      meaning: ctx.persona.meaning,
      tone: 'accent',
      params: {},
    },
  ];
  const personaKey = ctx.persona.key;
  const total = ctx.totalLogs;
  const add = (
    id: AnnualRuleKeywordId,
    label: string,
    meaning: string,
    tone: AnnualKeywordTone,
    params: Record<string, string | number> = {}
  ): void => {
    if (list.length >= 5) return;
    if (list.some((k) => k.id === id)) return;
    list.push({ id, label, meaning, tone, params });
  };
  const pct = (n: number): number => Math.round((n / total) * 100);

  // 节律：只保留占比更高的那一侧
  if (total >= 15) {
    const nightPct = pct(ctx.nightLogs);
    const earlyPct = pct(ctx.earlyLogs);
    if (nightPct >= 25 && nightPct >= earlyPct) {
      add(
        'night_owl',
        '夜猫子',
        `你有 ${nightPct}% 的日志写在深夜（${ctx.nightLogs} 条）`,
        'violet',
        { pct: nightPct, count: ctx.nightLogs }
      );
    } else if (earlyPct >= 25) {
      add(
        'early_bird',
        '晨型人',
        `你有 ${earlyPct}% 的日志落在清晨（${ctx.earlyLogs} 条）`,
        'amber',
        { pct: earlyPct, count: ctx.earlyLogs }
      );
    }
  }
  if (total >= 30) {
    const weekendPct = pct(ctx.weekendLogs);
    if (weekendPct >= 42) {
      add(
        'weekend_warrior',
        '周末战士',
        `周末贡献了 ${weekendPct}% 的日志（${ctx.weekendLogs} 条）`,
        'rose',
        { pct: weekendPct, count: ctx.weekendLogs }
      );
    }
  }
  // 坚持（人格已是长跑者时不重复）
  if (personaKey !== 'runner') {
    if (ctx.longestStreak >= 60) {
      add('streak_long', '长跑健将', `最长连续 ${ctx.longestStreak} 天不断更`, 'amber', {
        days: ctx.longestStreak,
      });
    } else if (ctx.longestStreak >= 14) {
      add('streak_steady', '稳定输出', `最长连续 ${ctx.longestStreak} 天留下记录`, 'emerald', {
        days: ctx.longestStreak,
      });
    }
  }
  // 产量与趋势
  if (personaKey !== 'recorder' && total >= 200) {
    add('high_output', '高产选手', `全年写下 ${total} 条工作日志`, 'amber', { total });
  }
  if (ctx.deltaPct !== null) {
    if (personaKey !== 'breaker' && ctx.deltaPct >= 25) {
      add('momentum_up', '加速之年', `日志量比去年多了 ${ctx.deltaPct}%`, 'emerald', {
        delta: ctx.deltaPct,
      });
    } else if (Math.abs(ctx.deltaPct) <= 10 && ctx.prevTotal >= 20) {
      const sign = ctx.deltaPct > 0 ? '+' : '';
      add(
        'steady_pace',
        '匀速前进',
        `日志量与去年基本持平（${sign}${ctx.deltaPct}%）`,
        'emerald',
        { delta: `${sign}${ctx.deltaPct}` }
      );
    }
  }
  // 任务
  if (personaKey !== 'doer' && ctx.tasksCompleted >= 30 && ctx.tasksRate >= 80) {
    add(
      'task_master',
      '任务收割机',
      `完成 ${ctx.tasksCompleted} 项任务，完成率 ${ctx.tasksRate}%`,
      'rose',
      { completed: ctx.tasksCompleted, rate: ctx.tasksRate }
    );
  }
  // 工作之外的另一面
  if (ctx.side.readArticles >= 10) {
    add('knowledge_seeker', '阅读者', `读过 ${ctx.side.readArticles} 篇文章`, 'violet', {
      count: ctx.side.readArticles,
    });
  }
  if (ctx.side.meetings >= 30) {
    add('meeting_master', '会议舵手', `参与 ${ctx.side.meetings} 场会议`, 'amber', {
      count: ctx.side.meetings,
    });
  }
  if (ctx.side.aiChats >= 60) {
    add('ai_power_user', 'AI 搭档', `和 AI 对话 ${ctx.side.aiChats} 次`, 'violet', {
      count: ctx.side.aiChats,
    });
  }
  // 数据稀疏时的温和兜底
  if (list.length < 2 && total > 0) {
    add('year_beginner', '起步之年', `写下 ${total} 条日志，故事才刚开始`, 'emerald', { total });
  }
  return list;
}

/** 由一年内的原始日志与其它聚合数字生成完整 payload（确定性、无副作用） */
export function aggregateAnnual(input: AnnualAggregateInput): AnnualSummaryPayload {
  const { year } = input;
  const totalDays = daysInYear(year);
  const daily = Array.from<number>({ length: totalDays }).fill(0);
  const validRows: AnnualLogRow[] = [];
  for (const row of input.logs) {
    if (!Number.isInteger(row.dayIndex) || row.dayIndex < 0 || row.dayIndex >= totalDays) continue;
    daily[row.dayIndex]++;
    validRows.push(row);
  }

  const monthly = Array.from<number>({ length: 12 }).fill(0);
  for (let i = 0; i < totalDays; i++) {
    const { month } = dayIndexToMonthDay(year, i);
    monthly[month] += daily[i];
  }

  const totalLogs = validRows.length;
  const activeDays = daily.reduce((sum, c) => sum + (c > 0 ? 1 : 0), 0);
  const avgPerActiveDay = activeDays > 0 ? Math.round((totalLogs / activeDays) * 10) / 10 : 0;
  const prevTotal = Math.max(0, input.prevTotal);
  const deltaPct = prevTotal > 0 ? Math.round(((totalLogs - prevTotal) / prevTotal) * 100) : null;

  let peakMonth = 0;
  for (let m = 1; m < 12; m++) {
    if (monthly[m] > monthly[peakMonth]) peakMonth = m;
  }

  const categories = aggregateCategories(validRows, totalLogs);

  let bestIndex = -1;
  let bestCount = 0;
  for (let i = 0; i < totalDays; i++) {
    if (daily[i] > bestCount) {
      bestCount = daily[i];
      bestIndex = i;
    }
  }

  const streakInfo = computeStreak(daily, year);
  const startDate =
    streakInfo.startIndex >= 0 ? dayIndexToDateKey(year, streakInfo.startIndex) : null;
  const endDate = streakInfo.endIndex >= 0 ? dayIndexToDateKey(year, streakInfo.endIndex) : null;

  const tasksCreated = Math.max(0, Math.floor(input.tasks.created));
  const tasksCompleted = Math.max(0, Math.floor(input.tasks.completed));
  const tasksInProgress = Math.max(0, Math.floor(input.tasks.inProgress));
  const rate =
    tasksCreated > 0
      ? Math.min(100, Math.max(0, Math.round((tasksCompleted / tasksCreated) * 100)))
      : 0;

  const side = {
    meetings: Math.max(0, Math.floor(input.side.meetings)),
    readArticles: Math.max(0, Math.floor(input.side.readArticles)),
    aiChats: Math.max(0, Math.floor(input.side.aiChats)),
  };
  const sideSum = side.meetings + side.readArticles + side.aiChats;

  const persona = pickAnnualPersona({
    totalLogs,
    activeDays,
    longestStreak: streakInfo.longest,
    categories,
    tasksRate: rate,
    tasksCompleted,
    sideSum,
    deltaPct,
  });

  // 时段 / 周末分布：用于数据驱动的年度关键词（hour 缺省视为未知，不计入时段占比）
  let nightLogs = 0;
  let earlyLogs = 0;
  let weekendLogs = 0;
  for (const row of validRows) {
    if (typeof row.hour === 'number' && row.hour >= 0 && row.hour <= 23) {
      if (row.hour >= 22 || row.hour < 5) nightLogs++;
      else if (row.hour < 11) earlyLogs++;
    }
    const weekday = new Date(year, 0, 1 + row.dayIndex).getDay();
    if (weekday === 0 || weekday === 6) weekendLogs++;
  }
  const keywords = deriveAnnualKeywords({
    persona,
    totalLogs,
    longestStreak: streakInfo.longest,
    deltaPct,
    prevTotal,
    tasksCompleted,
    tasksRate: rate,
    side,
    nightLogs,
    earlyLogs,
    weekendLogs,
  });

  return {
    year,
    logs: { total: totalLogs, activeDays, avgPerActiveDay, deltaPct, prevTotal },
    monthly,
    peakMonth: totalLogs > 0 ? peakMonth : 0,
    categories,
    tasks: { created: tasksCreated, completed: tasksCompleted, inProgress: tasksInProgress, rate },
    side,
    streak: {
      current: streakInfo.current,
      longest: streakInfo.longest,
      startDate,
      endDate,
    },
    bestDay: {
      date: bestIndex >= 0 ? dayIndexToDateKey(year, bestIndex) : null,
      count: bestCount,
    },
    persona: {
      keywordKey: persona.key,
      keyword: persona.keyword,
      meaning: persona.meaning,
      chips: persona.chips,
    },
    keywords,
    through: input.through ?? null,
    daily,
  };
}

/**
 * 留白页判定：全年没有任何工作日志（设计文档 3.3）。
 * 仅创建过任务但从未写过日志时同样进入留白页，避免沙画数据为空导致空镜头。
 */
export function isBlankAnnual(payload: AnnualSummaryPayload): boolean {
  return payload.logs.total === 0;
}
