import type { ResolvedLanguage, TranslationKey } from './i18n';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

function localeOf(language: ResolvedLanguage): string {
  return language === 'zh' ? 'zh-CN' : 'en-US';
}

/**
 * 会话列表里的相对时间：1 分钟内「刚刚」，当天按分钟/小时，7 天内按天，
 * 更早的显示月日。文案走 i18n，日期部分交给 Intl 以保证各语言顺序正确。
 */
export function formatRelativeTime(
  timestamp: number,
  t: Translate,
  language: ResolvedLanguage = 'zh',
): string {
  const diff = Date.now() - timestamp;
  if (diff < 60_000) return t('rel.justNow');
  if (diff < 3_600_000) return t('rel.minutesAgo', { n: Math.floor(diff / 60_000) });
  if (diff < 86_400_000) return t('rel.hoursAgo', { n: Math.floor(diff / 3_600_000) });
  const days = Math.floor(diff / 86_400_000);
  if (days === 1) return t('rel.yesterday');
  if (days < 7) return t('rel.daysAgo', { n: days });
  return new Intl.DateTimeFormat(localeOf(language), {
    month: 'short',
    day: 'numeric',
  }).format(new Date(timestamp));
}

/**
 * 按「本月 / 上月 / 今年某月 / 往年某月」分组，供会话列表使用。
 * 月份名交给 Intl，避免中文「12月」与英文「Dec」各自硬编码。
 */
export function groupConversationsByMonth<T extends { updatedAt: number }>(
  conversations: T[],
  t: Translate,
  language: ResolvedLanguage = 'zh',
): { label: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const conversation of conversations) {
    const date = new Date(conversation.updatedAt);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(conversation);
    else groups.set(key, [conversation]);
  }

  const now = new Date();
  const result: { label: string; items: T[] }[] = [];
  for (const [key, items] of groups) {
    const [year, month] = key.split('-').map(Number);
    let label: string;
    if (year === now.getFullYear() && month === now.getMonth() + 1) {
      label = t('rel.thisMonth');
    } else if (year === now.getFullYear() && month === now.getMonth()) {
      label = t('rel.lastMonth');
    } else {
      label = new Intl.DateTimeFormat(localeOf(language), {
        year: year === now.getFullYear() ? undefined : 'numeric',
        month: 'short',
      }).format(new Date(year, month - 1, 1));
    }
    result.push({ label, items });
  }
  return result;
}
