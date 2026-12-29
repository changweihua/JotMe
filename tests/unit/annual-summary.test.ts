/**
 * 年度总结（沙画）：共享纯函数 + 主进程服务单测
 * 运行：npx vitest run tests/unit/annual-summary.test.ts
 */
import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import {
  ANNUAL_PERSONA_KEYWORD,
  AnnualSummaryPayloadSchema,
  aggregateAnnual,
  dateKeyToDayIndex,
  dayIndexToDateKey,
  dayIndexToMonthDay,
  daysInYear,
  deriveAnnualKeywords,
  isBlankAnnual,
  localDayKey,
  localDayKeyFromStored,
  parseStoredTimestamp,
  pickAnnualPersona,
  resolveAnnualYear,
  type AnnualCategory,
  type AnnualKeywordContext,
  type AnnualPersonaInput,
  type AnnualPersonaKey,
  type AnnualPersonaResult,
} from '../../src/shared/annual';
import { getAnnualSummary, type AnnualDbLike } from '../../src/main/annual';

const pad2 = (n: number) => String(n).padStart(2, '0');
/** 本地时间的 ISO 字符串 */
function isoLocal(y: number, m: number, d: number, h = 12): string {
  return new Date(y, m - 1, d, h, 0, 0).toISOString();
}
/** 本地 SQL 风格时间字符串（无时区） */
function localSql(y: number, m: number, d: number, h = 12): string {
  return `${y}-${pad2(m)}-${pad2(d)} ${pad2(h)}:00:00`;
}
function key(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

// ─── 1. 日期工具 ─────────────────────────────────────────────────────────────

describe('日期工具', () => {
  it('闰年与天数', () => {
    expect(daysInYear(2024)).toBe(366);
    expect(daysInYear(2025)).toBe(365);
    expect(daysInYear(2100)).toBe(365);
    expect(daysInYear(2000)).toBe(366);
  });

  it('年内序号与日期键互转', () => {
    expect(dayIndexToDateKey(2025, 0)).toBe('2025-01-01');
    expect(dayIndexToDateKey(2025, 364)).toBe('2025-12-31');
    expect(dayIndexToDateKey(2024, 365)).toBe('2024-12-31');
    expect(dateKeyToDayIndex(2025, '2025-01-01')).toBe(0);
    expect(dateKeyToDayIndex(2025, '2025-12-31')).toBe(364);
    expect(dateKeyToDayIndex(2025, '2024-12-31')).toBeNull();
    expect(dateKeyToDayIndex(2025, '2025-02-29')).toBeNull();
    expect(dateKeyToDayIndex(2024, '2024-02-29')).toBe(59);
    expect(dateKeyToDayIndex(2025, 'not-a-date')).toBeNull();
    expect(dayIndexToMonthDay(2025, 31)).toEqual({ month: 1, day: 1 });
  });

  it('兼容 ISO 与本地 SQL 两种时间字符串', () => {
    expect(parseStoredTimestamp('2025-03-01')?.getHours()).toBe(0);
    const local = parseStoredTimestamp('2025-03-01 08:30:15');
    expect(local?.getFullYear()).toBe(2025);
    expect(local?.getMonth()).toBe(2);
    expect(local?.getDate()).toBe(1);
    expect(local?.getHours()).toBe(8);
    expect(localDayKeyFromStored('2025-03-01 08:30:15')).toBe('2025-03-01');
    expect(localDayKeyFromStored(isoLocal(2025, 3, 1))).toBe('2025-03-01');
    expect(localDayKeyFromStored(null)).toBeNull();
    expect(localDayKeyFromStored('')).toBeNull();
    expect(localDayKeyFromStored('garbage')).toBeNull();
    expect(localDayKey(new Date(2025, 0, 5))).toBe('2025-01-05');
  });

  it('默认年份：12 月默认当年，其余月份默认上一年', () => {
    expect(resolveAnnualYear(new Date(2026, 0, 15))).toBe(2025);
    expect(resolveAnnualYear(new Date(2026, 5, 15))).toBe(2025);
    expect(resolveAnnualYear(new Date(2026, 10, 30))).toBe(2025);
    expect(resolveAnnualYear(new Date(2026, 11, 1))).toBe(2026);
    expect(resolveAnnualYear(new Date(2026, 11, 25))).toBe(2026);
  });
});

// ─── 2. 关键词规则 ───────────────────────────────────────────────────────────

describe('年度关键词（persona）规则', () => {
  const cat = (name: string, share: number): AnnualCategory => ({ name, share, count: share });

  const base = (patch: Partial<AnnualPersonaInput> = {}): AnnualPersonaInput => ({
    totalLogs: 100,
    activeDays: 50,
    longestStreak: 5,
    categories: [cat('开发', 50), cat('会议', 25), cat('学习', 15), cat('写作', 10)],
    tasksRate: 50,
    tasksCompleted: 10,
    sideSum: 10,
    deltaPct: 0,
    ...patch,
  });

  it('聚焦：第一分类 ≥35% 且最长连续 ≥21 天', () => {
    const r = pickAnnualPersona(
      base({ categories: [cat('开发', 40), cat('会议', 20)], longestStreak: 21 }),
    );
    expect(r.key).toBe('deep_worker');
    expect(r.keyword).toBe(ANNUAL_PERSONA_KEYWORD.deep_worker);
    expect(r.meaning.length).toBeGreaterThan(0);
    expect(r.chips).toHaveLength(3);
  });

  it('坚持：最长连续 ≥30 天（即使第一分类占比不足 35%）', () => {
    const r = pickAnnualPersona(
      base({ categories: [cat('开发', 30), cat('会议', 30)], longestStreak: 30 }),
    );
    expect(r.key).toBe('runner');
  });

  it('聚焦优先于坚持', () => {
    const r = pickAnnualPersona(base({ categories: [cat('开发', 60)], longestStreak: 30 }));
    expect(r.key).toBe('deep_worker');
  });

  it('多元：≥4 个分类且前二占比差 ≤8', () => {
    const cats = [cat('开发', 30), cat('会议', 25), cat('学习', 25), cat('写作', 20)];
    expect(pickAnnualPersona(base({ categories: cats, longestStreak: 5 })).key).toBe('all_rounder');
    const close = [cat('开发', 30), cat('会议', 20), cat('学习', 20), cat('写作', 15)];
    expect(pickAnnualPersona(base({ categories: close, longestStreak: 5 })).key).not.toBe(
      'all_rounder',
    );
  });

  it('行动：完成率 ≥80% 且已完成 ≥100', () => {
    const two = [cat('开发', 60), cat('会议', 20)];
    expect(
      pickAnnualPersona(base({ categories: two, tasksRate: 80, tasksCompleted: 100 })).key,
    ).toBe('doer');
    expect(
      pickAnnualPersona(base({ categories: two, tasksRate: 79, tasksCompleted: 100 })).key,
    ).not.toBe('doer');
    expect(
      pickAnnualPersona(base({ categories: two, tasksRate: 90, tasksCompleted: 99 })).key,
    ).not.toBe('doer');
  });

  it('记录：活跃天数 ≥200 或日志总数 ≥500', () => {
    const two = [cat('开发', 60), cat('会议', 20)];
    expect(pickAnnualPersona(base({ categories: two, activeDays: 200 })).key).toBe('recorder');
    expect(pickAnnualPersona(base({ categories: two, totalLogs: 500 })).key).toBe('recorder');
  });

  it('探索：阅读 + AI 对话 ≥200 且活跃天数 <100', () => {
    const two = [cat('开发', 60), cat('会议', 20)];
    expect(pickAnnualPersona(base({ categories: two, sideSum: 200, activeDays: 99 })).key).toBe(
      'explorer',
    );
    expect(
      pickAnnualPersona(base({ categories: two, sideSum: 200, activeDays: 100 })).key,
    ).not.toBe('explorer');
  });

  it('突破：日志同比增幅 ≥30%（且无更高优先级命中）', () => {
    const two = [cat('开发', 60), cat('会议', 20)];
    expect(pickAnnualPersona(base({ categories: two, deltaPct: 30 })).key).toBe('breaker');
    expect(pickAnnualPersona(base({ categories: two, deltaPct: 29 })).key).toBe('blank');
    expect(pickAnnualPersona(base({ categories: two, deltaPct: null })).key).toBe('blank');
  });

  it('兜底：全部不命中 → 留白者', () => {
    const r = pickAnnualPersona(base({ categories: [cat('开发', 50)], longestStreak: 5 }));
    expect(r.key).toBe('blank');
    expect(Object.keys(ANNUAL_PERSONA_KEYWORD)).toHaveLength(8);
  });

  it('chips 优先使用数据事实并补齐 3 枚', () => {
    const r = pickAnnualPersona(
      base({
        categories: [cat('开发', 60), cat('会议', 20)],
        longestStreak: 12,
        tasksCompleted: 40,
      }),
    );
    expect(r.chips[0]).toBe('连续 12 天');
    expect(r.chips[1]).toBe('开发 60%');
    expect(r.chips[2]).toBe('完成 40 项任务');

    const empty = pickAnnualPersona({
      totalLogs: 0,
      activeDays: 0,
      longestStreak: 0,
      categories: [],
      tasksRate: 0,
      tasksCompleted: 0,
      sideSum: 0,
      deltaPct: null,
    });
    expect(empty.chips).toEqual(['每一步都算数', '日子有迹可循', '继续向前']);
  });
});

describe('年度关键词（数据驱动规则）', () => {
  const persona = (key: AnnualPersonaKey): AnnualPersonaResult => ({
    key,
    keyword: ANNUAL_PERSONA_KEYWORD[key],
    meaning: '人格释义',
    chips: ['c1', 'c2', 'c3'],
  });
  const ctx = (patch: Partial<AnnualKeywordContext> = {}): AnnualKeywordContext => ({
    persona: persona('blank'),
    totalLogs: 100,
    longestStreak: 5,
    deltaPct: null,
    prevTotal: 0,
    tasksCompleted: 0,
    tasksRate: 0,
    side: { meetings: 0, readArticles: 0, aiChats: 0 },
    nightLogs: 0,
    earlyLogs: 0,
    weekendLogs: 0,
    ...patch,
  });
  const ids = (c: AnnualKeywordContext) => deriveAnnualKeywords(c).map((k) => k.id);

  it('首枚恒为人格主关键词；空数据只有这一枚', () => {
    const list = deriveAnnualKeywords(ctx({ persona: persona('doer'), totalLogs: 0 }));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: 'doer',
      tone: 'accent',
      label: ANNUAL_PERSONA_KEYWORD.doer,
    });
  });

  it('节律：深夜 / 清晨只保留占比更高的一侧，阈值 25% 且总量 ≥15', () => {
    expect(ids(ctx({ totalLogs: 20, nightLogs: 5, earlyLogs: 1 }))).toContain('night_owl');
    expect(ids(ctx({ totalLogs: 20, nightLogs: 1, earlyLogs: 5 }))).toContain('early_bird');
    // 两侧都 ≥25% 时只取深夜（并列也归深夜），不会同时出现
    const both = ids(ctx({ totalLogs: 20, nightLogs: 5, earlyLogs: 5 }));
    expect(both).toContain('night_owl');
    expect(both).not.toContain('early_bird');
    // 占比不足或总量不足不命中
    expect(ids(ctx({ totalLogs: 20, nightLogs: 4 }))).not.toContain('night_owl');
    expect(ids(ctx({ totalLogs: 14, nightLogs: 14 }))).not.toContain('night_owl');
  });

  it('周末战士：总量 ≥30 且周末占比 ≥42%', () => {
    const hit = deriveAnnualKeywords(ctx({ totalLogs: 50, weekendLogs: 21 })).find(
      (k) => k.id === 'weekend_warrior',
    );
    expect(hit).toMatchObject({ label: '周末战士', tone: 'rose', params: { pct: 42, count: 21 } });
    expect(ids(ctx({ totalLogs: 50, weekendLogs: 20 }))).not.toContain('weekend_warrior');
    expect(ids(ctx({ totalLogs: 29, weekendLogs: 29 }))).not.toContain('weekend_warrior');
  });

  it('坚持：长跑者人格不重复添加；其余按连续天数分档', () => {
    expect(ids(ctx({ longestStreak: 60 }))).toContain('streak_long');
    expect(ids(ctx({ longestStreak: 14 }))).toContain('streak_steady');
    expect(ids(ctx({ longestStreak: 13 }))).not.toContain('streak_steady');
    // 长跑者不重复加「坚持」类，但规则过少时仍会补一枚「起步之年」
    expect(ids(ctx({ persona: persona('runner'), longestStreak: 90 }))).toEqual([
      'runner',
      'year_beginner',
    ]);
  });

  it('产量 / 趋势 / 任务：与人格重复时不重复添加', () => {
    expect(ids(ctx({ totalLogs: 200 }))).toEqual(['blank', 'high_output']);
    expect(ids(ctx({ persona: persona('recorder'), totalLogs: 600 }))).not.toContain('high_output');
    expect(ids(ctx({ totalLogs: 40, deltaPct: 25 }))).toContain('momentum_up');
    expect(ids(ctx({ persona: persona('breaker'), totalLogs: 40, deltaPct: 40 }))).not.toContain(
      'momentum_up',
    );
    const steady = deriveAnnualKeywords(ctx({ totalLogs: 40, deltaPct: -5, prevTotal: 20 })).find(
      (k) => k.id === 'steady_pace',
    );
    expect(steady?.params).toEqual({ delta: '-5' });
    expect(ids(ctx({ totalLogs: 40, deltaPct: 5, prevTotal: 19 }))).not.toContain('steady_pace');
    expect(ids(ctx({ tasksCompleted: 30, tasksRate: 80 }))).toContain('task_master');
    expect(ids(ctx({ tasksCompleted: 29, tasksRate: 100 }))).not.toContain('task_master');
    expect(
      ids(ctx({ persona: persona('doer'), tasksCompleted: 120, tasksRate: 95 })),
    ).not.toContain('task_master');
  });

  it('另一面：阅读 / 会议 / AI 对话各自带参数', () => {
    const list = deriveAnnualKeywords(
      ctx({
        totalLogs: 10,
        side: { readArticles: 10, meetings: 30, aiChats: 60 },
      }),
    );
    expect(list.map((k) => k.id)).toEqual([
      'blank',
      'knowledge_seeker',
      'meeting_master',
      'ai_power_user',
    ]);
    expect(list.find((k) => k.id === 'ai_power_user')?.params).toEqual({ count: 60 });
  });

  it('最多 5 枚、id 不重复；数据稀疏时补「起步之年」', () => {
    // 构造 8 条规则同时满足：只保留前 4 条规则 + 人格
    const crowded = deriveAnnualKeywords(
      ctx({
        totalLogs: 300,
        nightLogs: 100,
        weekendLogs: 200,
        longestStreak: 70,
        deltaPct: 40,
        tasksCompleted: 50,
        tasksRate: 90,
        side: { readArticles: 20, meetings: 40, aiChats: 160 },
      }),
    );
    expect(crowded).toHaveLength(5);
    expect(new Set(crowded.map((k) => k.id)).size).toBe(5);
    expect(crowded[0].id).toBe('blank');
    expect(crowded.every((k) => k.label.length > 0 && k.meaning.length > 0)).toBe(true);

    // 少量日志且无规则命中：追加起步之年
    const sparse = ids(ctx({ totalLogs: 8 }));
    expect(sparse).toEqual(['blank', 'year_beginner']);
    // 空数据不追加
    expect(ids(ctx({ totalLogs: 0 }))).toEqual(['blank']);
  });
});

// ─── 3. 聚合纯函数 ───────────────────────────────────────────────────────────

describe('aggregateAnnual 聚合', () => {
  const tasks = { created: 4, completed: 3, inProgress: 1 };
  const side = { meetings: 2, readArticles: 3, aiChats: 5 };

  it('日志总数、活跃日、月度、峰值、连续段、最佳日', () => {
    const logs = [
      { dayIndex: dateKeyToDayIndex(2025, '2025-01-01')!, category: '开发' },
      { dayIndex: dateKeyToDayIndex(2025, '2025-03-01')!, category: '开发' },
      { dayIndex: dateKeyToDayIndex(2025, '2025-03-02')!, category: '开发' },
      { dayIndex: dateKeyToDayIndex(2025, '2025-03-03')!, category: '会议' },
      { dayIndex: dateKeyToDayIndex(2025, '2025-03-04')!, category: '' },
      { dayIndex: dateKeyToDayIndex(2025, '2025-12-30')!, category: '开发' },
      { dayIndex: dateKeyToDayIndex(2025, '2025-12-31')!, category: '开发' },
    ];
    const p = aggregateAnnual({
      year: 2025,
      logs,
      prevTotal: 0,
      tasks,
      side,
    });
    expect(AnnualSummaryPayloadSchema.safeParse(p).success).toBe(true);
    expect(p.year).toBe(2025);
    expect(p.daily).toHaveLength(365);
    expect(p.logs).toEqual({
      total: 7,
      activeDays: 7,
      avgPerActiveDay: 1,
      deltaPct: null,
      prevTotal: 0,
    });
    expect(p.monthly).toEqual([1, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect(p.peakMonth).toBe(2);
    // 最长连续 3 月 1–4 日，共 4 天；当前连续 12 月 30–31 日，共 2 天
    expect(p.streak).toEqual({
      current: 2,
      longest: 4,
      startDate: '2025-03-01',
      endDate: '2025-03-04',
    });
    // 多天并列 1 条，取最早一天（1 月 1 日）
    expect(p.bestDay).toEqual({ date: '2025-01-01', count: 1 });
    // 分类：开发 5 (71%)、会议 1 (14%)、未分类 1 (14%)；同数按名称排序，空名在最前
    expect(p.categories.map((c) => [c.name, c.count, c.share])).toEqual([
      ['开发', 5, 71],
      ['', 1, 14],
      ['会议', 1, 14],
    ]);
    expect(p.tasks).toEqual({ created: 4, completed: 3, inProgress: 1, rate: 75 });
    expect(p.side).toEqual(side);
    expect(p.persona.keyword).toBe('留白者');
    expect(p.persona.chips).toEqual(['连续 4 天', '开发 71%', '完成 3 项任务']);
  });

  it('越界 dayIndex 被忽略；空数据进入留白', () => {
    const p = aggregateAnnual({
      year: 2025,
      logs: [
        { dayIndex: -1, category: '开发' },
        { dayIndex: 365, category: '开发' },
      ],
      prevTotal: 0,
      tasks: { created: 0, completed: 0, inProgress: 0 },
      side: { meetings: 0, readArticles: 0, aiChats: 0 },
    });
    expect(p.logs.total).toBe(0);
    expect(p.monthly.every((n) => n === 0)).toBe(true);
    expect(p.peakMonth).toBe(0);
    expect(p.categories).toEqual([]);
    expect(p.streak).toEqual({ current: 0, longest: 0, startDate: null, endDate: null });
    expect(p.bestDay).toEqual({ date: null, count: 0 });
    expect(p.tasks.rate).toBe(0);
    expect(p.persona.keywordKey).toBe('blank');
    expect(isBlankAnnual(p)).toBe(true);
  });

  it('同比：去年为 0 时为 null；正负增幅取整', () => {
    const baseInput = { year: 2025, logs: [], tasks, side };
    expect(aggregateAnnual({ ...baseInput, prevTotal: 0 }).logs.deltaPct).toBeNull();
    expect(aggregateAnnual({ ...baseInput, prevTotal: 50 }).logs.deltaPct).toBe(-100);
    const rows = Array.from({ length: 10 }, (_, i) => ({ dayIndex: i, category: '开发' }));
    expect(aggregateAnnual({ ...baseInput, logs: rows, prevTotal: 3 }).logs.deltaPct).toBe(233);
    expect(aggregateAnnual({ ...baseInput, logs: rows, prevTotal: 8 }).logs.deltaPct).toBe(25);
  });

  it('超过 5 个分类：保留前 4，其余合并为其他', () => {
    const names = ['A类', 'B类', 'C类', 'D类', 'E类', 'F类', 'G类'];
    const rows = names.flatMap((name, i) =>
      Array.from({ length: names.length - i }, () => ({ dayIndex: i, category: name })),
    );
    // A:7 B:6 C:5 D:4 E:3 F:2 G:1，共 28
    const p = aggregateAnnual({
      year: 2025,
      logs: rows,
      prevTotal: 28,
      tasks,
      side,
    });
    expect(p.categories.map((c) => c.name)).toEqual(['A类', 'B类', 'C类', 'D类', '__other__']);
    expect(p.categories[4].count).toBe(6);
    expect(p.categories.reduce((s, c) => s + c.count, 0)).toBe(28);
    // 分类降级后 chips 仍按真实数据：连续 7 天、第一分类 A类 25%、完成任务
    expect(p.persona.chips).toEqual(['连续 7 天', 'A类 25%', '完成 3 项任务']);
    // 但 payload.categories 中超过 5 类的尾部合并为“其他”，其他占比 21%
    expect(p.categories[4].share).toBe(21);
  });

  it('完成率封顶 100，负值归零', () => {
    const p = aggregateAnnual({
      year: 2025,
      logs: [],
      prevTotal: 0,
      tasks: { created: -3, completed: 10, inProgress: -1 },
      side: { meetings: -1, readArticles: 2, aiChats: 0 },
    });
    expect(p.tasks).toEqual({ created: 0, completed: 10, inProgress: 0, rate: 0 });
    expect(p.side).toEqual({ meetings: 0, readArticles: 2, aiChats: 0 });
    const p2 = aggregateAnnual({
      year: 2025,
      logs: [],
      prevTotal: 0,
      tasks: { created: 2, completed: 5, inProgress: 0 },
      side: { meetings: 0, readArticles: 0, aiChats: 0 },
    });
    expect(p2.tasks.rate).toBe(100);
  });

  it('闰年 366 天：12 月 31 日落在索引 365', () => {
    const logs = [{ dayIndex: 365, category: '开发' }];
    const p = aggregateAnnual({
      year: 2024,
      logs,
      prevTotal: 0,
      tasks,
      side,
    });
    expect(p.daily).toHaveLength(366);
    expect(p.monthly[11]).toBe(1);
    expect(p.bestDay.date).toBe('2024-12-31');
    expect(p.streak.startDate).toBe('2024-12-31');
  });
});

// ─── 4. 主进程服务（内存 SQLite） ────────────────────────────────────────────

const DDL = `
CREATE TABLE work_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT,
  category TEXT
);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status TEXT,
  created_at TEXT,
  updated_at TEXT,
  completed_at TEXT
);
CREATE TABLE calendar_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT,
  event_date TEXT,
  completed INTEGER DEFAULT 0
);
CREATE TABLE articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  is_read INTEGER DEFAULT 0,
  published_at TEXT,
  created_at TEXT
);
CREATE TABLE ai_usage_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usage_type TEXT,
  created_at TEXT
);
CREATE TABLE annual_summaries (
  year INTEGER PRIMARY KEY,
  payload TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  generated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
`;

describe('getAnnualSummary（主进程服务）', () => {
  let sqlite: Database.Database;
  let db: AnnualDbLike;

  beforeEach(() => {
    sqlite = new Database(':memory:');
    sqlite.exec(DDL);
    db = sqlite as unknown as AnnualDbLike;
  });

  function insertLog(createdAt: string, category = '开发') {
    sqlite
      .prepare('INSERT INTO work_logs (created_at, category) VALUES (?, ?)')
      .run(createdAt, category);
  }
  function insertTask(status: string, createdAt: string, completedAt: string | null = null) {
    sqlite
      .prepare(
        'INSERT INTO tasks (status, created_at, updated_at, completed_at) VALUES (?, ?, ?, ?)',
      )
      .run(status, createdAt, createdAt, completedAt);
  }
  function insertEvent(type: string, eventDate: string, completed = 0) {
    sqlite
      .prepare('INSERT INTO calendar_events (type, event_date, completed) VALUES (?, ?, ?)')
      .run(type, eventDate, completed);
  }
  function insertArticle(isRead: number, publishedAt: string | null, createdAt: string) {
    sqlite
      .prepare('INSERT INTO articles (is_read, published_at, created_at) VALUES (?, ?, ?)')
      .run(isRead, publishedAt, createdAt);
  }
  function insertAi(usageType: string, createdAt: string) {
    sqlite
      .prepare('INSERT INTO ai_usage_logs (usage_type, created_at) VALUES (?, ?)')
      .run(usageType, createdAt);
  }

  function seed2025() {
    // 日志：7 条（含 1 月 1 日边界本地串）
    insertLog('2025-01-01 00:05:00', '');
    insertLog(localSql(2025, 3, 1), '开发');
    insertLog(localSql(2025, 3, 2), '开发');
    insertLog(localSql(2025, 3, 3), '开发');
    insertLog(localSql(2025, 3, 4), '会议');
    insertLog(localSql(2025, 12, 30), '开发');
    insertLog(localSql(2025, 12, 31), '开发');
    // 上一年 1 条（用于同比）
    insertLog(localSql(2024, 12, 31), '开发');
    // 下一年 1 条（不应计入 2025）
    insertLog(localSql(2026, 1, 2), '开发');

    // 任务：2025 创建 3 个（done / todo / in_progress）；2024 创建、2025 完成 1 个；2025 创建、2026 完成 1 个不计入 2025 完成
    insertTask('done', isoLocal(2025, 2, 1), localSql(2025, 2, 2));
    insertTask('todo', isoLocal(2025, 4, 1));
    insertTask('in_progress', isoLocal(2025, 5, 1));
    insertTask('done', isoLocal(2024, 12, 1), localSql(2025, 1, 15));
    insertTask('done', isoLocal(2025, 11, 1), localSql(2026, 1, 3));

    // 会议：2025 3 场（含 1 场已标记完成、1 场暂未完成但也算已发生）；todo 不计；2024 1 场不计
    insertEvent('meeting', '2025-02-10', 0);
    insertEvent('meeting', '2025-06-18', 1);
    insertEvent('meeting', '2025-09-09', 0);
    insertEvent('meeting', '2024-09-09', 0);
    insertEvent('todo', '2025-07-07', 0);

    // 阅读：已读 3 篇落在 2025（2 篇发布年 + 1 篇无发布时间按创建年）；其余不计
    insertArticle(1, isoLocal(2025, 1, 10), localSql(2025, 1, 11));
    insertArticle(1, isoLocal(2025, 8, 8), localSql(2025, 8, 9));
    insertArticle(1, null, localSql(2025, 5, 5));
    insertArticle(1, isoLocal(2024, 8, 8), localSql(2025, 8, 9));
    insertArticle(0, isoLocal(2025, 8, 8), localSql(2025, 8, 9));

    // AI 对话：仅 usage_type='chat' 且本地年在 2025
    insertAi('chat', localSql(2025, 3, 3, 9));
    insertAi('chat', localSql(2025, 10, 10, 21));
    insertAi('embedding', localSql(2025, 3, 3, 10));
    insertAi('chat', localSql(2024, 3, 3, 10));
    insertAi('chat', localSql(2026, 1, 1, 10));
  }

  it('2025 完整年度：按本地年口径汇总全部维度', () => {
    seed2025();
    const p = getAnnualSummary({ year: 2025 }, { db, now: new Date(2026, 5, 15, 10) });

    expect(AnnualSummaryPayloadSchema.safeParse(p).success).toBe(true);
    expect(p.year).toBe(2025);
    expect(p.through).toBeNull();
    expect(p.logs).toEqual({
      total: 7,
      activeDays: 7,
      avgPerActiveDay: 1,
      deltaPct: 600,
      prevTotal: 1,
    });
    expect(p.monthly).toEqual([1, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect(p.peakMonth).toBe(2);
    expect(p.categories[0]).toMatchObject({ name: '开发', count: 5, share: 71 });
    expect(p.categories[1]).toMatchObject({ name: '', count: 1, share: 14 });
    expect(p.categories[2]).toMatchObject({ name: '会议', count: 1, share: 14 });
    expect(p.tasks).toEqual({ created: 4, completed: 2, inProgress: 2, rate: 50 });
    expect(p.side).toEqual({ meetings: 3, readArticles: 3, aiChats: 2 });
    expect(p.streak).toMatchObject({
      current: 2,
      longest: 4,
      startDate: '2025-03-01',
      endDate: '2025-03-04',
    });
    expect(p.bestDay).toEqual({ date: '2025-01-01', count: 1 });
    expect(p.daily).toHaveLength(365);
    expect(p.daily?.[0]).toBe(1);
    expect(p.daily?.[59]).toBe(1); // 3 月 1 日
  });

  it('缓存：命中时不重算；数据变化使 fingerprint 失效；refresh 强制重算', () => {
    seed2025();
    const now = new Date(2026, 5, 15, 10);
    const first = getAnnualSummary({ year: 2025 }, { db, now });
    expect(first.logs.total).toBe(7);
    const row1 = sqlite
      .prepare('SELECT fingerprint, generated_at FROM annual_summaries WHERE year = 2025')
      .get() as {
      fingerprint: string;
      generated_at: string;
    };

    // 缓存命中（结果一致，缓存行仍在）
    const again = getAnnualSummary({ year: 2025 }, { db, now });
    expect(again).toEqual(first);
    expect(sqlite.prepare('SELECT COUNT(*) AS c FROM annual_summaries').get()).toEqual({ c: 1 });

    // 写入新日志 → 指纹变化 → 自动重算
    insertLog(localSql(2025, 7, 7), '学习');
    const fresh = getAnnualSummary({ year: 2025 }, { db, now });
    expect(fresh.logs.total).toBe(8);
    expect(fresh.daily![dateKeyToDayIndex(2025, '2025-07-07')!]).toBe(1);

    // 即使 fingerprint 被人为改成一致，refresh 也会强制重算并覆盖缓存
    sqlite.prepare("UPDATE annual_summaries SET fingerprint = 'stale' WHERE year = 2025").run();
    const forced = getAnnualSummary({ year: 2025, refresh: true }, { db, now });
    expect(forced.logs.total).toBe(8);
    const row2 = sqlite
      .prepare('SELECT fingerprint FROM annual_summaries WHERE year = 2025')
      .get() as {
      fingerprint: string;
    };
    expect(row2.fingerprint).not.toBe('stale');
    expect(row1.fingerprint).not.toBe(row2.fingerprint);
  });

  it('当前年度：through=今天、只统计截至今天、不含未来日志，跨天指纹变化', () => {
    insertLog(localSql(2026, 1, 10), '开发');
    insertLog(localSql(2026, 6, 15, 9), '开发');
    insertLog(localSql(2026, 6, 16), '开发'); // 未来一天
    insertLog(localSql(2026, 12, 31), '开发'); // 未来年底

    const p = getAnnualSummary({ year: 2026 }, { db, now: new Date(2026, 5, 15, 20) });
    expect(p.year).toBe(2026);
    expect(p.through).toBe('2026-06-15');
    expect(p.logs.total).toBe(2);
    expect(p.monthly[0]).toBe(1);
    expect(p.monthly[5]).toBe(1);
    expect(p.daily![dateKeyToDayIndex(2026, '2026-06-15')!]).toBe(1);
    expect(p.daily![dateKeyToDayIndex(2026, '2026-06-16')!]).toBe(0);

    const row = sqlite
      .prepare('SELECT fingerprint FROM annual_summaries WHERE year = 2026')
      .get() as {
      fingerprint: string;
    };

    // 第二天再查：即使没有新数据，through 变化导致指纹变化
    const nextDay = getAnnualSummary({ year: 2026 }, { db, now: new Date(2026, 5, 16, 8) });
    expect(nextDay.through).toBe('2026-06-16');
    expect(nextDay.logs.total).toBe(3);
    const rowNext = sqlite
      .prepare('SELECT fingerprint FROM annual_summaries WHERE year = 2026')
      .get() as {
      fingerprint: string;
    };
    expect(rowNext.fingerprint).not.toBe(row.fingerprint);
  });

  it('缺省年份与未来年份收敛', () => {
    seed2025();
    // 6 月默认看上一年（2025）
    const def = getAnnualSummary({}, { db, now: new Date(2026, 5, 15) });
    expect(def.year).toBe(2025);
    expect(def.logs.total).toBe(7);

    // 12 月默认看当年（2026）；seed 中 2026-01-02 有 1 条日志
    const current = getAnnualSummary({}, { db, now: new Date(2026, 11, 25) });
    expect(current.year).toBe(2026);
    expect(current.logs.total).toBe(1);
    expect(isBlankAnnual(current)).toBe(false);

    // 请求未来年份收敛到当前年
    const future = getAnnualSummary({ year: 2030 }, { db, now: new Date(2026, 11, 25) });
    expect(future.year).toBe(2026);
    expect(future.logs.total).toBe(1);

    // 清空日志后进入留白
    sqlite.exec('DELETE FROM work_logs');
    const blank = getAnnualSummary(
      { year: 2026, refresh: true },
      { db, now: new Date(2026, 11, 25) },
    );
    expect(blank.logs.total).toBe(0);
    expect(isBlankAnnual(blank)).toBe(true);
    expect(blank.persona.keywordKey).toBe('blank');
    expect(blank.persona.keyword).toBe('留白者');
  });

  it('缓存失效：分类改为等长名称、非最大日志移到同年另一天都会重算', () => {
    seed2025();
    const now = new Date(2026, 5, 15);
    const first = getAnnualSummary({ year: 2025 }, { db, now });
    expect(first.monthly).toEqual([1, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 2]);

    // 「开发」→「产品」：分类总长度不变、条数不变，只有具体名字变了
    sqlite.prepare("UPDATE work_logs SET category = '产品' WHERE id = 2").run();
    const afterRename = getAnnualSummary({ year: 2025 }, { db, now });
    expect(afterRename.categories.find((c) => c.name === '产品')?.count).toBe(1);
    expect(afterRename.categories.find((c) => c.name === '开发')?.count).toBe(4);

    // 把 3 月的一条日志挪到 10 月：MAX(created_at) 仍是 12 月 31 日，不变
    const maxBefore = (
      sqlite.prepare('SELECT MAX(created_at) AS m FROM work_logs').get() as {
        m: string;
      }
    ).m;
    sqlite.prepare('UPDATE work_logs SET created_at = ? WHERE id = 2').run(isoLocal(2025, 10, 10));
    const afterMove = getAnnualSummary({ year: 2025 }, { db, now });
    expect(afterMove.monthly[2]).toBe(3);
    expect(afterMove.monthly[9]).toBe(1);
    const maxAfter = (
      sqlite.prepare('SELECT MAX(created_at) AS m FROM work_logs').get() as {
        m: string;
      }
    ).m;
    expect(maxAfter).toBe(maxBefore);
  });

  it('时段与周末分布：按本地小时与星期统计并驱动关键词', () => {
    // 2025-01-04 周六、01-05 周日、01-06 周一：40 条 23 点 + 20 条 9 点
    for (let i = 0; i < 20; i++) insertLog(localSql(2025, 1, 4, 23), '开发');
    for (let i = 0; i < 20; i++) insertLog(localSql(2025, 1, 5, 23), '开发');
    for (let i = 0; i < 20; i++) insertLog(localSql(2025, 1, 6, 9), '开发');
    const payload = getAnnualSummary({ year: 2025 }, { db, now: new Date(2026, 5, 15) });
    expect(payload.keywords.map((k) => k.id)).toEqual(['blank', 'night_owl', 'weekend_warrior']);
    expect(payload.keywords[1].params).toEqual({ pct: 67, count: 40 });
    expect(payload.keywords[2].params).toEqual({ pct: 67, count: 40 });
    expect(AnnualSummaryPayloadSchema.safeParse(payload).success).toBe(true);
  });

  it('缓存行损坏时静默重算', () => {
    seed2025();
    const now = new Date(2026, 5, 15);
    const first = getAnnualSummary({ year: 2025 }, { db, now });
    sqlite.prepare('UPDATE annual_summaries SET payload = ? WHERE year = 2025').run('{not-json');
    const again = getAnnualSummary({ year: 2025 }, { db, now });
    expect(again.logs.total).toBe(first.logs.total);
    const raw = sqlite.prepare('SELECT payload FROM annual_summaries WHERE year = 2025').get() as {
      payload: string;
    };
    expect(() => JSON.parse(raw.payload)).not.toThrow();
  });
});
