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
import { zhCN } from 'date-fns/locale';
import { formatDateShort } from '../lib/dateUtils';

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
          <p className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 mb-0.5">{label}</p>
          <p className="text-[32px] font-extrabold leading-none tabular-nums text-zinc-900 dark:text-zinc-100">
            {display}
          </p>
        </div>
      </div>
    </FadeIn>
  );
}

function MiniBarChart({ data, today }: { data: DailyEntry[]; today: string }): ReactNode {
  if (!data || data.length === 0) return null;
  const maxVal = Math.max(...data.map((d) => d.log_count + d.task_completed), 1);
  const weekDayNames = ['日', '一', '二', '三', '四', '五', '六'];

  return (
    <FadeIn delay={0.5}>
      <div className="surface-card p-5">
        <p className="text-xs font-medium text-zinc-400 dark:text-zinc-500 mb-3">最近 7 天</p>
        <div className="flex items-end gap-1.5 h-[60px]">
          {data.map((day, i) => {
            const total = day.log_count + day.task_completed;
            const height = total > 0 ? Math.max((total / maxVal) * 52, 4) : 2;
            const isToday = day.date === today;
            const dayOfWeek = new Date(day.date + 'T00:00:00').getDay();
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
                  className={`text-[10px] ${isToday ? 'font-semibold text-[var(--color-blue-500)] dark:text-[var(--color-blue-400)]' : 'text-zinc-400 dark:text-zinc-500'}`}
                >
                  {weekDayNames[dayOfWeek]}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </FadeIn>
  );
}

function getEncouragement(streak: number, logs: number, tasks: number, isToday: boolean): string {
  const total = logs + tasks;
  if (streak >= 30) return '🏆 连续记录超过一个月，你是真正的坚持者！';
  if (streak >= 7) return '🔥 连续打卡一周以上，习惯正在养成！';
  if (total >= 5) {
    return isToday ? '💪 今天效率很高，继续保持！' : '💪 上次的记录很充实，今天继续保持！';
  }
  if (total >= 1) {
    return isToday
      ? '✨ 今天有记录就是进步，继续加油！'
      : '✨ 每一次记录都算数，今天继续往前就好！';
  }
  return '🌱 新的一天，从一件小事开始。';
}

// ── 主组件 ──

export function DailySummaryModal({ onClose }: Props): ReactNode {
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
    ? '从今天开始记录'
    : focusIsToday
      ? '今天的进展'
      : focusIsYesterday
        ? '昨天的节奏'
        : '上一次记录的节奏';
  const focusDateDisplay = format(parseISO(focusEntry?.date ?? dates.today), 'M月d日 EEEE', {
    locale: zhCN,
  });
  const dateSuffix = !focusEntry
    ? '今天'
    : focusIsToday
      ? '今天'
      : focusIsYesterday
        ? '昨天'
        : '最近一次记录';
  const logLabel = focusIsToday ? '今日日志' : focusIsYesterday ? '昨日日志' : '当日日志';
  const taskLabel = focusIsToday ? '今日完成' : focusIsYesterday ? '昨日完成' : '当日完成';
  const weekSeries = buildWeekSeries(stats.daily, dates.today);
  const hasWeekActivity = weekSeries.some((d) => d.log_count + d.task_completed > 0);
  const encouragement = getEncouragement(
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
        <Modal.Close aria-label="关闭" />
      </Modal.Header>

      {focusEntry ? (
        <>
          {/* 统计卡片 */}
          <div className="flex flex-col gap-2.5">
            <StatBlock
              icon={<Flame className="w-6 h-6" aria-hidden="true" />}
              label="连续打卡"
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
              label="待处理任务"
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
              <p className="text-[13px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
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
              从今天的第一件事开始
            </p>
            <p className="mt-2 text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              完成一件事或写一条日志，明天打开时这里会有一份回顾。
            </p>
            {stats.totalTasksActive > 0 && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-violet-50 dark:bg-violet-900/20 px-3 py-1 text-xs font-medium text-violet-600 dark:text-violet-300">
                <ListTodo className="w-3.5 h-3.5" aria-hidden="true" />
                当前还有 {stats.totalTasksActive} 项待处理任务，可以先从一件开始
              </div>
            )}
          </div>
        </FadeIn>
      )}

      {/* 底部页脚：日期与摘要标签放这里，避免和主标题抢层级 */}
      <FadeIn delay={0.7}>
        <div className="mt-4 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
          <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-medium text-zinc-600 dark:text-zinc-300">每日工作摘要</span>
            <span className="mx-1.5 text-zinc-300 dark:text-zinc-600">·</span>
            {focusDateDisplay} · {dateSuffix}
          </p>
          <p className="mt-1 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
            点击任意处或按 ESC 关闭
          </p>
        </div>
      </FadeIn>
    </Modal>
  );
}
