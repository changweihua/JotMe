import { useCallback, type ReactNode } from 'react';
import { useBeforeUnload, useBlocker, type BlockerFunction } from 'react-router-dom';
import { Button, Modal } from 'glisse';
import { useI18n } from '../stores/languageStore';

export interface UnsavedChangesGuardOptions {
  /** 自定义提示标题；省略时使用通用未保存提示 */
  title?: string;
  /** 自定义后果说明；省略时使用通用未保存提示 */
  description?: string;
}

/**
 * 拦截带未保存内容的页面离开，返回可直接渲染的 glisse Modal。
 *
 * - 应用内路由切换交给 React Router 的 `useBlocker`：覆盖侧栏 Link、快捷键、
 *   `useAppNavigate` 与主进程 IPC 触发的导航；仅在路由路径或查询参数变化时拦截，
 *   同页内的状态切换不受影响。
 * - 真实页面卸载 / 刷新交给 `useBeforeUnload`。
 * - 弹层默认提供「继续编辑」与危险操作「放弃修改」，Esc 或点击遮罩等同继续编辑。
 *
 * 注意：Electron 关闭按钮默认只是隐藏窗口（渲染进程不卸载），不会丢草稿；
 * 该 Hook 只负责页面离开，不拦截页面内的弹窗关闭或其他组件级状态切换。
 *
 * 用法：
 *   const dirty = editing !== null && editing.name !== saved.name;
 *   const { dialog } = useUnsavedChangesGuard(dirty);
 *   return <>{dialog}…</>;
 */
export function useUnsavedChangesGuard(dirty: boolean, options?: UnsavedChangesGuardOptions) {
  const { t } = useI18n();

  const shouldBlock = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
    [dirty],
  );
  const blocker = useBlocker(shouldBlock);

  useBeforeUnload(
    useCallback(
      (event) => {
        if (!dirty) return;
        event.preventDefault();
        event.returnValue = '';
      },
      [dirty],
    ),
  );

  const blocked = blocker.state === 'blocked';

  const keepEditing = useCallback(() => {
    if (blocker.state === 'blocked') blocker.reset();
  }, [blocker]);

  const discardChanges = useCallback(() => {
    if (blocker.state === 'blocked') blocker.proceed();
  }, [blocker]);

  const dialog: ReactNode = (
    <Modal
      open={blocked}
      onOpenChange={(next) => {
        if (!next) keepEditing();
      }}
      title={options?.title ?? t('common.unsavedTitle')}
      size="sm"
      footer={
        <>
          <Modal.Close>{t('common.keepEditing')}</Modal.Close>
          <Button variant="glass" destructive onClick={discardChanges}>
            {t('common.discardChanges')}
          </Button>
        </>
      }
    >
      <p className="text-body leading-relaxed text-text-secondary">
        {options?.description ?? t('common.unsavedDesc')}
      </p>
    </Modal>
  );

  return { blocked, dialog };
}
