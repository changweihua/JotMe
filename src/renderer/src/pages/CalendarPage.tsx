import { useState, useEffect, useMemo, useCallback } from 'react';
import { format } from 'date-fns';
import { enUS, zhCN } from 'date-fns/locale';
import ChineseLunarCalendar, { type EventMark } from '../components/ChineseLunarCalendar';
import {
  useHolidays,
  isHolidayDate,
  isWorkdaySwap,
  getHolidayName,
  getHolidaySourceKey,
} from '../lib/holiday';
import { SkeletonLine, SkeletonRect } from '../components/Skeleton';
import { Tooltip } from '../components/common/Tooltip';
import { AutoGrowTextarea } from '../components/common/AutoGrowTextarea';
import { SegmentedControlFill } from '../components/SegmentedControl';
import { OverlayMenu } from '../components/OverlayMenu';
import { FestivalBanner } from '../components/FestivalBanner';
import { SolarTermPanel } from '../components/SolarTermPanel';
import { getFestivalInfos } from '../lib/festival';
import { useCalendarSettingsStore } from '../stores/calendarSettingsStore';
import { useI18n } from '../stores/languageStore';
import { EmptyState } from '../components/common/EmptyState';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import {
  Plus,
  Trash2,
  Check,
  CheckCircle2,
  MapPin,
  Clock,
  ListTodo,
  Users,
  Pencil,
  NotebookPen,
  List,
  LayoutGrid,
} from 'lucide-react';
import { Button, Checkbox, Dialog, Glass, Input, Modal, SearchField, Toolbar } from 'glisse';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';

interface CalEvent {
  id: number;
  type: 'todo' | 'meeting';
  title: string;
  description: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string;
  completed: number;
  created_at: string;
}

type TabType = 'todo' | 'meeting';

const CalendarPage: React.FC = () => {
  const { t, resolvedLanguage } = useI18n();
  const locale = resolvedLanguage === 'zh' ? zhCN : enUS;
  const localeCode = resolvedLanguage === 'zh' ? 'zh-CN' : 'en-US';
  const setScrollNode = useRubberBandScroll();
  const setEventsScrollNode = useRubberBandScroll();

  const [selectedDate, setSelectedDate] = useState<{
    date: Date;
    dateStr: string;
  } | null>(() => {
    // 惰性初始化：挂载时取一次「今天」，取代原先 effect 内的同步 setState
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return { date: today, dateStr: `${year}-${month}-${day}` };
  });
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('todo');
  // 新增/编辑 Modal 内的类型选择：新增时可切换，动态区分表单字段
  const [formType, setFormType] = useState<TabType>('todo');
  const [showForm, setShowForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalEvent | null>(null);
  // 保存失败时的提示内容（glisse Dialog 展示）
  const [saveError, setSaveError] = useState<string | null>(null);
  // 展示形式：列表 / 网格（glisse Toolbar pressed 态切换）
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  // 搜索关键词（标题 / 备注 / 地点）
  const [query, setQuery] = useState('');
  // 日志胶囊是否按标签分类：在设置页切换，此处共享同一份状态
  const logGroupByTag = useCalendarSettingsStore((s) => s.logGroupByTag);

  useEffect(() => {
    void useCalendarSettingsStore.getState().init();
  }, []);

  // 表单状态
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [location, setLocation] = useState('');

  // 表单有未保存内容时拦截路由离开：新增对比初始值，编辑对比原事件字段
  const formDirty =
    showForm &&
    (editingEvent
      ? formType !== editingEvent.type ||
        title !== editingEvent.title ||
        description !== (editingEvent.description || '') ||
        (formType === 'meeting' &&
          (startTime !== (editingEvent.start_time || '10:00') ||
            endTime !== (editingEvent.end_time || '11:00') ||
            location !== (editingEvent.location || '')))
      : title !== '' ||
        description !== '' ||
        (formType === 'meeting' &&
          (startTime !== '10:00' || endTime !== '11:00' || location !== '')));
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(formDirty);

  // 节假日数据（选中日期所在年份）
  // 「当前年份」在挂载时取一次，避免渲染期间调用不纯的 Date
  const [currentYear] = useState(() => new Date().getFullYear());
  const selectedYear = selectedDate ? Number(selectedDate.dateStr.slice(0, 4)) : currentYear;
  const holidays = useHolidays(selectedYear);
  // 节假日数据来源（多源合并后每条记录带 source），由 UI 翻译成标签
  const holidaySourceKey = selectedDate
    ? getHolidaySourceKey(holidays, selectedDate.dateStr)
    : null;

  // ---------- 左侧日历联动：当月事件标记 ----------
  const [monthMarks, setMonthMarks] = useState<Record<string, EventMark>>({});
  // 「当前年月」在挂载时取一次，避免渲染期间调用不纯的 Date
  const [calMonth, setCalMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });

  const loadMonthEvents = useCallback(
    async (year: number, month: number) => {
      if (!window.api?.event?.byRange) return;
      try {
        const mm = String(month).padStart(2, '0');
        const start = `${year}-${mm}-01`;
        const lastDay = new Date(year, month, 0).getDate();
        const end = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`;
        // 事件与日志并行加载：任一路失败都不影响另一路的标记
        const [list, logs] = await Promise.all([
          window.api.event.byRange(start, end).catch(() => []),
          window.api?.worklog?.byDateRange(start, end).catch(() => []) ?? Promise.resolve([]),
        ]);
        const marks: Record<string, EventMark> = {};
        for (const ev of list || []) {
          if (!marks[ev.event_date])
            marks[ev.event_date] = { todo: 0, done: 0, meeting: 0, events: [] };
          const m = marks[ev.event_date];
          if (ev.type === 'todo') {
            m.todo += 1;
            if (ev.completed) m.done += 1;
          } else {
            m.meeting += 1;
          }
          (m.events ??= []).push({
            id: ev.id,
            type: ev.type,
            title: ev.title,
            start_time: ev.start_time,
            end_time: ev.end_time,
            completed: ev.completed,
          });
        }
        // 每日事件排序：按开始时间（无时间排最后），相同时会议在前
        for (const m of Object.values(marks)) {
          m.events?.sort((a, b) => {
            if (a.start_time !== b.start_time) {
              if (!a.start_time) return 1;
              if (!b.start_time) return -1;
              return a.start_time.localeCompare(b.start_time);
            }
            if (a.type === b.type) return 0;
            return a.type === 'meeting' ? -1 : 1;
          });
        }
        // 当月日志按自然日聚合：合并总数与按 #标签 分组同时备好，切换口径无需重载
        for (const log of logs || []) {
          const dateStr = String(log.created_at).slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
          if (!marks[dateStr]) marks[dateStr] = { todo: 0, done: 0, meeting: 0, events: [] };
          const mark = marks[dateStr];
          mark.logCount = (mark.logCount ?? 0) + 1;
          const tag = String(log.category || '').trim() || t('cal.uncategorized');
          const tags = (mark.logTags ??= []);
          const existing = tags.find((tagItem) => tagItem.tag === tag);
          if (existing) existing.count += 1;
          else tags.push({ tag, count: 1 });
        }
        // 标签按数量降序、同数量按名称排序，保证胶囊顺序稳定
        for (const mark of Object.values(marks)) {
          mark.logTags?.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, localeCode));
        }
        setMonthMarks(marks);
      } catch {
        setMonthMarks({});
      }
    },
    [t, localeCode],
  );

  useEffect(() => {
    // async IIFE：保持与原来同一 tick 内同步发起加载，仅避免 effect 内同步 setState
    void (async () => {
      await loadMonthEvents(calMonth.year, calMonth.month);
    })();
  }, [calMonth, loadMonthEvents]);

  const handleMonthChange = useCallback((year: number, month: number) => {
    setCalMonth((prev) => (prev.year === year && prev.month === month ? prev : { year, month }));
  }, []);

  const loadEvents = useCallback(async (dateStr: string) => {
    if (!window.api?.event) return;
    setEventsLoading(true);
    try {
      const list = await window.api.event.byDate(dateStr);
      setEvents(list || []);
    } catch {
      setEvents([]);
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedDate?.dateStr) return;
    // async IIFE：保持与原来同一 tick 内同步发起加载，仅避免 effect 内同步 setState
    void (async () => {
      await loadEvents(selectedDate.dateStr);
    })();
  }, [selectedDate?.dateStr, loadEvents]);

  const handleDateClick = (date: Date, dateStr: string) => {
    setSelectedDate({ date, dateStr });
    setShowForm(false);
    setEditingEvent(null);
  };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setStartTime('10:00');
    setEndTime('11:00');
    setLocation('');
    setEditingEvent(null);
  };

  // type 可选：Menu 直选「新增待办 / 新增会议」时显式指定，缺省沿用当前列表页签
  const openNewForm = (type?: TabType) => {
    resetForm();
    setFormType(type ?? activeTab);
    setShowForm(true);
  };

  const openEditForm = (e: CalEvent) => {
    setEditingEvent(e);
    setFormType(e.type);
    setTitle(e.title);
    setDescription(e.description || '');
    setStartTime(e.start_time || '10:00');
    setEndTime(e.end_time || '11:00');
    setLocation(e.location || '');
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!title.trim() || !selectedDate) return;
    const base = {
      type: formType,
      title: title.trim(),
      description: description.trim(),
      event_date: selectedDate.dateStr,
    };
    try {
      if (editingEvent) {
        await window.api.event.update(editingEvent.id, {
          ...base,
          start_time: formType === 'meeting' ? startTime : null,
          end_time: formType === 'meeting' ? endTime : null,
          location: formType === 'meeting' ? location.trim() : '',
        });
      } else {
        await window.api.event.add({
          ...base,
          start_time: formType === 'meeting' ? startTime : null,
          end_time: formType === 'meeting' ? endTime : null,
          location: formType === 'meeting' ? location.trim() : '',
        });
      }
      await loadEvents(selectedDate.dateStr);
      loadMonthEvents(calMonth.year, calMonth.month);
      // 保存成功后切到该类型列表，保证新增项立即可见
      setActiveTab(formType);
      setShowForm(false);
      resetForm();
    } catch (err) {
      console.error('保存失败', err);
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleTodo = async (e: CalEvent) => {
    if (!selectedDate) return;
    await window.api.event.update(e.id, { completed: !e.completed });
    await loadEvents(selectedDate.dateStr);
    loadMonthEvents(calMonth.year, calMonth.month);
  };

  const handleDelete = async (id: number) => {
    if (!selectedDate) return;
    await window.api.event.delete(id);
    await loadEvents(selectedDate.dateStr);
    loadMonthEvents(calMonth.year, calMonth.month);
  };

  const todos = useMemo(() => events.filter((e) => e.type === 'todo'), [events]);
  const meetings = useMemo(() => events.filter((e) => e.type === 'meeting'), [events]);
  const doneCount = todos.filter((t) => t.completed).length;
  // 搜索过滤：大小写不敏感，匹配标题 / 备注 / 地点
  const visibleTodos = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return todos;
    return todos.filter((e) =>
      [e.title, e.description, e.location].some((s) => s?.toLowerCase().includes(q)),
    );
  }, [todos, query]);
  const visibleMeetings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return meetings;
    return meetings.filter((e) =>
      [e.title, e.description, e.location].some((s) => s?.toLowerCase().includes(q)),
    );
  }, [meetings, query]);
  const selectedLogCount = selectedDate ? (monthMarks[selectedDate.dateStr]?.logCount ?? 0) : 0;

  const weekDay = selectedDate ? format(selectedDate.date, 'EEE', { locale }) : '';

  // 选中日期的全部节日 / 节气（同日多个全部展示，含宣传图与庆祝粒子）
  const festivalInfos = useMemo(
    () => (selectedDate ? getFestivalInfos(selectedDate.date) : []),
    [selectedDate],
  );
  const selectedIsHoliday = selectedDate ? isHolidayDate(holidays, selectedDate.dateStr) : false;
  const selectedIsWorkday = selectedDate ? isWorkdaySwap(holidays, selectedDate.dateStr) : false;
  // 状态行：法定假日/调休状态与节日同义时去重（如 劳动节 / 国际劳动节、中秋节 / 中秋节）
  const normalizeSpecialName = (name: string) => name.replace(/^国际/, '').replace(/节$/, '');
  const statusNames = new Set(
    selectedDate && (selectedIsHoliday || selectedIsWorkday)
      ? (holidays[selectedDate.dateStr]?.name ?? '')
          .split(/[、,，/]/)
          .map((name) => name.trim())
          .filter(Boolean)
          .map(normalizeSpecialName)
      : [],
  );
  const visibleFestivalInfos = festivalInfos.filter(
    (info) => !statusNames.has(normalizeSpecialName(info.name)),
  );

  return (
    <div className="h-full flex flex-col px-6 py-4 overflow-hidden">
      <div className="flex flex-1 flex-col lg:flex-row gap-5 w-full max-w-[1400px] mx-auto min-h-0">
        {/* 左侧：工具区（Toolbar 含搜索）在最左上方 */}
        <div className="lg:w-3/5 flex-1 flex flex-col min-h-0 gap-3">
          {/* 顶部工具行：列表/网格 + 新增 + 搜索（合并进 Toolbar） */}
          <div className="shrink-0">
            <Toolbar
              aria-label={t('cal.toolsAria')}
              items={[
                [
                  {
                    label: t('cal.list'),
                    icon: (
                      <span className="flex items-center gap-1.5">
                        <List size={15} />
                        {t('cal.list')}
                      </span>
                    ),
                    pressed: viewMode === 'list',
                    onSelect: () => setViewMode('list'),
                  },
                  {
                    label: t('cal.grid'),
                    icon: (
                      <span className="flex items-center gap-1.5">
                        <LayoutGrid size={15} />
                        {t('cal.grid')}
                      </span>
                    ),
                    pressed: viewMode === 'grid',
                    onSelect: () => setViewMode('grid'),
                  },
                ],
                'spacer',
                <OverlayMenu
                  key="new"
                  aria-label={t('cal.new')}
                  label={
                    <span className="flex items-center gap-1.5">
                      <Plus size={15} />
                      {t('cal.new')}
                    </span>
                  }
                  align="end"
                  items={[
                    {
                      label: t('cal.newTodo'),
                      onSelect: () => openNewForm('todo'),
                    },
                    {
                      label: t('cal.newMeeting'),
                      onSelect: () => openNewForm('meeting'),
                    },
                  ]}
                />,
                <SearchField
                  key="search"
                  aria-label={t('cal.searchAria')}
                  placeholder={t('cal.searchPlaceholder')}
                  value={query}
                  onValueChange={setQuery}
                  style={{ width: 168 }}
                />,
              ]}
            />
          </div>
          <ChineseLunarCalendar
            onDateClick={handleDateClick}
            eventMarks={monthMarks}
            selectedDateStr={selectedDate?.dateStr}
            logGroupByTag={logGroupByTag}
            onMonthChange={handleMonthChange}
          />
        </div>

        {/* 右侧面板：选中日期与待办/会议合并为一张卡片，去掉中间的页面底色 */}
        <div
          ref={setScrollNode}
          className="lg:w-2/5 xl:w-[420px] flex flex-col min-h-0 overflow-y-auto"
        >
          <div className="surface-card flex flex-col flex-1 min-h-[300px] overflow-hidden">
            {/* 选中日期区 */}
            <div className="shrink-0 p-4 border-b border-[var(--color-border)]">
              <div className="flex items-center justify-between">
                <div className="shrink-0">
                  <h3 className="flex items-center gap-1.5 text-caption font-semibold text-[var(--color-blue-500)] tracking-wide mb-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-blue-500)]" />
                    {t('cal.current')}
                  </h3>
                  <p className="text-lg font-medium text-text">
                    {selectedDate ? `${selectedDate.dateStr} ${weekDay}` : '\u00A0'}
                  </p>
                </div>
                <div className="min-w-0 text-right">
                  <div className="flex flex-col items-end gap-0.5 text-body text-text-secondary dark:text-text-tertiary">
                    {selectedDate ? (
                      <>
                        {selectedIsHoliday && (
                          <span className="text-red-500 dark:text-red-400">
                            🏖️{' '}
                            {getHolidayName(holidays, selectedDate.dateStr) ||
                              t('cal.statutoryHoliday')}
                          </span>
                        )}
                        {selectedIsWorkday && (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            💼{' '}
                            {t('cal.makeupWorkday', {
                              name: holidays[selectedDate.dateStr]?.name ?? '',
                            })}
                          </span>
                        )}
                        {visibleFestivalInfos.map((info, idx) => (
                          <span
                            key={`${info.kind}-${info.name}-${idx}`}
                            className={
                              info.kind === 'jieqi'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-500 dark:text-red-400'
                            }
                          >
                            {info.kind === 'jieqi'
                              ? '🍃 '
                              : info.kind === 'memorial'
                                ? `${info.emoji} `
                                : '🎉 '}
                            {info.kind === 'jieqi'
                              ? t('cal.solarTerm')
                              : info.kind === 'memorial'
                                ? t('cal.memorialDay')
                                : t('cal.festival')}{' '}
                            · {info.name}
                          </span>
                        ))}
                        {!selectedIsHoliday &&
                          !selectedIsWorkday &&
                          visibleFestivalInfos.length === 0 && (
                            <span>{`📅 ${t('cal.ordinaryDay')}`}</span>
                          )}
                      </>
                    ) : (
                      ''
                    )}
                  </div>
                  {holidaySourceKey && (
                    <p className="text-caption text-text-tertiary mt-0.5">
                      {t('cal.dataSource', { source: t(holidaySourceKey) })}
                    </p>
                  )}
                </div>
              </div>
              {/* 当日概览 */}
              <div className="flex items-center gap-3 mt-3 pt-3 border-t border-[var(--color-border)] text-caption text-text-tertiary">
                <span className="flex items-center gap-1">
                  <ListTodo size={13} />
                  {t('cal.todoProgress', { done: todos.length - doneCount, total: todos.length })}
                </span>
                <span className="flex items-center gap-1">
                  <Users size={13} />
                  {t('cal.meetings', { n: meetings.length })}
                </span>
                <span className="flex items-center gap-1">
                  <NotebookPen size={13} />
                  {t('cal.logsCount', { n: selectedLogCount })}
                </span>
              </div>

              {/* 节日 / 节气介绍：渐变宣传图 + 庆祝粒子；当天多个节日逐张展示 */}
              {selectedDate &&
                festivalInfos.map((info, idx) => (
                  <FestivalBanner
                    key={`${selectedDate.dateStr}-${info.kind}-${idx}`}
                    info={info}
                    seed={`${selectedDate.dateStr}-${info.name}`}
                  />
                ))}

              {/* 节气物候：当前节气三候解释、距下一节气天数与数九/三伏进度 */}
              {selectedDate && <SolarTermPanel date={selectedDate.date} />}
            </div>

            {/* 待办 / 会议 面板 */}
            <div className="flex flex-col flex-1 min-h-[260px] overflow-hidden">
              {/* 类型选择回到右面板原位：glisse SegmentedControl（非第二个 Toolbar） */}
              <div className="shrink-0 px-3 pt-3 pb-2.5 border-b border-[var(--color-border)]">
                <SegmentedControlFill
                  aria-label={t('cal.tabTodo') + ' / ' + t('cal.tabMeeting')}
                  items={[
                    {
                      value: 'todo',
                      label: (
                        <span className="flex items-center justify-center gap-1.5">
                          <ListTodo size={14} />
                          {t('cal.tabTodo')}
                        </span>
                      ),
                    },
                    {
                      value: 'meeting',
                      label: (
                        <span className="flex items-center justify-center gap-1.5">
                          <Users size={14} />
                          {t('cal.tabMeeting')}
                        </span>
                      ),
                    },
                  ]}
                  value={activeTab}
                  onValueChange={(v) => setActiveTab(v as TabType)}
                />
              </div>
              {/* 纯展示列表（工具与表单已移至左上 Toolbar 与 Modal） */}
              <div ref={setEventsScrollNode} className="flex-1 overflow-y-auto px-3 py-2">
                {eventsLoading ? (
                  <div className="space-y-2 pt-2">
                    {Array.from({ length: 4 }, (_, i) => (
                      <div key={i} className="px-2.5 py-2 rounded-lg space-y-1.5">
                        <SkeletonLine width={`${55 + i * 7}%`} height="0.875rem" />
                        <SkeletonLine width={`${35 + i * 5}%`} height="0.625rem" />
                      </div>
                    ))}
                  </div>
                ) : activeTab === 'todo' ? (
                  visibleTodos.length === 0 && !showForm ? (
                    <EmptyState
                      icon={<ListTodo size={24} />}
                      title={query.trim() ? t('cal.noMatchTodos') : t('cal.emptyTodos')}
                    />
                  ) : viewMode === 'grid' ? (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {visibleTodos.map((todo) => (
                        <Glass
                          key={todo.id}
                          interactive
                          className="group relative flex flex-col gap-1.5 rounded-md p-2.5"
                        >
                          <div className="flex items-start gap-2">
                            <Checkbox
                              className="shrink-0 mt-0.5"
                              checked={Boolean(todo.completed)}
                              onCheckedChange={() => handleToggleTodo(todo)}
                              aria-label={todo.completed ? t('cal.markUndone') : t('cal.markDone')}
                            />
                            <p
                              className={`text-body leading-snug break-words ${
                                todo.completed ? 'text-text-tertiary line-through' : 'text-text'
                              }`}
                            >
                              {todo.title}
                            </p>
                          </div>
                          {todo.description && (
                            <p className="text-caption text-text-tertiary break-words line-clamp-2">
                              {todo.description}
                            </p>
                          )}
                          <div className="flex justify-end gap-0.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition -mt-0.5">
                            <IconBtn onClick={() => openEditForm(todo)} title={t('cal.edit')}>
                              <Pencil size={12} />
                            </IconBtn>
                            <IconBtn
                              onClick={() => handleDelete(todo.id)}
                              title={t('cal.delete')}
                              danger
                            >
                              <Trash2 size={12} />
                            </IconBtn>
                          </div>
                        </Glass>
                      ))}
                    </div>
                  ) : (
                    <ul className="space-y-1">
                      {visibleTodos.map((todo) => (
                        <li
                          key={todo.id}
                          className="group flex min-h-10 items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-[var(--color-surface-inset)] transition"
                        >
                          <Checkbox
                            className="shrink-0"
                            checked={Boolean(todo.completed)}
                            onCheckedChange={() => handleToggleTodo(todo)}
                            aria-label={todo.completed ? t('cal.markUndone') : t('cal.markDone')}
                          />
                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-body leading-snug break-words ${
                                todo.completed ? 'text-text-tertiary line-through' : 'text-text'
                              }`}
                            >
                              {todo.title}
                            </p>
                            {todo.description && (
                              <p className="text-caption text-text-tertiary mt-0.5 break-words">
                                {todo.description}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 hidden group-hover:flex items-center gap-0.5">
                            <IconBtn onClick={() => openEditForm(todo)} title={t('cal.edit')}>
                              <Pencil size={12} />
                            </IconBtn>
                            <IconBtn
                              onClick={() => handleDelete(todo.id)}
                              title={t('cal.delete')}
                              danger
                            >
                              <Trash2 size={12} />
                            </IconBtn>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )
                ) : visibleMeetings.length === 0 && !showForm ? (
                  <EmptyState
                    icon={<Users size={24} />}
                    title={query.trim() ? t('cal.noMatchMeetings') : t('cal.emptyMeetings')}
                  />
                ) : viewMode === 'grid' ? (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {visibleMeetings.map((m) => (
                      <Glass
                        key={m.id}
                        interactive
                        className="group relative flex flex-col gap-1.5 rounded-md p-2.5"
                      >
                        <p className="text-body font-medium leading-snug text-text break-words">
                          {m.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-text-tertiary">
                          {m.start_time && (
                            <span className="flex items-center gap-1">
                              <Clock size={11} />
                              {m.start_time}
                              {m.end_time ? ` – ${m.end_time}` : ''}
                            </span>
                          )}
                          {m.location && (
                            <span className="flex items-center gap-1 min-w-0 truncate">
                              <MapPin size={11} />
                              {m.location}
                            </span>
                          )}
                        </div>
                        {m.description && (
                          <p className="text-caption text-text-tertiary break-words line-clamp-2">
                            {m.description}
                          </p>
                        )}
                        <div className="flex justify-end gap-0.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition -mt-0.5">
                          <IconBtn onClick={() => openEditForm(m)} title={t('cal.edit')}>
                            <Pencil size={12} />
                          </IconBtn>
                          <IconBtn
                            onClick={() => handleDelete(m.id)}
                            title={t('cal.delete')}
                            danger
                          >
                            <Trash2 size={12} />
                          </IconBtn>
                        </div>
                      </Glass>
                    ))}
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {visibleMeetings.map((m) => (
                      <li
                        key={m.id}
                        className="group relative px-3 py-2.5 rounded-md bg-gradient-to-r from-purple-50/80 to-indigo-50/50 dark:from-purple-900/20 dark:to-indigo-900/10 border border-purple-100/70 dark:border-purple-800/40 hover:shadow-sm transition"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-body font-medium text-text truncate">{m.title}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-caption text-text-tertiary">
                              {m.start_time && (
                                <span className="flex items-center gap-1">
                                  <Clock size={11} />
                                  {m.start_time}
                                  {m.end_time ? ` – ${m.end_time}` : ''}
                                </span>
                              )}
                              {m.location && (
                                <span className="flex items-center gap-1 truncate max-w-[180px]">
                                  <MapPin size={11} />
                                  {m.location}
                                </span>
                              )}
                            </div>
                            {m.description && (
                              <p className="text-caption text-text-tertiary mt-1 break-words">
                                {m.description}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 hidden group-hover:flex items-center gap-0.5">
                            <IconBtn onClick={() => openEditForm(m)} title={t('cal.edit')}>
                              <Pencil size={12} />
                            </IconBtn>
                            <IconBtn
                              onClick={() => handleDelete(m.id)}
                              title={t('cal.delete')}
                              danger
                            >
                              <Trash2 size={12} />
                            </IconBtn>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 底部统计 */}
              {activeTab === 'todo' && todos.length > 0 && (
                <div className="shrink-0 px-4 py-2 border-t border-[var(--color-border)] text-caption text-text-tertiary flex items-center justify-between">
                  <span>{t('cal.totalItems', { n: todos.length })}</span>
                  <span className="flex items-center gap-1">
                    <CheckCircle2 size={12} className="text-green-500" />
                    {t('cal.completedCount', { n: doneCount })} ·{' '}
                    {todos.length > 0 ? Math.round((doneCount / todos.length) * 100) : 0}%
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 新增 / 编辑：glisse Modal 表单 */}
      <Modal
        open={showForm}
        onOpenChange={(next) => {
          if (!next) {
            setShowForm(false);
            resetForm();
          }
        }}
        title={
          editingEvent
            ? t(formType === 'todo' ? 'cal.editTodoTitle' : 'cal.editMeetingTitle')
            : t(formType === 'todo' ? 'cal.newTodoTitle' : 'cal.newMeetingTitle')
        }
        footer={
          <>
            <Modal.Close>{t('cal.cancel')}</Modal.Close>
            <Button variant="filled" icon={<Check />} disabled={!title.trim()} onClick={handleSave}>
              {editingEvent
                ? t('cal.saveChanges')
                : t(formType === 'todo' ? 'cal.addTodo' : 'cal.addMeeting')}
            </Button>
          </>
        }
      >
        <div className="space-y-2.5">
          <Input
            value={title}
            onValueChange={(next) => setTitle(next)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            placeholder={t(formType === 'todo' ? 'cal.todoPlaceholder' : 'cal.meetingPlaceholder')}
            aria-label={t('cal.titleLabel')}
            autoFocus
          />
          {formType === 'meeting' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="time"
                  value={startTime}
                  onValueChange={(next) => setStartTime(next)}
                  aria-label={t('cal.startTime')}
                  icon={<Clock />}
                />
                <Input
                  type="time"
                  value={endTime}
                  onValueChange={(next) => setEndTime(next)}
                  aria-label={t('cal.endTime')}
                  icon={<Clock />}
                />
              </div>
              <Input
                value={location}
                onValueChange={(next) => setLocation(next)}
                placeholder={t('cal.locationPlaceholder')}
                aria-label={t('cal.locationPlaceholder')}
                icon={<MapPin />}
              />
            </>
          )}
          <AutoGrowTextarea
            aria-label={t('cal.notesOptional')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('cal.notesOptional')}
            minRows={2}
            maxHeight={180}
            className="w-full px-3 py-1.5 min-h-[var(--lg-control-size)] text-body leading-5 surface-input outline-none"
          />
        </div>
      </Modal>

      {/* 路由离开时的未保存确认 */}
      {unsavedDialog}

      {/* 保存失败提示：glisse Dialog（macOS alert 卡片） */}
      <Dialog
        open={saveError !== null}
        onOpenChange={(next) => {
          if (!next) setSaveError(null);
        }}
        title={t('cal.saveFailed')}
        description={saveError || t('cal.retryLater')}
        actions={
          <Button variant="filled" onClick={() => setSaveError(null)}>
            {t('cal.ok')}
          </Button>
        }
      />
    </div>
  );
};

function IconBtn({
  children,
  onClick,
  title,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  danger?: boolean;
}) {
  return (
    <Tooltip label={title}>
      <Button
        className="calendar-row-action"
        icon={children}
        aria-label={title}
        destructive={danger}
        onClick={onClick}
      />
    </Tooltip>
  );
}

export default CalendarPage;
