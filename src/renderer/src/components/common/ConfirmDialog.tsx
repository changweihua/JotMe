import { useCallback, useState, type ReactNode } from 'react';
import { Button, Modal } from 'glisse';
import { useI18n } from '../../stores/languageStore';

export interface ConfirmOptions {
  /** 对话框标题，一句话说清要做什么 */
  title: string;
  /** 后果说明；省略时只显示标题 */
  description?: ReactNode;
  /** 确认按钮文案，默认「确认」 */
  confirmLabel?: string;
  /** 危险操作：确认按钮改红字玻璃，取消获得初始焦点 */
  tone?: 'default' | 'destructive';
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

/**
 * 把 `window.confirm` 换成一个 glisse `Modal`：
 * 弹层有标题、后果说明、取消/确认两个按钮，Esc 与点遮罩都等于取消，
 * 关闭后焦点回到触发位置（Modal 自带）。调用方式仍然是表达式：
 *
 *   const { confirm, dialog } = useConfirmDialog();
 *   if (await confirm({ title: '删除该模型？', tone: 'destructive' })) { … }
 *   return <>{dialog}{…}</>;
 */
export function useConfirmDialog() {
  const { t } = useI18n();
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...options, resolve });
      }),
    [],
  );

  const settle = useCallback((value: boolean) => {
    setPending((current) => {
      current?.resolve(value);
      return null;
    });
  }, []);

  const destructive = pending?.tone === 'destructive';

  const dialog = (
    <Modal
      open={pending !== null}
      onOpenChange={(next) => {
        if (!next) settle(false);
      }}
      title={pending?.title ?? ''}
      size="sm"
      footer={
        <>
          <Modal.Close>{t('common.cancel')}</Modal.Close>
          <Button
            variant={destructive ? 'glass' : 'filled'}
            destructive={destructive}
            onClick={() => settle(true)}
          >
            {pending?.confirmLabel ?? (destructive ? t('common.delete') : t('common.confirm'))}
          </Button>
        </>
      }
    >
      {pending?.description ? (
        <p className="text-body leading-relaxed text-text-secondary">{pending.description}</p>
      ) : null}
    </Modal>
  );

  return { confirm, dialog };
}
