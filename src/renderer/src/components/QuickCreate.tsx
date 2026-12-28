import { useEffect, useRef, useState, ReactNode } from 'react';
import { motion } from 'motion/react';
import { ClipboardList, Columns3 } from 'lucide-react';
import { Button } from 'glisse';
import { SegmentedControlFill } from './SegmentedControl';
import { Fade, MOTION_EASE } from './Motion';
import { DialogTitleBar } from './common/DialogTitleBar';
import { AutoGrowTextarea, insertLineBreak, insertTextAtCursor } from './common/AutoGrowTextarea';
import { EmojiPicker } from './common/EmojiPicker';
import { useWorkLogStore } from '../stores/worklogStore';
import { useTaskStore } from '../stores/taskStore';
import { useShallow } from 'zustand/react/shallow';
import { useToast } from './Toast';
import { useI18n } from '../stores/languageStore';
import { trapFocusKeyDown } from '../lib/focusTrap';

type Mode = 'log' | 'task';

interface Props {
  initialMode: Mode;
  onClose: () => void;
}

export function QuickCreate({ initialMode, onClose }: Props): ReactNode {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [value, setValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const logInputRef = useRef<HTMLTextAreaElement>(null);
  const taskInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const addLog = useWorkLogStore((s) => s.addLog);
  const addTask = useTaskStore((s) => s.addTask);
  const toast = useToast();
  const { t } = useI18n();

  const parseCategory = (text: string): { content: string; category: string } => {
    const match = text.match(/#(\S+)\s*/);
    if (match) {
      return { content: text.replace(match[0], '').trim(), category: match[1] };
    }
    return { content: text, category: '' };
  };

  useEffect(() => {
    (mode === 'log' ? logInputRef : taskInputRef).current?.focus();
  }, [mode]);

  // 关闭后把焦点还给打开前的元素（弹层焦点契约）
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus?.({ preventScroll: true });
  }, []);

  const handleSubmit = async (): Promise<void> => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      if (mode === 'log') {
        const { content, category } = parseCategory(trimmed);
        await addLog(content, category);
        toast.success(t('quick.logSaved'));
      } else {
        await addTask(trimmed);
        toast.success(t('quick.taskSaved'));
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.nativeEvent.isComposing) return;
    // 与 Excel 一致：Enter 保存，Alt+Enter 换行；任务模式仍保持 Enter 直接提交
    if (e.key === 'Enter' && (mode === 'task' || !e.altKey)) {
      e.preventDefault();
      handleSubmit();
    }
    if (e.key === 'Escape') onClose();
    // H1：不再劫持 Tab 切换模式——Tab 必须按模态焦点契约在面板内循环，
    // 模式切换由上方 SegmentedControl（方向键/点击）承担。
  };

  const handleLogKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && e.altKey) {
      insertLineBreak(e, value, setValue);
      return;
    }
    handleKeyDown(e);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-32"
      onClick={onClose}
      data-pointer-only="true"
    >
      {/* 遮罩层 */}
      <Fade className="absolute inset-0 bg-black/20 dark:bg-black/55 backdrop-blur-[2px]" />

      {/* 面板 */}
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('quickCreate.title')}
        onKeyDown={(e) => trapFocusKeyDown(e, panelRef.current)}
        className="relative w-full max-w-lg mx-4 surface-elevated rounded-[var(--dialog-radius)] shadow-2xl border border-[var(--color-border)] overflow-hidden"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: MOTION_EASE }}
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTitleBar title={t('quickCreate.title')} onClose={onClose} />

        <div className="px-[var(--dialog-pad)] pb-[var(--dialog-pad)] pt-2">
          {/* 模式切换 */}
          <div className="min-w-0">
            <SegmentedControlFill
              aria-label={t('quickCreate.typeAria')}
              items={[
                {
                  value: 'log',
                  label: (
                    <span className="flex items-center gap-2">
                      <ClipboardList className="w-4 h-4" />
                      {t('quick.log')}
                    </span>
                  ),
                },
                {
                  value: 'task',
                  label: (
                    <span className="flex items-center gap-2">
                      <Columns3 className="w-4 h-4" />
                      {t('quick.task')}
                    </span>
                  ),
                },
              ]}
              value={mode}
              onValueChange={(next) => {
                setMode(next as Mode);
                setValue('');
              }}
            />
          </div>

          {/* 输入区 */}
          <div className="mt-3">
            {mode === 'log' ? (
              <div className="worklog-input-wrap worklog-input-wrap--single w-full">
                <div className="relative">
                  <AutoGrowTextarea
                    ref={logInputRef}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    onKeyDown={handleLogKeyDown}
                    aria-label={t('quick.log')}
                    placeholder={t('quick.logPlaceholder')}
                    disabled={submitting}
                    minRows={3}
                    maxHeight={180}
                    className="worklog-input w-full text-body leading-5 outline-none surface-input disabled:opacity-50"
                  />
                  <div className="worklog-input-actions absolute flex items-center">
                    <EmojiPicker
                      ariaLabel={t('worklog.addEmoji')}
                      disabled={submitting}
                      size="sm"
                      onSelect={(emoji) =>
                        insertTextAtCursor(logInputRef.current, value, setValue, emoji)
                      }
                    />
                  </div>
                </div>
                <div className="worklog-input-stats-row">
                  {value.length > 0 && (
                    <span className="worklog-input-stats text-caption tabular-nums text-text-tertiary">
                      {t('worklog.inputStats', {
                        lines: value.split('\n').length,
                        chars: Array.from(value).length,
                      })}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <input
                ref={taskInputRef}
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('quick.taskPlaceholder')}
                aria-label={t('quick.task')}
                disabled={submitting}
                className="w-full px-3 py-1.5 min-h-[var(--lg-control-size)] text-body leading-5 outline-none surface-input disabled:opacity-50"
              />
            )}
            <div
              className={`flex items-center justify-between ${mode === 'log' ? 'mt-1.5' : 'mt-3'} gap-2`}
            >
              <span className="text-caption text-text-tertiary">
                {mode === 'log' ? t('quick.helpLog') : t('quick.help')}
              </span>
              <Button
                variant="filled"
                className="btn-bounce"
                onClick={handleSubmit}
                disabled={!value.trim() || submitting}
                loading={submitting}
              >
                {mode === 'log' ? t('quick.submitLog') : t('common.add')}
              </Button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
