/**
 * 年度总结（沙画）主进程服务
 *
 * 职责：按本地自然年口径从 SQLite 读取统计输入 → 调用共享纯函数 aggregateAnnual
 * → 写入 annual_summaries 缓存（通过 fingerprint 判断是否过期，避免每次重算）。
 *
 * 时间口径见 docs/SPECS/annual-summary-sand-design.md：
 * - work_logs.created_at：ISO 8601 UTC 字符串（历史数据也有 `YYYY-MM-DD HH:MM:SS` 本地串）
 * - tasks.created_at / updated_at：ISO 8601 UTC；tasks.completed_at：SQLite localtime 字符串
 * - calendar_events.event_date：本地 `YYYY-MM-DD`
 * - articles.published_at：ISO 8601 UTC（可能为空，回退 created_at 本地串）
 * - ai_usage_logs.created_at：本地 `YYYY-MM-DD HH:MM:SS`（nowLocal）
 * 查询时先用宽一天的日期字符串范围粗筛（同时兼容两种存储格式），再在 JS 里按本地时区精确归年。
 */
import { getDatabase } from './db';
import {
  AnnualSummaryPayloadSchema,
  aggregateAnnual,
  dateKeyToDayIndex,
  daysInYear,
  localDayKey,
  localDayKeyFromStored,
  localYearFromStored,
  parseStoredTimestamp,
  resolveAnnualYear,
  type AnnualGetSummaryInput,
  type AnnualLogRow,
  type AnnualSummaryPayload,
} from '../shared/annual';

/** 结构最小接口，方便单测注入 better-sqlite3 内存库或 mock */
export interface AnnualDbLike {
  prepare(sql: string): {
    all(...params: unknown[]): unknown[];
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): unknown;
  };
}

export interface BuildAnnualOptions {
  /** 注入“当前时间”，默认 new Date()（单测可控） */
  now?: Date;
  /** 跳过缓存强制重算 */
  refresh?: boolean;
  /** 注入数据库连接，默认 getDatabase() */
  db?: AnnualDbLike;
}

/** 双通道滚动哈希（FNV-1a + djb2 变体），只用于缓存指纹，不做安全用途 */
function hashText(hash: { a: number; b: number }, text: string): void {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    hash.a = Math.imul(hash.a ^ code, 0x01000193) >>> 0;
    hash.b = (Math.imul(hash.b, 33) ^ code) >>> 0;
  }
}

/**
 * 生成年度总结缓存指纹。
 *
 * 只把「会影响年度结果的字段」投影进哈希（例如日志只看 created_at / category，
 * 日志正文改了不影响统计，不必让缓存失效）；任何一条相关行增删或字段变化都会改变结果。
 * 这比 COUNT + MAX(id) 更严格：把一条日志改到同年的另一天、或把分类改成等长的另一个名字，
 * 同样会让缓存失效；非完整年度跨天则通过 through 体现。
 */
function computeFingerprint(db: AnnualDbLike, year: number, through: string | null): string {
  const wideStart = `${year - 1}-12-31`;
  const wideEnd = `${year + 1}-01-02`;
  const startDate = `${year}-01-01`;
  const endDate = `${year + 1}-01-01`;
  const hash = { a: 0x811c9dc5, b: 0x9e3779b9 };
  const feed = (label: string, rows: unknown[]): void => {
    hashText(hash, `#${label}:${rows.length}\n`);
    for (const row of rows) hashText(hash, `${JSON.stringify(row)}\n`);
  };

  feed(
    'logs',
    db
      .prepare(
        `SELECT id, created_at, COALESCE(category, '') AS category FROM work_logs
         WHERE created_at >= ? AND created_at < ? ORDER BY id`,
      )
      .all(wideStart, wideEnd),
  );
  feed(
    'tasks',
    db
      .prepare(
        `SELECT id, created_at, status, completed_at FROM tasks
         WHERE (created_at >= ? AND created_at < ?) OR (completed_at >= ? AND completed_at < ?)
         ORDER BY id`,
      )
      .all(wideStart, wideEnd, wideStart, wideEnd),
  );
  feed(
    'events',
    db
      .prepare(
        `SELECT id, event_date, completed FROM calendar_events
         WHERE type = 'meeting' AND event_date >= ? AND event_date < ? ORDER BY id`,
      )
      .all(startDate, endDate),
  );
  feed(
    'articles',
    db
      .prepare(
        'SELECT id, is_read, published_at, created_at FROM articles WHERE is_read = 1 ORDER BY id',
      )
      .all(),
  );
  feed(
    'ai',
    db
      .prepare(
        `SELECT id, created_at FROM ai_usage_logs
         WHERE usage_type = 'chat' AND created_at >= ? AND created_at < ? ORDER BY id`,
      )
      .all(wideStart, wideEnd),
  );

  return `v3:${hash.a.toString(16)}:${hash.b.toString(16)}:through:${through ?? ''}`;
}

/** 统计某本地自然年的工作日志（按 created_at 归入本地日期，按天索引返回，供聚合函数使用） */
function readLogsForYear(
  db: AnnualDbLike,
  year: number,
  through: string | null,
): { rows: AnnualLogRow[]; validCount: number } {
  // 宽一天范围：同时覆盖 UTC ISO 与本地 SQL 两种格式在时区边界上的偏移
  const wideStart = `${year - 1}-12-31`;
  const wideEnd = `${year + 1}-01-02`;
  const raw = db
    .prepare('SELECT created_at, category FROM work_logs WHERE created_at >= ? AND created_at < ?')
    .all(wideStart, wideEnd) as Array<{ created_at: string | null; category: string | null }>;

  const rows: AnnualLogRow[] = [];
  for (const item of raw) {
    const key = localDayKeyFromStored(item.created_at);
    if (!key || !key.startsWith(`${year}-`)) continue;
    // 当前年度尚未过完时，只统计截至今天（含）的数据，保证同一天内结果幂等
    if (through && key > through) continue;
    const dayIndex = dateKeyToDayIndex(year, key);
    if (dayIndex === null) continue;
    rows.push({
      dayIndex,
      category: (item.category ?? '').trim(),
      hour: parseStoredTimestamp(item.created_at)?.getHours(),
    });
  }
  return { rows, validCount: rows.length };
}

/** 统计上一自然年的日志总数（用于同比 deltaPct） */
function countLogsForYear(db: AnnualDbLike, year: number): number {
  const wideStart = `${year - 1}-12-31`;
  const wideEnd = `${year + 1}-01-02`;
  const raw = db
    .prepare('SELECT created_at FROM work_logs WHERE created_at >= ? AND created_at < ?')
    .all(wideStart, wideEnd) as Array<{ created_at: string | null }>;
  let count = 0;
  for (const item of raw) {
    if (localYearFromStored(item.created_at) === year) count++;
  }
  return count;
}

function readTasksForYear(
  db: AnnualDbLike,
  year: number,
): { created: number; completed: number; inProgress: number } {
  const wideStart = `${year - 1}-12-31`;
  const wideEnd = `${year + 1}-01-02`;

  const createdRows = db
    .prepare('SELECT status, created_at FROM tasks WHERE created_at >= ? AND created_at < ?')
    .all(wideStart, wideEnd) as Array<{ status: string | null; created_at: string | null }>;
  let created = 0;
  let inProgress = 0;
  for (const task of createdRows) {
    if (localYearFromStored(task.created_at) !== year) continue;
    created++;
    if (task.status === 'todo' || task.status === 'in_progress') inProgress++;
  }

  const doneRows = db
    .prepare(
      "SELECT completed_at FROM tasks WHERE status = 'done' AND completed_at IS NOT NULL AND completed_at >= ? AND completed_at < ?",
    )
    .all(wideStart, wideEnd) as Array<{ completed_at: string | null }>;
  let completed = 0;
  for (const task of doneRows) {
    if (localYearFromStored(task.completed_at) === year) completed++;
  }

  return { created, completed, inProgress };
}

function readSideForYear(
  db: AnnualDbLike,
  year: number,
  todayKey: string,
): { meetings: number; readArticles: number; aiChats: number } {
  const startDate = `${year}-01-01`;
  const endDate = `${year + 1}-01-01`;

  // 会议：该年日历中 type = meeting，且“已完成或日期不晚于今天”（排除未来预约）
  const meetingRow = db
    .prepare(
      `SELECT COUNT(*) AS c FROM calendar_events
       WHERE type = 'meeting' AND event_date >= ? AND event_date < ?
         AND (completed = 1 OR event_date <= ?)`,
    )
    .get(startDate, endDate, todayKey) as { c: number } | undefined;

  // 阅读：已读文章按发布年份归年（published_at 为空回退 created_at）
  const articleRows = db
    .prepare('SELECT published_at, created_at FROM articles WHERE is_read = 1')
    .all() as Array<{ published_at: string | null; created_at: string | null }>;
  let readArticles = 0;
  for (const article of articleRows) {
    const source = article.published_at ?? article.created_at;
    if (localYearFromStored(source) === year) readArticles++;
  }

  // AI 对话：只统计 usage_type = 'chat'，排除 embedding / 摘要等后台调用
  const wideStart = `${year - 1}-12-31`;
  const wideEnd = `${year + 1}-01-02`;
  const aiRows = db
    .prepare(
      "SELECT created_at FROM ai_usage_logs WHERE usage_type = 'chat' AND created_at >= ? AND created_at < ?",
    )
    .all(wideStart, wideEnd) as Array<{ created_at: string | null }>;
  let aiChats = 0;
  for (const usage of aiRows) {
    if (localYearFromStored(usage.created_at) === year) aiChats++;
  }

  return {
    meetings: Number(meetingRow?.c ?? 0),
    readArticles,
    aiChats,
  };
}

/**
 * 获取指定年份的年度总结。
 * - 入参 year 缺省按设计规则取（12 月默认当年，其余月份默认上一年）
 * - 请求未来年份时收敛到当前年份
 */
export function getAnnualSummary(
  input: AnnualGetSummaryInput = {},
  options: BuildAnnualOptions = {},
): AnnualSummaryPayload {
  const db = (options.db ?? getDatabase()) as unknown as AnnualDbLike;
  const now = options.now ?? new Date();
  const nowYear = now.getFullYear();
  const todayKey = localDayKey(now);

  const requested = input.year ?? resolveAnnualYear(now);
  const year = Math.min(requested, nowYear);

  // 非完整年度：当前年且尚未到 12 月 31 日
  const isPartial = year === nowYear && todayKey < `${year}-12-31`;
  const through = isPartial ? todayKey : null;

  const fingerprint = computeFingerprint(db, year, through);
  if (!options.refresh) {
    const cached = db
      .prepare('SELECT payload, fingerprint FROM annual_summaries WHERE year = ?')
      .get(year) as { payload: string; fingerprint: string } | undefined;
    if (cached && cached.fingerprint === fingerprint) {
      try {
        const parsed = AnnualSummaryPayloadSchema.safeParse(JSON.parse(cached.payload));
        if (parsed.success) return parsed.data;
      } catch {
        // 缓存损坏时静默重算
      }
    }
  }

  const { rows: logs } = readLogsForYear(db, year, through);
  const prevTotal = countLogsForYear(db, year - 1);
  const tasks = readTasksForYear(db, year);
  const side = readSideForYear(db, year, todayKey);

  const payload = aggregateAnnual({
    year,
    logs,
    prevTotal,
    tasks,
    side,
    through,
  });

  // 兜底校验：schema 与天数保持一致（防御未来字段调整破坏渲染）
  if (payload.daily && payload.daily.length !== daysInYear(year)) {
    throw new Error(`年度总结生成异常：daily 长度 ${payload.daily.length} ≠ ${daysInYear(year)}`);
  }

  db.prepare(
    `INSERT INTO annual_summaries (year, payload, fingerprint, generated_at)
     VALUES (?, ?, ?, datetime('now', 'localtime'))
     ON CONFLICT(year) DO UPDATE SET
       payload = excluded.payload,
       fingerprint = excluded.fingerprint,
       generated_at = excluded.generated_at`,
  ).run(year, JSON.stringify(payload), fingerprint);

  return payload;
}
