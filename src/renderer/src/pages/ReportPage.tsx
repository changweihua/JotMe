import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react';
import {
  Copy,
  RefreshCw,
  AlertCircle,
  FileText,
  Check,
  Pencil,
  Eye,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Save,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import { getDateRange, type DatePreset } from '../lib/dateUtils';
import { translations, type TranslationKey } from '../lib/i18n';
import { Button, Input, SidebarMenuButton, Toolbar, ToolbarTitle } from 'glisse';
import { SegmentedControl } from '../components/SegmentedControl';
import { useToast } from '../components/Toast';
import { useI18n } from '../stores/languageStore';
import { StreamedMarkdown, useStreamChat } from '../components/StreamedMarkdown';
import TTSButtons from '../components/common/TTSButtons';
import { OverlayMenu } from '../components/OverlayMenu';
import { useTTS } from '../hooks/useTTS';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';

interface Report {
  id: number;
  type: string;
  date_from: string;
  date_to: string;
  content: string;
  generated_at: string;
  model_id: string | null;
  model_name: string | null;
  provider: string | null;
}

type Status = 'idle' | 'generating' | 'streaming' | 'success' | 'error' | 'no_data';

interface RangeTask {
  status: string;
  created_at?: string | null;
  completed_at?: string | null;
}

/** 任务按日期范围裁剪：排除草稿箱与范围结束后才创建的任务，已完成任务只保留在范围内完成的 */
function filterTasksForRange<T extends RangeTask>(tasks: T[], from: string, to: string): T[] {
  return tasks.filter((task) => {
    if (task.status === 'draft') return false;
    const createdDate = task.created_at?.slice(0, 10);
    if (createdDate && createdDate > to) return false;
    if (task.status !== 'done') return true;
    const completedDate = task.completed_at?.slice(0, 10);
    return Boolean(completedDate && completedDate >= from && completedDate <= to);
  });
}

type Availability = 'checking' | 'invalid' | { logs: number; tasks: number };

/** 报告风格的稳定标识：与 report_style 的持久化解耦，勾选判断只比较 id */
type StyleId = 'concise' | 'detailed' | 'bullets';

/**
 * 把持久化的 report_style 归一为稳定 id。
 * 该设置存的是显示文本（历史版本按当时语言持久化，中英混存），
 * 因此用两个语言的词典原文做子串匹配，替代原先对显示文本的硬编码中文 includes。
 */
function resolveStyleId(value: string): StyleId | null {
  const v = value.trim().toLowerCase();
  if (!v) return null;
  const candidates: Array<[StyleId, TranslationKey]> = [
    ['concise', 'report.styleConcise'],
    ['detailed', 'report.styleDetailed'],
    ['bullets', 'report.styleBullets'],
  ];
  for (const [id, key] of candidates) {
    if (
      v.includes(translations.zh[key].toLowerCase()) ||
      v.includes(translations.en[key].toLowerCase())
    ) {
      return id;
    }
  }
  return null;
}

function ReportPage(): ReactNode {
  const [preset, setPreset] = useState<DatePreset | 'custom'>('this_week');
  // 初始日期直接由默认预派派生，避免挂载 effect 里同步 setState
  const [dateFrom, setDateFrom] = useState(() => getDateRange('this_week').from);
  const [dateTo, setDateTo] = useState(() => getDateRange('this_week').to);
  const [status, setStatus] = useState<Status>('idle');
  const [reportContent, setReportContent] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<Report[]>([]);
  const [viewingReport, setViewingReport] = useState<Report | null>(null);
  const [activeReport, setActiveReport] = useState<Report | null>(null);
  const [historyOpen, setHistoryOpen] = useState(true);
  // 生成参数：报告风格沿用设置里的 report_style，可直接在页面切换
  const [style, setStyle] = useState('');
  // 所选区间的数据可用量：决定「生成报告」能否点击
  const [availability, setAvailability] = useState<Availability>('checking');
  const toast = useToast();
  const { t } = useI18n();
  const setScrollNode = useRubberBandScroll();
  const {
    content: streamedContent,
    isStreaming,
    error: streamError,
    modelInfo,
    startStream,
    reset: resetStream,
  } = useStreamChat();

  const saveLockRef = useRef(false);
  // 语音播报控制器：切换报告 / 重新生成时停止朗读
  const tts = useTTS();

  // 手动编辑后与已保存报告内容不一致时，即使切回预览也保留未保存提醒
  const hasUnsavedChanges = activeReport !== null && reportContent !== activeReport.content;
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(hasUnsavedChanges);

  // 历史列表加载：稳定引用，供挂载 effect 与保存流程复用
  const loadHistory = useCallback(async (): Promise<void> => {
    const reports = await window.api.report.list(50);
    setHistory(reports);
  }, []);

  const applyPreset = (p: DatePreset | 'custom'): void => {
    setPreset(p);
    // 「自定义」保留当前日期，由用户手动选择区间
    if (p === 'custom') return;
    const range = getDateRange(p);
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  // 读取当前报告风格（设置页同一键），首次进入同步到页面
  useEffect(() => {
    window.api.settings
      .get('report_style')
      .then((value) => {
        if (typeof value === 'string' && value) setStyle(value);
        else setStyle(t('report.styleConcise'));
      })
      .catch(() => setStyle(t('report.styleConcise')));
  }, [t]);

  // 预检所选区间的日志/任务数量：无记录或日期非法时禁用生成
  useEffect(() => {
    if (!dateFrom || !dateTo || dateFrom > dateTo) {
      setAvailability('invalid');
      return;
    }
    let cancelled = false;
    setAvailability('checking');
    (async () => {
      const logs = (await window.api.worklog.byDateRange(dateFrom, dateTo)) ?? [];
      const tasks = await window.api.task.list();
      if (cancelled) return;
      setAvailability({
        logs: logs.length,
        tasks: filterTasksForRange(tasks, dateFrom, dateTo).length,
      });
    })().catch(() => {
      // 预检失败不阻塞生成，交给生成时的 no_data 兜底
      if (!cancelled) setAvailability({ logs: 1, tasks: 0 });
    });
    return () => {
      cancelled = true;
    };
  }, [dateFrom, dateTo]);

  const canGenerate =
    availability !== 'checking' &&
    availability !== 'invalid' &&
    !(availability.logs === 0 && availability.tasks === 0);

  const applyStyle = (value: string): void => {
    setStyle(value);
    void window.api.settings.set('report_style', value).catch(() => {});
  };

  const getReportType = useCallback((): string => {
    if (preset === 'this_week' || preset === 'last_week') return 'weekly';
    if (preset === 'this_month' || preset === 'last_month') return 'monthly';
    if (preset === 'this_quarter') return 'quarterly';
    return 'custom';
  }, [preset]);

  const handleSaveNewReport = useCallback(
    async (content: string, model: typeof modelInfo): Promise<void> => {
      if (saveLockRef.current) return;
      if (!content.trim()) return;
      saveLockRef.current = true;
      try {
        const type = getReportType();
        // 同一日期范围 + 类型已有报告时原地覆盖，避免重新生成把历史堆满重复条目
        const existing = history.find(
          (item) => item.type === type && item.date_from === dateFrom && item.date_to === dateTo,
        );
        const saved = existing
          ? await window.api.report.update(existing.id, content)
          : await window.api.report.create(type, dateFrom, dateTo, content, model);
        if (saved) {
          // 关联刚保存的记录：后续编辑可直接更新这条报告
          setActiveReport(saved);
          toast.success(t('report.saved'));
          await loadHistory();
        } else {
          toast.error(t('report.saveFailed'));
        }
      } catch (err) {
        console.error('Failed to save report:', err);
        toast.error(t('report.saveFailed'));
      } finally {
        saveLockRef.current = false;
      }
    },
    [getReportType, dateFrom, dateTo, history, toast, t, loadHistory],
  );

  // 以下辅助函数把 setState 收敛到组件作用域，effect 只负责在正确时机调度
  const syncStreamingContent = useCallback((content: string): void => {
    setReportContent(content);
  }, []);

  const finishStreaming = useCallback(
    (content: string): void => {
      setReportContent(content);
      setStatus('success');
      void handleSaveNewReport(content, modelInfo);
    },
    [handleSaveNewReport, modelInfo],
  );

  const applyStreamError = useCallback((msg: string): void => {
    setErrorMsg(msg);
    setStatus('error');
  }, []);

  useEffect(() => {
    // 挂载时拉取历史：effect 内异步执行器，避免同步 setState
    async function run(): Promise<void> {
      await loadHistory();
    }
    void run();
  }, [loadHistory]);

  useEffect(() => {
    async function run(): Promise<void> {
      if (status === 'streaming' && streamedContent) {
        syncStreamingContent(streamedContent);
      }
    }
    void run();
  }, [streamedContent, status, syncStreamingContent]);

  useEffect(() => {
    // 流结束后的提交与自动保存：effect 内异步执行器，避免同步 setState
    async function run(): Promise<void> {
      if (status === 'streaming' && !isStreaming && streamedContent) {
        finishStreaming(streamedContent);
      }
    }
    void run();
  }, [isStreaming, status, streamedContent, finishStreaming]);

  useEffect(() => {
    // 流式错误同步为错误态：effect 内异步执行器，避免同步 setState
    async function run(): Promise<void> {
      if ((status === 'streaming' || status === 'generating') && streamError) {
        applyStreamError(streamError);
      }
    }
    void run();
  }, [streamError, status, applyStreamError]);

  const handleGenerate = async (): Promise<void> => {
    if (!dateFrom || !dateTo || dateFrom > dateTo) return;

    tts.stop();
    setStatus('generating');
    setReportContent('');
    setErrorMsg('');
    setViewingReport(null);
    setActiveReport(null);
    resetStream();

    const logs = (await window.api.worklog.byDateRange(dateFrom, dateTo)) ?? [];
    const tasks = await window.api.task.list();
    const filteredTasks = filterTasksForRange(tasks, dateFrom, dateTo);

    // 日志为空但范围内有任务时仍生成（纯任务报告）；两者都没有才算无数据
    if (logs.length === 0 && filteredTasks.length === 0) {
      setStatus('no_data');
      return;
    }

    // 提示词由主进程按 report_language / report_style / system_prompt / report_template 构造，
    // 渲染进程只传结构化数据，确保设置真正进入生成链路。
    try {
      await startStream('', {
        reportContext: {
          dateFrom,
          dateTo,
          logs: logs.map((log: { created_at: string; content: string }) => ({
            content: log.content,
            created_at: log.created_at,
          })),
          tasks: filteredTasks.map((task) => ({
            title: task.title,
            description: task.description || '',
            status: task.status,
            due_date: task.due_date ?? null,
            completed_at: task.completed_at ?? null,
          })),
        },
        usageType: 'report',
      });
      setStatus('streaming');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('report.generatedFallback');
      // 无数据错误的识别改用词典原文比较（原为硬编码中英文案）：
      // zh 取 noRecordsNeedle（主进程 zh 文案「所选时间段内没有工作记录」的公共子串），
      // en 同时比对 noRecordsNeedle 与 noDataTitle 两条词典原文
      if (
        msg.includes(translations.zh['report.noRecordsNeedle']) ||
        msg.includes(translations.en['report.noRecordsNeedle']) ||
        msg.includes(translations.en['report.noDataTitle'])
      ) {
        setStatus('no_data');
      } else {
        setErrorMsg(msg);
        setStatus('error');
      }
    }
  };

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(reportContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success(t('report.copied'));
    } catch {
      toast.error(t('report.copyFailed'));
    }
  };

  const handleViewReport = (report: Report): void => {
    tts.stop();
    setViewingReport(report);
    setActiveReport(report);
    setReportContent(report.content);
    setStatus('success');
    setEditing(false);
  };

  const handleBackToNew = (): void => {
    tts.stop();
    setViewingReport(null);
    setActiveReport(null);
    setReportContent('');
    setStatus('idle');
    setEditing(false);
  };

  const handleSaveReport = async (): Promise<void> => {
    if (!activeReport) return;

    try {
      const updated = await window.api.report.update(activeReport.id, reportContent);
      if (!updated) {
        toast.error(t('report.saveFailed'));
        return;
      }

      setActiveReport(updated);
      if (viewingReport?.id === updated.id) {
        setViewingReport(updated);
      }
      setReportContent(updated.content);
      await loadHistory();
      toast.success(t('report.saved'));
    } catch {
      toast.error(t('report.saveFailed'));
    }
  };

  const formatReportDate = (dateStr: string): string => {
    const d = new Date(dateStr);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const presets: { value: DatePreset | 'custom'; label: string }[] = [
    { value: 'this_week', label: t('report.thisWeek') },
    { value: 'last_week', label: t('report.lastWeek') },
    { value: 'this_month', label: t('report.thisMonth') },
    { value: 'last_month', label: t('report.lastMonth') },
    { value: 'this_quarter', label: t('report.thisQuarter') },
    { value: 'custom', label: t('report.custom') },
  ];

  const isViewingHistory = viewingReport !== null;
  const activeId = viewingReport?.id ?? activeReport?.id;
  // 风格勾选：先归一为稳定 id（不再对显示文本做中文匹配）
  const activeStyleId = resolveStyleId(style);

  return (
    <div className="h-full overflow-hidden px-6 py-4">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5" style={{ height: '100%' }}>
        <div
          className="lg:col-span-3 min-w-0 flex flex-col gap-3 overflow-hidden"
          style={{ height: '100%' }}
        >
          {isViewingHistory && (
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Button variant="glass" onClick={handleBackToNew}>
                &larr; {t('report.backToGenerate')}
              </Button>
              <span className="text-body text-text-secondary">|</span>
              <span className="text-body text-text-secondary dark:text-text-tertiary">
                {viewingReport.date_from} {t('common.to')} {viewingReport.date_to}
              </span>
              <span className="text-caption text-text-tertiary">
                {t('report.generatedAt', { time: formatReportDate(viewingReport.generated_at) })}
              </span>
              {viewingReport.model_name && (
                <span className="text-caption text-text-tertiary bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded-full">
                  {t('report.modelUsed', { model: viewingReport.model_name })}
                </span>
              )}
            </div>
          )}

          {!isViewingHistory && (
            <div className="flex flex-col gap-2.5 shrink-0">
              <Toolbar
                className="w-full"
                aria-label={t('report.aria.generate')}
                items={[
                  <ToolbarTitle
                    key="title"
                    title={t('report.title')}
                    subtitle={t('report.subtitle')}
                  />,
                  'spacer',
                  <OverlayMenu
                    key="style"
                    align="end"
                    aria-label={`${t('report.style')}：${style || t('report.styleConcise')}`}
                    icon={<SlidersHorizontal />}
                    items={[
                      {
                        label: t('report.styleConcise'),
                        icon: activeStyleId === 'concise' ? <Check /> : undefined,
                        onSelect: () => applyStyle(t('report.styleConcise')),
                      },
                      {
                        label: t('report.styleDetailed'),
                        icon: activeStyleId === 'detailed' ? <Check /> : undefined,
                        onSelect: () => applyStyle(t('report.styleDetailed')),
                      },
                      {
                        label: t('report.styleBullets'),
                        icon: activeStyleId === 'bullets' ? <Check /> : undefined,
                        onSelect: () => applyStyle(t('report.styleBullets')),
                      },
                    ]}
                  />,
                  <Button
                    key="generate"
                    variant="filled"
                    onClick={handleGenerate}
                    disabled={!canGenerate || status === 'generating' || status === 'streaming'}
                    loading={status === 'generating' || status === 'streaming'}
                    icon={
                      status === 'generating' || status === 'streaming' ? (
                        <RefreshCw />
                      ) : (
                        <Sparkles />
                      )
                    }
                  >
                    {status === 'generating' || status === 'streaming'
                      ? status === 'streaming'
                        ? t('report.streaming')
                        : t('report.generating')
                      : t('report.generate')}
                  </Button>,
                ]}
              />
              {/* 预设行；「自定义」才额外展开日期区间，避免与预设挤在同一行换行 */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)]/60 pt-2.5">
                <div className="max-w-full overflow-x-auto hide-scrollbar">
                  <SegmentedControl
                    aria-label={t('report.aria.rangePreset')}
                    items={presets.map((p) => ({ value: p.value, label: p.label }))}
                    value={preset}
                    onValueChange={(next) => applyPreset(next as DatePreset | 'custom')}
                  />
                </div>
                <span className="flex-1" />
                <span
                  className={`text-caption tabular-nums ${
                    availability === 'invalid'
                      ? 'text-red-500'
                      : availability !== 'checking' &&
                          availability.logs === 0 &&
                          availability.tasks === 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-text-tertiary'
                  }`}
                >
                  {availability === 'invalid'
                    ? t('report.rangeInvalid')
                    : availability === 'checking'
                      ? '…'
                      : availability.logs === 0 && availability.tasks === 0
                        ? t('report.availEmpty')
                        : `${t('report.availLogs', { count: availability.logs })} · ${t(
                            'report.availTasks',
                            { count: availability.tasks },
                          )}`}
                </span>
              </div>
              {preset === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)]/60 pt-2.5 text-caption text-text-tertiary">
                  <Input
                    type="date"
                    aria-label={t('report.aria.startDate')}
                    value={dateFrom}
                    onValueChange={(next) => setDateFrom(next)}
                    style={{ width: 132 }}
                  />
                  <span>{t('common.to')}</span>
                  <Input
                    type="date"
                    aria-label={t('report.aria.endDate')}
                    value={dateTo}
                    onValueChange={(next) => setDateTo(next)}
                    style={{ width: 132 }}
                  />
                </div>
              )}
            </div>
          )}

          {status === 'no_data' && !isViewingHistory && (
            <div className="text-center py-10 surface-card shrink-0">
              <FileText className="w-10 h-10 mx-auto text-text-secondary mb-3" />
              <p className="text-text-secondary dark:text-text-tertiary font-medium mb-1">
                {t('report.noDataTitle')}
              </p>
              <p className="text-text-tertiary text-body">{t('report.noDataSubtitle')}</p>
            </div>
          )}

          {status === 'error' && !isViewingHistory && (
            <div className="flex items-start gap-3 p-4 surface-card border-l-4 border-l-red-400 shrink-0">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-body font-medium text-red-800 dark:text-red-300">{errorMsg}</p>
                <div className="flex gap-3 mt-2">
                  <Button variant="glass" onClick={handleGenerate}>
                    {t('common.retry')}
                  </Button>
                  <Button variant="glass" onClick={() => setStatus('idle')}>
                    {t('report.checkSettings')}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {(status === 'success' || status === 'streaming' || status === 'generating') && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden gap-2">
              <Toolbar
                className="w-full shrink-0"
                aria-label={t('report.aria.actions')}
                items={[
                  <span
                    key="range"
                    className="flex items-center gap-1.5 text-caption text-text-tertiary px-1 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {`${dateFrom} ${t('common.to')} ${dateTo}`}
                  </span>,
                  status === 'generating' || status === 'streaming' ? (
                    // 生成态已由顶部主按钮呈现，这里仅保留读屏器播报，避免同屏重复提示
                    <span key="streaming" role="status" aria-live="polite" className="sr-only">
                      {status === 'streaming' ? t('report.streaming') : t('report.generating')}
                    </span>
                  ) : null,
                  'spacer',
                  <Button
                    key="copy"
                    variant="glass"
                    icon={copied ? <Check /> : <Copy />}
                    onClick={handleCopy}
                  >
                    {copied ? t('report.copiedState') : t('report.copy')}
                  </Button>,
                  !isStreaming ? <TTSButtons key="tts" tts={tts} text={reportContent} /> : null,
                  <Button
                    key="export"
                    variant="glass"
                    icon={<Download />}
                    onClick={async () => {
                      const range = viewingReport
                        ? `${viewingReport.date_from}-${viewingReport.date_to}`
                        : `${dateFrom}-${dateTo}`;
                      const path = await window.api.export.report(reportContent, range);
                      if (path) toast.success(t('report.exported'));
                    }}
                  >
                    {t('common.export')}
                  </Button>,
                  <SegmentedControl
                    key="mode"
                    aria-label={t('report.aria.previewEdit')}
                    items={[
                      {
                        value: 'preview',
                        label: (
                          <span className="flex items-center gap-1">
                            <Eye className="w-4 h-4" strokeWidth={1.8} />
                            {t('report.preview')}
                          </span>
                        ),
                      },
                      {
                        value: 'edit',
                        label: (
                          <span className="flex items-center gap-1">
                            <Pencil className="w-4 h-4" strokeWidth={1.8} />
                            {t('report.edit')}
                          </span>
                        ),
                      },
                    ]}
                    value={editing ? 'edit' : 'preview'}
                    onValueChange={(next) => setEditing(next === 'edit')}
                  />,
                  editing && activeReport ? (
                    <Button key="save" variant="filled" icon={<Save />} onClick={handleSaveReport}>
                      {t('report.saveChanges')}
                    </Button>
                  ) : null,
                  !isViewingHistory ? (
                    <Button
                      key="regen"
                      variant="glass"
                      icon={
                        <RefreshCw
                          className={
                            status === 'generating' || status === 'streaming'
                              ? 'animate-spin motion-reduce:animate-none'
                              : undefined
                          }
                        />
                      }
                      disabled={!canGenerate || status === 'generating' || status === 'streaming'}
                      onClick={handleGenerate}
                    >
                      {t('report.regenerate')}
                    </Button>
                  ) : null,
                ]}
              />

              {editing ? (
                <div className="flex-1 min-h-0 surface-card border border-[var(--color-border)] rounded-[var(--radius-lg)] overflow-hidden">
                  <textarea
                    value={reportContent}
                    onChange={(e) => setReportContent(e.target.value)}
                    aria-label={t('report.edit')}
                    className="block w-full h-full max-w-[720px] mx-auto px-8 py-7 bg-transparent text-body font-mono leading-[1.8] outline-none resize-none"
                  />
                </div>
              ) : (
                <div
                  className={`flex-1 min-h-0 border border-[var(--color-border)] rounded-[var(--radius-lg)] surface-card ${isStreaming ? 'streaming-border' : ''}`}
                  style={{ overflow: 'auto' }}
                >
                  <div className="max-w-[720px] mx-auto px-8 py-7">
                    <StreamedMarkdown
                      content={reportContent}
                      isStreaming={isStreaming}
                      className="obsidian-markdown report-markdown"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {status === 'idle' && !isViewingHistory && !reportContent && (
            <div className="hidden lg:flex flex-1 flex-col items-center justify-center surface-card p-8">
              <div className="w-16 h-16 mb-5 rounded-lg bg-gradient-to-br from-zinc-800 to-zinc-900 dark:from-zinc-100 dark:to-zinc-200 flex items-center justify-center shadow-fluent">
                <Sparkles className="w-8 h-8 text-white " />
              </div>
              <h2 className="text-lg font-semibold text-text mb-2">{t('report.emptyTitle')}</h2>
              <p className="text-body text-text-tertiary mb-6 leading-relaxed text-center max-w-md">
                {t('report.emptyDesc')}
              </p>
              <div className="space-y-3">
                <div className="flex items-start gap-3 text-body text-text-secondary">
                  <div className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  {t('report.emptyFeat1')}
                </div>
                <div className="flex items-start gap-3 text-body text-text-secondary">
                  <div className="w-5 h-5 rounded-full bg-[var(--color-blue-100)] dark:bg-[var(--color-blue-900)]/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3 text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)]" />
                  </div>
                  {t('report.emptyFeat2')}
                </div>
                <div className="flex items-start gap-3 text-body text-text-secondary">
                  <div className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  </div>
                  {t('report.emptyFeat3')}
                </div>
              </div>
            </div>
          )}
        </div>

        <div
          className="lg:col-span-2 min-w-0 overflow-hidden flex flex-col"
          style={{ height: '100%' }}
        >
          <div className="surface-card p-4 flex flex-col h-full">
            <div className="flex items-center gap-2 mb-3 shrink-0">
              <Clock className="w-4 h-4 text-text-tertiary" />
              <h3 className="text-lead font-semibold text-text">{t('report.history')}</h3>
              <span className="text-caption text-text-tertiary bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded-full">
                {history.length}
              </span>
              {history.length > 0 && (
                <Button
                  variant="glass"
                  className="ml-auto"
                  aria-label={
                    historyOpen ? t('report.aria.collapseHistory') : t('report.aria.expandHistory')
                  }
                  onClick={() => setHistoryOpen(!historyOpen)}
                  icon={historyOpen ? <ChevronUp /> : <ChevronDown />}
                />
              )}
            </div>

            {history.length === 0 ? (
              <p className="text-caption text-text-tertiary py-4 text-center">
                {t('report.noHistory')}
              </p>
            ) : historyOpen ? (
              <div
                ref={setScrollNode}
                className="flex-1 min-h-0 overflow-y-auto divide-y divide-zinc-200/60 dark:divide-zinc-700/60 pr-1 -mr-1"
              >
                {history.map((report) => {
                  const isActive = report.id === activeId;
                  return (
                    // glisse 侧栏行按钮（自带 isActive → data-active + aria-current）。
                    // 其基础样式是无 layer 的 glisse 规则，会压过 Tailwind 工具类，
                    // 故布局/内边距/背景用 important 拉回原手写行的形态：
                    // 纵向三段、p-3、无额外 gap、原选中蓝底+ring 与 hover 底色
                    <SidebarMenuButton
                      key={report.id}
                      isActive={isActive}
                      onClick={() => handleViewReport(report)}
                      className={`w-full text-left flex-col items-stretch gap-0! p-3! font-normal! transition-all! rounded-lg ${isActive ? 'bg-[var(--color-blue-500)]/[0.06]! dark:bg-[var(--color-blue-400)]/[0.08]! ring-1 ring-[var(--color-blue-500)]/10 dark:ring-[var(--color-blue-400)]/20' : 'hover:bg-zinc-500/[0.06]! dark:hover:bg-zinc-100/[0.04]!'}`}
                    >
                      <div className="flex items-center gap-2">
                        <FileText
                          className={`w-4 h-4 shrink-0 ${isActive ? 'text-text' : 'text-text-tertiary'}`}
                        />
                        <span className="text-body text-text truncate">
                          {report.date_from} {t('common.to')} {report.date_to}
                        </span>
                      </div>
                      <p className="text-caption text-text-tertiary mt-1.5 ml-6 line-clamp-2">
                        {report.content
                          .slice(0, 80)
                          .replace(/[#*\n]/g, ' ')
                          .trim()}
                        ...
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1.5">
                        <span className="text-caption text-text-tertiary truncate">
                          {report.model_name
                            ? t('report.modelUsed', { model: report.model_name })
                            : ''}
                        </span>
                        <span className="text-caption text-text-tertiary shrink-0">
                          {formatReportDate(report.generated_at)}
                        </span>
                      </div>
                    </SidebarMenuButton>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {unsavedDialog}
    </div>
  );
}

export default ReportPage;
