import type { ReactNode } from 'react';

/** 设置模块卡片：统一标题、说明和内容区间距 */
export function SettingsCard({
  title,
  description,
  children,
  className = '',
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}): ReactNode {
  return (
    <section className={`surface-card p-5 ${className}`}>
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1">{title}</h2>
      {description ? <p className="text-xs text-zinc-400 mb-3">{description}</p> : null}
      <div className="h-px bg-zinc-200/50 dark:bg-zinc-700/50 mb-4" />
      {children}
    </section>
  );
}

/** 上下排列的字段：标签 + 说明 + 控件 */
export function SettingField({
  label,
  help,
  action,
  htmlFor,
  children,
  className = '',
}: {
  label: ReactNode;
  help?: ReactNode;
  action?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}): ReactNode {
  const labelClass = 'block text-sm font-medium text-zinc-700 dark:text-zinc-300';
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2 mb-1">
        {htmlFor ? (
          <label htmlFor={htmlFor} className={labelClass}>
            {label}
          </label>
        ) : (
          // 标签里可能带「重置」按钮，避免把交互元素嵌套进 label
          <div className={labelClass}>{label}</div>
        )}
        {action}
      </div>
      {help ? <p className="text-xs text-zinc-400 mb-2">{help}</p> : null}
      {children}
    </div>
  );
}

/** 左右排列的设置项：左侧文字说明，右侧控件 */
export function SettingRow({
  title,
  help,
  control,
  className = '',
}: {
  title: ReactNode;
  help?: ReactNode;
  control: ReactNode;
  className?: string;
}): ReactNode {
  return (
    <div className={`flex items-center justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{title}</p>
        {help ? <p className="text-xs text-zinc-400 mt-0.5">{help}</p> : null}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

/** 统一的开关按钮，带原生 switch 语义 */
export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}): ReactNode {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 disabled:opacity-50 ${
        checked ? 'bg-blue-500' : 'bg-zinc-300 dark:bg-zinc-600'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

/** 一组互斥选项按钮 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  label: string;
}): ReactNode {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-lg p-0.5 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`px-3 py-1.5 text-xs rounded-md transition-colors ${
            value === option.value
              ? 'bg-blue-500 text-white'
              : 'text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** 恢复默认 / 重置一类的小型文字按钮 */
export function TextAction({
  onClick,
  children,
  title,
}: {
  onClick: () => void;
  children: ReactNode;
  title?: string;
}): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
    >
      {children}
    </button>
  );
}
