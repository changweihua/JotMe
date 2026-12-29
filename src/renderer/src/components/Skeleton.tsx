import { type ReactNode } from 'react';

/**
 * 骨架屏基础组件库
 * 提供 shimmer 动画的加载占位符，用于页面数据加载时展示结构化骨架。
 *
 * 设计原则：
 * - 使用 CSS 动画而非 JS 动画，保持轻量
 * - 支持 dark mode（通过 Tailwind dark: 前缀）
 * - 所有组件接受 className 以便灵活组合
 * - shimmer 方向和速度统一，保持视觉一致性
 */

// ─── 基础 shimmer 动画条 ────────────────────────────────────

interface SkeletonLineProps {
  /** 宽度，默认 '100%' */
  width?: string;
  /** 高度，默认 '0.75rem' (12px) */
  height?: string;
  /** 圆角，默认 '0.375rem' (6px) */
  rounded?: string;
  className?: string;
}

/** 单行骨架条 */
export function SkeletonLine({
  width = '100%',
  height = '0.75rem',
  rounded = '0.375rem',
  className = '',
}: SkeletonLineProps): ReactNode {
  return (
    <div
      className={`skeleton-shimmer bg-zinc-200 dark:bg-zinc-700/50 ${className}`}
      style={{ width, height, borderRadius: rounded }}
    />
  );
}

// ─── 圆形骨架 ──────────────────────────────────────────────

interface SkeletonCircleProps {
  /** 直径，默认 '2.5rem' (40px) */
  size?: string;
  className?: string;
}

/** 圆形骨架（头像、图标占位） */
export function SkeletonCircle({
  size = '2.5rem',
  className = '',
}: SkeletonCircleProps): ReactNode {
  return (
    <div
      className={`skeleton-shimmer bg-zinc-200 dark:bg-zinc-700/50 rounded-full shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

// ─── 矩形骨架 ──────────────────────────────────────────────

interface SkeletonRectProps {
  width?: string;
  height?: string;
  rounded?: string;
  className?: string;
}

/**
 * 矩形骨架（卡片、图片、图表占位）。
 * 宽高/圆角只在显式传入时写内联样式，避免覆盖 className 里的
 * w-* / h-* / rounded-*（例如圆形头像与固定尺寸占位）。
 */
export function SkeletonRect({
  width,
  height,
  rounded,
  className = '',
}: SkeletonRectProps): ReactNode {
  const hasRadiusClass = /(?:^|\s)rounded(?:-|\[|$)/.test(className);
  const radiusClass = rounded || hasRadiusClass ? '' : 'rounded-[var(--radius-md)]';
  const style: React.CSSProperties = {};
  if (width) style.width = width;
  if (height) style.height = height;
  if (rounded) style.borderRadius = rounded;
  return (
    <div
      className={`skeleton-shimmer bg-zinc-200 dark:bg-zinc-700/50 ${radiusClass} ${className}`}
      style={style}
    />
  );
}

// ─── 复合骨架卡片 ──────────────────────────────────────────

interface SkeletonCardProps {
  /** 行数 */
  lines?: number;
  /** 是否显示圆形头像 */
  avatar?: boolean;
  /** 是否显示第二行较短的文本 */
  shortLast?: boolean;
  className?: string;
}

/** 常见的「头像 + 文本行」骨架卡片 */
export function SkeletonCard({
  lines = 3,
  avatar = false,
  shortLast = true,
  className = '',
}: SkeletonCardProps): ReactNode {
  return (
    <div className={`flex gap-3 p-4 ${className}`}>
      {avatar && <SkeletonCircle size="2.5rem" />}
      <div className="flex-1 space-y-2.5 pt-0.5">
        {Array.from({ length: lines }, (_, i) => (
          <SkeletonLine
            key={i}
            width={i === lines - 1 && shortLast ? '60%' : '100%'}
            height="0.75rem"
          />
        ))}
      </div>
    </div>
  );
}

// ─── 统计卡片骨架 ──────────────────────────────────────────

interface SkeletonStatCardProps {
  className?: string;
}

/** AI 用量页 StatCard 骨架：surface-card p-5，左侧图标 + 右侧文本；高度随内容自然撑开 */
export function SkeletonStatCard({ className = '' }: SkeletonStatCardProps): ReactNode {
  return (
    <div className={`surface-card p-5 flex items-center gap-4 ${className}`}>
      <div className="w-10 h-10 shrink-0 rounded-lg skeleton-shimmer bg-zinc-200 dark:bg-zinc-700/50" />
      <div className="min-w-0 flex-1 space-y-2">
        <SkeletonLine width="3.5rem" height="0.625rem" />
        <SkeletonLine width="5rem" height="1.75rem" rounded="0.5rem" />
      </div>
    </div>
  );
}

/**
 * 统计页 .stat-card 骨架：对齐真实卡片的 p-4 pr-5 与内部行距，不写死高度；
 * 网格内的卡片会由 CSS Grid 自然拉伸到同一高度，避免因是否带增减行或日期宽度变化而跳动。
 */
export function SkeletonStatsCard({ className = '' }: SkeletonStatCardProps): ReactNode {
  return (
    <div className={`stat-card rounded-lg p-4 pr-5 flex items-center justify-between ${className}`}>
      <div className="min-w-0 flex-1 space-y-1.5">
        <SkeletonLine width="3.5rem" height="0.625rem" />
        <SkeletonLine width="5.5rem" height="2rem" rounded="0.5rem" />
        <div className="min-h-[0.625rem]">
          <SkeletonLine width="6.5rem" height="0.625rem" />
        </div>
      </div>
      <div className="shrink-0 w-14 h-14 rounded-lg skeleton-shimmer bg-zinc-200 dark:bg-zinc-700/50" />
    </div>
  );
}

// ─── 工具栏 / 内容卡 / 周报骨架 ──────────────────────────────

interface SkeletonToolbarProps {
  /** 标题占位宽度 */
  titleWidth?: string;
  /** 副标题占位宽度；不传则不渲染副标题行 */
  subtitleWidth?: string;
  /** 右侧控件占位宽度列表（分段控件、按钮组等） */
  controlWidths?: string[];
  className?: string;
}

/** 模拟 Toolbar 头部：左侧标题（+ 副标题），右侧胶囊控件组 */
export function SkeletonToolbar({
  titleWidth = '8rem',
  subtitleWidth,
  controlWidths = ['10.5rem'],
  className = '',
}: SkeletonToolbarProps): ReactNode {
  return (
    <div className={`flex min-h-[var(--app-ctl-h,36px)] items-center gap-2 ${className}`}>
      <div className="flex flex-col gap-1 px-1">
        <SkeletonLine width={titleWidth} height="1rem" />
        {subtitleWidth && <SkeletonLine width={subtitleWidth} height="0.75rem" />}
      </div>
      <div className="flex-1" />
      {controlWidths.map((width, idx) => (
        <SkeletonRect
          key={idx}
          width={width}
          height="var(--app-ctl-h, 36px)"
          rounded="var(--radius-pill)"
        />
      ))}
    </div>
  );
}

interface SkeletonSurfaceProps {
  /** 标题占位宽度 */
  titleWidth?: string;
  /** 标题与内容间距类（对应真实卡片的 mb-3 / mb-4） */
  titleGap?: string;
  className?: string;
  children?: ReactNode;
}

/** 模拟 surface-card p-5 内容卡：图标 + 标题行 + 内容 */
export function SkeletonSurface({
  titleWidth = '7rem',
  titleGap = 'mb-4',
  className = '',
  children,
}: SkeletonSurfaceProps): ReactNode {
  return (
    <div className={`surface-card p-5 ${className}`}>
      <div className={`flex items-center gap-1.5 min-h-[22px] ${titleGap}`}>
        <SkeletonRect width="0.875rem" height="0.875rem" rounded="0.25rem" />
        <SkeletonLine width={titleWidth} height="1rem" />
      </div>
      {children}
    </div>
  );
}

/** 周报概览里单个 SummaryCard 的骨架（surface-card p-4，min-h 对齐真实高度 84px） */
export function SkeletonSummaryCard({ className = '' }: SkeletonStatCardProps): ReactNode {
  return (
    <div className={`surface-card p-4 flex items-center gap-3 min-h-[84px] ${className}`}>
      <SkeletonRect
        width="2.75rem"
        height="2.75rem"
        rounded="var(--radius-md)"
        className="shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <SkeletonLine width="3rem" height="0.625rem" />
        <SkeletonLine width="3.5rem" height="1.5rem" rounded="0.375rem" />
      </div>
    </div>
  );
}

interface SkeletonReportOverviewProps {
  className?: string;
}

/** 周报概览卡骨架：与真实「概览」一卡同构（不再出现双层卡片） */
export function SkeletonReportOverview({ className = '' }: SkeletonReportOverviewProps): ReactNode {
  return (
    <div className={`surface-card p-5 ${className}`}>
      <div className="flex items-center gap-2 min-h-[32px] mb-4">
        <SkeletonRect width="1rem" height="1rem" rounded="0.375rem" />
        <SkeletonLine width="12rem" height="1rem" />
        <SkeletonRect
          width="4.5rem"
          height="32px"
          rounded="var(--radius-pill)"
          className="ml-auto"
        />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonSummaryCard key={i} />
        ))}
      </div>
    </div>
  );
}

/** 周报「高光时刻」卡骨架 */
export function SkeletonReportHighlights({
  className = '',
}: SkeletonReportOverviewProps): ReactNode {
  return (
    <div className={`surface-card p-5 ${className}`}>
      <div className="flex items-center gap-1.5 min-h-[22px] mb-3">
        <SkeletonRect width="1rem" height="1rem" rounded="0.375rem" />
        <SkeletonLine width="5rem" height="1rem" />
      </div>
      <div className="flex flex-wrap gap-2">
        <SkeletonRect width="8rem" height="1.75rem" rounded="var(--radius-md)" />
        <SkeletonRect width="7rem" height="1.75rem" rounded="var(--radius-md)" />
        <SkeletonRect width="9rem" height="1.75rem" rounded="var(--radius-md)" />
      </div>
    </div>
  );
}

interface SkeletonReportDailyProps extends SkeletonReportOverviewProps {
  /** 明细行数 */
  rows?: number;
}

/** 周报「每日明细」卡骨架：标题行 + inset 行，行高与真实一致（约 40px） */
export function SkeletonReportDaily({
  rows = 4,
  className = '',
}: SkeletonReportDailyProps): ReactNode {
  return (
    <div className={`surface-card p-5 ${className}`}>
      <div className="flex items-center gap-1.5 min-h-[22px] mb-4">
        <SkeletonRect width="1rem" height="1rem" rounded="0.375rem" />
        <SkeletonLine width="5rem" height="1rem" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: rows }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-x-4 gap-y-2 min-h-[40px] rounded-lg bg-[var(--color-surface-inset)] px-3 py-2.5"
          >
            <div className="w-24 shrink-0">
              <SkeletonLine width="3.5rem" height="0.75rem" />
            </div>
            <SkeletonLine width="3.5rem" height="0.625rem" />
            <SkeletonLine width="4rem" height="0.625rem" />
            <SkeletonLine width="4rem" height="0.625rem" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 看板任务卡片骨架 ──────────────────────────────────────

interface SkeletonTaskCardProps {
  className?: string;
}

/** 模拟 Kanban 任务卡片 */
export function SkeletonTaskCard({ className = '' }: SkeletonTaskCardProps): ReactNode {
  return (
    <div
      className={`p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-inset)] space-y-2 ${className}`}
    >
      <SkeletonLine width="85%" height="0.875rem" />
      <SkeletonLine width="60%" height="0.625rem" />
    </div>
  );
}

// ─── 表格行骨架 ────────────────────────────────────────────

interface SkeletonTableRowProps {
  columns?: number;
  /** 渲染为表头行（更矮的占位条 + 底部分隔线） */
  header?: boolean;
  className?: string;
}

/** 模拟表格行：单元格等分列宽，行高对齐真实表格（约 40px） */
export function SkeletonTableRow({
  columns = 3,
  header = false,
  className = '',
}: SkeletonTableRowProps): ReactNode {
  const widths = ['80%', '55%', '60%', '50%'];
  return (
    <div
      className={`flex items-center gap-4 py-2.5 min-h-[40px] ${
        header ? 'border-b border-[var(--color-border)]' : ''
      } ${className}`}
    >
      {Array.from({ length: columns }, (_, i) => (
        <div key={i} className="min-w-0 flex-1">
          <SkeletonLine
            width={widths[i % widths.length]}
            height={header ? '0.625rem' : '0.75rem'}
          />
        </div>
      ))}
    </div>
  );
}

// ─── 统一导出：shimmer 样式 ────────────────────────────────
// 此 CSS 可在全局样式表或组件中使用
export const SKELETON_CSS = `
@keyframes skeleton-shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

.skeleton-shimmer {
  background: linear-gradient(
    90deg,
    var(--skeleton-base, var(--color-border-strong)) 25%,
    var(--skeleton-shine, var(--color-border-subtle)) 50%,
    var(--skeleton-base, var(--color-border-strong)) 75%
  );
  background-size: 200% 100%;
  animation: skeleton-shimmer 1.8s ease-in-out infinite;
}

.dark .skeleton-shimmer {
  --skeleton-base: rgba(63, 63, 70, 0.5);
  --skeleton-shine: rgba(82, 82, 91, 0.5);
}
`;
