import { useEffect, useState, useRef, useCallback, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { FadeIn, MOTION_EASE } from '../components/Motion';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import { Tooltip } from '../components/common/Tooltip';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { restrictToWindowEdges } from '@dnd-kit/modifiers';
import {
  Plus,
  Trash2,
  GripVertical,
  Archive,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Calendar,
  Pencil,
  Check,
  ArrowRightLeft,
} from 'lucide-react';
import { Button, Input, Menu, Modal, Toolbar } from 'glisse';
import { useTaskStore } from '../stores/taskStore';
import { useShallow } from 'zustand/react/shallow';
import { useToast } from '../components/Toast';
import { useI18n } from '../stores/languageStore';
import { AutoGrowTextarea } from '../components/common/AutoGrowTextarea';
import { SkeletonLine, SkeletonRect } from '../components/Skeleton';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import confetti from 'canvas-confetti'; // ✅ 导入彩纸屑

interface Task {
  id: number;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'done' | 'draft';
  position: number;
  due_date: string | null;
}

type ColumnId = 'todo' | 'in_progress' | 'done';
type DroppableId = ColumnId | 'draft';

const COLUMNS: {
  id: ColumnId;
  labelKey: 'kanban.todo' | 'kanban.inProgress' | 'kanban.done';
  color: string;
}[] = [
  { id: 'todo', labelKey: 'kanban.todo', color: 'border-[var(--color-border)]' },
  { id: 'in_progress', labelKey: 'kanban.inProgress', color: 'border-[var(--color-blue-400)]' },
  // done 列改走语义 success token：与折叠按钮、保存勾同源，亮/暗两档对比度更稳
  { id: 'done', labelKey: 'kanban.done', color: 'border-success' },
];

const ALL_DROPPABLE_IDS: DroppableId[] = ['todo', 'in_progress', 'done', 'draft'];
const SAVE_SHORTCUT_LABEL = navigator.userAgent.includes('Mac') ? '⌘+Enter' : 'Ctrl+Enter';

/** 已完成列默认直接展示的卡片数，其余折叠（视觉最协调的取值） */
const DONE_PREVIEW_COUNT = 6;

/** 彩纸屑兜底色：--color-cat-* 读取失败（token 尚未加载）时使用，与亮色档色板一致 */
const CONFETTI_FALLBACK_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#f43f5e'];

/**
 * 读取主题分类色板 `--color-cat-1..N`。
 *
 * 彩纸屑因此与当前主题同源：亮色档偏沉稳、暗色档提亮一档，在各自底色上都不发灰。
 * 在事件回调里调用（此时主题 token 已应用完毕），读不到时退回内置兜底色。
 *
 * @param count 需要的色数，默认 5
 */
function readCatColors(count = 5): string[] {
  try {
    const cs = getComputedStyle(document.documentElement);
    const list: string[] = [];
    for (let i = 1; i <= count; i++) {
      const v = cs.getPropertyValue(`--color-cat-${i}`).trim();
      if (v) list.push(v);
    }
    return list.length === count ? list : CONFETTI_FALLBACK_COLORS;
  } catch {
    return CONFETTI_FALLBACK_COLORS;
  }
}

// --- 可放置的列包裹组件 ---
function DroppableColumn({ id, children }: { id: string; children: React.ReactNode }): ReactNode {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-25 rounded-lg transition-colors ${isOver ? 'surface-card' : ''}`}
    >
      {children}
    </div>
  );
}

// --- 可排序任务卡片 ---
function getDueDateStatus(due: string | null): 'normal' | 'soon' | 'overdue' | null {
  if (!due) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const dueDate = new Date(due + 'T00:00:00');
  const diff = (dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  if (diff < 0) return 'overdue';
  if (diff <= 2) return 'soon';
  return 'normal';
}

function formatDue(due: string): string {
  const d = new Date(due + 'T00:00:00');
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

// Portal 日期选择器 —— 渲染在 dnd-kit transform 上下文之外，使原生选择器正确定位
function DatePickerPortal({
  anchorRect,
  defaultValue,
  onChange,
  onClose,
}: {
  anchorRect: DOMRect;
  defaultValue: string;
  onChange: (value: string) => void;
  onClose: () => void;
}): ReactNode {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // 挂载后自动打开原生选择器
    requestAnimationFrame(() => inputRef.current?.showPicker?.());
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent): void => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  // 定位在锚点按钮下方
  const top = anchorRect.bottom + 4;
  const left = anchorRect.left;

  return createPortal(
    <div className="fixed z-100" style={{ top, left }}>
      <Input
        ref={inputRef}
        type="date"
        defaultValue={defaultValue}
        onValueChange={(next) => {
          onChange(next);
          onClose();
        }}
        onBlur={onClose}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        aria-label={t('kanban.dueDate')}
        className="shadow-lg"
      />
    </div>,
    document.body,
  );
}

function SortableTaskCard({
  task,
  onDelete,
  onSetDue,
  onUpdate,
  onMove,
}: {
  task: Task;
  onDelete: (id: number) => void;
  onSetDue?: (id: number, date: string | null) => void;
  onUpdate?: (id: number, updates: { title?: string; description?: string }) => void;
  onMove?: (id: number, target: ColumnId) => void;
}): ReactNode {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  const [pickerRect, setPickerRect] = useState<DOMRect | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(task.title);
  const [editDesc, setEditDesc] = useState(task.description);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const { t } = useI18n();

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const dueStatus = getDueDateStatus(task.due_date);
  const dueColor =
    dueStatus === 'overdue'
      ? 'text-red-500'
      : dueStatus === 'soon'
        ? 'text-amber-600 dark:text-amber-500'
        : 'text-text-tertiary';

  const canEdit = task.status !== 'done' && onUpdate;

  const startEdit = useCallback(() => {
    if (!canEdit) return;
    setEditTitle(task.title);
    setEditDesc(task.description);
    setEditing(true);
    requestAnimationFrame(() => titleInputRef.current?.focus());
  }, [canEdit, task.title, task.description]);

  const saveEdit = useCallback(() => {
    const trimmedTitle = editTitle.trim();
    if (!trimmedTitle) return; // don't save empty title
    const changes: { title?: string; description?: string } = {};
    if (trimmedTitle !== task.title) changes.title = trimmedTitle;
    if (editDesc.trim() !== task.description) changes.description = editDesc.trim();
    if (Object.keys(changes).length > 0) {
      onUpdate?.(task.id, changes);
    }
    setEditing(false);
  }, [editTitle, editDesc, task, onUpdate]);

  const cancelEdit = useCallback(() => {
    setEditing(false);
    setEditTitle(task.title);
    setEditDesc(task.description);
  }, [task.title, task.description]);

  const handleEditKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        saveEdit();
      } else if (e.key === 'Escape') {
        cancelEdit();
      }
    },
    [saveEdit, cancelEdit],
  );

  const openPicker = useCallback((e: React.MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setPickerRect(rect);
  }, []);

  const handleDateChange = useCallback(
    (value: string): void => {
      onSetDue?.(task.id, value || null);
    },
    [onSetDue, task.id],
  );

  const closePicker = useCallback(() => setPickerRect(null), []);

  return (
    <>
      <motion.div
        ref={setNodeRef}
        style={style}
        className="group flex items-start gap-2 p-3 surface-card rounded-[var(--radius-md)] shadow-sm hover:shadow-md transition-all duration-200 card-hover"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, ease: MOTION_EASE }}
      >
        <button
          {...attributes}
          {...listeners}
          aria-label={t('kanban.dragTask')}
          className="mt-0.5 -m-1 p-1 text-text-tertiary hover:text-text-secondary cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="w-4 h-4" />
        </button>
        <div className="flex-1 min-w-0">
          <p
            className={`text-body text-text  wrap-break-word ${canEdit ? 'cursor-pointer' : ''}`}
            onDoubleClick={startEdit}
          >
            {task.title}
          </p>
          {task.description && (
            <div className="text-caption text-text-tertiary mt-1 prose prose-sm max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{task.description}</ReactMarkdown>
            </div>
          )}
          {onSetDue && (
            <div className="flex items-center gap-2 mt-1">
              {task.due_date ? (
                <Tooltip label={t('kanban.dueTitle', { date: task.due_date })}>
                  <Button
                    variant="glass"
                    icon={<Calendar />}
                    onClick={openPicker}
                    size="sm"
                    className={dueColor}
                  >
                    {formatDue(task.due_date)}
                  </Button>
                </Tooltip>
              ) : (
                <Button
                  variant="glass"
                  icon={<Calendar />}
                  onClick={openPicker}
                  size="sm"
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all"
                >
                  {t('kanban.due')}
                </Button>
              )}
              {pickerRect && (
                <DatePickerPortal
                  anchorRect={pickerRect}
                  defaultValue={task.due_date || ''}
                  onChange={handleDateChange}
                  onClose={closePicker}
                />
              )}
            </div>
          )}
        </div>
        {!editing && (
          <div className="kanban-card-actions flex items-center gap-2 shrink-0">
            {onMove && (
              <Tooltip label={t('kanban.moveTask')}>
                <Menu
                  aria-label={t('kanban.moveTask')}
                  icon={<ArrowRightLeft />}
                  align="end"
                  className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-all"
                  items={COLUMNS.filter((c) => c.id !== task.status).map((c) => ({
                    label: t('kanban.moveTo', { column: t(c.labelKey) }),
                    onSelect: () => onMove(task.id, c.id),
                  }))}
                />
              </Tooltip>
            )}
            {canEdit && (
              <Tooltip label={t('kanban.editTask')}>
                <Button
                  variant="glass"
                  size="sm"
                  icon={<Pencil />}
                  onClick={startEdit}
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all"
                  aria-label={t('kanban.editTask')}
                />
              </Tooltip>
            )}
            <Tooltip label={t('kanban.deleteTask')}>
              <Button
                variant="glass"
                size="sm"
                icon={<Trash2 />}
                destructive
                onClick={() => onDelete(task.id)}
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all"
                aria-label={t('kanban.deleteTask')}
              />
            </Tooltip>
          </div>
        )}
      </motion.div>

      {/* 编辑任务：glisse Modal（表单 → Modal 规范，原行内编辑已迁移） */}
      <Modal
        open={editing}
        onOpenChange={(next) => {
          if (!next) cancelEdit();
        }}
        title={t('kanban.editTask')}
        footer={
          <>
            <Modal.Close>{t('common.cancel')}</Modal.Close>
            <Tooltip label={t('kanban.saveShortcut', { shortcut: SAVE_SHORTCUT_LABEL })}>
              <Button
                variant="filled"
                icon={<Check />}
                disabled={!editTitle.trim()}
                onClick={saveEdit}
              >
                {t('common.save')}
              </Button>
            </Tooltip>
          </>
        }
      >
        <div className="space-y-2" onKeyDown={handleEditKeyDown}>
          <Input
            ref={titleInputRef}
            value={editTitle}
            onValueChange={(next) => setEditTitle(next)}
            placeholder={t('kanban.taskTitle')}
            aria-label={t('kanban.taskTitle')}
          />
          <AutoGrowTextarea
            aria-label={t('kanban.descriptionPlaceholder')}
            value={editDesc}
            onChange={(e) => setEditDesc(e.target.value)}
            className="w-full px-3 py-1.5 min-h-[var(--lg-control-size)] text-body leading-5 outline-none surface-input"
            placeholder={t('kanban.descriptionPlaceholder')}
            minRows={3}
            maxHeight={180}
          />
          {editDesc && (
            <div className="p-2 border border-[var(--color-border)] rounded surface-inset">
              <p className="text-caption text-text-tertiary mb-0.5">{t('kanban.preview')}</p>
              <div className="text-caption prose prose-sm max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{editDesc}</ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}

// --- 拖拽时的覆盖卡片 ---
function TaskCardOverlay({ task }: { task: Task }): ReactNode {
  return (
    <div className="p-3 surface-elevated rounded-[var(--radius-md)] shadow-lg rotate-2 scale-105">
      <p className="text-body text-text">{task.title}</p>
    </div>
  );
}

// --- 完成对话框 ---
function CompleteDialog({
  task,
  onConfirm,
  onCancel,
  onOnlyComplete,
}: {
  task: Task;
  onConfirm: (logContent: string) => void;
  onCancel: () => void;
  onOnlyComplete: () => void;
}): ReactNode {
  const { t } = useI18n();
  const [logContent, setLogContent] = useState(() =>
    t('kanban.completeLogDefault', { title: task.title }),
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      onConfirm(logContent);
    }
    if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      title={t('kanban.completeTitle')}
      footer={
        <>
          <Button variant="glass" onClick={onCancel}>
            {t('common.skip')}
          </Button>
          <Button variant="filled" onClick={() => onConfirm(logContent)}>
            {t('kanban.completeSubmit')}
          </Button>
          <Button variant="glass" onClick={onOnlyComplete}>
            {t('kanban.completeOnly')}
          </Button>
        </>
      }
    >
      <p className="text-body text-text-secondary mb-4">{t('kanban.completePrompt')}</p>
      <AutoGrowTextarea
        ref={inputRef}
        aria-label={t('kanban.completePrompt')}
        value={logContent}
        onChange={(e) => setLogContent(e.target.value)}
        onKeyDown={handleKeyDown}
        className="w-full px-3 py-1.5 min-h-[var(--lg-control-size)] text-body leading-5 outline-none surface-input"
        minRows={3}
        maxHeight={180}
      />
    </Modal>
  );
}

// --- 主看板页面 ---
function KanbanPage(): ReactNode {
  const {
    tasks,
    fetchTasks,
    addTask,
    updateTask,
    deleteTask,
    completeTask,
    completeTaskOnly,
    reorderTasks,
  } = useTaskStore(
    useShallow((s) => ({
      tasks: s.tasks,
      fetchTasks: s.fetchTasks,
      addTask: s.addTask,
      updateTask: s.updateTask,
      deleteTask: s.deleteTask,
      completeTask: s.completeTask,
      completeTaskOnly: s.completeTaskOnly,
      reorderTasks: s.reorderTasks,
    })),
  );
  const toast = useToast();
  const { t } = useI18n();
  const setDraftScrollNode = useRubberBandScroll();
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskDate, setNewTaskDate] = useState('');
  const [showDescInput, setShowDescInput] = useState(false);
  const [draftInput, setDraftInput] = useState('');
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [pendingComplete, setPendingComplete] = useState<Task | null>(null);
  const [localTasks, setLocalTasks] = useState<Task[]>([]);
  const [draftOpen, setDraftOpen] = useState(() => {
    const saved = localStorage.getItem('kanban:draftOpen');
    return saved !== null ? saved === 'true' : true;
  });
  // 已完成列折叠状态：默认收起（只展示前 DONE_PREVIEW_COUNT 条）
  const [doneOpen, setDoneOpen] = useState(
    () => localStorage.getItem('kanban:doneOpen') === 'true',
  );
  const [previewDesc, setPreviewDesc] = useState(false);
  const [loading, setLoading] = useState(true);

  /** 手动切换已完成列折叠：写入 localStorage 持久化（拖拽自动展开不写入） */
  const toggleDoneOpen = (): void => {
    const next = !doneOpen;
    setDoneOpen(next);
    localStorage.setItem('kanban:doneOpen', String(next));
  };

  useEffect(() => {
    fetchTasks().finally(() => setLoading(false));
  }, [fetchTasks]);

  // 渲染期派生：store 中的 tasks 变化时同步本地副本（原为 useEffect 内同步 setState）
  // 哨兵初始值 null：确保首次渲染时也会把 store 缓存同步进 localTasks（否则缓存命中时首屏空白）
  const [prevTasks, setPrevTasks] = useState<Task[] | null>(null);
  if (prevTasks !== tasks) {
    setPrevTasks(tasks);
    setLocalTasks(tasks);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const getColumnTasks = (columnId: DroppableId): Task[] =>
    localTasks.filter((t) => t.status === columnId).sort((a, b) => a.position - b.position);

  const findTaskColumn = (taskId: number | string): DroppableId | null => {
    const task = localTasks.find((t) => t.id === taskId);
    return (task?.status as DroppableId) || null;
  };

  const handleAddTask = async (): Promise<void> => {
    if (!newTaskTitle.trim()) return;
    const createdAt = newTaskDate
      ? `${newTaskDate} ${new Date().toTimeString().slice(0, 8)}`
      : undefined;
    await addTask(newTaskTitle.trim(), newTaskDesc.trim() || undefined, undefined, createdAt);
    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskDate('');
    setShowDescInput(false);
  };

  const handleAddDraft = async (): Promise<void> => {
    if (!draftInput.trim()) return;
    await addTask(draftInput.trim(), undefined, 'draft');
    setDraftInput('');
  };

  const handleDragStart = (event: DragStartEvent): void => {
    const task = localTasks.find((t) => t.id === event.active.id);
    setActiveTask(task || null);
    // 拖拽已完成列任务时自动展开折叠区，保证隐藏区域可作为拖放目标（仅改内存状态，不写 localStorage）
    if (task?.status === 'done' && !doneOpen) setDoneOpen(true);
  };

  const handleDragOver = (event: DragOverEvent): void => {
    const { active, over } = event;
    if (!over) return;

    const activeId = active.id as number;
    const overId = over.id;

    // 判断 "over" 元素属于哪一列
    let overColumn: DroppableId | null = null;
    if (ALL_DROPPABLE_IDS.includes(overId as DroppableId)) {
      // 直接落在列容器上
      overColumn = overId as DroppableId;
    } else {
      // 落在任务卡片上 —— 找到该任务所属的列
      overColumn = findTaskColumn(overId as number);
    }

    if (!overColumn) return;

    // 拖拽经过已完成列时同样自动展开，避免落入不可见区域（仅改内存状态）
    if (overColumn === 'done' && !doneOpen) setDoneOpen(true);

    const activeTaskItem = localTasks.find((t) => t.id === activeId);
    if (!activeTaskItem || activeTaskItem.status === overColumn) return;

    // 乐观更新：先把任务移动到新列
    setLocalTasks((prev) =>
      prev.map((t) => (t.id === activeId ? { ...t, status: overColumn! } : t)),
    );
  };

  const handleDragEnd = async (event: DragEndEvent): Promise<void> => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) {
      // 拖拽被取消 —— 回滚
      setLocalTasks(tasks);
      return;
    }

    const activeId = active.id as number;
    const task = localTasks.find((t) => t.id === activeId);
    if (!task) return;

    // 确定目标列
    let targetColumn: DroppableId = task.status as DroppableId;
    if (ALL_DROPPABLE_IDS.includes(over.id as DroppableId)) {
      targetColumn = over.id as DroppableId;
    } else {
      const overTask = localTasks.find((t) => t.id === over.id);
      if (overTask) targetColumn = overTask.status as DroppableId;
    }

    // 若移动到"完成"，弹出完成对话框
    const originalTask = tasks.find((t) => t.id === activeId);
    if (targetColumn === 'done' && originalTask?.status !== 'done') {
      // 只弹出对话框，不触发彩纸屑
      setPendingComplete({ ...task, status: 'done' });
      return;
    }

    // 列内重新排序
    const columnTasks = localTasks
      .filter((t) => t.status === targetColumn)
      .sort((a, b) => a.position - b.position);

    const oldIndex = columnTasks.findIndex((t) => t.id === activeId);
    const overIndex = columnTasks.findIndex((t) => t.id === over.id);

    if (oldIndex !== -1 && overIndex !== -1 && oldIndex !== overIndex) {
      const reordered = arrayMove(columnTasks, oldIndex, overIndex);
      await reorderTasks(
        reordered.map((t) => t.id),
        targetColumn,
      );
    } else {
      const ids = columnTasks.map((t) => t.id);
      await reorderTasks(ids, targetColumn);
    }
  };

  // ✅ 确认完成 → 触发彩纸屑
  const handleComplete = async (logContent: string): Promise<void> => {
    if (!pendingComplete) return;
    await completeTask(pendingComplete.id, logContent);

    // 🎊 彩纸屑庆祝 —— 颜色取自主题分类色板 token（亮/暗主题各自一档）
    confetti({
      particleCount: 120,
      spread: 70,
      origin: { y: 0.6 },
      colors: readCatColors(),
    });

    setPendingComplete(null);
    toast.success(t('kanban.completedToast'));
  };

  const handleCompleteOnly = async (): Promise<void> => {
    if (!pendingComplete) return;
    await completeTaskOnly(pendingComplete.id);
    setPendingComplete(null);
    toast.success(t('kanban.completedOnlyToast'));
  };

  // 跳过 → 不触发纸屑
  const handleCancelComplete = async (): Promise<void> => {
    setPendingComplete(null);
    await fetchTasks();
  };

  const handleSetDue = async (id: number, date: string | null): Promise<void> => {
    await updateTask(id, { due_date: date });
  };

  const handleUpdate = async (
    id: number,
    updates: { title?: string; description?: string },
  ): Promise<void> => {
    await updateTask(id, updates);
  };

  const handleDelete = async (id: number): Promise<void> => {
    await deleteTask(id);
  };

  // 键盘/菜单换列：拖拽的单指针替代路径（WCAG 2.5.7）。
  // 目标为 done 时复用拖拽的同一个完成对话框，保证两条路径行为一致。
  const handleMove = async (id: number, target: ColumnId): Promise<void> => {
    const task = localTasks.find((t) => t.id === id) ?? tasks.find((t) => t.id === id);
    if (!task || task.status === target) return;
    if (target === 'done') {
      setPendingComplete({ ...task, status: 'done' });
      return;
    }
    await updateTask(id, { status: target });
  };

  const draftTasks = getColumnTasks('draft');

  // 骨架屏状态
  if (loading && localTasks.length === 0) {
    return (
      <div className="flex gap-4 overflow-hidden p-4">
        <div className="flex-1 min-w-0">
          <div className="mb-6">
            <SkeletonRect className="w-full h-10 rounded-lg" />
          </div>
          <div className="grid grid-cols-3 gap-4">
            {COLUMNS.map((col) => (
              <div key={col.id} className="min-h-50">
                <div className={`flex items-center gap-2 mb-3 pb-2 border-b-2 ${col.color}`}>
                  <SkeletonLine width="4rem" height="0.875rem" />
                </div>
                <div className="space-y-2">
                  {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="surface-card rounded-[var(--radius-md)] p-3 space-y-2">
                      <SkeletonLine width={`${60 + i * 10}%`} height="0.875rem" />
                      <SkeletonLine width={`${40 + i * 8}%`} height="0.625rem" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="shrink-0 w-56 border-l border-[var(--color-border)] rounded-lg">
          <div className="px-3 py-3 border-b border-[var(--color-border)]">
            <SkeletonLine width="5rem" height="0.875rem" />
          </div>
          <div className="px-3 py-2">
            <SkeletonRect className="w-full h-8 rounded" />
          </div>
          <div className="px-3 space-y-1.5">
            {Array.from({ length: 2 }, (_, i) => (
              <div key={i} className="surface-card rounded-[var(--radius-md)] p-3">
                <SkeletonLine width={`${70 + i * 10}%`} height="0.875rem" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      modifiers={[restrictToWindowEdges]}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col gap-4 overflow-hidden p-4">
        {/* 顶部工具区：新增任务输入、添加按钮与草稿箱折叠三件合一 */}
        <Toolbar
          aria-label={t('kanban.newTask')}
          items={[
            <Input
              key="title"
              value={newTaskTitle}
              onValueChange={(next) => setNewTaskTitle(next)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleAddTask()}
              onFocus={() => setShowDescInput(true)}
              placeholder={t('kanban.newTask')}
              aria-label={t('kanban.taskTitle')}
              className="flex-1"
            />,
            'spacer',
            [
              {
                label: t('common.add'),
                icon: (
                  <span className="flex items-center gap-1.5">
                    <Plus size={15} />
                    {t('common.add')}
                  </span>
                ),
                onSelect: handleAddTask,
              },
            ],
            <Tooltip
              key="draft-toggle"
              label={draftOpen ? t('kanban.collapseDrafts') : t('kanban.expandDrafts')}
            >
              <Button
                variant="glass"
                aria-label={draftOpen ? t('kanban.collapseDrafts') : t('kanban.expandDrafts')}
                icon={draftOpen ? <ChevronRight /> : <ChevronLeft />}
                onClick={() => {
                  const next = !draftOpen;
                  setDraftOpen(next);
                  localStorage.setItem('kanban:draftOpen', String(next));
                }}
              />
            </Tooltip>,
          ]}
        />
        {showDescInput && (
          <FadeIn className="mt-2 flex gap-2">
            <Input
              value={newTaskDesc}
              onValueChange={(next) => setNewTaskDesc(next)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
              placeholder={t('kanban.newDescription')}
              aria-label={t('kanban.newDescription')}
              className="flex-1"
            />
            <Input
              type="date"
              value={newTaskDate}
              onValueChange={(next) => setNewTaskDate(next)}
              aria-label={t('kanban.dueDate')}
            />
          </FadeIn>
        )}

        <div className="flex gap-4 flex-1 min-h-0 overflow-hidden">
          {/* 主看板区域 */}
          <div className="flex-1 min-w-0">
            {/* 看板 */}
            <div className="grid grid-cols-3 gap-4">
              {COLUMNS.map((col) => {
                const columnTasks = getColumnTasks(col.id);
                // 已完成列：默认只展示前 DONE_PREVIEW_COUNT 条，其余折叠（仅 done 列生效）
                const isDoneColumn = col.id === 'done';
                const visibleTasks = isDoneColumn
                  ? columnTasks.slice(0, DONE_PREVIEW_COUNT)
                  : columnTasks;
                const hiddenTasks = isDoneColumn ? columnTasks.slice(DONE_PREVIEW_COUNT) : [];
                const hiddenCount = hiddenTasks.length;
                const collapsible = isDoneColumn && hiddenCount > 0;
                // 折叠时对可见列表尾部施加渐隐遮罩，溶入页面背景（CSS 变量自动适配暗色模式）
                const fadeMask =
                  collapsible && !doneOpen
                    ? 'linear-gradient(to bottom, black calc(100% - 56px), transparent 100%)'
                    : undefined;
                return (
                  <div key={col.id} className="min-h-50">
                    <div className={`flex items-center gap-2 mb-3 pb-2 border-b-2 ${col.color}`}>
                      <h3 className="text-lead font-medium text-text">{t(col.labelKey)}</h3>
                      <span className="text-caption font-medium text-text-secondary bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                        {columnTasks.length}
                      </span>
                    </div>
                    <SortableContext
                      items={columnTasks.map((t) => t.id)}
                      strategy={verticalListSortingStrategy}
                    >
                      <DroppableColumn id={col.id}>
                        {/* 可见卡片列表：折叠态加渐隐遮罩（遮罩只影响视觉，不影响拖拽命中） */}
                        <div
                          className="space-y-2"
                          style={
                            fadeMask
                              ? { maskImage: fadeMask, WebkitMaskImage: fadeMask }
                              : undefined
                          }
                        >
                          {visibleTasks.map((task) => (
                            <SortableTaskCard
                              key={task.id}
                              task={task}
                              onDelete={handleDelete}
                              onSetDue={handleSetDue}
                              onUpdate={handleUpdate}
                              onMove={handleMove}
                            />
                          ))}
                          {columnTasks.length === 0 && (
                            <div className="text-center py-8 text-caption text-text-tertiary">
                              {t('kanban.dropHere')}
                            </div>
                          )}
                        </div>

                        {/* 折叠的其余已完成任务：平滑高度展开 + 级联入场（拖拽中禁用位移动画以免污染测量） */}
                        <AnimatePresence initial={false}>
                          {collapsible && doneOpen && (
                            <motion.div
                              key="done-hidden"
                              className="overflow-hidden"
                              initial={{ height: 0 }}
                              animate={{ height: 'auto' }}
                              exit={{ height: 0 }}
                              transition={{ duration: 0.4, ease: MOTION_EASE }}
                            >
                              <div className="space-y-2 pt-2">
                                {hiddenTasks.map((task, i) => (
                                  <motion.div
                                    key={task.id}
                                    initial={activeTask ? false : { opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{
                                      duration: 0.3,
                                      delay: activeTask ? 0 : Math.min(i * 0.05, 0.35),
                                      ease: MOTION_EASE,
                                    }}
                                  >
                                    <SortableTaskCard
                                      task={task}
                                      onDelete={handleDelete}
                                      onSetDue={handleSetDue}
                                      onUpdate={handleUpdate}
                                      onMove={handleMove}
                                    />
                                  </motion.div>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* 展开/收起按钮：固定插槽位于可见列表与折叠区之后，随高度动画平滑推移，hover 微交互 */}
                        {collapsible && (
                          <div className="mt-2 flex justify-center">
                            <Button
                              variant="glass"
                              size="sm"
                              onClick={toggleDoneOpen}
                              aria-expanded={doneOpen}
                              aria-label={
                                doneOpen
                                  ? t('kanban.doneCollapse')
                                  : t('kanban.doneExpand', { count: hiddenCount })
                              }
                              icon={
                                <ChevronDown
                                  className={`transition-transform duration-300 ${
                                    doneOpen ? 'rotate-180' : ''
                                  }`}
                                />
                              }
                            >
                              {doneOpen
                                ? t('kanban.doneCollapse')
                                : t('kanban.doneExpand', { count: hiddenCount })}
                            </Button>
                          </div>
                        )}
                      </DroppableColumn>
                    </SortableContext>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 草稿箱侧栏 */}
          <div
            className={`shrink-0 border-l border-[var(--color-border)] rounded-lg transition-all flex flex-col ${
              draftOpen ? 'w-56' : 'w-10'
            }`}
          >
            {!draftOpen && (
              <div className="flex flex-col items-center gap-1 pt-3">
                <Archive className="w-4 h-4 text-text-tertiary" />
                <span
                  className="text-caption text-text-tertiary"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  {t('kanban.draftsCollapsed', { count: draftTasks.length })}
                </span>
              </div>
            )}

            {draftOpen && (
              <div className="flex flex-col flex-1 overflow-hidden">
                <div className="flex items-center gap-2 px-3 py-3 border-b border-[var(--color-border)]">
                  <Archive className="w-4 h-4 text-text-tertiary" />
                  <h3 className="text-lead font-medium text-text">{t('kanban.drafts')}</h3>
                  <span className="text-caption font-medium text-text-secondary bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                    {draftTasks.length}
                  </span>
                </div>

                <p className="text-caption text-text-tertiary px-3 py-2">{t('kanban.draftHelp')}</p>

                {/* 草稿输入框 */}
                <div className="px-3 pb-3">
                  <div className="flex gap-1">
                    <Input
                      value={draftInput}
                      onValueChange={(next) => setDraftInput(next)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddDraft()}
                      placeholder={t('kanban.draftPlaceholder')}
                      aria-label={t('kanban.draftPlaceholder')}
                      className="flex-1 min-w-0"
                    />
                    <Tooltip label={t('common.add')} className="shrink-0">
                      <Button
                        icon={<Plus />}
                        aria-label={t('common.add')}
                        onClick={handleAddDraft}
                      />
                    </Tooltip>
                  </div>
                </div>

                {/* 草稿列表 */}
                <SortableContext
                  items={draftTasks.map((t) => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <DroppableColumn id="draft">
                    <div
                      ref={setDraftScrollNode}
                      className="flex-1 overflow-y-auto px-3 space-y-1.5 pb-3"
                    >
                      {draftTasks.map((task) => (
                        <SortableTaskCard
                          key={task.id}
                          task={task}
                          onDelete={handleDelete}
                          onUpdate={handleUpdate}
                          onMove={handleMove}
                        />
                      ))}
                      {draftTasks.length === 0 && (
                        <div className="text-center py-6 text-caption text-text-tertiary">
                          {t('kanban.noDrafts')}
                        </div>
                      )}
                    </div>
                  </DroppableColumn>
                </SortableContext>
              </div>
            )}
          </div>
        </div>
      </div>

      <DragOverlay>{activeTask ? <TaskCardOverlay task={activeTask} /> : null}</DragOverlay>

      {/* 完成对话框 */}
      {pendingComplete && (
        <CompleteDialog
          task={pendingComplete}
          onConfirm={handleComplete}
          onCancel={handleCancelComplete}

          onOnlyComplete={handleCompleteOnly}
        />
      )}
    </DndContext>
  );
}

export default KanbanPage;
