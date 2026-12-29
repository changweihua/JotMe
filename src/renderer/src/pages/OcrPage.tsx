// src/renderer/src/pages/OcrPage.tsx
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  useOCRModel,
  OCR_MODEL_GROUPS,
  getOCRModelsByGroup,
  OCRModelGroupId,
} from '../hooks/useOCRModel';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useI18n } from '../stores/languageStore';
import { isAbortError } from '../lib/abortError';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import {
  ScanText,
  Download,
  AlertTriangle,
  Copy,
  Check,
  Trash2,
  ImagePlus,
  Zap,
  X,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { pressable } from '../lib/pressable';
import { Tooltip } from '../components/common/Tooltip';
import { announce } from '../components/common/LiveRegion';
import { Button, Combobox, Progress, Spinner } from 'glisse';

// WebGPU 属于实验性 API，DOM lib 未声明 Navigator.gpu，按可选属性收窄后再判断
const IS_WEBGPU_AVAILABLE = !!(navigator as Navigator & { gpu?: unknown }).gpu;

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
  selectedGroup: OCRModelGroupId;
  onGroupChange: (g: OCRModelGroupId) => void;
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
  const setScrollNode = useRubberBandScroll();
  const modelsInGroup = useMemo(() => getOCRModelsByGroup(selectedGroup), [selectedGroup]);
  const displayModel = pendingModel || currentModel;

  const statusMeta = isLoading
    ? {
        label: t('localai.statusDownloading'),
        color: 'bg-amber-500',
        text: 'text-amber-600 dark:text-amber-400',
      }
    : isGenerating
      ? {
          label: t('ocr.statusRunning'),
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
      <div className="shrink-0 px-4 py-3.5 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-sm">
            <ScanText size={16} className="text-white" />
          </div>
          <div>
            <h2 className="text-lead font-semibold text-text">{t('ocr.title')}</h2>
            <p className="text-caption text-text-tertiary">ONNX + WebGPU</p>
          </div>
        </div>
      </div>

      <div ref={setScrollNode} className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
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

        {/* 识别类型 */}
        <div>
          <label className="block text-caption font-medium text-text-tertiary mb-1.5">
            {t('ocr.typeLabel')}
          </label>
          <Combobox
            value={selectedGroup}
            aria-label={t('ocr.typeLabel')}
            onValueChange={(next) => onGroupChange(next as OCRModelGroupId)}
            disabled={isLoading || isGenerating}
            items={OCR_MODEL_GROUPS.map((g) => ({ value: g.id, label: t(g.labelKey) }))}
          />
        </div>

        {/* 具体模型 */}
        <div>
          <label className="block text-caption font-medium text-text-tertiary mb-1.5">
            {t('localai.modelLabel')}
          </label>
          <Combobox
            value={displayModel}
            aria-label={t('localai.modelLabel')}
            onValueChange={(next) => onModelChange(next ?? '')}
            disabled={isLoading || isGenerating}
            items={modelsInGroup.map((m) => ({ value: m.id, label: t(m.labelKey) }))}
          />
          <p className="mt-1.5 text-caption text-text-tertiary truncate" title={currentModel}>
            {currentModel}
          </p>
        </div>

        {/* 下载进度 */}
        {isLoading && (
          <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-900/15 border border-emerald-100 dark:border-emerald-800/40">
            <div className="flex items-center gap-1.5 mb-2">
              <Download size={12} className="text-emerald-500" />
              <span className="text-caption font-medium text-emerald-600 dark:text-emerald-400">
                {t('localai.loadingModel', { n: Math.round(overallProgress) })}
              </span>
            </div>
            <Progress
              aria-label={t('localai.progress')}
              value={Math.min(overallProgress, 100)}
              max={100}
              className="w-full max-w-none! h-1.5! rounded-full! bg-emerald-100! dark:bg-emerald-900/40! [&_.lg-progress-fill]:bg-emerald-500! [&_.lg-progress-fill]:transition-all! [&_.lg-progress-fill]:duration-300!"
            />
            {progressItems.length > 0 && (
              <div className="mt-2 space-y-0.5">
                {progressItems.map((item) => (
                  <div
                    key={item.file}
                    className="flex justify-between text-caption text-emerald-500/80 dark:text-emerald-400/70"
                  >
                    <span className="truncate max-w-[160px]">{item.file.split('/').pop()}</span>
                    <span>{Math.round(item.progress)}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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

      <div className="shrink-0 px-4 py-2 border-t border-[var(--color-border)]">
        <p className="text-caption text-text-tertiary text-center">
          WebGPU {IS_WEBGPU_AVAILABLE ? t('localai.webgpuOn') : t('localai.webgpuOff')} · {status}
        </p>
      </div>
    </div>
  );
}

// ---------- 主页面 ----------
function OcrPageContent() {
  const {
    status,
    error,
    progressItems,
    overallProgress,
    loadingMessage,
    currentModel,
    pendingModel,
    recognize,
    switchModel,
    isLoading,
    isReady,
    isGenerating,
    isError,
    retry,
  } = useOCRModel();

  const { t } = useI18n();
  const setScrollNode = useRubberBandScroll();

  const [selectedGroup, setSelectedGroup] = useState<OCRModelGroupId>(OCR_MODEL_GROUPS[0].id);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [ocrResult, setOcrResult] = useState<string>('');
  const [dragOver, setDragOver] = useState(false);
  const [copied, setCopied] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // 释放图片 URL（防止内存泄漏）
  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return;
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setImageFile(file);
    setOcrResult('');
  }, []);

  // 粘贴图片
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) =>
        i.type.startsWith('image/'),
      );
      if (item) {
        const file = item.getAsFile();
        if (file) loadFile(file);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadFile]);

  // 拖拽
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) loadFile(file);
    },
    [loadFile],
  );

  const handleGroupChange = useCallback(
    (groupId: OCRModelGroupId) => {
      setSelectedGroup(groupId);
      const first = getOCRModelsByGroup(groupId)[0];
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

  const handleRecognize = useCallback(async () => {
    if (!imageFile || !imgRef.current) return;
    if (!imgRef.current.complete) {
      setOcrResult(t('ocr.imageLoading'));
      return;
    }
    setOcrResult('');
    const startTime = Date.now();
    try {
      // 流式识别：每个 token 立即追加，形成渐进式结果
      const result = await recognize(imgRef.current, (token: string) => {
        setOcrResult((prev) => prev + token);
      });
      setOcrResult(result);
      // 读屏播报：结果区没有 role=status，识别结束需要显式通知
      announce(t('ocr.doneAnnounce', { n: result.replace(/\s/g, '').length }));
      // 记录 OCR 用量
      try {
        window.api.aiUsage.log({
          model_id: currentModel || 'ocr-local',
          model_name: (currentModel || 'ocr-local').split('/').pop() || 'ocr',
          provider: 'local',
          usage_type: 'ocr',
          latency_ms: Date.now() - startTime,
          success: true,
        });
      } catch {
        /* usage 记录失败不影响主流程 */
      }
    } catch (err) {
      // 取消/卸载导致的中断不是失败：跳过提示与失败埋点
      if (isAbortError(err)) return;
      setOcrResult(t('ocr.failed', { msg: (err as Error).message }));
      announce(t('ocr.failed', { msg: (err as Error).message }), 'assertive');
      try {
        window.api.aiUsage.log({
          model_id: currentModel || 'ocr-local',
          model_name: (currentModel || 'ocr-local').split('/').pop() || 'ocr',
          provider: 'local',
          usage_type: 'ocr',
          latency_ms: Date.now() - startTime,
          success: false,
          error_msg: (err as Error).message,
        });
      } catch {
        /* ignore */
      }
    }
  }, [imageFile, recognize, currentModel, t]);

  const copyResult = async () => {
    if (!ocrResult) return;
    await navigator.clipboard.writeText(ocrResult);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const clearImage = () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setImageFile(null);
    setOcrResult('');
  };

  const modelName = useMemo(
    () => (pendingModel || currentModel || '').split('/').pop() || '',
    [pendingModel, currentModel],
  );
  const charCount = ocrResult.replace(/\s/g, '').length;

  return (
    <div className="h-full overflow-hidden flex gap-4 px-6 py-4">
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

      {/* 右侧主区 */}
      <div className="flex-1 flex gap-4 flex-col min-w-0 h-full">
        {/* 顶栏 */}
        <div className="shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-[var(--color-border)] surface-card">
          <div className="flex items-center gap-2 min-w-0">
            <ScanText size={15} className="text-emerald-500 shrink-0" />
            <span className="text-body font-medium text-text truncate">{modelName}</span>
            {isReady && (
              <span className="shrink-0 px-1.5 py-0.5 bg-green-100 dark:bg-green-900/40 text-green-600 dark:text-green-400 text-caption font-medium rounded-full">
                {t('ocr.ready')}
              </span>
            )}
          </div>
          {imageUrl && (
            <Tooltip label={t('ocr.clear')}>
              <Button
                icon={<Trash2 />}
                aria-label={t('ocr.clear')}
                className="shrink-0"
                onClick={clearImage}
              />
            </Tooltip>
          )}
        </div>

        <div ref={setScrollNode} className="flex-1 overflow-y-auto p-0 flex flex-col">
          <div className="mx-auto w-full flex-1 flex flex-col gap-6 surface-card p-6">
            {/* 图片上传区 */}
            {!imageUrl ? (
              <div
                {...pressable(() => inputRef.current?.click(), { label: t('ocr.choose') })}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center py-14 rounded-md border-2 border-dashed cursor-pointer transition-all flex-1 ${
                  dragOver
                    ? 'border-emerald-400 scale-[1.01]'
                    : 'border-zinc-300 dark:border-zinc-700 hover:border-emerald-300 dark:hover:border-emerald-700'
                }`}
              >
                <div
                  className={`w-14 h-14 rounded-lg flex items-center justify-center mb-3 transition-colors ${
                    dragOver ? 'bg-emerald-500' : 'bg-gradient-to-br from-emerald-500 to-teal-600'
                  } shadow-lg shadow-emerald-500/20`}
                >
                  {dragOver ? (
                    <Upload size={24} className="text-white" />
                  ) : (
                    <ImagePlus size={24} className="text-white" />
                  )}
                </div>
                <p className="text-body font-medium text-text">{t('ocr.dropHint')}</p>
                <p className="text-caption text-text-tertiary mt-1">{t('ocr.dropHintSub')}</p>
                <input
                  ref={inputRef}
                  type="file"
                  aria-label={t('ocr.choose')}
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) loadFile(f);
                    e.target.value = '';
                  }}
                />
              </div>
            ) : (
              /* 图片预览 */
              <div className="relative surface-card p-3 group">
                <Tooltip label={t('ocr.remove')} className="absolute top-5 right-5 z-10">
                  <Button
                    icon={<X />}
                    aria-label={t('ocr.remove')}
                    className="bg-black/40 hover:bg-black/60 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={clearImage}
                  />
                </Tooltip>
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt={t('ocr.previewAlt')}
                  className="max-h-[320px] mx-auto rounded-lg object-contain"
                />
                <div className="flex items-center justify-between mt-2.5 px-1">
                  <span
                    className="text-caption text-text-tertiary truncate max-w-[70%]"
                    title={imageFile?.name}
                  >
                    {imageFile?.name}
                  </span>
                  <Button className="shrink-0" onClick={() => inputRef.current?.click()}>
                    {t('ocr.change')}
                  </Button>
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  aria-label={t('ocr.choose')}
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) loadFile(f);
                    e.target.value = '';
                  }}
                />
              </div>
            )}

            {/* 识别按钮 */}
            <Button
              variant="filled"
              icon={<ScanText />}
              className="w-full"
              loading={isGenerating}
              disabled={!isReady || isGenerating || !imageFile}
              onClick={handleRecognize}
            >
              {isGenerating ? loadingMessage || t('ocr.recognizing') : t('ocr.start')}
            </Button>

            {/* 识别结果 */}
            {(ocrResult || isGenerating) && (
              <div className="surface-card p-4 relative group">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-caption font-semibold text-text-tertiary uppercase tracking-wider">
                    {t('ocr.resultTitle')}
                  </h3>
                  {ocrResult && !isGenerating && (
                    <div className="flex items-center gap-2">
                      <span className="text-caption text-text-tertiary">
                        {t('ocr.charCount', { n: charCount })}
                      </span>
                      <Tooltip label={t('ocr.copy')}>
                        <Button
                          icon={copied ? <Check className="text-green-500" /> : <Copy />}
                          aria-label={t('ocr.copy')}
                          onClick={copyResult}
                        />
                      </Tooltip>
                    </div>
                  )}
                </div>
                {isGenerating && !ocrResult ? (
                  <div className="flex items-center gap-2 py-2">
                    <Spinner size="sm" className="text-emerald-500" />
                    <span className="text-caption text-text-tertiary">
                      {t('ocr.recognizingHint')}
                    </span>
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap text-body leading-relaxed text-text select-text">
                    {ocrResult}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OcrPage() {
  return (
    <ErrorBoundary>
      <OcrPageContent />
    </ErrorBoundary>
  );
}
