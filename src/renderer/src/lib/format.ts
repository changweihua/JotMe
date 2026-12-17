/**
 * 数字 / 货币 / 日期格式化统一入口。
 *
 * 用于替换散落在页面里的 `toFixed()` 与无语言参数的 `toLocaleString()`：
 * 同一份数据在中文与英文界面下都要按当地习惯分组、显示小数位与日期顺序。
 */
import type { ResolvedLanguage } from './i18n';

/** 把应用语言映射成 Intl 需要的 BCP 47 标记 */
export function toBcp47(lang?: ResolvedLanguage): string {
  return lang === 'en' ? 'en-US' : 'zh-CN';
}

/** 整数：1234567 → 1,234,567 */
export function formatNumber(value: number, lang?: ResolvedLanguage): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(toBcp47(lang)).format(Math.round(value));
}

/** 小数：固定小数位，避免 0.30000000000000004 这类浮点尾巴 */
export function formatDecimal(value: number, digits = 1, lang?: ResolvedLanguage): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(toBcp47(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/**
 * 百分比。入参是 0..1 的比例（不是 0..100），`signed` 用于涨跌方向。
 * formatPercent(0.123) → 12.3%
 */
export function formatPercent(
  ratio: number,
  options: { digits?: number; signed?: boolean; lang?: ResolvedLanguage } = {},
): string {
  const { digits = 1, signed = false, lang } = options;
  if (!Number.isFinite(ratio)) return '—';
  const body = `${formatDecimal(Math.abs(ratio) * 100, digits, lang)}%`;
  if (!signed) return body;
  if (ratio > 0) return `+${body}`;
  if (ratio < 0) return `−${body}`;
  return body;
}

/** 美元金额：成本这类小数位多的场景默认 4 位 */
export function formatUsd(value: number, digits = 4, lang?: ResolvedLanguage): string {
  if (!Number.isFinite(value)) return '—';
  const body = new Intl.NumberFormat(toBcp47(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
  return `$${body}`;
}

/** 日期：2026/01/02（zh-CN）或 1/2/2026（en-US） */
export function formatDate(value: Date | string | number, lang?: ResolvedLanguage): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(toBcp47(lang));
}

/** 日期 + 时间：2026/01/02 09:30 */
export function formatDateTime(value: Date | string | number, lang?: ResolvedLanguage): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(toBcp47(lang));
}

/** 只要时分：09:30 */
export function formatClock(value: Date | string | number, lang?: ResolvedLanguage): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(toBcp47(lang), { hour: '2-digit', minute: '2-digit' });
}

/** 文件体积：1536 → 1.5 KB */
export function formatBytes(bytes: number, digits = 1, lang?: ResolvedLanguage): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${formatDecimal(size, unit === 0 ? 0 : digits, lang)} ${units[unit]}`;
}
