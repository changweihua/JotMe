import { useEffect, useRef, useState, ReactNode } from 'react';
import {
  CalendarRange,
  BarChart3,
  Calendar,
  CheckCircle2,
  ListTodo,
  Users,
  Flame,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { getDateRange, type DatePreset } from '../lib/dateUtils';
import { Button, Input, Toolbar, ToolbarTitle } from 'glisse';
import { SegmentedControl } from '../components/SegmentedControl';
import { useI18n } from '../stores/languageStore';
import { FadeIn } from '../components/Motion';
import {
  SkeletonReportDaily,
  SkeletonReportHighlights,
  SkeletonReportOverview,
} from '../components/Skeleton';
import TTSButtons from '../components/common/TTSButtons';
import { EmptyState } from '../components/common/EmptyState';
import { useTTS } from '../hooks/useTTS';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface WeeklyReport {
  period: { start: string; end: string };
  summary: {
    totalLogs: number;
    totalTasksDone: number;
    totalTasksActive: number;
    meetingsAttended: number;
    activeDays: number;
  };
  dailyBreakdown: Array<{
    date: string;
    logs: number;
    tasksDone: number;
    meetings: number;
    topCategories: Array<{ category: string; count: number }>;
  }>;
  highlights: string[];
}

function SummaryCard({
  icon,
  label,
  value,
  iconBg,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  iconBg: string;
}): ReactNode {
  // 数字滚动从 0 缓出到目标值；预览/新报告切换时由 hook 负责从当前值续播
  const displayValue = useAnimatedNumber(value, 850);
  return (
    <div className="surface-card p-4 flex items-center gap-3">
      <div
        className="w-11 h-11 flex items-center justify-center rounded-md text-xl shrink-0"
        style={{ background: iconBg }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-caption font-medium text-text-tertiary">{label}</p>
        <p className="text-2xl font-extrabold tabular-nums text-text leading-none mt-0.5">
          {displayValue}
        </p>
      </div>
    </div>
  );
}

function ReportsPage(): ReactNode {
  const scrollRef = useRef<HTMLDivElement>(null);
  const setScrollNode = useRubberBandScroll(scrollRef);
  const [preset, setPreset] = useState<DatePreset | 'custom'>('this_week');
  // 初始日期直接由默认预设派生，省去挂载 effect 里的同步 setState
  const [start, setStart] = useState(() => getDateRange('this_week').from);
  const [end, setEnd] = useState(() => getDateRange('this_week').to);
  // 以「范围键 + 刷新计数」记录已加载的数据：范围变化时 loading 自动为 true
  const [refreshTick, setRefreshTick] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; report: WeeklyReport } | null>(null);
  const rangeKey = `${start}|${end}|${refreshTick}`;
  const report = loaded && loaded.key === rangeKey ? loaded.report : null;
  const loading = report === null;
  const { t, resolvedLanguage } = useI18n();
  // 语音播报控制器：重新生成时停止朗读
  const tts = useTTS();

  // 把结构化周报拼成适合朗读的纯文本（分隔符随界面语言切换）
  const buildNarration = (data: WeeklyReport): string => {
    const listSep = resolvedLanguage === 'zh' ? '、' : ', ';
    const itemSep = resolvedLanguage === 'zh' ? '；' : '; ';
    const parts: string[] = [
      t('tts.weeklyIntro', { start: data.period.start, end: data.period.end }),
      t('tts.weeklySummary', {
        logs: data.summary.totalLogs,
        done: data.summary.totalTasksDone,
        active: data.summary.totalTasksActive,
        meetings: data.summary.meetingsAttended,
        days: data.summary.activeDays,
      }),
    ];
    if (data.highlights.length > 0) {
      parts.push(`${t('tts.weeklyHighlights')}${data.highlights.join(listSep)}`);
    }
    if (data.dailyBreakdown.length > 0) {
      const days = data.dailyBreakdown
        .map((d) =>
          t('tts.weeklyDay', {
            date: d.date,
            logs: d.logs,
            done: d.tasksDone,
            meetings: d.meetings,
          }),
        )
        .join(itemSep);
      parts.push(`${t('tts.weeklyDaily')}${days}`);
    }
    return parts.join('\n');
  };

  const applyPreset = (p: DatePreset | 'custom'): void => {
    setPreset(p);
    // 「自定义」保留当前日期，由用户手动选择区间
    if (p === 'custom') return;
    const range = getDateRange(p);
    setStart(range.from);
    setEnd(range.to);
  };

  // 默认加载本周数据；切换预设/日期或点击刷新时自动重新聚合
  useEffect(() => {
    if (!start || !end) return;
    let cancelled = false;
    tts.stop();
    window.api.report
      .weekly(start, end)
      .then((data) => {
        if (!cancelled) setLoaded({ key: `${start}|${end}|${refreshTick}`, report: data });
      })
      .catch((err) => {
        console.error('加载周报失败：', err);
      });
    return () => {
      cancelled = true;
    };
    // tts 实例在组件生命周期内稳定，仅在范围或刷新变更时重新拉取
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end, refreshTick]);

  const presets: { value: DatePreset | 'custom'; label: string }[] = [
    { value: 'this_week', label: t('report.thisWeek') },
    { value: 'last_week', label: t('report.lastWeek') },
    { value: 'custom', label: t('report.custom') },
  ];

  return (
    <div className="h-full overflow-hidden">
      <div
        ref={setScrollNode}
        className="hide-scrollbar h-full overflow-y-auto px-6 py-4 space-y-5"
      >
        <FadeIn>
          <div className="flex flex-col gap-2.5">
            <Toolbar
              className="w-full"
              aria-label={t('report.aria.weekly')}
              items={[
                <ToolbarTitle
                  key="title"
                  title={t('reports.weeklyTitle')}
                  subtitle={t('reports.weeklySubtitle')}
                />,
                'spacer',
                <Button
                  key="refresh"
                  variant="glass"
                  icon={<RefreshCw />}
                  disabled={loading}
                  onClick={() => setRefreshTick((tick) => tick + 1)}
                >
                  {t('common.refresh')}
                </Button>,
              ]}
            />
            {/* 预设行；「自定义」才展开日期区间，避免宽屏换行 */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)]/60 pt-2.5">
              <SegmentedControl
                aria-label={t('report.aria.rangePreset')}
                items={presets.map((p) => ({ value: p.value, label: p.label }))}
                value={preset}
                onValueChange={(next) => applyPreset(next as DatePreset | 'custom')}
              />
              <span className="flex-1" />
            </div>
            {preset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)]/60 pt-2.5 text-caption text-text-tertiary">
                <Input
                  type="date"
                  aria-label={t('report.aria.startDate')}
                  value={start}
                  onValueChange={setStart}
                  style={{ width: 132 }}
                />
                <span>{t('common.to')}</span>
                <Input
                  type="date"
                  aria-label={t('report.aria.endDate')}
                  value={end}
                  onValueChange={setEnd}
                  style={{ width: 132 }}
                />
              </div>
            )}
          </div>
        </FadeIn>

        {loading && (
          <div className="space-y-5">
            {/* 三张卡与真实报告（概览 / 高光 / 每日明细）一一对应，避免加载完成时跳动 */}
            <FadeIn delay={0.1}>
              <SkeletonReportOverview />
            </FadeIn>
            <FadeIn delay={0.14}>
              <SkeletonReportHighlights />
            </FadeIn>
            <FadeIn delay={0.18}>
              <SkeletonReportDaily />
            </FadeIn>
          </div>
        )}

        {!loading && report && (
          <div className="space-y-5">
            {/* 概览 */}
            <FadeIn className="surface-card p-5" delay={0.1}>
              <div className="flex items-center gap-2 mb-4">
                <CalendarRange className="w-4 h-4 text-[var(--color-blue-500)]" />
                <h3 className="text-lead font-semibold text-text">
                  {t('reports.period')}: {report.period.start} {t('common.to')} {report.period.end}
                </h3>
                <TTSButtons tts={tts} text={buildNarration(report)} className="ml-auto" />
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <SummaryCard
                  icon={<BarChart3 className="w-5 h-5 text-[var(--color-blue-500)]" />}
                  label={t('stats.totalLogs')}
                  value={report.summary.totalLogs}
                  iconBg="linear-gradient(135deg, rgba(59,130,246,0.15), rgba(59,130,246,0.05))"
                />
                <SummaryCard
                  icon={<CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                  label={t('stats.doneTasks')}
                  value={report.summary.totalTasksDone}
                  iconBg="linear-gradient(135deg, rgba(34,197,94,0.15), rgba(34,197,94,0.05))"
                />
                <SummaryCard
                  icon={<ListTodo className="w-5 h-5 text-violet-500" />}
                  label={t('stats.activeTasks')}
                  value={report.summary.totalTasksActive}
                  iconBg="linear-gradient(135deg, rgba(168,85,247,0.15), rgba(168,85,247,0.05))"
                />
                <SummaryCard
                  icon={<Users className="w-5 h-5 text-amber-500" />}
                  label={t('reports.meetings')}
                  value={report.summary.meetingsAttended}
                  iconBg="linear-gradient(135deg, rgba(245,158,11,0.15), rgba(245,158,11,0.05))"
                />
                <SummaryCard
                  icon={<Flame className="w-5 h-5 text-orange-500" />}
                  label={t('stats.activeDays')}
                  value={report.summary.activeDays}
                  iconBg="linear-gradient(135deg, rgba(249,115,22,0.15), rgba(249,115,22,0.05))"
                />
              </div>
            </FadeIn>

            {/* 高光时刻 */}
            {report.highlights.length > 0 && (
              <FadeIn className="surface-card p-5" delay={0.14}>
                <h3 className="text-lead font-semibold text-text mb-3 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  {t('reports.highlights')}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {report.highlights.map((date, idx) => (
                    <span
                      key={date}
                      className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-body font-medium"
                    >
                      #{idx + 1} {date}
                    </span>
                  ))}
                </div>
              </FadeIn>
            )}

            {/* 每日明细 */}
            <FadeIn className="surface-card p-5" delay={0.18}>
              <h3 className="text-lead font-semibold text-text mb-4 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-violet-500" />
                {t('reports.dailyBreakdown')}
              </h3>
              <div className="space-y-2">
                {report.dailyBreakdown.map((day) => (
                  <div
                    key={day.date}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-[var(--color-surface-inset)] px-3 py-2.5"
                  >
                    <span className="text-body font-semibold text-text tabular-nums w-24 shrink-0">
                      {day.date.slice(5)}
                    </span>
                    <span className="text-caption text-text-tertiary">
                      {t('stats.logLegend')} <b className="text-text">{day.logs}</b>
                    </span>
                    <span className="text-caption text-text-tertiary">
                      {t('stats.doneLegend')} <b className="text-text">{day.tasksDone}</b>
                    </span>
                    <span className="text-caption text-text-tertiary">
                      {t('reports.meetings')} <b className="text-text">{day.meetings}</b>
                    </span>
                    {day.topCategories.length > 0 && (
                      <span className="flex flex-wrap gap-1.5 ml-auto">
                        {day.topCategories.map((c) => (
                          <span
                            key={c.category}
                            className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-caption text-text-secondary"
                          >
                            {c.category} · {c.count}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </FadeIn>
          </div>
        )}

        {!loading && !report && (
          <FadeIn className="surface-card" delay={0.1}>
            <EmptyState icon={<CalendarRange className="w-5 h-5" />} title={t('reports.noData')} />
          </FadeIn>
        )}
      </div>
    </div>
  );
}

export default ReportsPage;
