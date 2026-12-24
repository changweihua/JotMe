import React, { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pressable } from '../lib/pressable';
import { Lunar } from 'lunar-typescript';
import { Button } from 'glisse';
import { useLiquidGlass } from '../hooks/useLiquidGlass';
import {
  useHolidays,
  isHolidayDate,
  isWorkdaySwap,
  getHolidayName,
  getHolidaySourceKey,
  type HolidayMap,
} from '../lib/holiday';
import { useI18n } from '../stores/languageStore';
import { getFestivalInfos, type FestivalInfo } from '../lib/festival';

interface DayInfo {
  date: Date;
  dateStr?: string;
  isCurrent: boolean;
  lunarDay: string;
  lunarMonth: string; // "正""二"…
  lunarFull: string; // "正月""二月"…（新增）
  /** 当天全部节日/节气（农历节日、公历节日、纪念日、节气），同日多个全部保留 */
  festivalInfos: FestivalInfo[];
  /** 数九首日标记（一九、二九…），仅每个九的第一天有值 */
  shuJiu?: string;
  /** 三伏首日标记（初伏、中伏、末伏），仅每伏第一天有值 */
  fu?: string;
}

interface ClickInfo {
  isHoliday: boolean;
  isWorkday: boolean;
}

export interface CalendarEvent {
  id: number;
  type: 'todo' | 'meeting';
  title: string;
  start_time: string | null;
  end_time: string | null;
  completed: number;
}

export interface EventMark {
  todo: number;
  done: number;
  meeting: number;
  /** 当日日志条数（合并全部 #标签） */
  logCount?: number;
  /** 当日各 #标签 的日志条数（分组口径） */
  logTags?: Array<{ tag: string; count: number }>;
  /** 完整事件数据：提供时以 iOS 日历风格横条渲染，未提供时回退为圆点 */
  events?: CalendarEvent[];
}

/** iOS 日历标准模式：一个日期格最多显示 3 条标记，超出折叠为 +N */
const IOS_STANDARD_MAX = 3;

const LOG_TAG_COLORS = [
  'bg-teal-400 dark:bg-teal-500',
  'bg-purple-400 dark:bg-purple-500',
  'bg-amber-400 dark:bg-amber-500',
  'bg-[var(--color-blue-400)] dark:bg-[var(--color-blue-500)]',
  'bg-pink-400 dark:bg-pink-500',
];

/** 标签名稳定映射到固定色板，保证同一标签在所有日期颜色一致 */
export function getLogTagColor(tag: string): string {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) hash = (hash * 31 + tag.charCodeAt(i)) >>> 0;
  return LOG_TAG_COLORS[hash % LOG_TAG_COLORS.length];
}

interface ChineseLunarCalendarProps {
  onDateClick?: (date: Date, dateStr: string, info: ClickInfo) => void;
  /** 每月事件标记：dateStr -> {待办数/已完成数/会议数} */
  eventMarks?: Record<string, EventMark>;
  /** 当前选中日期（YYYY-MM-DD），用于高亮 */
  selectedDateStr?: string;
  /** 是否按 #标签 分类展示日志胶囊（由设置页控制） */
  logGroupByTag?: boolean;
  /** 可见月份变化回调 */
  onMonthChange?: (year: number, month: number) => void;
}

const ChineseLunarCalendar: React.FC<ChineseLunarCalendarProps> = ({
  onDateClick,
  eventMarks,
  selectedDateStr,
  logGroupByTag = false,
  onMonthChange,
}) => {
  // “今天”只在挂载时计算一次：渲染期间直接调用 new Date() 属于不纯调用
  const [today] = useState(() => new Date());
  const { t, resolvedLanguage } = useI18n();
  // iOS 27 Liquid Glass：鼠标跟随镜面高光。ref 直写 CSS 变量，零 setState / 零额外 filter
  const { ref: glassRef, onMouseMove, onMouseLeave } = useLiquidGlass<HTMLDivElement>();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1);
  const holidays = useHolidays(currentYear);
  // 月份标题：中文用「2026年3月」，英文交给 Intl（March 2026）
  const monthTitle =
    resolvedLanguage === 'zh'
      ? t('cal.monthTitle', { year: currentYear, month: currentMonth })
      : format(new Date(currentYear, currentMonth - 1, 1), 'MMMM yyyy', { locale: enUS });

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const firstDayOfMonth = new Date(currentYear, currentMonth - 1, 1).getDay();

  const goPrev = () => {
    if (currentMonth === 1) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(12);
    } else setCurrentMonth((m) => m - 1);
  };
  const goNext = () => {
    if (currentMonth === 12) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(1);
    } else setCurrentMonth((m) => m + 1);
  };
  // 跳到“今天”：事件处理中读取当前时间（渲染期间才禁止调用 Date）
  const goToday = () => {
    const now = new Date();
    setCurrentYear(now.getFullYear());
    setCurrentMonth(now.getMonth() + 1);
    // 同步把选中日期切到今天：只翻月不选中时，已在当月的用户点击无任何反馈
    const y = now.getFullYear();
    const dateStr = `${y}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    onDateClick?.(now, dateStr, {
      isHoliday: isHolidayDate(holidays, dateStr),
      isWorkday: isWorkdaySwap(holidays, dateStr),
    });
  };

  // 可见月份变化 -> 通知父级加载该月事件
  useEffect(() => {
    onMonthChange?.(currentYear, currentMonth);
  }, [currentYear, currentMonth, onMonthChange]);

  const days: DayInfo[] = useMemo(() => {
    const result: DayInfo[] = [];
    // 数九/三伏只在每个九、每一伏的第一天做标记，避免日历格被日常进度挤满
    const seasonMark = (lunar: Lunar) => {
      const shuJiu = lunar.getShuJiu();
      const fu = lunar.getFu();
      return {
        shuJiu: shuJiu && shuJiu.getIndex() === 1 ? shuJiu.getName() : undefined,
        fu: fu && fu.getIndex() === 1 ? fu.getName() : undefined,
      };
    };
    for (let i = 0; i < firstDayOfMonth; i++) {
      const d = new Date(currentYear, currentMonth - 1, -i);
      const lunar = Lunar.fromDate(d);
      const lm = lunar.getMonthInChinese();
      result.unshift({
        date: d,
        isCurrent: false,
        lunarDay: lunar.getDayInChinese(),
        lunarMonth: lm,
        lunarFull: lm + '月',
        festivalInfos: getFestivalInfos(d),
        ...seasonMark(lunar),
      });
    }
    for (let dd = 1; dd <= daysInMonth; dd++) {
      const dateObj = new Date(currentYear, currentMonth - 1, dd);
      const y = dateObj.getFullYear(),
        m = String(dateObj.getMonth() + 1).padStart(2, '0'),
        day = String(dateObj.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${day}`;
      const lunar = Lunar.fromDate(dateObj);
      const lm = lunar.getMonthInChinese();
      result.push({
        date: dateObj,
        dateStr,
        isCurrent: true,
        lunarDay: lunar.getDayInChinese(),
        lunarMonth: lm,
        lunarFull: lm + '月',
        festivalInfos: getFestivalInfos(dateObj),
        ...seasonMark(lunar),
      });
    }
    const total = Math.ceil(result.length / 7) * 7;
    for (let dd = 1; dd <= total - result.length; dd++) {
      const dateObj = new Date(currentYear, currentMonth, dd);
      const lunar = Lunar.fromDate(dateObj);
      const lm = lunar.getMonthInChinese();
      result.push({
        date: dateObj,
        isCurrent: false,
        lunarDay: lunar.getDayInChinese(),
        lunarMonth: lm,
        lunarFull: lm + '月',
        festivalInfos: getFestivalInfos(dateObj),
        ...seasonMark(lunar),
      });
    }
    return result;
  }, [currentYear, currentMonth, firstDayOfMonth, daysInMonth]);

  const handleClick = (day: DayInfo) => {
    if (!day.isCurrent || !day.dateStr) return;
    onDateClick?.(day.date, day.dateStr, {
      isHoliday: isHolidayDate(holidays, day.dateStr),
      isWorkday: isWorkdaySwap(holidays, day.dateStr),
    });
  };

  // 紧凑圆点标记：最多 3 个（日志 / 待办 / 会议），超出折叠为 +N
  const renderDots = (marks?: EventMark, pendingTodo = 0) => {
    if (!marks) return null;
    const dots: Array<{ key: string; color: string; label: string }> = [];

    if (logGroupByTag && marks.logTags?.length) {
      for (const { tag, count } of marks.logTags) {
        for (let i = 0; i < count && dots.length < IOS_STANDARD_MAX; i++) {
          dots.push({
            key: `${tag}-${i}`,
            color: getLogTagColor(tag),
            label: t('cal.dayCellLogTag', { tag, n: count }),
          });
        }
        if (dots.length >= IOS_STANDARD_MAX) break;
      }
    } else if ((marks.logCount ?? 0) > 0) {
      dots.push({
        key: 'log',
        color: 'bg-teal-400 dark:bg-teal-500',
        label: t('cal.dayCellLogTotal', { n: marks.logCount ?? 0 }),
      });
    }

    if (dots.length < IOS_STANDARD_MAX && marks.todo > 0) {
      dots.push({
        key: 'todo',
        color:
          pendingTodo > 0 ? 'bg-amber-400 dark:bg-amber-500' : 'bg-emerald-400 dark:bg-emerald-500',
        label: t('cal.dayCellTodo', { done: marks.done, total: marks.todo }),
      });
    }
    if (dots.length < IOS_STANDARD_MAX && marks.meeting > 0) {
      dots.push({
        key: 'meeting',
        color: 'bg-violet-400 dark:bg-violet-500',
        label: t('cal.dayCellMeeting', { n: marks.meeting }),
      });
    }

    if (dots.length === 0) return null;
    const overflow = (marks.logCount ?? 0) + marks.todo + marks.meeting - dots.length;
    return (
      <div className="flex h-2 items-center justify-center gap-[3px]">
        {dots.map((d) => (
          <span key={d.key} className={`h-1 w-1 rounded-full ${d.color}`} title={d.label} />
        ))}
        {overflow > 0 && (
          <span className="text-micro leading-none text-text-tertiary">+{overflow}</span>
        )}
      </div>
    );
  };

  const renderDay = (day: DayInfo, idx: number) => {
    const { date, dateStr, isCurrent, lunarDay, lunarFull, festivalInfos, shuJiu, fu } = day;
    const dow = date.getDay();
    const isToday = date.toDateString() === today.toDateString();
    const holidayName = dateStr ? getHolidayName(holidays, dateStr) : '';
    const isHolidayDay = dateStr ? isHolidayDate(holidays, dateStr) : false;
    const isWorkdayDay = dateStr ? isWorkdaySwap(holidays, dateStr) : false;
    // 节假日数据来源（多源合并后每条记录带 source），仅假日/调休日有值
    const sourceKey =
      dateStr && (isHolidayDay || isWorkdayDay) ? getHolidaySourceKey(holidays, dateStr) : null;
    const sourceLabel = sourceKey ? t(sourceKey) : '';
    const isWeekend = (dow === 0 || dow === 6) && isCurrent;
    const marks = dateStr ? eventMarks?.[dateStr] : undefined;
    const pendingTodo = marks ? marks.todo - marks.done : 0;
    const isSelected = !!dateStr && dateStr === selectedDateStr;

    // 特殊日文案：法定假日名 + 当天全部节日/节气，去重后全部展示；无节日时才回退数九/三伏首日
    const holidayLabels = holidayName
      ? holidayName
          .split(/[、,，/]/)
          .map((name) => name.trim())
          .filter(Boolean)
      : [];
    const normalizeName = (name: string) => name.replace(/^国际/, '').replace(/节$/, '');
    const holidayKeys = new Set(holidayLabels.map(normalizeName));
    const specialLabels = [
      ...holidayLabels,
      ...festivalInfos
        .map((info) => info.name)
        .filter((name) => !holidayKeys.has(normalizeName(name))),
    ];
    const specialText = specialLabels.join(' · ');
    const seasonText = shuJiu || fu || '';
    const specialDisplay = specialText || seasonText;
    const lunarText = `${lunarFull}${lunarDay}`;
    // 节日/节气/纪念日用红色强调（参考 Calendr 的「大雪 / 冬至」标记）
    const isSubEmphasis = specialLabels.length > 0;
    // 数九/三伏首日单独着色：数九用冷色、三伏用暖色
    const isSeasonMark = !isSubEmphasis && !!seasonText;

    return (
      <div
        key={idx}
        {...pressable(() => handleClick(day))}
        className={[
          // 参考 Calendr：不用表格线、不给每格加玻璃底，只用留白和整块高亮
          'calendar-day relative min-w-0 min-h-[68px] flex flex-col items-center justify-center pt-1 pb-0.5 cursor-pointer',
          isWeekend && 'calendar-day--weekend',
          !isCurrent && 'calendar-day--muted pointer-events-none',
          isToday && 'calendar-day--today',
          isSelected && 'calendar-day--selected',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {/* 休/班 badge：absolute 挂格子右上，不挤占数字位置 */}
        <div className="absolute top-0.5 right-0.5 flex gap-0.5">
          {isHolidayDay && (
            <span
              className="text-micro font-bold px-1 py-0.5 rounded bg-red-500/90 text-white shadow-sm"
              title={
                sourceLabel
                  ? t('cal.holidayWithSource', {
                      name: holidayName || t('cal.statutoryHoliday'),
                      source: sourceLabel,
                    })
                  : undefined
              }
            >
              {t('cal.badgeRest')}
            </span>
          )}
          {isWorkdayDay && (
            <span
              className="text-micro font-bold px-1 py-0.5 rounded bg-emerald-500 text-white shadow-sm"
              title={sourceLabel ? t('cal.workdayWithSource', { source: sourceLabel }) : undefined}
            >
              {t('cal.badgeWork')}
            </span>
          )}
        </div>

        {/* 数字 + 农历合并为一个可高亮块：今天/选中时整块填充，而不是只圈数字 */}
        <div className="calendar-day__body flex w-auto min-w-[48px] max-w-full flex-col items-center gap-[4px] px-2 py-1 leading-none">
          <span
            className={[
              'calendar-day__num flex items-center justify-center text-title md:text-title-lg font-medium leading-none text-center',
              isSelected
                ? 'text-white'
                : isToday
                  ? 'text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)]'
                  : isWeekend && !isWorkdayDay && !isHolidayDay
                    ? 'text-text-tertiary'
                    : isHolidayDay
                      ? 'text-red-500 dark:text-red-400'
                      : isWorkdayDay
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-text',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {date.getDate()}
          </span>
          {/* 非本月也保留两行占位，保证同一行内数字基线对齐 */}
          <div
            style={isCurrent ? undefined : { visibility: 'hidden' }}
            className="calendar-day__sub flex max-w-full flex-col items-center gap-[1px] text-caption leading-[11px]"
            title={
              isCurrent
                ? [specialText, seasonText, lunarText].filter(Boolean).join(' · ')
                : undefined
            }
          >
            <span
              className={[
                'max-w-full break-words text-center leading-[12px]',
                specialDisplay ? '' : 'invisible',
                isSelected
                  ? 'text-white/90'
                  : isToday
                    ? 'text-[var(--color-blue-500)]/80 dark:text-[var(--color-blue-300)]/80'
                    : isSubEmphasis
                      ? 'text-red-500 font-medium dark:text-red-400'
                      : isSeasonMark
                        ? shuJiu
                          ? 'text-sky-600 font-medium dark:text-sky-400'
                          : 'text-orange-500 font-medium dark:text-orange-400'
                        : 'text-text-tertiary',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {specialDisplay || t('cal.specialFallback')}
            </span>
            <span
              className={[
                'max-w-full truncate text-center',
                isSelected
                  ? 'text-white/85'
                  : isToday
                    ? 'text-[var(--color-blue-500)]/80 dark:text-[var(--color-blue-300)]/80'
                    : isWorkdayDay
                      ? 'text-emerald-600/80 dark:text-emerald-400/80'
                      : 'text-text-tertiary',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {isCurrent ? lunarText : '初十'}
            </span>
          </div>
        </div>

        {/* 事件圆点：放在内容下方并保留固定高度，保证同排数字基线一致 */}
        <div
          className="h-2.5 w-full min-w-0"
          style={isCurrent ? undefined : { visibility: 'hidden' }}
        >
          {isCurrent ? renderDots(marks, pendingTodo) : null}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={glassRef}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className="calendar-glass flg-glass flg-glass--rimless w-full flex flex-col flex-1 min-h-0 overflow-hidden select-none"
    >
      {/* 头部：左「年 月」标题 + 右侧今天与翻页（参考 Calendr 的紧凑单行标题） */}
      <div className="relative z-[1] px-4 pt-3.5 pb-1.5 shrink-0">
        <div className="flex h-[var(--app-ctl-h)] items-center justify-between gap-3">
          <span className="text-lead font-semibold tracking-[-0.01em] text-text">{monthTitle}</span>
          <div className="flex items-center gap-1">
            <Button variant="glass" onClick={goToday}>
              {t('cal.today')}
            </Button>
            <Button
              variant="glass"
              icon={<ChevronLeft />}
              aria-label={t('cal.prevMonth')}
              onClick={goPrev}
            />
            <Button
              variant="glass"
              icon={<ChevronRight />}
              aria-label={t('cal.nextMonth')}
              onClick={goNext}
            />
          </div>
        </div>
      </div>

      {/* 周几栏：单字、低对比，不画横线切表 */}
      <div className="relative z-[1] grid grid-cols-7 gap-1.5 px-2.5 pb-1 text-center shrink-0">
        {[
          t('cal.weekSun'),
          t('cal.weekMon'),
          t('cal.weekTue'),
          t('cal.weekWed'),
          t('cal.weekThu'),
          t('cal.weekFri'),
          t('cal.weekSat'),
        ].map((w, i) => (
          <div
            key={i}
            className={`text-caption font-medium tracking-[0.08em] ${i === 0 || i === 6 ? 'text-text-secondary' : 'text-text-tertiary'}`}
          >
            {w}
          </div>
        ))}
      </div>

      {/* 网格：纯留白排版，选中日整块填充蓝底，其余不加玻璃片 */}
      <div className="relative z-[1] grid grid-cols-7 auto-rows-fr flex-1 min-h-0 gap-1 px-2.5 pb-2.5">
        {days.map(renderDay)}
      </div>
    </div>
  );
};

export default ChineseLunarCalendar;
