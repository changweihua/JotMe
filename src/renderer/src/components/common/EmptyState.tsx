import type { ReactNode } from 'react';

export interface EmptyStateProps {
  /** 图标（建议 20–24px，lucide 图标或 emoji） */
  icon?: ReactNode;
  /** 主标题：一句话说明「这里为什么空」 */
  title: string;
  /** 补充说明：告诉用户下一步做什么 */
  description?: string;
  /** 可选的行动按钮（主操作最多一个） */
  action?: ReactNode;
  /** compact 用于侧栏/面板，default 用于整页 */
  size?: 'compact' | 'default';
  className?: string;
}

function cx(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/**
 * 统一空态原语。
 *
 * 全站「暂无数据 / 没有内容」统一使用本组件，保证留白、字号、图标底色一致，
 * 读屏器通过 role="status" 读出空态原因，而不是一个无声的空 div。
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  size = 'default',
  className,
}: EmptyStateProps): ReactNode {
  const compact = size === 'compact';
  return (
    <div
      role="status"
      className={cx(
        'flex flex-col items-center justify-center text-center select-none',
        compact ? 'gap-1.5 px-4 py-6 min-h-[120px]' : 'gap-2 px-6 py-10 min-h-[200px]',
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className={cx(
            'flex items-center justify-center rounded-full bg-[var(--color-surface-inset)] text-text-tertiary mb-1',
            compact ? 'w-9 h-9 text-base' : 'w-12 h-12 text-xl',
          )}
        >
          {icon}
        </span>
      ) : null}
      <p className={cx('font-medium text-text-secondary', compact ? 'text-caption' : 'text-body')}>
        {title}
      </p>
      {description ? (
        <p
          className={cx(
            'text-caption text-text-tertiary leading-relaxed max-w-[34ch]',
            compact ? 'text-caption' : 'text-body',
          )}
        >
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
