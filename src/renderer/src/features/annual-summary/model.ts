/**
 * 年度总结（沙画）数据整形层
 *
 * 把主进程的 `AnnualSummaryPayload` 变成画面可直接使用的 `AnnualViewData` + `YearInfo`：
 * - 分类名、年度关键词、金句、标签按当前语言本地化（英文环境下不直接展示主进程的中文文案）
 * - 逐日日志数优先使用主进程下发的 `daily`；旧缓存缺少时按汇总数兜底铺开
 * - 最长连续段 / 单日峰值换算成 0-based 年内日序，供第 4 幕点阵高亮
 */
import {
  ANNUAL_OTHER_CATEGORY,
  ANNUAL_UNCATEGORIZED,
  dateKeyToDayIndex,
  dayIndexToMonthDay,
  daysInYear,
  isBlankAnnual,
  type AnnualPersonaKey,
  type AnnualSummaryPayload,
} from '../../../../shared/annual';
import type { AnnualLang, AnnualViewData, YearInfo } from './types';

export interface AnnualViewModel {
  data: AnnualViewData;
  yearInfo: YearInfo;
  lang: AnnualLang;
  fmt: (n: number) => string;
}

/** 英文环境下的年度人格文案（与 shared/annual.ts 中文口径一一对应） */
const PERSONA_EN: Record<AnnualPersonaKey, { keyword: string; meaning: string }> = {
  deep_worker: { keyword: 'Deep Work', meaning: 'You dug deep into one thing and saw it through' },
  runner: { keyword: 'Runner', meaning: 'Slow is fine — you kept moving forward' },
  all_rounder: { keyword: 'All-Rounder', meaning: 'Every side mattered, and every side counted' },
  doer: { keyword: 'Doer', meaning: 'Most of what you set out to do got done' },
  recorder: { keyword: 'Recorder', meaning: 'No day was wasted — you wrote it all down' },
  explorer: { keyword: 'Explorer', meaning: 'More questions than answers, longer roads than maps' },
  breaker: { keyword: 'Trailblazer', meaning: 'This year you pushed yourself a big step forward' },
  blank: {
    keyword: 'Blank Slate',
    meaning: 'The sand has barely fallen — the story is just beginning',
  },
};

const EN_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const EN_MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** 数字千分位格式化器（跟随语言） */
export function createFormatter(lang: AnnualLang): (n: number) => string {
  const locale = lang === 'en' ? 'en-US' : 'zh-CN';
  return (n: number) => {
    const v = Number.isFinite(n) ? n : 0;
    return Math.round(v).toLocaleString(locale);
  };
}

/** 分类展示名：空串为未分类，__other__ 为其他 */
export function localizeCategoryName(name: string, lang: AnnualLang): string {
  if (name === ANNUAL_UNCATEGORIZED) return lang === 'en' ? 'Uncategorized' : '未分类';
  if (name === ANNUAL_OTHER_CATEGORY) return lang === 'en' ? 'Other' : '其他';
  return name;
}

/** 本地化日期标签：zh → `3 月 5 日`；en → `March 5` */
export function formatDateLabel(dateKey: string | null | undefined, lang: AnnualLang): string {
  if (!dateKey) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey);
  if (!m) return '';
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return lang === 'en' ? `${EN_MONTH_LONG[month - 1]} ${day}` : `${month} 月 ${day} 日`;
}

/** 逐日日志数：优先真实分布；缺失或长度不符时按汇总数确定性兜底铺开 */
function buildDaily(payload: AnnualSummaryPayload, totalDays: number): number[] {
  const incoming = payload.daily;
  if (Array.isArray(incoming) && incoming.length === totalDays) {
    return incoming.map((v) => Math.max(0, Math.floor(v)));
  }
  const daily = Array.from<number>({ length: totalDays }).fill(0);
  const active = Math.min(totalDays, Math.max(0, Math.floor(payload.logs.activeDays)));
  if (active === 0) return daily;
  const total = Math.max(0, Math.floor(payload.logs.total));
  for (let k = 0; k < active; k++) {
    const idx = Math.min(totalDays - 1, Math.floor(((k + 0.5) * totalDays) / active));
    daily[idx] = Math.max(1, Math.floor(total / active)) + (k < total % active ? 1 : 0);
  }
  // 把峰值补到主进程给出的单日最大值，保持兜底分布与展示数字一致
  const peakI = payload.bestDay.date ? dateKeyToDayIndex(payload.year, payload.bestDay.date) : null;
  if (peakI !== null && payload.bestDay.count > daily[peakI]) {
    let diff = payload.bestDay.count - daily[peakI];
    daily[peakI] += diff;
    for (let i = totalDays - 1; i >= 0 && diff > 0; i--) {
      if (i === peakI || daily[i] <= 1) continue;
      const take = Math.min(diff, daily[i] - 1);
      daily[i] -= take;
      diff -= take;
    }
  }
  return daily;
}

/** 兜底：从逐日分布里找最长连续段（主进程未给出 streak 日期时使用） */
function findLongestRun(daily: number[]): { start: number; end: number; length: number } {
  let bestStart = 0;
  let bestLen = 0;
  let curStart = 0;
  let curLen = 0;
  for (let i = 0; i < daily.length; i++) {
    if (daily[i] > 0) {
      if (curLen === 0) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curLen = 0;
    }
  }
  return {
    start: bestLen > 0 ? bestStart : 0,
    end: bestLen > 0 ? bestStart + bestLen - 1 : -1,
    length: bestLen,
  };
}

function buildYearInfo(payload: AnnualSummaryPayload, daily: number[], lang: AnnualLang): YearInfo {
  const totalDays = daily.length;
  const fallbackRun = findLongestRun(daily);

  // 最长连续段：优先主进程起止日期，缺失时退回逐日分布推导
  let longestStart = 0;
  let longestEnd = -1;
  const reportedLongest = payload.streak.longest;
  if (reportedLongest >= 2 && payload.streak.startDate && payload.streak.endDate) {
    const s = dateKeyToDayIndex(payload.year, payload.streak.startDate);
    const e = dateKeyToDayIndex(payload.year, payload.streak.endDate);
    if (s !== null && e !== null && e >= s) {
      longestStart = s;
      longestEnd = e;
    }
  }
  if (longestEnd < longestStart && fallbackRun.length >= 2) {
    longestStart = fallbackRun.start;
    longestEnd = fallbackRun.end;
  }
  const longest = Math.max(
    reportedLongest,
    longestEnd >= longestStart ? longestEnd - longestStart + 1 : 0,
  );

  // 单日峰值：优先主进程日期，缺失时退回逐日最大值
  let bestDayI = -1;
  if (payload.bestDay.date) {
    const idx = dateKeyToDayIndex(payload.year, payload.bestDay.date);
    if (idx !== null) bestDayI = idx;
  }
  if (bestDayI < 0 && payload.bestDay.count > 0) {
    let maxV = 0;
    for (let i = 0; i < totalDays; i++) {
      if (daily[i] > maxV) {
        maxV = daily[i];
        bestDayI = i;
      }
    }
    if (maxV === 0) bestDayI = -1;
  }
  const bestLogs = payload.bestDay.count;
  const bestDayLabel =
    formatDateLabel(payload.bestDay.date, lang) ||
    (bestDayI >= 0 ? formatDateLabel(dateKeyFromDayIndex(payload.year, bestDayI), lang) : '');

  const longestFrom = formatDateLabel(payload.streak.startDate, lang);
  const longestTo = formatDateLabel(payload.streak.endDate, lang);

  return {
    daily,
    longestStart,
    longestEnd: longestEnd >= longestStart ? longestEnd : -1,
    bestDayI,
    activeDays: payload.logs.activeDays,
    longest,
    bestLogs,
    longestFrom,
    longestTo,
    bestDayLabel,
  };
}

/** 0-based 年内日序 → YYYY-MM-DD（本地日期键，不依赖时区） */
function dateKeyFromDayIndex(year: number, dayIndex: number): string {
  const n = daysInYear(year);
  const idx = Math.min(Math.max(0, dayIndex), n - 1);
  const { month, day } = dayIndexToMonthDay(year, idx);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** 年度关键词金句的本地化 */
function localizePersona(
  payload: AnnualSummaryPayload,
  lang: AnnualLang,
  top: AnnualViewData['categories'][number] | null,
  sideSum: number,
): AnnualViewData['persona'] {
  const key = payload.persona.keywordKey;
  const en = PERSONA_EN[key] ?? PERSONA_EN.blank;
  const keyword = lang === 'en' ? en.keyword : payload.persona.keyword;
  const meaning = lang === 'en' ? en.meaning : payload.persona.meaning;

  const chips: string[] = [];
  const push = (text: string) => {
    if (text && !chips.includes(text)) chips.push(text);
  };
  if (payload.streak.longest >= 2) {
    push(
      lang === 'en' ? `${payload.streak.longest}-day streak` : `${payload.streak.longest} 天连续`,
    );
  }
  if (top) push(lang === 'en' ? `${top.name} ${top.share}%` : `${top.name} ${top.share}%`);
  if (payload.tasks.completed > 0) {
    push(
      lang === 'en'
        ? `${payload.tasks.completed} tasks done`
        : `${payload.tasks.completed} 项任务完成`,
    );
  }
  if (payload.logs.activeDays > 0) {
    push(
      lang === 'en'
        ? `${payload.logs.activeDays} active days`
        : `${payload.logs.activeDays} 个活跃天`,
    );
  }
  if (sideSum > 0) {
    push(lang === 'en' ? `${sideSum} moments beyond work` : `${sideSum} 次工作之外的记录`);
  }
  if (payload.logs.total > 0) {
    push(lang === 'en' ? `${payload.logs.total} logs written` : `${payload.logs.total} 条工作日志`);
  }
  const fallback =
    lang === 'en'
      ? ['Every step counts', 'Every day left a trace', 'Keep going']
      : ['每一步都算数', '每天留下一点痕迹', '继续往前走'];
  for (const f of fallback) {
    if (chips.length >= 3) break;
    push(f);
  }
  return { keywordKey: key, keyword, meaning, chips: chips.slice(0, 3) };
}

/** 把 payload 变成渲染层模型（纯函数、无副作用） */
export function buildAnnualView(payload: AnnualSummaryPayload, lang: AnnualLang): AnnualViewModel {
  const fmt = createFormatter(lang);
  const totalDays = daysInYear(payload.year);
  const daily = buildDaily(payload, totalDays);
  const yearInfo = buildYearInfo(payload, daily, lang);

  const categories = payload.categories.map((c) => ({
    name: localizeCategoryName(c.name, lang),
    share: c.share,
    count: c.count,
  }));
  const top = categories.length > 0 ? categories[0] : null;
  const sideSum = payload.side.meetings + payload.side.readArticles + payload.side.aiChats;
  const persona = localizePersona(payload, lang, top, sideSum);

  const data: AnnualViewData = {
    year: payload.year,
    logs: {
      total: payload.logs.total,
      activeDays: payload.logs.activeDays,
      avgPerActiveDay: payload.logs.avgPerActiveDay,
      deltaPct: payload.logs.deltaPct,
    },
    monthly: payload.monthly.slice(0, 12),
    peakMonth: payload.peakMonth,
    categories,
    tasks: { ...payload.tasks },
    side: { ...payload.side },
    persona,
    through: payload.through ?? null,
  };

  return { data, yearInfo, lang, fmt };
}

/** 是否需要「另一面」这一幕（会议 / 阅读 / AI 对话全为 0 时跳过勋章幕） */
export function hasSideData(data: AnnualViewData): boolean {
  return data.side.meetings + data.side.readArticles + data.side.aiChats > 0;
}

export { isBlankAnnual };
