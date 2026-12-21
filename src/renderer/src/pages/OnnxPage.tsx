// src/renderer/src/pages/OnnxPage.tsx
import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useONNXModel, getModelsByGroup, MODEL_GROUPS, ModelGroupId } from '../hooks/useONNXModel';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useI18n } from '../stores/languageStore';
import { isAbortError } from '../lib/abortError';
import {
  Cpu,
  Download,
  Send,
  AlertTriangle,
  Copy,
  Check,
  Trash2,
  User,
  Sparkles,
  Zap,
  RotateCcw,
} from 'lucide-react';
import { Tooltip } from '../components/common/Tooltip';
import { announce } from '../components/common/LiveRegion';
import { Button, Combobox, Progress, Spinner } from 'glisse';

// WebGPU 属于实验性 API，DOM lib 未声明 Navigator.gpu，按可选属性收窄后再判断
const IS_WEBGPU_AVAILABLE = !!(navigator as Navigator & { gpu?: unknown }).gpu;

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

// ---------- 左侧：模型面板 ----------
function ModelPanel({
  status,
  currentModel,
  pendingModel,
  selectedGroup,
  onGroupChange,
  onModelChange,
  isLoading,
  isGenerating,
  overallProgress,
  progressItems,
  error,
  isError,
  onRetry,
}: {
  status: string;
  currentModel: string;
  pendingModel: string | null;
  selectedGroup: ModelGroupId;
  onGroupChange: (g: ModelGroupId) => void;
  onModelChange: (m: string) => void;
  isLoading: boolean;
  isGenerating: boolean;
  overallProgress: number;
  progressItems: { file: string; progress: number }[];
  error: string | null;
  isError: boolean;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  const modelsInGroup = useMemo(() => getModelsByGroup(selectedGroup), [selectedGroup]);
  const displayModel = pendingModel || currentModel;

  const statusMeta = isLoading
    ? {
        label: t('localai.statusDownloading'),
        color: 'bg-amber-500',
        text: 'text-amber-600 dark:text-amber-400',
      }
    : isGenerating
      ? {
          label: t('onnx.statusRunning'),
          color: 'bg-[var(--color-blue-500)] animate-pulse',
          text: 'text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)]',
        }
      : status === 'ready'
        ? {
            label: t('localai.statusReady'),
            color: 'bg-green-500',
            text: 'text-green-600 dark:text-green-400',
          }
        : { label: t('localai.statusIdle'), color: 'bg-zinc-400', text: 'text-text-tertiary' };

  return (
    <div className="shrink-0 w-[280px] h-full border-r border-[var(--color-border)] surface-card flex flex-col overflow-hidden">
      {/* 标题 */}
      <div className="shrink-0 px-4 py-2 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-sm">
            <Cpu size={16} className="text-white" />
          </div>
          <div>
            <h2 className="text-lead font-semibold text-text">{t('onnx.title')}</h2>
            <p className="text-caption text-text-tertiary">ONNX + WebGPU</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {/* 运行状态 */}
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-50/80 dark:bg-zinc-800/40 border border-[var(--color-border-subtle)]">
          <span className="text-caption text-text-tertiary flex items-center gap-1.5">
            <Zap size={12} /> {t('localai.runStatus')}
          </span>
          <span className={`text-caption font-medium flex items-center gap-1.5 ${statusMeta.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.color}`} />
            {statusMeta.label}
          </span>
        </div>

        {/* WebGPU 检测 */}
        {!IS_WEBGPU_AVAILABLE && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-800/50">
            <p className="text-caption font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
              <AlertTriangle size={12} /> {t('localai.webgpuMissing')}
            </p>
            <p className="text-caption text-amber-600/80 dark:text-amber-500/80 mt-1 leading-relaxed">
              {t('localai.webgpuFallback')}
            </p>
          </div>
        )}

        {/* 量级分组 */}
        <div>
          <label className="block text-caption font-medium text-text-tertiary mb-1.5">
            {t('onnx.groupLabel')}
          </label>
          <Combobox
            value={selectedGroup}
            onValueChange={(next) => onGroupChange(next as ModelGroupId)}
            disabled={isLoading || isGenerating}
            items={MODEL_GROUPS.map((g) => ({ value: g.id, label: t(g.labelKey) }))}
          />
        </div>

        {/* 具体模型 */}
        <div>
          <label className="block text-caption font-medium text-text-tertiary mb-1.5">
            {t('localai.modelLabel')}
          </label>
          <Combobox
            value={displayModel}
            onValueChange={(next) => onModelChange(next ?? '')}
            disabled={isLoading || isGenerating}
            items={modelsInGroup.map((m) => ({
              value: m.id,
              label: m.labelKey ? t(m.labelKey) : m.label,
            }))}
          />
          <p className="mt-1.5 text-caption text-text-tertiary truncate" title={currentModel}>
            {currentModel}
          </p>
        </div>

        {/* 下载进度 */}
        {isLoading && (
          <div className="p-3 rounded-lg bg-violet-50/60 dark:bg-violet-900/15 border border-violet-100 dark:border-violet-800/40">
            <div className="flex items-center gap-1.5 mb-2">
              <Download size={12} className="text-violet-500" />
              <span className="text-caption font-medium text-violet-600 dark:text-violet-400">
                {t('localai.loadingModel', { n: Math.round(overallProgress) })}
              </span>
            </div>
            <Progress
              aria-label={t('localai.progress')}
              value={Math.min(overallProgress, 100)}
              max={100}
              className="w-full max-w-none! h-1.5! rounded-full! bg-violet-100! dark:bg-violet-900/40! [&_.lg-progress-fill]:bg-violet-500! [&_.lg-progress-fill]:transition-all! [&_.lg-progress-fill]:duration-300!"
            />
            {progressItems.length > 0 && (
              <div className="mt-2 space-y-0.5">
                {progressItems.map((item) => (
                  <div
                    key={item.file}
                    className="flex justify-between text-caption text-violet-500/80 dark:text-violet-400/70"
                  >
                    <span className="truncate max-w-[160px]">{item.file.split('/').pop()}</span>
                    <span>{Math.round(item.progress)}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 错误 */}
        {isError && error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200/70 dark:border-red-800/50">
            <p className="text-caption font-medium text-red-600 dark:text-red-400">
              {t('localai.loadFailed')}
            </p>
            <p className="text-caption text-red-500/90 dark:text-red-400/80 mt-1 break-all">
              {error}
            </p>
            <p className="text-caption text-red-400/70 mt-1.5">{t('localai.loadFailedHint')}</p>
            <Button
              variant="filled"
              className="mt-2 w-full"
              icon={<RotateCcw />}
              disabled={isLoading}
              loading={isLoading}
              onClick={onRetry}
            >
              {t('localai.retry')}
            </Button>
          </div>
        )}
      </div>

      {/* 底部状态栏 */}
      <div className="shrink-0 px-4 py-2 border-t border-[var(--color-border)]">
        <p className="text-caption text-text-tertiary text-center">
          WebGPU {IS_WEBGPU_AVAILABLE ? t('localai.webgpuOn') : t('localai.webgpuOff')} · {status}
        </p>
      </div>
    </div>
  );
}

// ---------- 右侧：对话区 ----------
function ResultBlock({ content, cursor }: { content: string; cursor?: boolean }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="group relative surface-card p-3.5">
      <Tooltip label={t('onnx.copy')} className="absolute top-2 right-2">
        <Button
          icon={copied ? <Check className="text-green-500" /> : <Copy />}
          aria-label={t('onnx.copy')}
          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={copy}
        />
      </Tooltip>
      <p className="whitespace-pre-wrap text-body leading-relaxed text-text pr-6">
        {content}
        {cursor && (
          <span className="inline-block w-1.5 h-4 ml-0.5 align-middle bg-violet-500 animate-pulse rounded-sm" />
        )}
      </p>
    </div>
  );
}

function OnnxPageContent() {
  const {
    status,
    error,
    progressItems,
    overallProgress,
    loadingMessage,
    currentModel,
    pendingModel,
    generateStream,
    switchModel,
    isLoading,
    isReady,
    isGenerating,
    isError,
    retry,
  } = useONNXModel();

  const { t } = useI18n();

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<ModelGroupId>(MODEL_GROUPS[0].id);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleGroupChange = useCallback(
    (groupId: ModelGroupId) => {
      setSelectedGroup(groupId);
      const first = getModelsByGroup(groupId)[0];
      if (first && first.id !== currentModel) {
        switchModel(first.id).catch(() => {});
      }
    },
    [currentModel, switchModel],
  );

  const handleModelChange = useCallback(
    (modelId: string) => {
      if (modelId === currentModel) return;
      switchModel(modelId).catch(() => {});
    },
    [currentModel, switchModel],
  );

  const handleSubmit = useCallback(async () => {
    if (!input.trim() || !isReady || isGenerating) return;
    const userMsg: ChatMsg = { id: crypto.randomUUID(), role: 'user', content: input.trim() };
    const assistantId = crypto.randomUUID();
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);
    setStreamingId(assistantId);
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    const startTime = Date.now();
    let outputLength = 0;
    try {
      // 流式生成：每个 token 立即追加到助手消息，形成打字机效果
      await generateStream(userMsg.content, (token: string) => {
        outputLength += token.length;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + token } : m)),
        );
      });
      // 兜底：模型可能把 prompt 一起返回，截掉前缀
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantId) return m;
          let text = m.content || '';
          if (text.startsWith(userMsg.content)) {
            text = text.slice(userMsg.content.length).trimStart();
          }
          return { ...m, content: text || t('onnx.emptyReply') };
        }),
      );
      announce(t('onnx.doneAnnounce', { n: outputLength }));
      // 记录 ONNX 推理用量
      try {
        window.api.aiUsage.log({
          model_id: currentModel || 'onnx-local',
          model_name:
            (currentModel || 'onnx-local')
              .split('/')
              .pop()
              ?.replace(/-ONNX.*$/i, '') || 'onnx',
          provider: 'local',
          usage_type: 'onnx',
          output_tokens: Math.ceil(outputLength / 4),
          latency_ms: Date.now() - startTime,
          success: true,
        });
      } catch {
        /* usage 记录失败不影响主流程 */
      }
    } catch (err) {
      // 取消/卸载导致的中断不是失败：跳过失败提示与失败埋点
      if (isAbortError(err)) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: t('onnx.failed', { msg: (err as Error).message }) }
            : m,
        ),
      );
      announce(t('onnx.failed', { msg: (err as Error).message }), 'assertive');
      try {
        window.api.aiUsage.log({
          model_id: currentModel || 'onnx-local',
          model_name:
            (currentModel || 'onnx-local')
              .split('/')
              .pop()
              ?.replace(/-ONNX.*$/i, '') || 'onnx',
          provider: 'local',
          usage_type: 'onnx',
          latency_ms: Date.now() - startTime,
          success: false,
          error_msg: (err as Error).message,
        });
      } catch {
        /* ignore */
      }
    } finally {
      setStreamingId(null);
    }
  }, [input, isReady, isGenerating, generateStream, currentModel, t]);

  const modelName = useMemo(
    () =>
      (pendingModel || currentModel || '')
        .split('/')
        .pop()
        ?.replace(/-ONNX.*$/i, '') || '',
    [pendingModel, currentModel],
  );

  return (
    <div className="h-full overflow-hidden flex gap-4 px-8 py-4">
      <ModelPanel
        status={status}
        currentModel={currentModel}
        pendingModel={pendingModel}
        selectedGroup={selectedGroup}
        onGroupChange={handleGroupChange}
        onModelChange={handleModelChange}
        isLoading={isLoading}
        isGenerating={isGenerating}
        overallProgress={overallProgress}
        progressItems={progressItems}
        error={error}
        isError={isError}
        onRetry={retry}
      />

      {/* 右侧对话区 */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* 顶栏 */}
        <div className="shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-[var(--color-border)] surface-card">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles size={15} className="text-violet-500 shrink-0" />
            <span className="text-body font-medium text-text truncate">{modelName}</span>
            {isReady && (
              <span className="shrink-0 px-1.5 py-0.5 bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400 text-caption font-medium rounded-full">
                {t('ocr.ready')}
              </span>
            )}
          </div>
          {messages.length > 0 && (
            <Tooltip label={t('onnx.clearChat')}>
              <Button
                icon={<Trash2 />}
                aria-label={t('onnx.clearChat')}
                className="shrink-0"
                onClick={() => setMessages([])}
              />
            </Tooltip>
          )}
        </div>

        {/* 消息列表 */}
        <div className="flex-1 overflow-y-auto py-4 flex flex-col gap-4">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 text-center surface-card p-8">
              <div className="w-16 h-16 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center mb-4 shadow-lg shadow-violet-500/20">
                <Cpu size={28} className="text-white" />
              </div>
              <h2 className="text-lg font-semibold text-text mb-1.5">{t('onnx.title')}</h2>
              <p className="text-body text-text-tertiary max-w-sm leading-relaxed">
                {t('onnx.introDesc')}
                {t('onnx.introHint')}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center shadow-sm ${
                      isUser
                        ? 'bg-violet-500 text-white'
                        : 'bg-gradient-to-br from-zinc-600 to-zinc-700 dark:from-zinc-500 dark:to-zinc-600 text-white'
                    }`}
                  >
                    {isUser ? <User size={13} /> : <Sparkles size={13} />}
                  </div>
                  <div className={`max-w-[78%] ${isUser ? '' : 'flex-1 min-w-0'}`}>
                    {isUser ? (
                      <div className="rounded-[var(--radius-lg)] rounded-br-[var(--radius-sm)] px-3.5 py-2 text-body leading-relaxed bg-violet-500 text-white inline-block">
                        {msg.content}
                      </div>
                    ) : msg.content ? (
                      <ResultBlock
                        content={msg.content}
                        cursor={streamingId === msg.id && isGenerating}
                      />
                    ) : (
                      <div className="inline-flex items-center gap-2 surface-card px-3.5 py-2.5">
                        <Spinner size="sm" className="text-violet-500" />
                        <span className="text-caption text-text-tertiary">
                          {loadingMessage || t('onnx.generating')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 输入区 */}
        <div className="shrink-0 px-4 py-3 border-t border-[var(--color-border)] surface-card">
          <div className="flex items-end gap-2 max-w-3xl mx-auto">
            <textarea
              ref={textareaRef}
              aria-label={t('onnx.inputAria')}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                isReady
                  ? t('onnx.placeholder')
                  : isLoading
                    ? t('onnx.placeholderLoading')
                    : t('onnx.placeholderWait')
              }
              disabled={!isReady || isGenerating}
              rows={1}
              className="flex-1 px-3 py-1.5 text-body leading-5 surface-input resize-none disabled:opacity-50 min-h-[var(--lg-control-size)] max-h-[120px]"
              style={{ height: 'auto' }}
              onInput={(e) => {
                const t = e.target as HTMLTextAreaElement;
                t.style.height = 'auto';
                t.style.height = Math.min(t.scrollHeight, 120) + 'px';
              }}
            />
            <Button
              variant="filled"
              icon={<Send />}
              aria-label={t('onnx.send')}
              className="shrink-0"
              disabled={!isReady || isGenerating || !input.trim()}
              loading={isGenerating}
              onClick={handleSubmit}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OnnxPage() {
  return (
    <ErrorBoundary>
      <OnnxPageContent />
    </ErrorBoundary>
  );
}
