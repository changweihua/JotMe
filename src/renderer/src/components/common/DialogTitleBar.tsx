import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from 'glisse';
import { useI18n } from '../../stores/languageStore';
import { Tooltip } from './Tooltip';

interface DialogTitleBarProps {
  /** 弹窗标题文案 */
  title: ReactNode;
  /** 关闭回调 */
  onClose: () => void;
  /** 关闭按钮的提示/无障碍文案，默认「关闭」 */
  closeLabel?: string;
  /** 标题与关闭钮之间的附加操作 */
  extra?: ReactNode;
  /** 追加标题栏 class（如底部分隔线） */
  className?: string;
}

/**
 * 自绘弹层标题栏：与 glisse Modal 顶栏同规格（56px 高、17px 半粗标题、32px 玻璃关闭钮），
 * 供不使用 Modal 外壳的弹窗模块（QuickCreate / CommandPalette / AIChatPanel）复用。
 */
export function DialogTitleBar({
  title,
  onClose,
  closeLabel,
  extra,
  className = '',
}: DialogTitleBarProps): ReactNode {
  const { t } = useI18n();
  const label = closeLabel ?? t('common.close');

  return (
    <div className={`app-dialog-bar ${className}`}>
      <h2 className="app-dialog-title">{title}</h2>
      {extra}
      <Tooltip label={label} side="bottom">
        <Button
          variant="glass"
          className="shrink-0"
          onClick={onClose}
          aria-label={label}
          icon={<X />}
        />
      </Tooltip>
    </div>
  );
}

export default DialogTitleBar;
