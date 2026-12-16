/**
 * 每日工作摘要弹窗 — 融合应用主题
 * 使用 glisse Modal 承载（ESC / 点击遮罩关闭由 dismissible 处理），
 * 内容沿用 surface-card / 语义色，支持 light + dark
 */
import { useEffect, useState, useRef, useCallback, type ReactNode } from 'react';
import { Modal } from 'glisse';
import { motion } from 'motion/react';
import { FadeIn, MOTION_EASE } from './Motion';
import { Flame, NotebookPen, CheckCircle2, ListTodo, Sprout } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { enUS, zhCN } from 'date-fns/locale';
import { formatDateShort } from '../lib/dateUtils';
import { useI18n } from '../stores/languageStore';

// ── 类型 ──

interface DailyEntry {
  date: string;
  log_count: number;
  task_completed: number;
}

interface DailyStats {
  daily: DailyEntry[];
  totalLogs: number;
  totalTasksDone: number;
  totalTasksActive: number;
  streak: number;
}

/** 生成含今天的连续 7 天数据，缺失日期补 0，避免柱状图只画出有记录的那几天 */
function buildWeekSeries(daily: DailyEntry[], todayKey: string): DailyEntry[] {
  const byDate = new Map(daily.map((d) => [d.date, d]));
  const today = new Date(`${todayKey}T00:00:00`);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - i));
    const key = formatDateShort(date);
    const entry = byDate.get(key);
    return {
      date: key,
      log_count: entry?.log_count ?? 0,
      task_completed: entry?.task_completed ?? 0,
    };
  });
}

interface Props {
  onClose: () => void;
}

// ── Hooks ──

function useCountUp(target: number, duration = 1200): number {
  const [value, setValue] = useState(0);
  const startTimeRef = useRef<number | null>(null);
  const frameRef = useRef<number>(0);

  useEffect(() => {
    // target 为 0 时不再于 effect 内同步 setState（避免级联渲染），
    // 由下方 return 处直接派生为 0，展示结果一致
    if (target === 0) {
      return;
    }
    startTimeRef.current = null;
    const animate = (time: number): void => {
      if (!startTimeRef.current) startTimeRef.current = time;
      const progress = Math.min((time - startTimeRef.current) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) frameRef.current = requestAnimationFrame(animate);
    };
    frameRef.current = requestAnimationFrame(animate);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [target, duration]);

  return target === 0 ? 0 : value;
}

// ── 子组件 ──

function StatBlock({
  icon,
  label,
  value,
  accentClass,
  iconColor,
  delay,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  accentClass: string;
  iconColor: string;
  delay: number;
}): ReactNode {
  const display = useCountUp(value, 1400);

  return (
    <FadeIn delay={delay}>
      <div className="surface-card p-4 flex items-center gap-4">
        <div
          className={`shrink-0 w-12 h-12 flex items-center justify-center rounded-2xl ${accentClass} ${iconColor}`}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-caption font-medium text-text-tertiary mb-0.5">{label}</p>
          <p className="text-display font-extrabold leading-none tabular-nums text-zinc-900 dark:text-zinc-100">
            {display}
          </p>
        </div>
      </div>
    </FadeIn>
  );
}

function MiniBarChart({ data, today }: { data: DailyEntry[]; today: string }): ReactNode {
  const { t, resolvedLanguage } = useI18n();
  if (!data || data.length === 0) return null;
  const maxVal = Math.max(...data.map((d) => d.log_count + d.task_completed), 1);
  const weekDayLocale = resolvedLanguage === 'zh' ? zhCN : enUS;

  return (
    <FadeIn delay={0.5}>
      <div className="surface-card p-5">
        <p className="text-caption font-medium text-text-tertiary mb-3">
          {t('summary.weekActivity')}
        </p>
        <div className="flex items-end gap-1.5 h-[60px]">
          {data.map((day, i) => {
            const total = day.log_count + day.task_completed;
            const height = total > 0 ? Math.max((total / maxVal) * 52, 4) : 2;
            const isToday = day.date === today;
            return (
              <div key={day.date} className="flex-1 flex flex-col items-center gap-1">
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: 0.6 + i * 0.05, duration: 0.4, ease: MOTION_EASE }}
                  className="w-full max-w-8 rounded-sm origin-bottom"
                  style={{
                    height,
                    background: isToday
                      ? 'linear-gradient(180deg, var(--color-blue-400), var(--color-blue-500))'
                      : total > 0
                        ? 'var(--color-blue-400)'
                        : 'var(--color-surface-inset)',
                    opacity: total > 0 ? 1 : 0.4,
                  }}
                />
                <span
                  className={`text-caption ${isToday ? 'font-semibold text-[var(--color-blue-500)] dark:text-[var(--color-blue-400)]' : 'text-text-tertiary'}`}
                >
                  {format(new Date(`${day.date}T00:00:00`), 'EEEEE', { locale: weekDayLocale })}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </FadeIn>
  );
}

function getEncouragement(
  t: ReturnType<typeof useI18n>['t'],
  streak: number,
  logs: number,
  tasks: number,
  isToday: boolean,
): string {
  const total = logs + tasks;
  if (streak >= 30) return t('summary.encourageStreak30');
  if (streak >= 7) return t('summary.encourageStreak7');
  if (total >= 5) {
    return isToday ? t('summary.encourageHighToday') : t('summary.encourageHighPast');
  }
  if (total >= 1) {
    return isToday ? t('summary.encourageSomeToday') : t('summary.encourageSomePast');
  }
  return t('summary.encourageFresh');
}

// ── 主组件 ──

export function DailySummaryModal({ onClose }: Props): ReactNode {
  const { t, resolvedLanguage } = useI18n();
  const [stats, setStats] = useState<DailyStats | null>(null);
  // 日期在挂载时取一次，使用本地时区（不能用 toISOString，东八区凌晨会落到前一天）
  const [dates] = useState(() => {
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return { today: formatDateShort(now), yesterday: formatDateShort(yesterday) };
  });

  useEffect(() => {
    window.api.stats
      .get(7)
      .then((data) => {
        setStats(data as DailyStats);
      })
      .catch(() => {});
  }, []);

  const handleClose = useCallback(() => {
    localStorage.setItem('daily_summary_last_shown', formatDateShort(new Date()));
    onClose();
  }, [onClose]);

  if (!stats) return null;

  // 每天首次打开时今天通常还没有记录：优先展示今天，否则回看最近一天有内容的日子，
  // 全无数据时才进入引导态，绝不把「今天没写日志」当成提醒内容。
  const activeDays = stats.daily
    .filter((d) => d.date <= dates.today && d.log_count + d.task_completed > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const focusEntry = activeDays.length > 0 ? activeDays[activeDays.length - 1] : null;
  const focusIsToday = focusEntry?.date === dates.today;
  const focusIsYesterday = focusEntry?.date === dates.yesterday;
  const focusLogs = focusEntry?.log_count ?? 0;
  const focusTasks = focusEntry?.task_completed ?? 0;

  const heading = !focusEntry
    ? t('summary.headingStart')
    : focusIsToday
      ? t('summary.headingToday')
      : focusIsYesterday
        ? t('summary.headingYesterday')
        : t('summary.headingLast');
  const focusDateDisplay = format(
    parseISO(focusEntry?.date ?? dates.today),
    resolvedLanguage === 'zh' ? 'M月d日 EEEE' : 'MMM d, EEEE',
    { locale: resolvedLanguage === 'zh' ? zhCN : enUS },
  );
  const dateSuffix = !focusEntry
    ? t('summary.dateToday')
    : focusIsToday
      ? t('summary.dateToday')
      : focusIsYesterday
        ? t('summary.dateYesterday')
        : t('summary.dateLast');
  const logLabel = focusIsToday
    ? t('summary.logToday')
    : focusIsYesterday
      ? t('summary.logYesterday')
      : t('summary.logDay');
  const taskLabel = focusIsToday
    ? t('summary.taskToday')
    : focusIsYesterday
      ? t('summary.taskYesterday')
      : t('summary.taskDay');
  const weekSeries = buildWeekSeries(stats.daily, dates.today);
  const hasWeekActivity = weekSeries.some((d) => d.log_count + d.task_completed > 0);
  const encouragement = getEncouragement(
    t,
    stats.streak,
    focusLogs,
    focusTasks,
    Boolean(focusIsToday),
  );

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
    >
      {/* 顶部只保留主标题，日期等元信息收进底部页脚 */}
      <Modal.Header>
        <Modal.Title className="w-full text-left">
          <span className="block text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {heading}
          </span>
        </Modal.Title>
        <Modal.Close aria-label={t('common.close')} />
      </Modal.Header>

      {focusEntry ? (
        <>
          {/* 统计卡片 */}
          <div className="flex flex-col gap-2.5">
            <StatBlock
              icon={<Flame className="w-6 h-6" aria-hidden="true" />}
              label={t('summary.streak')}
              value={stats.streak}
              accentClass="bg-orange-100 dark:bg-orange-900/30"
              iconColor="text-orange-500 dark:text-orange-400"
              delay={0.15}
            />
            <div className="flex gap-2.5">
              <div className="flex-1">
                <StatBlock
                  icon={<NotebookPen className="w-6 h-6" aria-hidden="true" />}
                  label={logLabel}
                  value={focusLogs}
                  accentClass="bg-[var(--color-blue-100)] dark:bg-[var(--color-blue-900)]/30"
                  iconColor="text-[var(--color-blue-500)] dark:text-[var(--color-blue-400)]"
                  delay={0.25}
                />
              </div>
              <div className="flex-1">
                <StatBlock
                  icon={<CheckCircle2 className="w-6 h-6" aria-hidden="true" />}
                  label={taskLabel}
                  value={focusTasks}
                  accentClass="bg-emerald-100 dark:bg-emerald-900/30"
                  iconColor="text-emerald-500 dark:text-emerald-400"
                  delay={0.35}
                />
              </div>
            </div>
            <StatBlock
              icon={<ListTodo className="w-6 h-6" aria-hidden="true" />}
              label={t('summary.pending')}
              value={stats.totalTasksActive}
              accentClass="bg-violet-100 dark:bg-violet-900/30"
              iconColor="text-violet-500 dark:text-violet-400"
              delay={0.45}
            />
          </div>

          {/* 近 7 天活动图 */}
          {hasWeekActivity && (
            <div className="mt-2.5">
              <MiniBarChart data={weekSeries} today={dates.today} />
            </div>
          )}

          {/* 鼓励语 */}
          <FadeIn delay={0.6}>
            <div className="text-center mt-4 px-4 py-3 rounded-xl bg-[var(--color-blue-50)] dark:bg-[var(--color-blue-900)]/20 border border-[var(--color-blue-100)] dark:border-[var(--color-blue-800)]/30">
              <p className="text-body text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {encouragement}
              </p>
            </div>
          </FadeIn>
        </>
      ) : (
        <FadeIn delay={0.15}>
          <div className="surface-card p-6 text-center">
            <div className="mx-auto w-12 h-12 flex items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-500 dark:text-emerald-400">
              <Sprout className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="mt-3 text-base font-bold text-zinc-900 dark:text-zinc-100">
              {t('summary.emptyTitle')}
            </p>
            <p className="mt-2 text-body text-zinc-500 dark:text-text-tertiary leading-relaxed">
              {t('summary.emptyHint')}
            </p>
            {stats.totalTasksActive > 0 && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-violet-50 dark:bg-violet-900/20 px-3 py-1 text-xs font-medium text-violet-600 dark:text-violet-300">
                <ListTodo className="w-3.5 h-3.5" aria-hidden="true" />
                {t('summary.emptyPending', { n: stats.totalTasksActive })}
              </div>
            )}
          </div>
        </FadeIn>
      )}

      {/* 底部页脚：日期与摘要标签放这里，避免和主标题抢层级 */}
      <FadeIn delay={0.7}>
        <div className="mt-4 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          <p className="text-center text-xs text-zinc-500 dark:text-text-tertiary">
            <span className="font-medium text-zinc-600 dark:text-zinc-300">
              {t('summary.title')}
            </span>
            <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
            {focusDateDisplay} · {dateSuffix}
          </p>
          <p className="mt-1 text-center text-caption text-text-tertiary">
            {t('summary.dismissHint')}
          </p>
        </div>
      </FadeIn>
    </Modal>
  );
}
