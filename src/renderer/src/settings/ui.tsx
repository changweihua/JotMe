import type { ReactNode } from 'react';
import { Button, Switch } from 'glisse';
import { SegmentedControl } from '../components/SegmentedControl';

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
      <h2 className="text-lead font-semibold text-text mb-1">{title}</h2>
      {description ? <p className="text-caption text-text-tertiary mb-3">{description}</p> : null}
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
  const labelClass = 'block text-body font-medium text-text';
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
      {help ? <p className="text-caption text-text-tertiary mb-2">{help}</p> : null}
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
        <p className="text-body text-text">{title}</p>
        {help ? <p className="text-caption text-text-tertiary mt-0.5">{help}</p> : null}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

/** 统一的开关按钮，带原生 switch 语义（glisse Switch） */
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
    <Switch checked={checked} onCheckedChange={onChange} aria-label={label} disabled={disabled} />
  );
}

/** 一组互斥选项按钮（glisse SegmentedControl） */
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
    <SegmentedControl
      aria-label={label}
      items={options}
      value={value}
      onValueChange={(next) => onChange(next as T)}
    />
  );
}

/** 恢复默认 / 重置一类的小型文字按钮（glisse Button） */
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
    <Button onClick={onClick} title={title}>
      {children}
    </Button>
  );
}
