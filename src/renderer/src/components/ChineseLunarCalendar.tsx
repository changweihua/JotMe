import React, { useState, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Lunar } from 'lunar-typescript';
import { Button } from 'glisse';
import { useLiquidGlass } from '../hooks/useLiquidGlass';
import {
  useHolidays,
  isHolidayDate,
  isWorkdaySwap,
  getHolidayName,
  getHolidaySourceLabel,
  type HolidayMap,
} from '../lib/holiday';

interface DayInfo {
  date: Date;
  dateStr?: string;
  isCurrent: boolean;
  lunarDay: string;
  lunarMonth: string; // "正""二"…
  lunarFull: string; // "正月""二月"…（新增）
  festivals: string[];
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
  'bg-blue-400 dark:bg-blue-500',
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
  // iOS 27 Liquid Glass：鼠标跟随镜面高光。ref 直写 CSS 变量，零 setState / 零额外 filter
  const { ref: glassRef, onMouseMove, onMouseLeave } = useLiquidGlass<HTMLDivElement>();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth() + 1);
  const holidays = useHolidays(currentYear);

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
        festivals: lunar.getFestivals(),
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
        festivals: lunar.getFestivals(),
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
        festivals: lunar.getFestivals(),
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

  // iOS 日历原生：一条日志一根固定长度的细胶囊，按条数堆叠，最多 3 根、超出折叠为 +N
  const renderLogCapsules = (marks: EventMark) => {
    const capsule = (color: string, title: string) => (
      <div
        className={`h-[5px] w-10 rounded-full ${color}`}
        role="img"
        aria-label={title}
        title={title}
      />
    );

    // 合并模式：当日每根胶囊同色，按总条数逐根生成
    if (!logGroupByTag) {
      const count = Math.min(marks.logCount ?? 0, IOS_STANDARD_MAX);
      if (count === 0) return null;
      const bars = Array.from({ length: count }, (_, i) => (
        <div key={i}>
          {capsule('bg-teal-400 dark:bg-teal-500', `第 ${i + 1} 条日志（共 ${marks.logCount} 条）`)}
        </div>
      ));
      const overflow = (marks.logCount ?? 0) - count;
      return (
        <div className="flex flex-col items-center gap-[3px] w-full">
          {bars}
          {overflow > 0 && (
            <span className="text-[9px] leading-none text-zinc-400 dark:text-zinc-500">
              +{overflow}
            </span>
          )}
        </div>
      );
    }

    // 分组模式：每个标签按自身颜色逐根生成，标签间连续堆叠
    const bars: React.ReactNode[] = [];
    let shown = 0;
    let total = 0;
    for (const { tag, count } of marks.logTags ?? []) total += count;
    for (const { tag, count } of marks.logTags ?? []) {
      for (let i = 0; i < count && shown < IOS_STANDARD_MAX; i++) {
        bars.push(
          <div key={`${tag}-${i}`}>
            {capsule(getLogTagColor(tag), `${tag}：第 ${i + 1} 条（共 ${count} 条）`)}
          </div>,
        );
        shown++;
      }
      if (shown >= IOS_STANDARD_MAX) break;
    }
    const overflow = total - shown;
    if (bars.length === 0) return null;
    return (
      <div className="flex flex-col items-center gap-[3px] w-full">
        {bars}
        {overflow > 0 && (
          <span className="text-[9px] leading-none text-zinc-400 dark:text-zinc-500">
            +{overflow}
          </span>
        )}
      </div>
    );
  };

  // iOS 日历风格横条：最多显示 3 条，超出折叠为 "+N"
  const renderEventBars = (events: CalendarEvent[]) => {
    const MAX_BARS = 3;
    const visible = events.slice(0, MAX_BARS);
    const overflow = events.length - visible.length;

    return (
      <div className="flex flex-col gap-[2px] w-full min-w-0">
        {visible.map((ev) => {
          const isDoneTodo = ev.type === 'todo' && ev.completed === 1;
          return (
            <div key={ev.id} className="relative group">
              <div
                className={[
                  'h-[18px] rounded-sm text-[9px] leading-[18px] px-1 truncate text-white font-medium',
                  ev.type === 'meeting' && 'bg-blue-500',
                  ev.type === 'todo' && !isDoneTodo && 'bg-orange-400',
                  isDoneTodo && 'bg-zinc-300 dark:bg-zinc-600',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {ev.title}
              </div>
              {/* 自定义悬浮提示：标题 + 时间段 */}
              <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 rounded-md bg-zinc-800 dark:bg-zinc-700 text-white text-[10px] leading-tight whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow-lg z-50">
                <span className="font-medium">{ev.title}</span>
                {ev.start_time && (
                  <span className="ml-1.5 text-zinc-300 dark:text-zinc-400">
                    {ev.start_time}
                    {ev.end_time ? ` - ${ev.end_time}` : ''}
                  </span>
                )}
                {/* 小箭头指向下方 */}
                <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-zinc-800 dark:border-t-zinc-700" />
              </div>
            </div>
          );
        })}
        {overflow > 0 && (
          <div className="relative group">
            <span className="text-[9px] text-zinc-400 dark:text-zinc-500 leading-tight px-0.5 cursor-default">
              +{overflow} more
            </span>
            {/* 自定义悬浮提示：列出被折叠的事件 */}
            <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 rounded-md bg-zinc-800 dark:bg-zinc-700 text-white text-[10px] leading-relaxed whitespace-pre opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow-lg z-50">
              {events
                .slice(MAX_BARS)
                .map((ev) => {
                  const time = ev.start_time ? ` ${ev.start_time}` : '';
                  return `${ev.type === 'meeting' ? '📅' : ev.completed ? '✅' : '⬜'} ${ev.title}${time}`;
                })
                .join('\n')}
              <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-zinc-800 dark:border-t-zinc-700" />
            </div>
          </div>
        )}
      </div>
    );
  };

  // 无事件横条时的圆点回退：琥珀=未完成待办 / 绿=待办已完成 / 紫=会议
  const renderEventDots = (marks?: EventMark, pendingTodo = 0) => {
    if (!marks || (marks.todo === 0 && marks.meeting === 0)) return null;
    return (
      <div className="flex items-center justify-center gap-1">
        {marks.todo > 0 && (
          <span
            className={`w-1.5 h-1.5 rounded-full ${pendingTodo > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`}
            title={pendingTodo > 0 ? `${pendingTodo} 项待办` : '待办已全部完成'}
          />
        )}
        {marks.meeting > 0 && (
          <span
            className="w-1.5 h-1.5 rounded-full bg-purple-500"
            title={`${marks.meeting} 个会议`}
          />
        )}
      </div>
    );
  };

  const renderDay = (day: DayInfo, idx: number) => {
    const { date, dateStr, isCurrent, lunarDay, lunarFull, festivals } = day;
    const dow = date.getDay();
    const isToday = date.toDateString() === today.toDateString();
    const holidayName = dateStr ? getHolidayName(holidays, dateStr) : '';
    const isHolidayDay = dateStr ? isHolidayDate(holidays, dateStr) : false;
    const isWorkdayDay = dateStr ? isWorkdaySwap(holidays, dateStr) : false;
    // 节假日数据来源标签（多源合并后每条记录带 source），仅假日/调休日有值
    const sourceLabel =
      dateStr && (isHolidayDay || isWorkdayDay) ? getHolidaySourceLabel(holidays, dateStr) : '';
    const isWeekend = (dow === 0 || dow === 6) && isCurrent;
    const marks = dateStr ? eventMarks?.[dateStr] : undefined;
    const pendingTodo = marks ? marks.todo - marks.done : 0;
    const isSelected = !!dateStr && dateStr === selectedDateStr;
    const hasEventBars = !!(marks?.events && marks.events.length > 0);

    // 底部文字：节日名 > 农历节日 > "正月 初一"
    const subText =
      holidayName || (festivals.length > 0 ? festivals[0] : `${lunarFull}${lunarDay}`);
    // 有事件条时农历文字弱化为小号，给胶囊条和事件条让出空间
    const subTextClass = hasEventBars
      ? 'text-[9px] text-zinc-500 dark:text-zinc-400 leading-tight'
      : [
          'text-[10px] md:text-[11px]',
          isHolidayDay
            ? 'text-red-500 font-medium dark:text-red-400'
            : 'text-zinc-500 dark:text-zinc-400',
          isWorkdayDay && 'text-emerald-600/80 dark:text-emerald-400/80',
        ]
          .filter(Boolean)
          .join(' ');

    return (
      <div
        key={idx}
        onClick={() => handleClick(day)}
        className={[
          // iOS 27：不给格子画表格线，改用留白 + 独立圆角玻璃片区分日期；
          // 悬停只抬升 1px，不放大、不额外做第二层 blur。
          'calendar-day relative min-w-0 h-[86px] flex flex-col items-center pt-2.5 pb-2 cursor-pointer',
          isWeekend && 'calendar-day--weekend',
          !isCurrent && 'calendar-day--muted pointer-events-none',
          isToday && 'calendar-day--today',
          isSelected && !isToday && 'calendar-day--selected',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {/* 休/班 badge：absolute 挂格子右上，不挤占数字位置 */}
        <div className="absolute top-0.5 right-0.5 flex gap-0.5">
          {isHolidayDay && (
            <span
              className="text-[9px] font-bold px-1 py-0.5 rounded bg-red-500/90 text-white shadow-sm"
              title={
                sourceLabel ? `${holidayName || '法定假日'} · 来源：${sourceLabel}` : undefined
              }
            >
              休
            </span>
          )}
          {isWorkdayDay && (
            <span
              className="text-[9px] font-bold px-1 py-0.5 rounded bg-emerald-500 text-white shadow-sm"
              title={sourceLabel ? `调休上班 · 来源：${sourceLabel}` : undefined}
            >
              班
            </span>
          )}
        </div>

        {/* 公历数字与农历紧贴成一组：避免农历被推到格子底部、和下一行日期混淆 */}
        <div className="flex flex-col items-center gap-[3px] leading-none">
          <span
            className={[
              'flex items-center justify-center text-[17px] md:text-[18px] font-medium leading-none text-center',
              // iOS 日历：今天红色实心圆白字；选中日期淡蓝圆底；其余深色字
              isToday
                ? 'w-7 h-7 rounded-full bg-[#ff3b30] dark:bg-[#ff453a] text-white font-semibold'
                : isSelected
                  ? 'w-7 h-7 rounded-full bg-blue-500/15 dark:bg-blue-400/20 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-zinc-900 dark:text-zinc-100',
              isWeekend &&
                !isWorkdayDay &&
                !isHolidayDay &&
                !isToday &&
                !isSelected &&
                'text-zinc-500 dark:text-zinc-400',
              isHolidayDay && !isToday && !isSelected && 'text-red-500 dark:text-red-400',
              isWorkdayDay && !isToday && !isSelected && 'text-emerald-600 dark:text-emerald-400',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {date.getDate()}
          </span>
          {isCurrent && (
            <span className={`${subTextClass} whitespace-nowrap text-center`} title={subText}>
              {subText}
            </span>
          )}
        </div>

        {/* 日志胶囊 + 事件横条或圆点回退：贴底对齐，日期与农历始终留在格子顶部 */}
        {isCurrent && (
          <div className="flex flex-col items-center gap-1 w-full min-w-0 mt-auto pt-1">
            {marks && renderLogCapsules(marks)}
            {marks?.events && marks.events.length > 0
              ? renderEventBars(marks.events)
              : renderEventDots(marks, pendingTodo)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={glassRef}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className="calendar-glass flg-glass flg-glass--rimless w-full flex flex-col overflow-hidden select-none self-start"
    >
      {/* 头部：上/下月圆钮 + 年份居中 + 今天（页面仅保留右面板一个 glisse Toolbar），下方大号粗体月份 */}
      <div className="relative z-[1] px-5 pt-4 pb-3 shrink-0">
        <div className="flex h-9 items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="glass"
              icon={<ChevronLeft />}
              aria-label="上一月"
              onClick={goPrev}
            />
            <Button
              size="sm"
              variant="glass"
              icon={<ChevronRight />}
              aria-label="下一月"
              onClick={goNext}
            />
          </div>
          <Button size="sm" variant="glass" onClick={goToday}>
            今天
          </Button>
        </div>
        {/* 年份绝对定位居中，不受左右两侧控件宽度差影响 */}
        <span className="pointer-events-none absolute left-5 right-5 top-4 flex h-9 items-center justify-center text-sm font-semibold text-zinc-700 dark:text-zinc-200">
          {currentYear}年
        </span>
        <div className="flex items-end justify-between mt-1">
          <span className="text-[38px] leading-none font-bold tracking-[-0.03em] text-zinc-900 dark:text-zinc-50">
            {currentMonth}月
          </span>
        </div>
      </div>

      {/* 周几栏：与日期片同栅格、同留白，不用横线切表 */}
      <div className="relative z-[1] grid grid-cols-7 gap-1.5 px-2.5 pb-2 text-center shrink-0">
        {['日', '一', '二', '三', '四', '五', '六'].map((w, i) => (
          <div
            key={w}
            className={`text-[11px] font-medium tracking-wide ${i === 0 || i === 6 ? 'text-zinc-400 dark:text-zinc-500' : 'text-zinc-500 dark:text-zinc-400'}`}
          >
            {w}
          </div>
        ))}
      </div>

      {/* 网格：日期是独立圆角玻璃片，靠 gap 与边框区分；不画横线/竖线 */}
      <div className="relative z-[1] grid grid-cols-7 gap-1.5 px-2.5 pb-2.5">
        {days.map(renderDay)}
      </div>
    </div>
  );
};

export default ChineseLunarCalendar;
