import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  subWeeks,
  subMonths,
  isToday,
  isYesterday,
  parseISO,
} from 'date-fns';
import { enUS, zhCN } from 'date-fns/locale';
import { translate, useLanguageStore } from '../stores/languageStore';
import type { ResolvedLanguage } from './i18n';

export function formatDate(dateStr: string, language: ResolvedLanguage = 'zh'): string {
  const date = parseISO(dateStr);
  // 今天/昨天与长格式模板均取自 i18n 词典（原为中英硬编码分支）；
  // locale 是 date-fns 的字形资源而非文案，仍按语言选择
  if (isToday(date)) return translate(language, 'common.today');
  if (isYesterday(date)) return translate(language, 'common.yesterday');
  return format(date, translate(language, 'date.formatLong'), {
    locale: language === 'zh' ? zhCN : enUS,
  });
}

export function formatTime(dateStr: string): string {
  return format(parseISO(dateStr), 'HH:mm');
}

export function formatDateShort(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export type DatePreset = 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'this_quarter';

export function getDateRange(preset: DatePreset): { from: string; to: string; label: string } {
  const now = new Date();
  // label 是显示文案：按读取时语言取 i18n 词条（原为硬编码中文；函数签名与调用方不变）
  const lang = useLanguageStore.getState().resolvedLanguage;

  switch (preset) {
    case 'this_week': {
      const from = startOfWeek(now, { weekStartsOn: 1 });
      const to = endOfWeek(now, { weekStartsOn: 1 });
      return {
        from: formatDateShort(from),
        to: formatDateShort(to),
        label: translate(lang, 'date.thisWeek'),
      };
    }
    case 'last_week': {
      const lastWeek = subWeeks(now, 1);
      const from = startOfWeek(lastWeek, { weekStartsOn: 1 });
      const to = endOfWeek(lastWeek, { weekStartsOn: 1 });
      return {
        from: formatDateShort(from),
        to: formatDateShort(to),
        label: translate(lang, 'date.lastWeek'),
      };
    }
    case 'this_month': {
      const from = startOfMonth(now);
      const to = endOfMonth(now);
      return {
        from: formatDateShort(from),
        to: formatDateShort(to),
        label: translate(lang, 'date.thisMonth'),
      };
    }
    case 'last_month': {
      const lastMonth = subMonths(now, 1);
      const from = startOfMonth(lastMonth);
      const to = endOfMonth(lastMonth);
      return {
        from: formatDateShort(from),
        to: formatDateShort(to),
        label: translate(lang, 'date.lastMonth'),
      };
    }
    case 'this_quarter': {
      const quarter = Math.floor(now.getMonth() / 3);
      const from = new Date(now.getFullYear(), quarter * 3, 1);
      const to = new Date(now.getFullYear(), quarter * 3 + 3, 0);
      return {
        from: formatDateShort(from),
        to: formatDateShort(to),
        label: translate(lang, 'date.thisQuarter'),
      };
    }
  }
}

export function groupLogsByDate<T extends { created_at: string }>(logs: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const log of logs) {
    const dateKey = log.created_at.slice(0, 10);
    const group = groups.get(dateKey) || [];
    group.push(log);
    groups.set(dateKey, group);
  }
  return groups;
}
