import { useEffect, useRef, useState, useCallback, useMemo, memo, ReactNode } from 'react';
import { runWhenIdle } from '../hooks/useIdleCallback';
import {
  Trash2,
  ClipboardEdit,
  Search,
  X,
  Download,
  Undo2,
  Pencil,
  Check,
  Upload,
  Paperclip,
  FileText,
  Link as LinkIcon,
  Copy,
} from 'lucide-react';
import { Button, Input, Modal, SearchField, Toolbar } from 'glisse';
import { OverlayMenu } from '../components/OverlayMenu';
import { useToast } from '../components/Toast';
import { motion, AnimatePresence } from 'motion/react';
import { Fade, MOTION_EASE } from '../components/Motion';
import { SkeletonLine, SkeletonRect } from '../components/Skeleton';
import { DailySummaryModal } from '../components/DailySummaryModal';
import { useWorkLogStore, SEARCH_LIMIT } from '../stores/worklogStore';
import { useShallow } from 'zustand/react/shallow';
import { useSearchParams } from 'react-router';
import { Highlight } from '../components/common/Highlight';
import {
  AutoGrowTextarea,
  insertLineBreak,
  insertTextAtCursor,
} from '../components/common/AutoGrowTextarea';
import { DatePicker } from '../components/common/DatePicker';
import { EmojiPicker } from '../components/common/EmojiPicker';
import { EmptyState } from '../components/common/EmptyState';
import { Tooltip } from '../components/common/Tooltip';
import { formatDate, formatDateShort, formatTime, groupLogsByDate } from '../lib/dateUtils';
import { useI18n } from '../stores/languageStore';
import type { TranslationKey } from '../lib/i18n';

type Attachment = Awaited<ReturnType<typeof window.api.attachment.list>>[number];

interface PendingAttachment {
  type: 'file' | 'screenshot' | 'link';
  originalName: string;
  filePath?: string;
  base64Data?: string;
  mimeType?: string;
  url?: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function isImageAttachment(att: Attachment): boolean {
  if (att.type === 'screenshot') return true;
  if (att.type === 'file') return (att.mime_type ?? '').startsWith('image/');
  return false;
}

function AttachmentItem({
  att,
  onDelete,
  t,
}: {
  att: Attachment;
  onDelete: () => void;
  t: (key: TranslationKey, values?: Record<string, string | number>) => string;
}): ReactNode {
  return (
    <div className="group/att relative surface-card rounded-[var(--radius-md)] border border-[var(--color-border)] p-2 flex flex-col items-center gap-1 w-24 shrink-0">
      <Button
        destructive
        className="absolute top-1 right-1 opacity-0 group-hover/att:opacity-100 focus-visible:opacity-100 transition-opacity z-10"
        onClick={onDelete}
        aria-label={t('worklog.deleteAttachment')}
        icon={<X />}
      />
      {att.type === 'link' ? (
        <a
          href={att.url || '#'}
          target="_blank"
          rel="noreferrer"
          className="flex flex-col items-center gap-1 w-full"
        >
          <LinkIcon className="w-6 h-6 text-[var(--color-blue-500)]" />
          <span className="text-caption text-text-tertiary text-center line-clamp-2 w-full break-all">
            {att.original_name}
          </span>
        </a>
      ) : isImageAttachment(att) ? (
        <img
          src={`appattachment://${att.stored_path}`}
          alt={att.original_name}
          className="w-20 h-20 object-cover rounded"
          loading="lazy"
        />
      ) : (
        <div className="flex flex-col items-center gap-1">
          <FileText className="w-6 h-6 text-text-tertiary" />
          <span className="text-caption text-text-tertiary text-center line-clamp-2 w-full break-all">
            {att.original_name}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * 瀑布流布局 Hook
 *
 * 使用 JavaScript 将卡片分配到最短列，实现真正的 Pinterest 风格瀑布流。
 * - 响应式：通过 ResizeObserver 检测容器宽度，自动切换列数
 * - 高度感知：通过测量实际渲染高度来分配卡片，而非估算
 * - 平滑过渡：列数变化时通过 key 过渡保持视觉连贯
 */

/** 日期组条目的类型 */
type DateEntry = [string, { id: number; created_at: string; content: string; category: string }[]];

/**
 * 卡片估算高度：表头 + 每条日志行的高度 + padding
 * 用于首次渲染和未测量时的 fallback
 */
function estimateCardHeight(logCount: number): number {
  // 表头(20px) + mb-2(8px) + 每条日志(36px含gap) + p-4(32px) + mb-4(16px)
  return 40 + logCount * 36 + 32 + 16;
}

/** 用贪婪算法将条目分配到最短列 */
function distributeToColumns(
  entries: DateEntry[],
  columnCount: number,
  heightMap: Map<string, number>,
): DateEntry[][] {
  const cols: DateEntry[][] = Array.from({ length: columnCount }, () => []);
  const colHeights = Array(columnCount).fill(0);

  for (const entry of entries) {
    const [dateKey, logs] = entry;
    const h = heightMap.get(dateKey) ?? estimateCardHeight(logs.length);
    // 找到最短的列
    let shortestIdx = 0;
    let shortestH = colHeights[0];
    for (let i = 1; i < columnCount; i++) {
      if (colHeights[i] < shortestH) {
        shortestH = colHeights[i];
        shortestIdx = i;
      }
    }
    cols[shortestIdx].push(entry);
    colHeights[shortestIdx] += h;
  }

  return cols;
}

function MasonryLayout({
  entries,
  renderCard,
  exitingDateKeys,
}: {
  entries: DateEntry[];
  renderCard: (dateKey: string, logs: DateEntry[1], index: number) => ReactNode;
  /** 待退场的日期分组：对应卡片移除时播放整卡塌陷动画（其余移除保持瞬时，避免列重排闪动） */
  exitingDateKeys: Set<string>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [columnCount, setColumnCount] = useState(1);
  // 记录每个日期组的实际渲染高度
  const [heightMap, setHeightMap] = useState<Map<string, number>>(new Map());
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  // 每张卡片的 ResizeObserver（与 cardRefs 同键）：注册时 observe，注销时 disconnect
  const cardObservers = useRef<Map<string, ResizeObserver>>(new Map());

  // 通过 ResizeObserver 检测容器宽度，决定列数
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateColumnCount = (): void => {
      const width = container.getBoundingClientRect().width;
      // >= 768px 双列，>= 1280px 三列
      if (width >= 1280) {
        setColumnCount(3);
      } else if (width >= 768) {
        setColumnCount(2);
      } else {
        setColumnCount(1);
      }
    };

    updateColumnCount();
    const observer = new ResizeObserver(updateColumnCount);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // 单张卡片高度变化回调：增量写入 heightMap。
  // 仅在高度值实际变化时才产生新状态（跨列移动后重挂载测得相同高度时直接返回原引用），
  // 防止 测量 → 重排 → 再测量 的震荡循环
  const applyCardHeight = useCallback((dateKey: string, height: number): void => {
    setHeightMap((prev) => {
      if (prev.get(dateKey) === height) return prev;
      const next = new Map(prev);
      next.set(dateKey, height);
      return next;
    });
  }, []);

  // 分配卡片到各列
  const columns = useMemo(
    () => distributeToColumns(entries, columnCount, heightMap),
    [entries, columnCount, heightMap],
  );

  // 注册卡片：对所有卡片使用同一份稳定的 ref 回调（避免父级每次渲染都触发 ref 注销/重建观察器），
  // 日期组通过 data-date-key 属性识别。
  // 挂载时创建并 observe 该卡片的 ResizeObserver（初始回调即完成首屏测量，无需定时器；
  // 展开日志、附件变化等引起的高度变化也会触发回调，覆盖原 heightTrigger 场景）。
  // 跨列移动时 React 会先以 null 注销、再以新元素重新注册：重新注册时把同一观察器换挂到
  // 新元素（先 unobserve 旧元素）；真正卸载时在微任务中统一清扫已脱离文档的卡片
  const handleCardRef = useCallback(
    (el: HTMLDivElement | null) => {
      if (el) {
        const dateKey = el.dataset.dateKey;
        if (!dateKey) return;
        const prev = cardRefs.current.get(dateKey);
        cardRefs.current.set(dateKey, el);
        let observer = cardObservers.current.get(dateKey);
        if (!observer) {
          observer = new ResizeObserver(() => {
            const target = cardRefs.current.get(dateKey);
            if (!target) return;
            applyCardHeight(dateKey, target.getBoundingClientRect().height);
          });
          cardObservers.current.set(dateKey, observer);
        } else if (prev && prev !== el) {
          // 跨列移动：解除旧元素，观察器只保留新元素
          observer.unobserve(prev);
        }
        // 同一元素重复 observe 为幂等操作，不会重复触发回调
        observer.observe(el);
      } else {
        // 共用回调在注销时拿不到具体元素，且 null 可能发生在 DOM 移除之前；
        // 延迟到微任务（本次提交的 DOM 增删已全部完成）统一断开并移除
        // 已脱离文档的卡片观察器。幂等：重复清扫或已被重新注册的卡片不受影响
        queueMicrotask(() => {
          cardRefs.current.forEach((node, key) => {
            if (node.isConnected) return;
            cardRefs.current.delete(key);
            cardObservers.current.get(key)?.disconnect();
            cardObservers.current.delete(key);
          });
        });
      }
    },
    [applyCardHeight],
  );

  return (
    <div ref={containerRef} className="w-full">
      <div
        className="flex gap-4 items-start"
        style={{ flexDirection: columnCount === 1 ? 'column' : 'row' }}
      >
        {columns.map((colEntries, colIdx) => (
          <div
            key={`col-${colIdx}`}
            className="flex flex-col gap-4 min-w-0"
            style={{ flex: columnCount === 1 ? 'none' : '1 1 0%' }}
          >
            {/* AnimatePresence：最后一条日志被删导致整卡移除时，先播放整卡塌陷退场再卸载 */}
            <AnimatePresence initial={false}>
              {colEntries.map(([dateKey, dateLogs], cardIdx) => (
                <motion.div
                  key={dateKey}
                  ref={handleCardRef}
                  data-date-key={dateKey}
                  // 仅删除流程标记的卡片有 exit：列重排/搜索结果变化等移除保持瞬时，
                  // 避免卡片在新旧列同时出现的幽灵残影
                  exit={
                    exitingDateKeys.has(dateKey)
                      ? {
                          opacity: 0,
                          height: 0,
                          paddingTop: 0,
                          paddingBottom: 0,
                          marginTop: 0,
                          overflow: 'hidden',
                          transition: { duration: 0.3, ease: MOTION_EASE },
                        }
                      : undefined
                  }
                  className="surface-card p-4 break-inside-avoid"
                  style={{
                    // 屏外日期卡片跳过渲染/布局，contain-intrinsic-size 提供占位高度
                    // （auto 关键字会记住已渲染的真实尺寸，滚动回时无闪烁）
                    contentVisibility: 'auto',
                    containIntrinsicSize: `auto ${estimateCardHeight(dateLogs.length)}px`,
                  }}
                >
                  {renderCard(dateKey, dateLogs, cardIdx)}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 附件列表未加载时的共享空数组，避免每次渲染新建引用导致 memo 失效 */
const EMPTY_ATTS: Attachment[] = [];

interface LogEntryProps {
  log: DateEntry[1][number];
  atts: Attachment[];
  expanded: boolean;
  editing: boolean;
  deleting: boolean;
  editContent: string;
  editCategory: string;
  editDate: string;
  setEditContent: (v: string) => void;
  setEditCategory: (v: string) => void;
  setEditDate: (v: string) => void;
  /** 搜索关键词：非空时内容做命中高亮（memo 依赖此 prop 刷新高亮） */
  query: string;
  /** 键盘导航选中态：为 true 时显示明显选中样式 */
  active: boolean;
  /** 是否为最近新增的日志：为 true 时播放插入 + 高亮动画 */
  justAdded: boolean;
  /** 界面语言：变化时使 memo 重新渲染（替代旧的 key 拼接方案） */
  lang: string;
  t: (key: TranslationKey, values?: Record<string, string | number>) => string;
  onToggleExpand: (id: number) => void;
  onStartEdit: (log: DateEntry[1][number]) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: (id: number) => void;
  onSetDeleting: (id: number | null) => void;
  onDeleteAttachment: (logId: number, attId: number) => void;
}

/**
 * 单条日志条目（React.memo 化）：
 * 输入、搜索等页面级状态变化时，属性未变的条目跳过重渲染。
 */
const LogEntry = memo(function LogEntry({
  log,
  atts,
  expanded,
  editing,
  deleting,
  editContent,
  editCategory,
  editDate,
  setEditContent,
  setEditCategory,
  setEditDate,
  query,
  active,
  justAdded,
  t,
  onToggleExpand,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  onSetDeleting,
  onDeleteAttachment,
}: LogEntryProps): ReactNode {
  const attCount = atts.length;
  const toast = useToast();
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(log.content);
      toast.success(t('worklog.copied'));
    } catch {
      toast.error(t('worklog.copyError'));
    }
  }, [log.content, t, toast]);
  return (
    <>
      <motion.div
        variants={{
          // 新插入的日志：从上方滑入 + 淡入，落位后由高亮层承接
          hidden: justAdded ? { opacity: 0, y: -14 } : { opacity: 0, y: 8 },
          show: justAdded
            ? { opacity: 1, y: 0, transition: { duration: 0.35, ease: MOTION_EASE } }
            : { opacity: 1, y: 0, transition: { duration: 0.25 } },
          // 删除退场：向下塌陷收起，AnimatePresence 等动画结束后才移除 DOM
          exit: {
            opacity: 0,
            height: 0,
            paddingTop: 0,
            paddingBottom: 0,
            marginTop: 0,
            overflow: 'hidden',
            transition: { duration: 0.28, ease: MOTION_EASE },
          },
        }}
        data-log-id={log.id}
        className={`group relative flex items-center justify-between py-2 px-3 overflow-hidden rounded-[var(--radius-md)] surface-card transition-all hover:shadow-md ${
          active
            ? 'ring-2 ring-[var(--color-blue-500)]/70 bg-[var(--color-blue-50)] dark:bg-[var(--color-blue-900)]/30'
            : ''
        }`}
      >
        {/* 新增高亮：一层蓝色光晕从有到无地消散，提示「这条是刚写入的」 */}
        {justAdded && (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[var(--radius-md)] bg-[var(--color-blue-500)]"
            initial={{ opacity: 0.18 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
          />
        )}
        <>
          <div className="flex-1 mr-4 flex items-center gap-2 min-w-0">
            <span className="text-text break-all whitespace-pre-wrap leading-relaxed">
              {query ? (
                <Highlight text={log.content} query={query} className="whitespace-pre-wrap" />
              ) : (
                log.content
              )}
            </span>
            {log.category && (
              <span className="text-caption leading-4 px-1.5 py-0.5 rounded-full bg-[var(--color-blue-100)] dark:bg-[var(--color-blue-900)]/40 text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)] whitespace-nowrap shrink-0 self-center">
                {log.category}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {attCount > 0 && (
              <Tooltip label={t('worklog.viewAttachments')}>
                <Button
                  variant="glass"
                  aria-label={t('worklog.viewAttachments')}
                  onClick={() => onToggleExpand(log.id)}
                  icon={<Paperclip />}
                >
                  <span>{attCount}</span>
                </Button>
              </Tooltip>
            )}
            <span className="text-caption text-text-tertiary">{formatTime(log.created_at)}</span>
            {deleting ? (
              <div className="flex items-center gap-1">
                <Button destructive onClick={() => onDelete(log.id)}>
                  {t('common.confirm')}
                </Button>
                <Button variant="glass" onClick={() => onSetDeleting(null)}>
                  {t('common.cancel')}
                </Button>
              </div>
            ) : (
              <>
                <Tooltip label={t('worklog.copy')}>
                  <Button
                    variant="glass"
                    aria-label={t('worklog.copy')}
                    onClick={(e) => {
                      // 先完成剪贴板写入再释放焦点：blur 会让文档失去焦点导致 writeText 失败；
                      // 写完后释放焦点避免按钮残留焦点环，键盘触发保留可见焦点。
                      const isMouse = e.detail > 0;
                      const target = e.currentTarget;
                      void handleCopy().finally(() => {
                        if (isMouse) target.blur();
                      });
                    }}
                    icon={<Copy />}
                  />
                </Tooltip>
                <OverlayMenu
                  aria-label={t('common.actions')}
                  items={[
                    {
                      label: t('worklog.editAria'),
                      icon: <Pencil />,
                      onSelect: () => onStartEdit(log),
                    },
                    {
                      label: t('worklog.copy'),
                      icon: <Copy />,
                      onSelect: handleCopy,
                    },
                    {
                      label: t('worklog.deleteAria'),
                      icon: <Trash2 />,
                      destructive: true,
                      onSelect: () => onSetDeleting(log.id),
                    },
                  ]}
                />
              </>
            )}
          </div>
        </>
      </motion.div>

      {/* 编辑工作日志：glisse Modal（原行内编辑已迁移，行保持常显） */}
      {editing && (
        <Modal
          open
          onOpenChange={(next) => {
            if (!next) onCancelEdit();
          }}
          title={t('worklog.editAria')}
          footer={
            <>
              {editContent.length > 0 && (
                <span className="worklog-input-stats mr-auto self-center text-caption tabular-nums text-text-tertiary">
                  {t('worklog.inputStats', {
                    lines: editContent.split('\n').length,
                    chars: Array.from(editContent).length,
                  })}
                </span>
              )}
              <Modal.Close icon={<X />}>{t('common.cancel')}</Modal.Close>
              <Button variant="filled" icon={<Check />} onClick={onSaveEdit}>
                {t('worklog.editSave')}
              </Button>
            </>
          }
        >
          <div className="space-y-2.5">
            <AutoGrowTextarea
              value={editContent}
              aria-label={t('worklog.inputAria')}
              onChange={(e) => setEditContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                // 与 Excel 一致：Alt+Enter 显式插入换行，Enter 保存，Esc 取消
                if (e.key === 'Enter' && e.altKey) {
                  insertLineBreak(e, editContent, setEditContent);
                  return;
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onSaveEdit();
                }
                if (e.key === 'Escape') onCancelEdit();
              }}
              minRows={3}
              maxHeight={Number.POSITIVE_INFINITY}
              className="w-full px-3 py-1.5 min-h-[var(--lg-control-size)] text-body leading-5 outline-none surface-input "
              autoFocus
            />
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="text"
                value={editCategory}
                onValueChange={(next) => setEditCategory(next)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSaveEdit();
                  if (e.key === 'Escape') onCancelEdit();
                }}
                placeholder="#tag"
                aria-label={t('worklog.categoryLabel')}
                className="worklog-edit-tag"
              />
              <DatePicker
                value={editDate}
                onChange={setEditDate}
                ariaLabel={t('worklog.editDateAria')}
              />
              <span className="text-caption text-text-tertiary hidden sm:inline">
                {t('worklog.editHint')}
              </span>
            </div>
          </div>
        </Modal>
      )}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="ml-3 mt-1 mb-2 pl-3 border-l-2 border-[var(--color-border)]">
              {atts.length === 0 ? (
                <p className="text-caption text-text-tertiary py-1">{t('worklog.noAttachments')}</p>
              ) : (
                <div className="flex flex-wrap gap-2 py-1">
                  {atts.map((att) => (
                    <AttachmentItem
                      key={att.id}
                      att={att}
                      t={t}
                      onDelete={() => onDeleteAttachment(log.id, att.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

function WorkLogPage(): ReactNode {
  const {
    logs,
    fetchLogs,
    loadMore,
    hasMore,
    addLog,
    deleteLog,
    undoDelete,
    dismissUndo,
    lastDeleted,
    searchLogs,
    clearSearch,
    searchKeyword,
    loading,
    updateLog,
  } = useWorkLogStore(
    useShallow((s) => ({
      logs: s.logs,
      fetchLogs: s.fetchLogs,
      loadMore: s.loadMore,
      hasMore: s.hasMore,
      addLog: s.addLog,
      deleteLog: s.deleteLog,
      undoDelete: s.undoDelete,
      dismissUndo: s.dismissUndo,
      lastDeleted: s.lastDeleted,
      searchLogs: s.searchLogs,
      clearSearch: s.clearSearch,
      searchKeyword: s.searchKeyword,
      loading: s.loading,
      updateLog: s.updateLog,
    })),
  );
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  // 键盘导航：当前选中的搜索结果下标（随结果变化重置为 0）
  const [activeIndex, setActiveIndex] = useState(0);
  // 搜索结果变化时把选中项重置为首条：在渲染期以 logs 引用派生，
  // 避免在 effect 中 setState 触发级联渲染（渲染期更新会在同一次提交内完成）
  const [prevLogs, setPrevLogs] = useState(logs);
  if (prevLogs !== logs) {
    setPrevLogs(logs);
    setActiveIndex(0);
  }
  const [shaking, setShaking] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDate, setEditDate] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [expandedLogId, setExpandedLogId] = useState<number | null>(null);
  const [attachmentsByLog, setAttachmentsByLog] = useState<Record<number, Attachment[]>>({});
  // 新增日志插入动画：记录最近新增的日志 id，条目据此播放「上滑插入 + 高亮消散」动画，
  // 动画结束后清空，避免高亮状态常驻
  const [justAddedId, setJustAddedId] = useState<number | null>(null);
  const justAddedTimerRef = useRef(0);
  // 待退场的日期分组：整卡退场需要两阶段渲染（先标记、下一帧再移除数据），
  // AnimatePresence 才能拿到带 exit 的卡片快照
  const [exitingDateKeys, setExitingDateKeys] = useState<Set<string>>(new Set());
  // 卸载时清掉高亮定时器，避免对已卸载组件 setState
  useEffect(() => () => window.clearTimeout(justAddedTimerRef.current), []);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchTimerRef = useRef<number>(0);
  const fetchedIdsRef = useRef<Set<number>>(new Set());
  const toast = useToast();
  const { resolvedLanguage, t } = useI18n();
  // useI18n 的 t 每次渲染返回新函数；包装为引用稳定的版本，
  // 供 memo 化的日志条目与 useCallback 依赖使用，避免每次渲染失效所有条目
  const tRef = useRef(t);
  // 渲染期派生写 ref：语言切换当次渲染 LogEntry 以新 key 重建，子组件在同一次渲染中
  // 经 stableT 读 t，必须当帧拿到新 t（提交后再同步会停留在旧语言直到下次渲染）
  // 必须用惰性初始化 () => t：t 是函数，直接 useState(t) 会被 React 当作初始化器执行，
  // prevT 变成 t() 的返回值（string），与函数 t 永远不等 → 渲染期 setState 死循环抛 #301
  const [prevT, setPrevT] = useState<typeof t>(() => t);
  if (prevT !== t) {
    setPrevT(t);
    // oxlint-disable-next-line react/refs -- 渲染期派生同步：memo 化的 LogEntry 需在语言切换当帧从 stableT 读到新 t，延后到 effect 会停留旧语言一帧
    tRef.current = t;
  }
  const stableT = useCallback(
    (key: TranslationKey, values?: Record<string, string | number>) => tRef.current(key, values),
    [],
  );
  // 编辑/展开相关状态的最新值引用：让 handleEditSave、toggleExpand 保持引用稳定
  const latestRef = useRef({
    editingId,
    editContent,
    editCategory,
    editDate,
    expandedLogId,
    attachmentsByLog,
  });
  // 同上：latestRef 只被事件回调读取，提交后同步即可拿到最新值
  useEffect(() => {
    latestRef.current = {
      editingId,
      editContent,
      editCategory,
      editDate,
      expandedLogId,
      attachmentsByLog,
    };
  });

  // 每日摘要弹窗状态
  const [showDailySummary, setShowDailySummary] = useState(false);

  // 接收全局命令面板经路由参数 ?q= 带入的搜索词（全局面板 → 本页契约）：
  // 写入搜索框 → 立即触发搜索（跳过 300ms 防抖）→ 清理 URL 参数，避免刷新重复触发
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const q = searchParams.get('q')?.trim();
    if (!q) return;
    // oxlint-disable-next-line react/set-state-in-effect -- URL ?q= 是外部输入源，effect 内同步 search state 再触发搜索是刻意的跨系统同步，非渲染派生
    setSearch(q);
    clearTimeout(searchTimerRef.current);
    searchLogs(q);
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    setSearchParams(next, { replace: true });
    searchInputRef.current?.focus();
  }, [searchParams, setSearchParams, searchLogs]);

  useEffect(() => {
    // ?q= 已在上方 effect 中同步触发搜索（searchLogs 先行写入 searchKeyword），
    // 此时跳过默认列表拉取，避免两个请求竞态互相覆盖结果；焦点落在搜索框便于直接 ↑/↓
    if (useWorkLogStore.getState().searchKeyword) {
      searchInputRef.current?.focus();
    } else {
      fetchLogs();
      inputRef.current?.focus();
    }

    // 每日摘要弹窗：先读设置开关，关闭时绝不弹。
    // 本地运行（dev / preview / 未打包 electron）每次进入都弹出，便于反复查看；
    // 只有安装包按天去重。
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      try {
        const enabled = await window.api.settings.get('daily_summary_enabled');
        if (cancelled || enabled === '0') return;
        const today = formatDateShort(new Date());
        const lastShown = localStorage.getItem('daily_summary_last_shown');
        // dev / preview / 本地 electron 启动都算本地运行；只有安装包按天去重。
        // 判定失败时按本地运行处理：宁可多弹一次，也不要静默不弹。
        let packaged = false;
        try {
          packaged = await window.api.app.isPackaged();
        } catch {
          packaged = false;
        }
        const localRun = import.meta.env.DEV || !packaged;
        if (localRun || lastShown !== today) {
          // 延迟弹出，等页面加载完成
          timer = setTimeout(() => setShowDailySummary(true), 800);
        }
      } catch {
        // 设置读取失败时按关闭处理，避免误弹
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [fetchLogs]);

  // 页内空闲时段预取下一页
  useEffect(() => {
    if (!hasMore || searchKeyword || loading || logs.length === 0) return;
    const cancel = runWhenIdle(
      [{ fn: () => useWorkLogStore.getState().prefetchNext(), priority: 1 }],
      { timeout: 3000 },
    );
    return cancel;
  }, [logs.length, hasMore, searchKeyword, loading]);

  // 触底自动加载：观察列表尾部的哨兵元素，进入视口即加载下一页。
  // 依赖变化（hasMore/loading 等）时重建 observer，保证条件满足后仍能触发；
  // 条件不满足或组件卸载时 disconnect，防重复请求由 loading 守卫兜底
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  // 搜索结果列表容器：键盘导航选中项 scrollIntoView 的定位范围
  const listRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!hasMore || searchKeyword) return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver((obsEntries) => {
      if (obsEntries.some((entry) => entry.isIntersecting) && !loading) {
        loadMore();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, searchKeyword, loading, loadMore]);

  // 加载所有可见日志的附件列表，以便显示数量/指示器
  useEffect(() => {
    const ids = logs.map((l) => l.id);
    const toFetch = ids.filter((id) => !fetchedIdsRef.current.has(id));
    if (toFetch.length === 0) return;
    toFetch.forEach((id) => fetchedIdsRef.current.add(id));
    let cancelled = false;
    Promise.all(toFetch.map((id) => window.api.attachment.list(id)))
      .then((results) => {
        if (cancelled) return;
        setAttachmentsByLog((prev) => {
          const next = { ...prev };
          toFetch.forEach((id, i) => {
            next[id] = results[i];
          });
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [logs]);

  const parseCategory = (text: string): { content: string; category: string } => {
    const match = text.match(/#(\S+)\s*/);
    if (match) {
      return { content: text.replace(match[0], '').trim(), category: match[1] };
    }
    return { content: text, category: '' };
  };

  const handleSubmit = async (): Promise<void> => {
    const trimmed = input.trim();
    if (!trimmed) {
      setShaking(true);
      setError(t('worklog.emptyError'));
      setTimeout(() => {
        setShaking(false);
        setError('');
      }, 1500);
      return;
    }

    try {
      const { content, category } = parseCategory(trimmed);
      const log = await addLog(content, category);
      if (pendingAttachments.length > 0) {
        for (const a of pendingAttachments) {
          await window.api.attachment.add(log.id, a);
        }
        const atts = await window.api.attachment.list(log.id);
        setAttachmentsByLog((prev) => ({ ...prev, [log.id]: atts }));
        fetchedIdsRef.current.add(log.id);
      }
      setPendingAttachments([]);
      setInput('');
      // 标记新日志，供条目播放插入动画（上滑插入 + 高亮消散），1.6s 后清除标记
      setJustAddedId(log.id);
      window.clearTimeout(justAddedTimerRef.current);
      justAddedTimerRef.current = window.setTimeout(() => setJustAddedId(null), 1600);
    } catch {
      setError(t('worklog.saveError'));
    }
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    // 输入法组词中的 Enter 用于选字，不能当保存键
    if (e.nativeEvent.isComposing) return;
    // 与 Excel 一致：Alt+Enter 显式插入换行，Enter 保存
    if (e.key === 'Enter' && e.altKey) {
      insertLineBreak(e, input, setInput);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>): Promise<void> => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageItems = Array.from(items).filter((it) => it.type.startsWith('image/'));
    if (imageItems.length === 0) return;
    e.preventDefault();
    let added = false;
    for (const item of imageItems) {
      const file = item.getAsFile();
      if (!file) continue;
      try {
        const base64 = await fileToBase64(file);
        setPendingAttachments((prev) => [
          ...prev,
          {
            type: 'screenshot',
            originalName: file.name || `screenshot-${Date.now()}.png`,
            base64Data: base64,
            mimeType: file.type || 'image/png',
          },
        ]);
        added = true;
      } catch {
        // 忽略无法读取的剪贴板图片
      }
    }
    if (added) toast.success(t('worklog.attachmentAdded'));
  };

  const handlePickFile = async (): Promise<void> => {
    try {
      const picked = await window.api.attachment.pickFile();
      if (!picked || picked.length === 0) return;
      setPendingAttachments((prev) => [
        ...prev,
        ...picked.map((p) => ({ type: 'file' as const, originalName: p.name, filePath: p.path })),
      ]);
      toast.success(t('worklog.attachmentAdded'));
    } catch {
      toast.error(t('worklog.attachmentPickError'));
    }
  };

  const toggleExpand = useCallback(async (id: number): Promise<void> => {
    // 通过 latestRef 读取最新状态，保持回调引用稳定（memo 条目依赖）
    const { expandedLogId: currentExpanded, attachmentsByLog: attsMap } = latestRef.current;
    if (currentExpanded === id) {
      setExpandedLogId(null);
      return;
    }
    setExpandedLogId(id);
    if (!attsMap[id]) {
      try {
        const atts = await window.api.attachment.list(id);
        setAttachmentsByLog((prev) => ({ ...prev, [id]: atts }));
        fetchedIdsRef.current.add(id);
      } catch {
        // 忽略
      }
    }
  }, []);

  const handleDeleteAttachment = useCallback(
    async (logId: number, attId: number): Promise<void> => {
      try {
        await window.api.attachment.delete(attId);
        setAttachmentsByLog((prev) => ({
          ...prev,
          [logId]: (prev[logId] || []).filter((a) => a.id !== attId),
        }));
      } catch {
        toast.error(stableT('worklog.attachmentDeleteError'));
      }
    },
    [stableT, toast],
  );

  const handleSearchChange = (value: string): void => {
    setSearch(value);
    clearTimeout(searchTimerRef.current);
    if (!value.trim()) {
      clearSearch();
      return;
    }
    searchTimerRef.current = window.setTimeout(() => {
      searchLogs(value.trim());
    }, 300);
  };

  const handleClearSearch = (): void => {
    setSearch('');
    clearSearch();
  };

  // 选中项滚入可视区域：block:'nearest' 仅在必要时滚动
  useEffect(() => {
    if (!searchKeyword || logs.length === 0) return;
    const target = logs[Math.min(activeIndex, logs.length - 1)];
    if (!target) return;
    const el = listRef.current?.querySelector(`[data-log-id="${target.id}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, logs, searchKeyword]);

  // 搜索框键盘导航：↑/↓ 循环切换结果、Enter 展开选中项、Esc 清空搜索
  // （选中项随结果变化的重置在上方渲染期派生中完成）
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    // 输入法组词中的按键直接放行，避免与候选选择冲突
    if (e.nativeEvent.isComposing) return;

    if (e.key === 'Escape') {
      // 无搜索内容时不拦截，也不触发多余的列表刷新
      if (search || searchKeyword) {
        e.preventDefault();
        handleClearSearch();
      }
      return;
    }

    // 非搜索态不劫持 ↑/↓，保留输入框默认行为（正常滚动）
    if (!searchKeyword || logs.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % logs.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + logs.length) % logs.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // 打开选中项（复用日志条目的展开行为），无选中则取第一条
      const target = logs[activeIndex] ?? logs[0];
      if (target) toggleExpand(target.id);
    }
  };

  const handleDelete = useCallback(
    async (id: number): Promise<void> => {
      // 两阶段退场：先标记日期分组待退场（本帧卡片仍渲染），
      // 下一帧再移除数据，AnimatePresence 才能取到带 exit 的卡片快照
      const log = useWorkLogStore.getState().logs.find((l) => l.id === id);
      const dateKey = log?.created_at.slice(0, 10);
      if (dateKey) {
        setExitingDateKeys((prev) => new Set(prev).add(dateKey));
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
      try {
        await deleteLog(id);
        toast.success(stableT('worklog.deleted'));
      } finally {
        setDeletingId(null);
        if (dateKey) {
          // 整卡退场动画（约 0.3s）结束后清理标记
          window.setTimeout(() => {
            setExitingDateKeys((prev) => {
              if (!prev.has(dateKey)) return prev;
              const next = new Set(prev);
              next.delete(dateKey);
              return next;
            });
          }, 500);
        }
      }
    },
    [deleteLog, stableT, toast],
  );

  const handleUndo = async (): Promise<void> => {
    await undoDelete();
    toast.success(t('worklog.restored'));
  };

  const handleEditSave = useCallback(async (): Promise<void> => {
    // 编辑状态从 latestRef 读取最新值，保持回调引用稳定
    const {
      editingId: id,
      editContent: content,
      editCategory: category,
      editDate: date,
    } = latestRef.current;
    if (!id) return;
    const trimmedContent = content.trim();
    if (!trimmedContent) return;
    const log = useWorkLogStore.getState().logs.find((l) => l.id === id);
    const timePart = log ? log.created_at.slice(10) : '';
    const newCreatedAt = date ? date + timePart : undefined;
    await updateLog(id, trimmedContent, category.trim(), newCreatedAt);
    setEditingId(null);
    toast.success(stableT('worklog.editSave'));
  }, [updateLog, stableT, toast]);

  const handleEditCancel = useCallback((): void => {
    setEditingId(null);
  }, []);

  // 开始编辑：初始化编辑表单状态（引用稳定，供 memo 条目使用）
  const handleStartEdit = useCallback((log: DateEntry[1][number]): void => {
    setEditingId(log.id);
    setEditContent(log.content);
    setEditCategory(log.category);
    setEditDate(log.created_at.slice(0, 10));
  }, []);

  const handleImport = async () => {
    const result = await window.api.import.logs();
    if (result) {
      const msg =
        result.skipped > 0
          ? t('worklog.importedSkipped', {
              imported: result.imported,
              skipped: result.skipped,
            })
          : t('worklog.imported', { count: result.imported });
      toast.success(msg);
      fetchLogs();
    }
  };

  const grouped = groupLogsByDate(logs);

  return (
    <div className="px-6 py-4">
      {/* 顶部工具行：glisse Toolbar（搜索 + 导入/导出） */}
      {/* 输入区：与工具栏内搜索框同高同圆角（.worklog-input 36px/18px） */}
      <div className="mb-4 flex flex-col gap-3">
        <Toolbar
          aria-label={t('worklog.toolbar')}
          items={[
            <SearchField
              key="search"
              ref={searchInputRef}
              value={search}
              onValueChange={(next) => handleSearchChange(next)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('worklog.searchPlaceholder')}
              aria-label={t('worklog.searchPlaceholder')}
              icon={<Search />}
              className="w-56"
            />,
            'spacer',
            <span key="actions" className="flex items-center gap-2">
              <Button variant="glass" icon={<Upload />} onClick={handleImport}>
                {t('common.import')}
              </Button>
              <OverlayMenu
                aria-label={t('common.export')}
                label={t('common.export')}
                icon={<Download />}
                align="end"
                items={[
                  {
                    label: t('worklog.exportCsv'),
                    onSelect: async () => {
                      const pato = await window.api.export.logs('csv');
                      if (pato) toast.success(t('worklog.exportedCsv'));
                    },
                  },
                  {
                    label: t('worklog.exportMarkdown'),
                    onSelect: async () => {
                      const pato = await window.api.export.logs('markdown');
                      if (pato) toast.success(t('worklog.exportedMarkdown'));
                    },
                  },
                ]}
              />
            </span>,
          ]}
        />

        {/* 输入区 */}
        <div className="worklog-input-wrap w-full">
          <div className="relative">
            <AutoGrowTextarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={t('worklog.inputPlaceholder')}
              aria-label={t('worklog.inputAria')}
              minRows={3}
              maxHeight={180}
              data-loading={loading || undefined}
              className="worklog-input w-full text-body leading-5 outline-none transition-all surface-input"
            />
            {/* 表情与附件按钮固定在输入区右下角，单行时与输入框垂直居中 */}
            <div className="worklog-input-actions absolute flex items-center">
              <EmojiPicker
                ariaLabel={t('worklog.addEmoji')}
                size="sm"
                onSelect={(emoji) => insertTextAtCursor(inputRef.current, input, setInput, emoji)}
              />
              <Tooltip label={t('worklog.addAttachment')}>
                <Button
                  variant="glass"
                  size="sm"
                  type="button"
                  onClick={handlePickFile}
                  aria-label={t('worklog.addAttachment')}
                  icon={<Paperclip />}
                />
              </Tooltip>
            </div>
          </div>
          {/* 字数统计单独占一行，避免长文本末行与统计重叠；空态也保留高度防止输入时跳动 */}
          <div className="worklog-input-stats-row">
            {input.length > 0 && (
              <span className="worklog-input-stats text-caption tabular-nums text-text-tertiary">
                {t('worklog.inputStats', {
                  lines: input.split('\n').length,
                  chars: Array.from(input).length,
                })}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 错误 */}
      {error && <p className="mb-2 text-body text-red-500">{error}</p>}

      {/* 待处理附件 */}
      {pendingAttachments.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {pendingAttachments.map((a, i) => (
            <div
              key={i}
              className="relative surface-card rounded-[var(--radius-md)] border border-[var(--color-border)] p-1.5 flex items-center gap-1.5 w-32"
            >
              <Button
                destructive
                type="button"
                onClick={() => setPendingAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                className="absolute top-0.5 right-0.5 z-10"
                aria-label={t('worklog.deleteAttachment')}
                icon={<X />}
              />
              {a.type === 'screenshot' ? (
                <img
                  src={`data:${a.mimeType || 'image/png'};base64,${a.base64Data}`}
                  alt={a.originalName}
                  className="w-9 h-9 object-cover rounded shrink-0"
                />
              ) : (
                <FileText className="w-5 h-5 text-text-tertiary shrink-0" />
              )}
              <span className="text-caption text-text-tertiary truncate flex-1">
                {a.originalName}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* 搜索信息 */}
      {searchKeyword && (
        <div className="mb-3 mx-auto max-w-3xl text-body text-text-tertiary">
          <Highlight
            text={t('worklog.searchInfo', { keyword: searchKeyword, count: logs.length })}
            query={searchKeyword}
          />
          {logs.length >= SEARCH_LIMIT && (
            <span className="ml-2 text-amber-600 dark:text-amber-400">
              {t('worklog.searchTruncated', { count: SEARCH_LIMIT })}
            </span>
          )}
          <Button variant="glass" className="ml-2" onClick={handleClearSearch}>
            {t('common.clear')}
          </Button>
        </div>
      )}

      {/* 日志列表 */}
      {loading && logs.length === 0 ? (
        <div className="space-y-6">
          {Array.from({ length: 3 }, (_, gi) => (
            <div key={gi} className="surface-card p-4">
              <SkeletonLine width="5rem" height="0.75rem" className="mb-3" />
              <div className="space-y-2">
                {Array.from({ length: 2 + gi }, (_, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between py-2 px-3 rounded-[var(--radius-md)] bg-[var(--color-surface-inset)]"
                  >
                    <div className="flex-1 flex items-center gap-2">
                      <SkeletonLine width={`${60 + i * 8}%`} height="0.875rem" />
                      {i === 0 && <SkeletonLine width="3rem" height="1.25rem" rounded="9999px" />}
                    </div>
                    <SkeletonLine width="3rem" height="0.625rem" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ClipboardEdit className="w-6 h-6" />}
          title={searchKeyword ? t('worklog.noResults') : t('worklog.emptyTitle')}
          description={searchKeyword ? t('worklog.tryOtherKeywords') : t('worklog.emptySubtitle')}
          className="py-16"
        />
      ) : (
        <>
          <div ref={listRef}>
            <MasonryLayout
              entries={Array.from(grouped.entries())}
              exitingDateKeys={exitingDateKeys}
              renderCard={(dateKey, dateLogs, cardIdx) => (
                <>
                  <h3 className="text-lead font-medium text-text-tertiary mb-2">
                    {formatDate(dateKey + 'T00:00:00', resolvedLanguage)}
                  </h3>
                  <motion.div
                    className="space-y-1"
                    initial="hidden"
                    animate="show"
                    variants={{
                      hidden: {},
                      show: {
                        transition: { staggerChildren: 0.04, delayChildren: cardIdx * 0.06 },
                      },
                    }}
                  >
                    {/* AnimatePresence：日志被删除时先播放退场动画，结束才移除 DOM */}
                    <AnimatePresence initial={false}>
                      {dateLogs.map((log) => (
                        <LogEntry
                          // key 不再拼 resolvedLanguage：语言切换改由下方 lang prop 触发 memo 刷新，
                          // 否则 key 变化会让全部行退场 + 重进，闪动严重
                          key={log.id}
                          log={log}
                          atts={attachmentsByLog[log.id] ?? EMPTY_ATTS}
                          expanded={expandedLogId === log.id}
                          editing={editingId === log.id}
                          deleting={deletingId === log.id}
                          // 仅编辑中的行传真值，其余传空串，避免每次按键使所有行 memo 失效
                          editContent={editingId === log.id ? editContent : ''}
                          editCategory={editingId === log.id ? editCategory : ''}
                          editDate={editingId === log.id ? editDate : ''}
                          setEditContent={setEditContent}
                          setEditCategory={setEditCategory}
                          setEditDate={setEditDate}
                          query={searchKeyword}
                          active={!!searchKeyword && logs[activeIndex]?.id === log.id}
                          justAdded={justAddedId === log.id}
                          lang={resolvedLanguage}
                          t={stableT}
                          onToggleExpand={toggleExpand}
                          onStartEdit={handleStartEdit}
                          onSaveEdit={handleEditSave}
                          onCancelEdit={handleEditCancel}
                          onDelete={handleDelete}
                          onSetDeleting={setDeletingId}
                          onDeleteAttachment={handleDeleteAttachment}
                        />
                      ))}
                    </AnimatePresence>
                  </motion.div>
                </>
              )}
            />
          </div>
          {hasMore && !searchKeyword && (
            <div className="text-center py-4">
              {/* 触底自动加载哨兵：进入视口时触发 loadMore，下方按钮保留作兜底 */}
              <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
              <Button variant="glass" onClick={loadMore} disabled={loading}>
                {loading ? t('common.loading') : t('worklog.loadMore')}
              </Button>
            </div>
          )}
        </>
      )}

      {/* 撤销栏：进入上滑淡入、消失下滑淡出 */}
      <AnimatePresence>
        {lastDeleted && (
          <motion.div
            key="undo-bar"
            // x: -50% 承接原 CSS 的居中位移（left-1/2 + translateX(-50%)）
            initial={{ opacity: 0, y: 24, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 24, x: '-50%' }}
            transition={{ duration: 0.25, ease: MOTION_EASE }}
            className="fixed bottom-4 left-1/2 z-40 flex items-center gap-3 px-4 py-2.5 bg-[var(--color-blue-600)] dark:bg-[var(--color-blue-500)] text-white rounded-lg shadow-lg text-body"
          >
            <span>{t('worklog.deletedOne')}</span>
            <Button variant="glass" onClick={handleUndo} icon={<Undo2 />}>
              {t('worklog.undo')}
            </Button>
            <Tooltip label={t('common.cancel')}>
              <Button
                variant="glass"
                aria-label={t('common.cancel')}
                onClick={dismissUndo}
                className="ml-1"
                icon={<X />}
              />
            </Tooltip>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 每日工作摘要弹窗 */}
      {showDailySummary && <DailySummaryModal onClose={() => setShowDailySummary(false)} />}
    </div>
  );
}

export default WorkLogPage;
