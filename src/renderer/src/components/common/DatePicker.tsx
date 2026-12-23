import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from 'glisse';
import { Tooltip } from './Tooltip';
import { usePopover } from '../../lib/usePopover';
import { useI18n } from '../../stores/languageStore';

interface DatePickerProps {
  /** 当前日期，格式 YYYY-MM-DD；空串表示未选择 */
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}

const POPOVER_WIDTH = 252;
const POPOVER_HEIGHT = 298;

function parseISO(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 应用内风格的日期选择器。
 *
 * 不再使用原生 input[type=date]（其系统弹窗在 Electron 中与界面风格割裂），
 * 改为 lucide 图标按钮 + 自绘月历弹层。弹层经 portal 挂载：不在弹窗里时挂
 * body，避免被瀑布流卡片的 content-visibility 裁剪或受层叠上下文影响；在
 * glisse Modal（原生 <dialog>，位于浏览器顶层 top layer）里时挂进所在的
 * dialog，否则 body 上的浮层会被整个弹窗压在下面无法点击。
 */
export function DatePicker({
  value,
  onChange,
  ariaLabel,
  className = '',
}: DatePickerProps): ReactNode {
  const { t, resolvedLanguage } = useI18n();
  const locale = resolvedLanguage === 'zh' ? 'zh-CN' : 'en-US';
  // “今天”只在挂载时取一次，避免渲染期调用 Date 造成不纯渲染
  const [today] = useState(() => new Date());
  const [open, setOpen] = useState(false);
  // 弹层挂载点：在点开时（事件处理器内）判定 —— 宿主若在 glisse Modal 的
  // <dialog>（浏览器顶层 top layer）里就挂进 dialog，否则挂 body
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  // 网格内「当前焦点日期」：roving tabindex，整月只占一个 Tab 停靠点
  const [focusIso, setFocusIso] = useState(() => value || formatISO(today));
  const [view, setView] = useState(() => {
    const initial = parseISO(value) ?? new Date();
    return { year: initial.getFullYear(), month: initial.getMonth() };
  });
  const { triggerRef, panelRef, placement, close } = usePopover({
    open,
    onClose: () => setOpen(false),
    align: 'start',
    gap: 6,
    margin: 8,
    width: POPOVER_WIDTH,
    height: POPOVER_HEIGHT,
    onScroll: 'reposition',
    // 日历常嵌在日志编辑器里：Esc 只关日历，不能连带取消编辑
    stopEscape: true,
  });

  // 焦点日期落在渲染出的格子上（跨月切换后由 view 变化触发重新定位）
  useEffect(() => {
    if (!open) return;
    const el = panelRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${focusIso}"]`);
    el?.focus({ preventScroll: true });
  }, [open, focusIso, view.year, view.month, panelRef]);

  /** 按天移动焦点；跨月时同时翻月，保持「方向键连续走」的手感 */
  const moveFocus = (deltaDays: number): void => {
    const base = parseISO(focusIso) ?? parseISO(value) ?? today;
    const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
    setFocusIso(formatISO(next));
    if (next.getMonth() !== view.month || next.getFullYear() !== view.year) {
      setView({ year: next.getFullYear(), month: next.getMonth() });
    }
  };

  /** 按月移动焦点；目标月没有该日时夹到月末（1/31 → 2/28） */
  const moveMonth = (deltaMonths: number): void => {
    const base = parseISO(focusIso) ?? parseISO(value) ?? today;
    const year = base.getFullYear();
    const month = base.getMonth() + deltaMonths;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const target = new Date(year, month, Math.min(base.getDate(), lastDay));
    setFocusIso(formatISO(target));
    setView({ year: target.getFullYear(), month: target.getMonth() });
  };

  const handleGridKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const dayStep: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const step = dayStep[e.key];
    if (step !== undefined) {
      e.preventDefault();
      moveFocus(step);
      return;
    }
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      moveMonth(e.key === 'PageUp' ? -1 : 1);
      return;
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const base = parseISO(focusIso) ?? today;
      const weekday = base.getDay();
      moveFocus(e.key === 'Home' ? -weekday : 6 - weekday);
    }
  };

  // 打开或外部改值（例如切换编辑的日志）时跳到对应月份。
  // 渲染期派生同步：在 effect 里 setView 会多一次渲染，且与打开弹层的同一帧错位
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevValue, setPrevValue] = useState(value);
  if (open !== prevOpen || value !== prevValue) {
    setPrevOpen(open);
    setPrevValue(value);
    if (open) {
      const date = parseISO(value) ?? today;
      setView({ year: date.getFullYear(), month: date.getMonth() });
      setFocusIso(formatISO(date));
    }
  }

  const selected = parseISO(value);
  const displayDate = selected
    ? new Intl.DateTimeFormat(locale, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(selected)
    : t('datePicker.chooseDate');

  const monthTitle = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
  }).format(new Date(view.year, view.month, 1));

  // 2024-01-07 是周日，按周日开头与项目日历页保持一致
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, 7 + i)),
  );

  const firstWeekday = new Date(view.year, view.month, 1).getDay();
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: firstWeekday + daysInMonth }, (_, i) =>
    i < firstWeekday ? null : i - firstWeekday + 1,
  );
  while (cells.length % 7 !== 0) cells.push(null);

  const shiftMonth = (delta: number): void => {
    setView((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const selectDate = (day: number): void => {
    onChange(formatISO(new Date(view.year, view.month, day)));
    // 选完回焦触发钮，键盘用户不会丢失位置
    close(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel ?? t('datePicker.chooseDate')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setPortalRoot(triggerRef.current?.closest('dialog') ?? document.body);
          setOpen((prev) => !prev);
        }}
        className={`inline-flex items-center gap-1.5 px-2 py-1 min-h-[var(--lg-control-size)] text-caption outline-none transition-colors surface-input  hover:border-[var(--color-border-strong)] ${className}`}
      >
        <CalendarDays className="w-3.5 h-3.5 text-text-tertiary shrink-0" />
        <span className="whitespace-nowrap">{displayDate}</span>
      </button>

      {open &&
        placement &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={t('datePicker.chooseDate')}
            style={{
              top: placement.top,
              left: placement.left,
              width: POPOVER_WIDTH,
            }}
            className="fixed z-100 p-2 rounded-[var(--radius-popover)] surface-elevated border border-[var(--color-border)] shadow-xl transition-opacity select-none"
          >
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[var(--color-border)]">
              <Tooltip label={t('datePicker.prevMonth')}>
                <Button
                  variant="glass"
                  aria-label={t('datePicker.prevMonth')}
                  onClick={() => shiftMonth(-1)}
                  icon={<ChevronLeft />}
                />
              </Tooltip>
              <span className="text-caption font-medium text-text">{monthTitle}</span>
              <Tooltip label={t('datePicker.nextMonth')}>
                <Button
                  variant="glass"
                  aria-label={t('datePicker.nextMonth')}
                  onClick={() => shiftMonth(1)}
                  icon={<ChevronRight />}
                />
              </Tooltip>
            </div>

            <div className="grid grid-cols-7 gap-0.5 mt-2">
              {weekdays.map((weekday, i) => (
                <div
                  key={weekday + i}
                  className={`h-[var(--lg-control-size)] flex items-center justify-center text-caption font-medium ${
                    i === 0 || i === 6 ? 'text-text-tertiary' : 'text-text-tertiary'
                  }`}
                >
                  {weekday}
                </div>
              ))}
            </div>

            <div
              role="grid"
              aria-label={t('datePicker.gridAria')}
              className="grid grid-cols-7 gap-0.5"
              onKeyDown={handleGridKeyDown}
            >
              {cells.map((day, i) => {
                if (day === null)
                  return <div key={`blank-${i}`} className="h-[var(--lg-control-size)]" />;
                const iso = formatISO(new Date(view.year, view.month, day));
                const isSelected = iso === value;
                const isToday = iso === formatISO(today);
                const isWeekend = new Date(view.year, view.month, day).getDay() % 6 === 0;
                return (
                  <button
                    key={iso}
                    type="button"
                    aria-label={iso}
                    aria-pressed={isSelected}
                    data-iso={iso}
                    tabIndex={iso === focusIso ? 0 : -1}
                    onClick={() => selectDate(day)}
                    className={`h-[var(--lg-control-size)] flex items-center justify-center rounded-md text-caption transition-colors ${
                      isSelected
                        ? 'bg-[var(--color-blue-500)] text-white font-medium hover:bg-[var(--color-blue-600)]'
                        : `hover:bg-zinc-100 dark:hover:bg-white/10 ${
                            isToday
                              ? 'text-[var(--color-blue-600)] ring-1 ring-[var(--color-blue-400)]/60 dark:text-[var(--color-blue-400)]'
                              : isWeekend
                                ? 'text-text-tertiary'
                                : 'text-text'
                          }`
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between mt-2 pt-2 border-t border-[var(--color-border)]">
              <span className="text-caption text-text-tertiary truncate">{displayDate}</span>
              <button
                type="button"
                onClick={() => {
                  onChange(formatISO(today));
                  close(true);
                }}
                className="px-2 py-1 min-h-[var(--lg-control-size)] text-caption text-[var(--color-blue-500)] hover:text-[var(--color-blue-600)] rounded-md hover:bg-[var(--color-blue-50)]/60 dark:hover:bg-[var(--color-blue-500)]/10 transition-colors"
              >
                {t('common.today')}
              </button>
            </div>
          </div>,
          // 顶层 top layer 里的 dialog 压过任何 z-index：在弹窗内挂进 dialog 本体，
          // 与 glisse 自家浮层同层；不在弹窗内时回落 body
          portalRoot ?? document.body,
        )}
    </>
  );
}

export default DatePicker;
