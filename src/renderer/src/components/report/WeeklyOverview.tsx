import { useEffect, useState, type ReactNode } from 'react';
import {
  CalendarRange,
  BarChart3,
  Calendar,
  CheckCircle2,
  ListTodo,
  Users,
  Flame,
  Sparkles,
} from 'lucide-react';
import { ScrollArea } from 'glisse';
import { useI18n } from '../../stores/languageStore';
import { FadeIn } from '../Motion';
import TTSButtons from '../common/TTSButtons';
import { useTTS } from '../../hooks/useTTS';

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

interface WeeklyOverviewProps {
  start: string;
  end: string;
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
  return (
    <div className="surface-card p-4 flex items-center gap-3">
      <div
        className="w-11 h-11 flex items-center justify-center rounded-xl text-xl shrink-0"
        style={{ background: iconBg }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-caption font-medium text-zinc-500 dark:text-text-tertiary">{label}</p>
        <p className="text-2xl font-extrabold tabular-nums text-zinc-900 dark:text-zinc-100 leading-none mt-0.5">
          {value}
        </p>
      </div>
    </div>
  );
}

/**
 * 数据概览：按当前时间范围聚合日志/任务/会议，作为「报告」页的本地数据视图
 */
export default function WeeklyOverview({ start, end }: WeeklyOverviewProps): ReactNode {
  // 以「范围键」记录已加载的数据：范围变化时 loading 自动为 true，无需在 effect 里同步 setState
  const rangeKey = `${start}|${end}`;
  const [loaded, setLoaded] = useState<{ key: string; report: WeeklyReport } | null>(null);
  const report = loaded && loaded.key === rangeKey ? loaded.report : null;
  const loading = report === null;
  const { t, resolvedLanguage } = useI18n();
  const tts = useTTS();

  // 把结构化数据拼成适合朗读的纯文本（分隔符随界面语言切换）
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

  useEffect(() => {
    if (!start || !end) return;
    let cancelled = false;
    tts.stop();
    window.api.report
      .weekly(start, end)
      .then((data) => {
        if (!cancelled) setLoaded({ key: `${start}|${end}`, report: data });
      })
      .catch((err) => {
        console.error('Failed to load weekly overview:', err);
      });
    return () => {
      cancelled = true;
    };
    // tts 实例在组件生命周期内稳定，仅按时间范围重新拉取
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end]);

  if (loading) {
    return (
      <ScrollArea className="flex-1 min-h-0 hide-scrollbar [&_.lg-scroll-view]:space-y-4 [&_.lg-scroll-view]:scrollbar-thin">
        <FadeIn className="surface-card p-4" delay={0.1}>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="surface-card p-4 flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl skeleton-shimmer shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-2.5 w-12 skeleton-shimmer rounded" />
                  <div className="h-6 w-16 skeleton-shimmer rounded" />
                </div>
              </div>
            ))}
          </div>
        </FadeIn>
        <FadeIn className="surface-card p-5 space-y-2" delay={0.14}>
          <div className="h-4 w-20 skeleton-shimmer rounded mb-4" />
          {Array.from({ length: 4 }, (_, i) => (
            <div
              key={i}
              className="flex items-center gap-4 rounded-lg bg-[var(--color-surface-inset)] px-3 py-2.5"
            >
              <div className="h-4 w-20 skeleton-shimmer rounded" />
              <div className="h-3 w-16 skeleton-shimmer rounded" />
              <div className="h-3 w-16 skeleton-shimmer rounded" />
              <div className="h-3 w-16 skeleton-shimmer rounded" />
            </div>
          ))}
        </FadeIn>
      </ScrollArea>
    );
  }

  if (!report) {
    return (
      <FadeIn className="flex-1 min-h-0 surface-card p-10 text-center" delay={0.1}>
        <CalendarRange className="w-10 h-10 mx-auto text-zinc-300 dark:text-zinc-600 mb-3" />
        <p className="text-zinc-500 dark:text-text-tertiary text-sm">{t('reports.noData')}</p>
      </FadeIn>
    );
  }

  return (
    <ScrollArea className="flex-1 min-h-0 hide-scrollbar [&_.lg-scroll-view]:space-y-4 [&_.lg-scroll-view]:scrollbar-thin">
      {/* 概览 */}
      <FadeIn className="surface-card p-5" delay={0.1}>
        <div className="flex items-center gap-2 mb-4">
          <CalendarRange className="w-4 h-4 text-[var(--color-blue-500)]" />
          <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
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
          <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-3 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-500" />
            {t('reports.highlights')}
          </h3>
          <div className="flex flex-wrap gap-2">
            {report.highlights.map((date, idx) => (
              <span
                key={date}
                className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-sm font-medium"
              >
                #{idx + 1} {date}
              </span>
            ))}
          </div>
        </FadeIn>
      )}

      {/* 每日明细 */}
      <FadeIn className="surface-card p-5" delay={0.18}>
        <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-4 flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-violet-500" />
          {t('reports.dailyBreakdown')}
        </h3>
        <div className="space-y-2">
          {report.dailyBreakdown.map((day) => (
            <div
              key={day.date}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-[var(--color-surface-inset)] px-3 py-2.5"
            >
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums w-24 shrink-0">
                {day.date.slice(5)}
              </span>
              <span className="text-xs text-zinc-500 dark:text-text-tertiary">
                {t('stats.logLegend')}{' '}
                <b className="text-zinc-700 dark:text-zinc-200">{day.logs}</b>
              </span>
              <span className="text-xs text-zinc-500 dark:text-text-tertiary">
                {t('stats.doneLegend')}{' '}
                <b className="text-zinc-700 dark:text-zinc-200">{day.tasksDone}</b>
              </span>
              <span className="text-xs text-zinc-500 dark:text-text-tertiary">
                {t('reports.meetings')}{' '}
                <b className="text-zinc-700 dark:text-zinc-200">{day.meetings}</b>
              </span>
              {day.topCategories.length > 0 && (
                <span className="flex flex-wrap gap-1.5 ml-auto">
                  {day.topCategories.map((c) => (
                    <span
                      key={c.category}
                      className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-caption text-zinc-600 dark:text-zinc-300"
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
    </ScrollArea>
  );
}
