import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { Button } from 'glisse';
import { useI18n } from '../stores/languageStore';

interface Toast {
  id: number;
  message: string;
  type: 'success' | 'error';
  exiting?: boolean;
}

interface ToastContextValue {
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextId = 0;

export function ToastProvider({ children }: { children: React.ReactNode }): ReactNode {
  const { t } = useI18n();
  const [toasts, setToasts] = useState<Toast[]>([]);
  /** 自动移除与手动关闭各自去重，避免同一条 Toast 排两次定时器 */
  const autoTimersRef = useRef(new Map<number, number>());
  const exitingRef = useRef(new Set<number>());

  const remove = useCallback((id: number) => {
    if (exitingRef.current.has(id)) return;
    exitingRef.current.add(id);
    const autoTimer = autoTimersRef.current.get(id);
    if (autoTimer !== undefined) {
      clearTimeout(autoTimer);
      autoTimersRef.current.delete(id);
    }
    // 开始退出动画
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
    // 动画结束后移除
    window.setTimeout(() => {
      exitingRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 250);
  }, []);

  const add = useCallback(
    (message: string, type: 'success' | 'error') => {
      const id = nextId++;
      setToasts((prev) => [...prev, { id, message, type }]);
      const timer = window.setTimeout(() => remove(id), 2500);
      autoTimersRef.current.set(id, timer);
    },
    [remove],
  );

  const value: ToastContextValue = {
    success: useCallback((msg: string) => add(msg, 'success'), [add]),
    error: useCallback((msg: string) => add(msg, 'error'), [add]),
  };

  /**
   * Toast 挂载点（层级修复）：glisse Modal 是原生 <dialog>（浏览器 top layer，压过一切
   * z-index），弹窗开着时触发的 toast 挂 body 会被压在弹窗后面——改为挂进当前最内层
   * `dialog[open]`，无弹窗时回落 body。dialog 的 open 属性变化不冒泡，用 MutationObserver
   * 监听 open 属性与 DOM 增删（新 dialog 插入）来同步挂载点。
   */
  const [mountRoot, setMountRoot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const sync = () => {
      const dialogs = document.querySelectorAll<HTMLElement>('dialog[open]');
      setMountRoot(dialogs[dialogs.length - 1] ?? null);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <ToastContext value={value}>
      {children}
      {/* Toast Container — role=status + aria-live：读屏器能播报，而此前完全静默 */}
      {createPortal(
        <div
          role="status"
          aria-live="polite"
          aria-atomic="false"
          className="fixed bottom-4 right-4 z-[55] flex flex-col gap-2 pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-[var(--radius-md)] shadow-lg text-body ${
                toast.exiting ? 'animate-toast-out' : 'animate-toast'
              } ${
                toast.type === 'success'
                  ? 'bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-200'
                  : 'bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              )}
              <span>{toast.message}</span>
              <Button
                variant="glass"
                aria-label={t('common.dismiss')}
                className="ml-2 shrink-0"
                icon={<X />}
                onClick={() => remove(toast.id)}
              />
            </div>
          ))}
        </div>,
        mountRoot ?? document.body,
      )}
    </ToastContext>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
