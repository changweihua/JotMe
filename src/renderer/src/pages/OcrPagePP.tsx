// src/renderer/src/pages/OcrPagePP.tsx
import { formatPercent } from '../lib/format';
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { usePPOCR, MODEL_VARIANTS } from '../hooks/usePPOCR';
import type { ModelVariant } from '../hooks/usePPOCR';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { AlertTriangle } from 'lucide-react';
import { pressable } from '../lib/pressable';
import { Button, Progress } from 'glisse';
import { SegmentedControl } from '../components/SegmentedControl';
import { useI18n } from '../stores/languageStore';
import { isAbortError } from '../lib/abortError';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';

// WebGPU 属于实验性 API，DOM lib 未声明 Navigator.gpu，按可选属性收窄后再判断
const IS_WEBGPU_AVAILABLE = !!(navigator as Navigator & { gpu?: unknown }).gpu;

function OcrPageContent() {
  const {
    status,
    error,
    progress,
    results,
    imageData,
    runOCR,
    setImageData,
    variant,
    switchVariant,
    backend,
  } = usePPOCR();
  const { t } = useI18n();
  const setScrollNode = useRubberBandScroll();

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  const releaseImageUrl = useCallback(() => {
    if (imageUrl) {
      URL.revokeObjectURL(imageUrl);
    }
  }, [imageUrl]);

  useEffect(() => {
    return releaseImageUrl;
  }, [releaseImageUrl]);

  const drawImageWithBoxes = useCallback((imgData: ImageData, boxes: typeof results) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = imgData.width;
    canvas.height = imgData.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.putImageData(imgData, 0, 0);

    if (boxes.length === 0) return;

    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;

    for (const r of boxes) {
      const conf = typeof r.confidence === 'number' && isFinite(r.confidence) ? r.confidence : 0.05;
      const color = conf > 0.04 ? '#00aa55' : conf > 0.02 ? '#cc8800' : '#cc6600';
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.fillStyle = color;
      ctx.strokeRect(r.box.x0, r.box.y0, r.box.x1 - r.box.x0, r.box.y1 - r.box.y0);
      ctx.fillText(`${r.text} (${formatPercent(conf, { digits: 2 })})`, r.box.x0, r.box.y0 - 6);
    }
    ctx.shadowBlur = 0;
  }, []);

  // 渐进式重绘：每当识别结果或图像变化时，在 Canvas 上叠加文本框
  useEffect(() => {
    if (imageData && canvasRef.current) {
      drawImageWithBoxes(imageData, results);
    }
  }, [results, imageData, drawImageWithBoxes]);

  const loadImage = useCallback(
    (file: File) => {
      releaseImageUrl();
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          setImageData(imgData);
          setImageFile(file);
          setImageUrl(URL.createObjectURL(file));
        };
        img.src = e.target?.result as string;
      };
      reader.readAsDataURL(file);
    },
    [releaseImageUrl, setImageData],
  );

  const handleOCR = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const imgData = canvas
      .getContext('2d', { willReadFrequently: true })!
      .getImageData(0, 0, canvas.width, canvas.height);
    const startTime = Date.now();
    try {
      // 推理在 Worker 中执行，结果通过 results 状态渐进式回传并自动重绘
      await runOCR(imgData);
      // 记录 PaddleOCR 用量
      try {
        window.api.aiUsage.log({
          model_id: 'paddleocr',
          model_name: 'PaddleOCR',
          provider: 'local',
          usage_type: 'ocr',
          latency_ms: Date.now() - startTime,
          success: true,
        });
      } catch {
        /* usage 记录失败不影响主流程 */
      }
    } catch (err) {
      // 取消/卸载导致的中断不是失败：跳过错误日志与失败埋点
      if (isAbortError(err)) return;
      console.error(err);
      try {
        window.api.aiUsage.log({
          model_id: 'paddleocr',
          model_name: 'PaddleOCR',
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
  }, [runOCR]);

  const handleClear = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    setImageFile(null);
    releaseImageUrl();
    setImageUrl(null);
    setImageData(null);
  }, [releaseImageUrl, setImageData]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadImage(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    const file = e.dataTransfer.files?.[0];
    if (file) loadImage(file);
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files[0];
      if (file && file.type.startsWith('image/')) {
        loadImage(file);
      }
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, [loadImage]);

  const statusDot = () => {
    if (status === 'loading') return <span className="status-dot loading" />;
    if (status === 'ready') return <span className="status-dot ready" />;
    if (status === 'error') return <span className="status-dot error" />;
    return <span className="status-dot idle" />;
  };

  const statusLabel = {
    idle: t('ocrpp.status.idle'),
    loading: t('ocrpp.status.loading'),
    ready: t('ocrpp.status.ready'),
    running: t('ocrpp.status.running'),
    error: t('ocrpp.status.error'),
  }[status];

  const isReady = status === 'ready';
  const isRunning = status === 'running';
  const hasImage = imageUrl !== null;

  return (
    <div className="flex flex-col h-full px-8 py-4 gap-4 text-text overflow-hidden">
      <header className="flex items-center gap-4 px-6 py-3 border-b border-[var(--color-border)] surface-card shrink-0">
        {t('ocrpp.title')}
        <span className="px-3 py-1 text-caption border border-[var(--color-blue-300)] bg-[var(--color-blue-50)] text-[var(--color-blue-600)] rounded-full">
          PP-OCRv6 {variant} + onnxruntime-web
        </span>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row gap-6 p-6 min-h-0 overflow-hidden surface-card">
        {/* 左侧：图片上传 + Canvas */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0 surface-card p-4">
          <div
            className="border-2 border-dashed border-[var(--color-border)]/70 rounded-lg p-8 text-center cursor-pointer hover:border-[var(--color-blue-400)] hover:bg-[var(--color-blue-50)] transition shrink-0"
            {...pressable(() => fileInputRef.current?.click(), { label: t('ocrpp.selectImage') })}
            onDragOver={handleDragOver}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <div className="text-4xl mb-2 opacity-60">📷</div>
            <div className="text-body text-text-tertiary">{t('ocrpp.dropHint')}</div>
            {t('ocrpp.formats')}
            <input
              ref={fileInputRef}
              type="file"
              aria-label={t('ocrpp.selectImage')}
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="mt-4 bg-[var(--color-surface-inset)] rounded-lg border border-[var(--color-border)] overflow-hidden flex-1 min-h-0 flex items-center justify-center">
            <canvas ref={canvasRef} className="max-w-full max-h-full object-contain" />
            {!hasImage && (
              <div className="absolute py-8 text-center text-text-tertiary">
                {t('ocrpp.emptyHint')}
              </div>
            )}
          </div>
        </div>

        {/* 右侧：状态、进度、结果 */}
        <div className="w-full lg:w-96 flex-shrink-0 space-y-4 flex flex-col min-h-0 overflow-hidden">
          {/* 模型状态 */}
          <div className="surface-card border border-[var(--color-border)] rounded-lg p-4 shrink-0">
            <div className="text-caption font-semibold text-text-tertiary uppercase tracking-wider">
              {t('ocrpp.modelStatus')}
            </div>

            {/* 模型变体选择：自研按钮组 → glisse SegmentedControl（加载/运行中不响应切换） */}
            <div className="mt-3">
              <label className="text-caption text-text-tertiary mb-1 block">
                {t('ocrpp.modelVariant')}
              </label>
              <SegmentedControl
                aria-label={t('ocrpp.modelVariant')}
                items={MODEL_VARIANTS.map((v) => ({
                  value: v.id,
                  label: (
                    <span className="flex flex-col leading-tight">
                      {v.id}
                      <span className="text-caption opacity-60">{v.size}</span>
                    </span>
                  ),
                }))}
                value={variant}
                onValueChange={(next) => {
                  if (status === 'loading' || status === 'running') return;
                  switchVariant(next as ModelVariant);
                }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between">
              {t('ocrpp.status')}
              <span className="flex items-center gap-2 text-body">
                {statusDot()}
                {statusLabel}
              </span>
            </div>
            {status === 'loading' && (
              <div className="mt-2">
                <Progress
                  aria-label={t('ocrpp.loadProgress')}
                  value={progress.percent}
                  max={100}
                  className="w-full max-w-none! h-1.5! rounded-full! bg-zinc-200! dark:bg-zinc-700/60! [&_.lg-progress-fill]:bg-gradient-to-r! [&_.lg-progress-fill]:from-[var(--color-blue-500)]! [&_.lg-progress-fill]:to-green-500! [&_.lg-progress-fill]:transition-all! [&_.lg-progress-fill]:duration-300!"
                />
                <div className="flex justify-between text-caption text-text-tertiary mt-1">
                  <span>{progress.step}</span>
                  <span>{progress.percent}%</span>
                </div>
              </div>
            )}
            {status === 'error' && <div className="mt-2 text-body text-red-500">❌ {error}</div>}
          </div>

          {!IS_WEBGPU_AVAILABLE && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-800/50 shrink-0">
              <p className="text-caption font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle size={12} /> {t('ocrpp.webgpuMissing')}
              </p>
              <p className="text-caption text-amber-600/80 dark:text-amber-500/80 mt-1 leading-relaxed">
                {t('ocrpp.webgpuFallback')}
              </p>
            </div>
          )}

          {/* OCR 进度（运行时） */}
          {isRunning && (
            <div className="surface-card border border-[var(--color-border)] rounded-lg p-4 shrink-0">
              <div className="text-caption font-semibold text-text-tertiary uppercase tracking-wider">
                {t('ocrpp.progress')}
              </div>
              <div className="mt-2">
                <Progress
                  aria-label={t('ocrpp.progress')}
                  value={progress.percent}
                  max={100}
                  className="w-full max-w-none! h-1.5! rounded-full! bg-zinc-200! dark:bg-zinc-700/60! [&_.lg-progress-fill]:bg-gradient-to-r! [&_.lg-progress-fill]:from-[var(--color-blue-500)]! [&_.lg-progress-fill]:to-green-500! [&_.lg-progress-fill]:transition-all! [&_.lg-progress-fill]:duration-300!"
                />
                <div className="flex justify-between text-caption text-text-tertiary mt-1">
                  <span>{progress.step}</span>
                  <span>{progress.percent}%</span>
                </div>
              </div>
            </div>
          )}

          {/* 操作按钮（主操作 filled，次操作 glass；loading 由 glisse 承担） */}
          <div className="flex gap-2 shrink-0">
            <Button
              variant="filled"
              className="flex-1"
              loading={isRunning}
              disabled={!isReady || isRunning || !hasImage}
              onClick={handleOCR}
            >
              {isRunning ? t('ocrpp.running') : t('ocrpp.start')}
            </Button>
            <Button variant="glass" className="flex-1" disabled={!hasImage} onClick={handleClear}>
              {t('ocrpp.clear')}
            </Button>
          </div>

          {/* 识别结果 */}
          <div className="surface-card border border-[var(--color-border)] rounded-lg flex-1 min-h-0 overflow-hidden flex flex-col">
            <div className="flex justify-between items-center px-4 py-2 border-b border-[var(--color-border)] shrink-0">
              <span className="text-caption font-semibold text-text-tertiary uppercase tracking-wider">
                {t('ocrpp.results')}
              </span>
              <span className="text-caption text-[var(--color-blue-500)]">
                {results.length > 0 ? t('ocrpp.blocks', { n: results.length }) : t('ocrpp.waiting')}
              </span>
            </div>
            <div
              ref={setScrollNode}
              className="p-4 overflow-y-auto font-mono text-body space-y-2 flex-1"
            >
              {results.length === 0 ? (
                <div className="text-text-tertiary text-body">
                  {status === 'idle' ? t('ocrpp.idleHint') : t('ocrpp.uploadHint')}
                </div>
              ) : (
                results.map((r, i) => {
                  const conf = r.confidence || 0.05;
                  const color = conf > 0.04 ? '#00aa55' : conf > 0.02 ? '#cc8800' : '#cc6600';
                  return (
                    <div
                      key={i}
                      className="pl-3 border-l-4 rounded-r bg-[var(--color-surface-inset)]"
                      style={{ borderLeftColor: color }}
                    >
                      <div className="text-caption text-text-tertiary">
                        #{i + 1} conf {formatPercent(conf, { digits: 2 })}{' '}
                        {t('ocrpp.blockMeta', { n: r.charCount })}
                      </div>
                      <div className="text-body" style={{ color }}>
                        {r.text}
                      </div>
                    </div>
                  );
                })
              )}
              {results.length > 0 && (
                <div className="border-t border-[var(--color-border)] mt-2 pt-2">
                  <div className="text-caption text-text-tertiary mb-1">{t('ocrpp.fullText')}</div>
                  <div className="text-body text-text whitespace-pre-wrap">
                    {results.map((r) => r.text).join('\n')}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 底部状态栏 */}
      <div className="text-caption text-text-tertiary text-center py-2 border-t border-[var(--color-border)] surface-card shrink-0">
        {backend
          ? t('ocrpp.backend', { backend: backend.toUpperCase() })
          : IS_WEBGPU_AVAILABLE
            ? t('ocrpp.webgpuDetected')
            : t('ocrpp.webgpuUnsupported')}
        ｜ {t('ocrpp.footerStatus', { status: t(`ocrpp.status.${status}`) })}
      </div>
    </div>
  );
}

// 错误边界包装
export default function OcrPagePP() {
  return (
    <ErrorBoundary>
      <OcrPageContent />
    </ErrorBoundary>
  );
}
