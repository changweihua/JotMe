import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Button, Input, Slider, Switch } from 'glisse';
import {
  AlertCircle,
  CheckCircle2,
  Clipboard,
  Download,
  ImagePlus,
  Loader2,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { GradientCard } from '../components/GradientCard';
import { Tooltip } from '../components/common/Tooltip';
import { BrandImage } from '../components/icons/BrandIcons';
import { useToast } from '../components/Toast';
import { useI18n } from '../stores/languageStore';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import type { TranslationKey } from '../lib/i18n';
import { formatBytes, formatPercent } from '../lib/format';
import {
  DEFAULT_IMAGE_OPTIONS,
  IMAGE_ACCEPT,
  MAX_IMAGE_FILE_BYTES,
  buildOutputName,
  isSupportedImageFile,
  type ImageFormatOption,
  type ImageProcessOptions,
  type ImageProgressStage,
  type ImageToolErrorCode,
  type ImageWorkerDone,
  type ImageWorkerRequest,
  type ImageWorkerResponse,
} from '../lib/imageTool';

interface ImageResult {
  url: string;
  name: string;
  size: number;
  width: number;
  height: number;
  format: string;
}

interface ImageItem {
  id: string;
  file: File;
  name: string;
  size: number;
  previewUrl: string;
  width: number;
  height: number;
  status: 'idle' | 'processing' | 'done' | 'error';
  progress: ImageProgressStage | null;
  result: ImageResult | null;
  error: ImageToolErrorCode | null;
}

interface PendingJob {
  resolve: (value: ImageWorkerDone) => void;
  reject: (error: Error) => void;
  onProgress: (stage: ImageProgressStage) => void;
}

const FORMAT_OPTIONS: { value: ImageFormatOption; labelKey: TranslationKey }[] = [
  { value: 'original', labelKey: 'image.formatOriginal' },
  { value: 'jpeg', labelKey: 'image.formatJpeg' },
  { value: 'png', labelKey: 'image.formatPng' },
  { value: 'webp', labelKey: 'image.formatWebp' },
];

const EDGE_PRESETS = [1920, 1280, 800];

const STAGE_KEY: Record<ImageProgressStage, TranslationKey> = {
  decoding: 'image.stageDecoding',
  resizing: 'image.stageResizing',
  encoding: 'image.stageEncoding',
  optimizing: 'image.stageOptimizing',
  targeting: 'image.stageTargeting',
};

const ERROR_CODES: ImageToolErrorCode[] = [
  'unsupported',
  'decode-failed',
  'encode-failed',
  'init-failed',
  'unknown',
];

function resolveErrorCode(error: unknown): ImageToolErrorCode {
  if (error instanceof Error && (ERROR_CODES as string[]).includes(error.message)) {
    return error.message as ImageToolErrorCode;
  }
  return 'unknown';
}

function checkerboard(alpha: number): string {
  return `linear-gradient(45deg, rgb(128 128 128 / ${alpha}) 25%, transparent 25%, transparent 75%, rgb(128 128 128 / ${alpha}) 75%), linear-gradient(45deg, rgb(128 128 128 / ${alpha}) 25%, transparent 25%, transparent 75%, rgb(128 128 128 / ${alpha}) 75%)`;
}

export default function ImageToolPage() {
  const { t } = useI18n();
  const { success: toastSuccess, error: toastError } = useToast();
  const setAsideScrollNode = useRubberBandScroll();
  const setMainScrollNode = useRubberBandScroll();

  const [options, setOptions] = useState<ImageProcessOptions>({ ...DEFAULT_IMAGE_OPTIONS });
  const [items, setItems] = useState<ImageItem[]>([]);
  const [processingAll, setProcessingAll] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<ImageItem[]>([]);
  const urlsRef = useRef<Set<string>>(new Set());
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef<Map<string, PendingJob>>(new Map());
  const requestSeqRef = useRef(0);
  const dragDepthRef = useRef(0);

  const commitItems = useCallback((updater: (prev: ImageItem[]) => ImageItem[]) => {
    const next = updater(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
  }, []);

  const revokeUrl = useCallback((url?: string) => {
    if (!url) return;
    if (urlsRef.current.delete(url)) URL.revokeObjectURL(url);
  }, []);

  const spawnWorker = useCallback((): Worker => {
    const worker = new Worker(new URL('../workers/imageTool.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const data = event.data;
      const pending = pendingRef.current.get(data.id);
      if (!pending) return;
      if (data.type === 'progress') {
        pending.onProgress(data.stage);
        return;
      }
      pendingRef.current.delete(data.id);
      if (data.type === 'done') pending.resolve(data);
      else pending.reject(new Error(data.error));
    };
    worker.onerror = () => {
      for (const pending of pendingRef.current.values()) {
        pending.reject(new Error('init-failed'));
      }
      pendingRef.current.clear();
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
    };
    workerRef.current = worker;
    return worker;
  }, []);

  useEffect(() => {
    spawnWorker();
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      for (const pending of pendingRef.current.values()) {
        pending.reject(new Error('unknown'));
      }
      pendingRef.current.clear();
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    };
  }, [spawnWorker]);

  const addFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (!files.length) return;
      let unsupported = 0;
      let tooLarge = 0;
      const accepted: ImageItem[] = [];
      for (const file of files) {
        if (!isSupportedImageFile(file)) {
          unsupported++;
          continue;
        }
        if (file.size > MAX_IMAGE_FILE_BYTES) {
          tooLarge++;
          continue;
        }
        const previewUrl = URL.createObjectURL(file);
        urlsRef.current.add(previewUrl);
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          name: file.name,
          size: file.size,
          previewUrl,
          width: 0,
          height: 0,
          status: 'idle',
          progress: null,
          result: null,
          error: null,
        });
      }
      if (accepted.length) {
        commitItems((prev) => [...prev, ...accepted]);
      }
      if (unsupported > 0) toastError(t('image.errorUnsupported'));
      if (tooLarge > 0) toastError(t('image.errorTooLarge'));
    },
    [commitItems, t, toastError],
  );

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      const files: File[] = [];
      for (const entry of Array.from(clipboard.items)) {
        if (entry.kind !== 'file') continue;
        const file = entry.getAsFile();
        if (file) files.push(file);
      }
      if (!files.length) return;
      event.preventDefault();
      addFiles(files);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addFiles]);

  const processOne = useCallback(
    async (id: string): Promise<boolean> => {
      const item = itemsRef.current.find((it) => it.id === id);
      if (!item) return false;
      if (item.result) revokeUrl(item.result.url);
      commitItems((prev) =>
        prev.map((it) =>
          it.id === id
            ? { ...it, status: 'processing', progress: 'decoding', error: null, result: null }
            : it,
        ),
      );
      try {
        const buffer = await item.file.arrayBuffer();
        const requestId = `req-${++requestSeqRef.current}`;
        const worker = workerRef.current ?? spawnWorker();
        const done = await new Promise<ImageWorkerDone>((resolve, reject) => {
          pendingRef.current.set(requestId, {
            resolve,
            reject,
            onProgress: (stage) => {
              commitItems((prev) =>
                prev.map((it) =>
                  it.id === id && it.status === 'processing' ? { ...it, progress: stage } : it,
                ),
              );
            },
          });
          const request: ImageWorkerRequest = { id: requestId, buffer, options };
          worker.postMessage(request, [buffer]);
        });
        const blob = new Blob([done.buffer], { type: done.mime });
        const url = URL.createObjectURL(blob);
        urlsRef.current.add(url);
        const result: ImageResult = {
          url,
          name: buildOutputName(item.name, done.format),
          size: blob.size,
          width: done.width,
          height: done.height,
          format: done.format,
        };
        commitItems((prev) =>
          prev.map((it) =>
            it.id === id
              ? {
                  ...it,
                  status: 'done',
                  progress: null,
                  error: null,
                  width: it.width || done.originalWidth,
                  height: it.height || done.originalHeight,
                  result,
                }
              : it,
          ),
        );
        return true;
      } catch (error) {
        commitItems((prev) =>
          prev.map((it) =>
            it.id === id
              ? { ...it, status: 'error', progress: null, error: resolveErrorCode(error) }
              : it,
          ),
        );
        return false;
      }
    },
    [commitItems, options, revokeUrl, spawnWorker],
  );

  const handleProcessAll = useCallback(async () => {
    if (processingAll || !itemsRef.current.length) return;
    setProcessingAll(true);
    const ids = itemsRef.current.map((it) => it.id);
    let succeeded = 0;
    let failed = 0;
    for (const id of ids) {
      if (!itemsRef.current.some((it) => it.id === id)) continue;
      const ok = await processOne(id);
      if (ok) succeeded++;
      else failed++;
    }
    setProcessingAll(false);
    if (failed === 0 && succeeded > 0) {
      toastSuccess(t('image.batchDone', { n: succeeded }));
    } else if (failed > 0) {
      toastError(t('image.batchPartial', { failed, total: succeeded + failed }));
    }
  }, [processOne, processingAll, t, toastError, toastSuccess]);

  const removeItem = useCallback(
    (id: string) => {
      const item = itemsRef.current.find((it) => it.id === id);
      if (!item || item.status === 'processing') return;
      revokeUrl(item.previewUrl);
      if (item.result) revokeUrl(item.result.url);
      commitItems((prev) => prev.filter((it) => it.id !== id));
    },
    [commitItems, revokeUrl],
  );

  const clearAll = useCallback(() => {
    if (processingAll) return;
    for (const item of itemsRef.current) {
      revokeUrl(item.previewUrl);
      if (item.result) revokeUrl(item.result.url);
    }
    commitItems(() => []);
  }, [commitItems, processingAll, revokeUrl]);

  const downloadItem = useCallback((item: ImageItem) => {
    if (!item.result) return;
    const anchor = document.createElement('a');
    anchor.href = item.result.url;
    anchor.download = item.result.name;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }, []);

  const downloadAll = useCallback(() => {
    const ready = itemsRef.current.filter((it) => it.status === 'done' && it.result);
    if (!ready.length) return;
    ready.forEach((item, index) => {
      window.setTimeout(() => downloadItem(item), index * 180);
    });
    toastSuccess(t('image.batchDownloaded', { n: ready.length }));
  }, [downloadItem, t, toastSuccess]);

  const openPicker = useCallback(() => fileInputRef.current?.click(), []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      dragDepthRef.current = 0;
      setDragActive(false);
      if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
    },
    [addFiles],
  );

  const handleDragEnter = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  }, []);

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragActive(false);
  }, []);

  const styles = useMemo(
    () => ({
      checker: {
        backgroundImage: checkerboard(0.14),
        backgroundSize: '16px 16px',
        backgroundPosition: '0 0, 8px 8px',
      },
    }),
    [],
  );

  const doneCount = items.filter((it) => it.status === 'done' && it.result).length;
  const isPngOnly = options.format === 'png';
  const showPng = options.format === 'png' || options.format === 'original';
  const showTarget = !isPngOnly;
  const qualityDisabled = isPngOnly;

  const updateOption = <K extends keyof ImageProcessOptions>(
    key: K,
    value: ImageProcessOptions[K],
  ) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div
      className="flex flex-col h-full min-h-0 px-8 py-4 gap-4 text-text"
      onDragEnter={handleDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.currentTarget.files) addFiles(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />

      <GradientCard
        corner="top-right"
        tone="brand"
        className="shrink-0 px-5 py-4 flex items-center gap-4"
      >
        <div className="w-11 h-11 rounded-2xl surface-inset flex items-center justify-center shrink-0">
          <BrandImage className="w-7 h-7" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold leading-tight">{t('image.title')}</h1>
          <p className="text-caption text-text-secondary mt-0.5">{t('image.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-[var(--color-border)] px-3 py-1 text-caption text-text-secondary shrink-0">
          <ShieldCheck className="w-4 h-4 text-[var(--color-success-text)]" />
          {t('image.privacyBadge')}
        </div>
      </GradientCard>

      <div className="flex flex-1 min-h-0 gap-4">
        <aside ref={setAsideScrollNode} className="w-[292px] shrink-0 min-h-0 overflow-y-auto pr-1">
          <GradientCard corner="top-left" tone="sky" className="p-4 flex flex-col gap-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Settings2 className="w-4 h-4 text-text-secondary" />
              {t('image.options')}
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-caption text-text-secondary">{t('image.format')}</span>
              <div className="grid grid-cols-2 gap-1.5">
                {FORMAT_OPTIONS.map((formatOption) => {
                  const active = options.format === formatOption.value;
                  return (
                    <button
                      key={formatOption.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateOption('format', formatOption.value)}
                      className={`px-2 py-1.5 text-xs rounded-lg border transition-colors ${
                        active
                          ? 'border-[var(--color-blue-500)] bg-[var(--color-blue-500)]/15 text-[var(--color-blue-500)] font-medium'
                          : 'border-[var(--color-border)] text-text-secondary hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      {t(formatOption.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`flex flex-col gap-2 ${qualityDisabled ? 'opacity-45' : ''}`}>
              <div className="flex items-center justify-between text-caption">
                <span className="text-text-secondary">{t('image.quality')}</span>
                <span className="tabular-nums font-medium">{options.quality}</span>
              </div>
              <Slider
                min={1}
                max={100}
                step={1}
                value={options.quality}
                disabled={qualityDisabled}
                onValueChange={(value) => updateOption('quality', Math.round(value))}
                aria-label={t('image.quality')}
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption text-text-secondary">{t('image.maxEdge')}</span>
                <Input
                  type="number"
                  min={0}
                  max={16384}
                  value={options.maxLongEdge === 0 ? '' : String(options.maxLongEdge)}
                  placeholder={t('image.originalSize')}
                  aria-label={t('image.maxEdge')}
                  onValueChange={(value) => {
                    const parsed = Number(value);
                    updateOption(
                      'maxLongEdge',
                      Number.isFinite(parsed)
                        ? Math.max(0, Math.min(16384, Math.floor(parsed)))
                        : 0,
                    );
                  }}
                  size="sm"
                  className="w-24"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  aria-pressed={options.maxLongEdge === 0}
                  onClick={() => updateOption('maxLongEdge', 0)}
                  className={`px-2 py-1 text-[11px] rounded-md border transition-colors ${
                    options.maxLongEdge === 0
                      ? 'border-[var(--color-blue-500)] text-[var(--color-blue-500)]'
                      : 'border-[var(--color-border)] text-text-tertiary hover:text-text'
                  }`}
                >
                  {t('image.originalSize')}
                </button>
                {EDGE_PRESETS.map((edge) => (
                  <button
                    key={edge}
                    type="button"
                    aria-pressed={options.maxLongEdge === edge}
                    onClick={() => updateOption('maxLongEdge', edge)}
                    className={`px-2 py-1 text-[11px] rounded-md border transition-colors ${
                      options.maxLongEdge === edge
                        ? 'border-[var(--color-blue-500)] text-[var(--color-blue-500)]'
                        : 'border-[var(--color-border)] text-text-tertiary hover:text-text'
                    }`}
                  >
                    {edge}px
                  </button>
                ))}
              </div>
              <p className="text-[11px] leading-relaxed text-text-tertiary">
                {t('image.maxEdgeHint')}
              </p>
            </div>

            {showTarget && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-caption text-text-secondary">{t('image.targetSize')}</span>
                  <Input
                    type="number"
                    min={0}
                    value={options.targetKB === 0 ? '' : String(options.targetKB)}
                    placeholder={t('image.unlimited')}
                    aria-label={t('image.targetSize')}
                    onValueChange={(value) => {
                      const parsed = Number(value);
                      updateOption(
                        'targetKB',
                        Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0,
                      );
                    }}
                    size="sm"
                    className="w-24"
                  />
                </div>
                <p className="text-[11px] leading-relaxed text-text-tertiary">
                  {t('image.targetSizeHint')}
                </p>
              </div>
            )}

            {showPng && (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-caption text-text-secondary">{t('image.pngOptimize')}</div>
                  <div className="text-[11px] text-text-tertiary mt-0.5">
                    {t('image.pngOptimizeHint')}
                  </div>
                </div>
                <Switch
                  checked={options.pngOptimize}
                  onCheckedChange={(checked) => updateOption('pngOptimize', checked)}
                  aria-label={t('image.pngOptimize')}
                />
              </div>
            )}

            <div className="pt-3 border-t border-[var(--color-border)] text-[11px] leading-relaxed text-text-tertiary flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--color-success-text)]" />
              {t('image.privacyNote')}
            </div>
          </GradientCard>
        </aside>

        <section className="flex-1 min-w-0 min-h-0 flex flex-col gap-3">
          <div className="shrink-0 flex items-center gap-2">
            <div className="flex items-baseline gap-1.5 mr-auto min-w-0">
              <span className="text-sm font-medium">{t('image.filesTitle')}</span>
              <span className="text-caption text-text-tertiary tabular-nums">
                {t('image.count', { n: items.length })}
              </span>
            </div>
            <Button
              variant="glass"
              size="sm"
              icon={<ImagePlus />}
              disabled={processingAll}
              onClick={openPicker}
            >
              {t('image.add')}
            </Button>
            <Button
              variant="filled"
              size="sm"
              icon={<Sparkles />}
              loading={processingAll}
              disabled={!items.length || processingAll}
              onClick={handleProcessAll}
            >
              {processingAll ? t('image.processing') : t('image.processAll')}
            </Button>
            <Button
              variant="glass"
              size="sm"
              icon={<Download />}
              disabled={!doneCount || processingAll}
              onClick={downloadAll}
            >
              {t('image.downloadAll')}
            </Button>
            <Button
              variant="glass"
              size="sm"
              icon={<Trash2 />}
              disabled={!items.length || processingAll}
              onClick={clearAll}
              aria-label={t('image.clearAll')}
            >
              {t('image.clearAll')}
            </Button>
          </div>

          <GradientCard
            corner="bottom-right"
            tone="warm"
            className={`flex-1 min-h-0 flex flex-col transition-shadow ${
              dragActive
                ? 'ring-2 ring-[var(--color-blue-500)] ring-offset-2 ring-offset-transparent'
                : ''
            }`}
          >
            <div ref={setMainScrollNode} className="flex-1 min-h-0 overflow-y-auto p-4">
              {items.length === 0 ? (
                <div
                  className="h-full min-h-[260px] flex flex-col items-center justify-center gap-3 text-center px-6 rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)]"
                  style={styles.checker}
                >
                  <div className="app-squircle w-14 h-14 rounded-2xl surface-inset flex items-center justify-center">
                    <ImagePlus className="w-7 h-7 text-text-secondary" />
                  </div>
                  <div>
                    <div className="text-base font-medium">{t('image.dropTitle')}</div>
                    <div className="text-caption text-text-secondary mt-1">
                      {t('image.dropHint')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <Button variant="filled" icon={<ImagePlus />} onClick={openPicker}>
                      {t('image.choose')}
                    </Button>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-text-tertiary">
                    <Clipboard className="w-3.5 h-3.5" />
                    {t('image.pasteHint')}
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(248px,1fr))]">
                  {items.map((item) => {
                    const displayUrl = item.result?.url ?? item.previewUrl;
                    const savedBytes = item.result ? item.size - item.result.size : 0;
                    const savedRatio = item.result && item.size > 0 ? savedBytes / item.size : 0;
                    const larger = item.result ? item.result.size > item.size : false;
                    const processing = item.status === 'processing';
                    return (
                      <div
                        key={item.id}
                        className="surface-inset p-3 flex flex-col gap-2.5 border border-[var(--color-border)]"
                      >
                        <div className="relative">
                          <div
                            className="h-36 rounded-lg flex items-center justify-center overflow-hidden border border-[var(--color-border)]"
                            style={styles.checker}
                          >
                            <img
                              src={displayUrl}
                              alt={item.name}
                              draggable={false}
                              className="max-w-full max-h-full object-contain"
                              onLoad={(event) => {
                                const image = event.currentTarget;
                                if (!item.width && image.naturalWidth) {
                                  commitItems((prev) =>
                                    prev.map((it) =>
                                      it.id === item.id
                                        ? {
                                            ...it,
                                            width: image.naturalWidth,
                                            height: image.naturalHeight,
                                          }
                                        : it,
                                    ),
                                  );
                                }
                              }}
                            />
                          </div>
                          <Tooltip label={t('image.remove')} className="absolute top-1.5 right-1.5">
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              disabled={processing}
                              aria-label={t('image.remove')}
                              className="w-7 h-7 rounded-full surface-card flex items-center justify-center text-text-secondary hover:text-text disabled:opacity-40 disabled:pointer-events-none"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </Tooltip>
                          {processing && (
                            <div className="absolute inset-0 rounded-lg bg-black/35 backdrop-blur-[2px] flex flex-col items-center justify-center gap-1.5 text-white">
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span className="text-[11px]">
                                {t(
                                  item.progress ? STAGE_KEY[item.progress] : 'image.stageDecoding',
                                )}
                              </span>
                            </div>
                          )}
                          {item.status === 'done' && item.result && (
                            <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                              <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                              {item.result.format.toUpperCase()}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate" title={item.name}>
                            {item.result?.name ?? item.name}
                          </div>
                          <div className="text-[11px] text-text-tertiary mt-0.5 tabular-nums">
                            {item.width && item.height
                              ? `${item.width} × ${item.height}`
                              : t('image.dimensionsPending')}
                            {' · '}
                            {formatBytes(item.size)}
                          </div>
                        </div>

                        {item.status === 'error' && item.error && (
                          <div className="flex items-start gap-1.5 text-[11px] leading-snug text-[var(--color-error-text)]">
                            <AlertCircle className="w-3.5 h-3.5 mt-px shrink-0" />
                            {t(`image.error.${item.error}` as TranslationKey)}
                          </div>
                        )}

                        {item.status === 'done' && item.result && (
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[11px] tabular-nums">
                              <span className="text-text-secondary">
                                {formatBytes(item.result.size)}
                                {item.result.width !== item.width ||
                                item.result.height !== item.height ? (
                                  <span className="text-text-tertiary">
                                    {' · '}
                                    {item.result.width} × {item.result.height}
                                  </span>
                                ) : null}
                              </span>
                              <span
                                className={
                                  larger
                                    ? 'text-[var(--color-error-text)] font-medium'
                                    : 'text-[var(--color-success-text)] font-medium'
                                }
                              >
                                {formatPercent(savedRatio, { signed: true })}
                              </span>
                            </div>
                            <Button
                              variant="glass"
                              size="sm"
                              icon={<Download />}
                              className="w-full"
                              onClick={() => downloadItem(item)}
                            >
                              {t('image.download')}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={openPicker}
                    disabled={processingAll}
                    className="min-h-[224px] rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] flex flex-col items-center justify-center gap-2 text-text-tertiary hover:text-text hover:border-[var(--color-blue-500)] transition-colors disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <ImagePlus className="w-6 h-6" />
                    <span className="text-xs">{t('image.addMore')}</span>
                  </button>
                </div>
              )}
            </div>
          </GradientCard>
        </section>
      </div>
    </div>
  );
}
