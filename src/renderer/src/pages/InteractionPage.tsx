import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  useElementBounding,
  useEyeDropper,
  useMouse,
  useMousePressed,
  useScratch,
  type UseScratchState,
} from '@reactuses/core';
import { Button, Slider } from 'glisse';
import { Check, Eraser, Pipette, RotateCcw, X } from 'lucide-react';
import { useI18n } from '../stores/languageStore';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';

/** 调色板默认颜色（取色器取到的颜色会插到最前面并由画布共用） */
const DEFAULT_PALETTE = ['#6366f1', '#8b5cf6', '#ec4899', '#f97316', '#22c55e', '#14b8a6'];
const DEFAULT_COLOR = DEFAULT_PALETTE[0];
const PALETTE_LIMIT = 10;

function DemoCard({
  title,
  desc,
  children,
  className = '',
}: {
  title: string;
  desc: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`app-squircle flex min-w-0 flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-card)] p-5 ${className}`}
    >
      <header>
        <h2 className="text-lead font-semibold text-text">{title}</h2>
        <p className="mt-1 text-caption text-text-tertiary">{desc}</p>
      </header>
      {children}
    </section>
  );
}

/** 1. useMouse：聚光灯跟随指针 */
function SpotlightDemo() {
  const { t } = useI18n();
  const cardRef = useRef<HTMLDivElement>(null);
  const { elementX, elementY, elementW, elementH } = useMouse(cardRef);

  const inside =
    Number.isFinite(elementX) &&
    Number.isFinite(elementY) &&
    elementW > 0 &&
    elementH > 0 &&
    elementX >= 0 &&
    elementX <= elementW &&
    elementY >= 0 &&
    elementY <= elementH;

  const spotlight = inside
    ? `radial-gradient(220px circle at ${elementX}px ${elementY}px, color-mix(in srgb, var(--color-blue-400) 42%, transparent), transparent 70%)`
    : 'none';

  return (
    <DemoCard title={t('interaction.mouse.title')} desc={t('interaction.mouse.desc')}>
      <div
        ref={cardRef}
        className="relative flex min-h-40 select-none flex-col justify-between overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-inset)] p-5"
      >
        {/* 径向渐变完全由 useMouse 的 elementX/elementY 驱动 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{ background: spotlight, opacity: inside ? 1 : 0 }}
        />
        <div className="relative z-10">
          <p className="text-title font-semibold text-text">{t('interaction.mouse.cardTitle')}</p>
          <p className="mt-1 text-body text-text-tertiary">{t('interaction.mouse.cardBody')}</p>
        </div>
        <p className="relative z-10 mt-6 text-caption tabular-nums text-text-secondary">
          {inside
            ? t('interaction.mouse.position', {
                x: Math.round(elementX),
                y: Math.round(elementY),
              })
            : t('interaction.mouse.outside')}
        </p>
      </div>
    </DemoCard>
  );
}

/** 2. useMousePressed：按压状态 + 长按确认 */
function PressDemo() {
  const { t } = useI18n();
  const areaRef = useRef<HTMLDivElement>(null);
  const holdRef = useRef<HTMLButtonElement>(null);
  const [areaPressed, areaSource] = useMousePressed(areaRef);
  const [holdPressed] = useMousePressed(holdRef);
  const [keyHeld, setKeyHeld] = useState(false);
  const [progress, setProgress] = useState(0);

  const holding = holdPressed || keyHeld;
  const confirmed = progress >= 100;

  // 按住期间推进进度；提前松开或已确认后不再累积，松开期间自动归零
  useEffect(() => {
    const timer = window.setInterval(() => {
      setProgress((value) => {
        if (!holding) return 0;
        if (value >= 100) return value;
        return Math.min(100, value + 4);
      });
    }, 40);
    return () => window.clearInterval(timer);
  }, [holding]);

  const resetHold = useCallback(() => {
    setProgress(0);
    setKeyHeld(false);
  }, []);

  const holdLabel = confirmed
    ? t('interaction.press.done')
    : holding
      ? t('interaction.press.holding')
      : t('interaction.press.holdIdle');

  const sourceLabel =
    areaSource === 'touch'
      ? t('interaction.press.touch')
      : areaSource === 'mouse'
        ? t('interaction.press.mouse')
        : null;

  return (
    <DemoCard title={t('interaction.press.title')} desc={t('interaction.press.desc')}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div
          ref={areaRef}
          role="group"
          aria-label={t('interaction.press.area')}
          className={`flex min-h-28 select-none flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border border-dashed p-4 text-center transition-colors ${
            areaPressed
              ? 'border-[var(--color-blue-400)] bg-[var(--color-highlight-bg)]'
              : 'border-[var(--color-border-strong)] bg-[var(--color-surface-inset)]'
          }`}
        >
          <span className="text-caption text-text-tertiary">{t('interaction.press.area')}</span>
          <span className="text-lead font-semibold text-text" aria-live="polite">
            {areaPressed ? t('interaction.press.active') : t('interaction.press.idle')}
          </span>
          <span className="min-h-4 text-caption text-text-secondary">
            {areaPressed && sourceLabel}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            ref={holdRef}
            type="button"
            aria-pressed={confirmed}
            onKeyDown={(event) => {
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                setKeyHeld(true);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === ' ' || event.key === 'Enter') setKeyHeld(false);
            }}
            onBlur={() => setKeyHeld(false)}
            className="relative flex min-h-28 select-none flex-col items-center justify-center gap-1 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] p-4 text-center touch-none transition-colors"
          >
            {/* 进度填充从左侧推进，松手即归零 */}
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 transition-[width] duration-75"
              style={{
                width: `${progress}%`,
                backgroundColor: confirmed
                  ? 'var(--color-success-subtle)'
                  : 'var(--color-highlight-bg)',
              }}
            />
            <span className="relative z-10 flex flex-col items-center gap-1">
              <span className="flex items-center gap-1.5 text-lead font-semibold text-text">
                {confirmed && (
                  <Check className="h-4 w-4 text-[var(--color-success)]" aria-hidden="true" />
                )}
                {holdLabel}
              </span>
              <span className="text-caption text-text-tertiary">
                {t('interaction.press.holdDesc')}
              </span>
            </span>
          </button>
          <div
            role="progressbar"
            aria-label={t('interaction.press.holdAria')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-1.5 overflow-hidden rounded-full bg-[var(--color-border)]"
          >
            <div
              className="h-full rounded-full transition-[width] duration-75"
              style={{
                width: `${progress}%`,
                backgroundColor: confirmed ? 'var(--color-success)' : 'var(--color-blue-500)',
              }}
            />
          </div>
          {confirmed && (
            <div className="flex justify-end">
              <Button variant="glass" size="sm" icon={<RotateCcw />} onClick={resetHold}>
                {t('interaction.press.reset')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </DemoCard>
  );
}

/** 3. useElementBounding：滚动/缩放时实时贴合目标的 Tooltip */
function BoundingDemo() {
  const { t } = useI18n();
  const setScrollNode = useRubberBandScroll();
  const targetRef = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();
  const [visible, setVisible] = useState(false);
  const { x, y, width, height, top, left, update } = useElementBounding(targetRef);

  // 挂载后补测一次，避免首帧尺寸为 0
  useEffect(() => {
    update();
  }, [update]);

  const showTooltip = visible && width > 0 && height > 0;

  return (
    <DemoCard title={t('interaction.bounding.title')} desc={t('interaction.bounding.desc')}>
      {/* 内部滚动容器不会触发 window scroll，因此 onScroll 手动调用 update */}
      <div
        ref={setScrollNode}
        onScroll={update}
        className="h-48 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-inset)]"
      >
        <div className="flex flex-col items-center gap-4 px-4 py-20">
          <p className="text-caption text-text-tertiary">{t('interaction.bounding.hint')}</p>
          <button
            ref={targetRef}
            type="button"
            aria-describedby={showTooltip ? tooltipId : undefined}
            onMouseEnter={() => {
              update();
              setVisible(true);
            }}
            onMouseLeave={() => setVisible(false)}
            onFocus={() => {
              update();
              setVisible(true);
            }}
            onBlur={() => setVisible(false)}
            className="shrink-0 rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-2 text-body font-medium text-text transition-colors hover:bg-[var(--color-surface-inset)]"
          >
            {t('interaction.bounding.target')}
          </button>
          <div className="h-36 shrink-0" aria-hidden="true" />
        </div>
      </div>
      <p className="text-caption tabular-nums text-text-tertiary">
        {t('interaction.bounding.position', {
          top: Math.round(top),
          left: Math.round(left),
          width: Math.round(width),
          height: Math.round(height),
        })}
      </p>
      {showTooltip &&
        createPortal(
          <span
            id={tooltipId}
            role="tooltip"
            className="tooltip-bubble"
            data-side="top"
            style={{ left: x + width / 2, top: y - 6 }}
          >
            {t('interaction.bounding.tooltip')}
          </span>,
          document.body,
        )}
    </DemoCard>
  );
}

/** 4. useScratch：Canvas destination-out 擦除涂层的刮刮卡 */
function ScratchDemo() {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastCheckRef = useRef(0);
  const [revealed, setRevealed] = useState(false);
  const [round, setRound] = useState(0);

  /** 采样透明像素占比，超过一半即视为刮开 */
  const sampleCleared = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      if (width === 0 || height === 0) return 0;
      const data = ctx.getImageData(0, 0, width, height).data;
      let cleared = 0;
      let total = 0;
      for (let index = 3; index < data.length; index += 4 * 16) {
        total += 1;
        if (data[index] === 0) cleared += 1;
      }
      return total === 0 ? 0 : cleared / total;
    },
    [],
  );

  const handleScratch = useCallback(
    (state: UseScratchState) => {
      if (revealed || state.x === undefined || state.y === undefined) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      const dpr = window.devicePixelRatio || 1;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(state.x, state.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 读取整张画布比较耗时，按时间节流采样
      const now = performance.now();
      if (now - lastCheckRef.current < 120) return;
      lastCheckRef.current = now;
      if (sampleCleared(ctx, canvas.width, canvas.height) > 0.5) setRevealed(true);
    },
    [revealed, sampleCleared],
  );

  useScratch(canvasRef, { disabled: revealed, onScratch: handleScratch });

  const drawCover = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cover = ctx.createLinearGradient(0, 0, width, height);
    cover.addColorStop(0, '#475569');
    cover.addColorStop(0.5, '#334155');
    cover.addColorStop(1, '#1e293b');
    ctx.fillStyle = cover;
    ctx.fillRect(0, 0, width, height);

    // 点阵纹理，让涂层在明暗主题下都清晰可辨
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let dotY = 8; dotY < height; dotY += 16) {
      for (let dotX = 8; dotX < width; dotX += 16) {
        ctx.beginPath();
        ctx.arc(dotX, dotY, 1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = `600 ${Math.min(18, Math.max(13, width / 22))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('interaction.scratch.cover'), width / 2, height / 2);
    lastCheckRef.current = 0;
  }, [t]);

  // 初始化 / 重置 / 语言切换时重新铺涂层
  useEffect(() => {
    drawCover();
  }, [drawCover, round]);

  // 容器尺寸变化后重新铺涂层，避免拉伸模糊
  useEffect(() => {
    if (revealed) return;
    const container = containerRef.current;
    if (!container) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        setRevealed(false);
        drawCover();
      });
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [drawCover, revealed]);

  const coverStyle: CSSProperties = {
    cursor: revealed ? 'default' : 'crosshair',
  };

  return (
    <DemoCard title={t('interaction.scratch.title')} desc={t('interaction.scratch.desc')}>
      <div
        ref={containerRef}
        className="relative h-44 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)]"
      >
        {/* 涂层下方的内容：刮开后由 Canvas 的 opacity 过渡露出 */}
        <div
          aria-hidden={!revealed}
          className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 text-center text-white"
          style={{
            background:
              'linear-gradient(135deg, var(--color-blue-500) 0%, #c026d3 58%, #f59e0b 100%)',
          }}
        >
          <p className="text-title font-semibold">{t('interaction.scratch.revealTitle')}</p>
          <p className="text-caption text-white/85">{t('interaction.scratch.revealBody')}</p>
        </div>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t('interaction.scratch.aria')}
          className={`absolute inset-0 h-full w-full touch-none transition-opacity duration-500 ${
            revealed ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
          style={coverStyle}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-caption text-text-tertiary">{t('interaction.scratch.hint')}</p>
        {revealed && (
          <Button
            variant="glass"
            size="sm"
            icon={<RotateCcw />}
            onClick={() => {
              setRevealed(false);
              setRound((value) => value + 1);
            }}
          >
            {t('interaction.scratch.reset')}
          </Button>
        )}
      </div>
    </DemoCard>
  );
}

interface PaletteProps {
  palette: string[];
  activeColor: string;
  pickerSupported: boolean;
  pickError: boolean;
  onPick: () => void;
  onSelectColor: (color: string) => void;
  onRemoveColor: (color: string) => void;
}

/** 5. useEyeDropper：屏幕取色 + 调色板（颜色与画布共享） */
function DropperDemo({
  palette,
  activeColor,
  pickerSupported,
  pickError,
  onPick,
  onSelectColor,
  onRemoveColor,
}: PaletteProps) {
  const { t } = useI18n();

  return (
    <DemoCard title={t('interaction.dropper.title')} desc={t('interaction.dropper.desc')}>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="glass"
          size="sm"
          icon={<Pipette />}
          onClick={onPick}
          disabled={!pickerSupported}
        >
          {t('interaction.dropper.pick')}
        </Button>
        <div className="flex items-center gap-2 text-caption text-text-secondary">
          <span>{t('interaction.dropper.current')}</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface-inset)] px-2 py-1 text-text">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 rounded-full border border-[var(--color-border-strong)]"
              style={{ backgroundColor: activeColor }}
            />
            <span className="font-medium tabular-nums">{activeColor}</span>
          </span>
        </div>
      </div>

      {!pickerSupported && (
        <p className="text-caption text-text-tertiary">{t('interaction.dropper.unsupported')}</p>
      )}
      {pickError && (
        <p className="text-caption text-[var(--color-error-text)]" role="alert">
          {t('interaction.dropper.failed')}
        </p>
      )}

      <div>
        <p className="mb-1.5 text-caption text-text-secondary">
          {t('interaction.dropper.palette')}
        </p>
        {palette.length === 0 ? (
          <p className="text-caption text-text-tertiary">{t('interaction.dropper.empty')}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {palette.map((color) => {
              const active = activeColor.toLowerCase() === color.toLowerCase();
              return (
                <div
                  key={color}
                  className={`flex items-center gap-0.5 rounded-full border p-1 transition-colors ${
                    active
                      ? 'border-[var(--color-text)] bg-[var(--color-surface-inset)]'
                      : 'border-[var(--color-border)]'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={t('interaction.dropper.select', { color })}
                    aria-pressed={active}
                    onClick={() => onSelectColor(color)}
                    className="flex min-h-6 items-center gap-1.5 rounded-full px-1.5 text-caption text-text transition-colors hover:bg-[var(--color-surface-inset)]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 rounded-full border border-[var(--color-border-strong)]"
                      style={{ backgroundColor: color }}
                    />
                    <span className="tabular-nums">{color}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={t('interaction.dropper.remove', { color })}
                    onClick={() => onRemoveColor(color)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-text-tertiary transition-colors hover:bg-[var(--color-surface-inset)] hover:text-text"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DemoCard>
  );
}

/** 综合画布：三个 hook 联动（光标坐标 / 按压状态 / 绘制笔迹）+ 共享调色板 */
function DrawingBoard({
  palette,
  activeColor,
  pickerSupported,
  pickError,
  onPick,
  onSelectColor,
}: Omit<PaletteProps, 'onRemoveColor'>) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [brushSize, setBrushSize] = useState(6);
  const [strokeCount, setStrokeCount] = useState(0);
  const [dirty, setDirty] = useState(false);

  const { elementX, elementY, elementW, elementH } = useMouse(canvasRef);
  const [pressed] = useMousePressed(canvasRef);

  const inside =
    Number.isFinite(elementX) &&
    Number.isFinite(elementY) &&
    elementW > 0 &&
    elementH > 0 &&
    elementX >= 0 &&
    elementX <= elementW &&
    elementY >= 0 &&
    elementY <= elementH;

  /** 按当前 DPR 重建画布后备缓冲（重设 width/height 会清空内容与变换） */
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    resizeCanvas();
    const observer = new ResizeObserver(() => {
      resizeCanvas();
      lastPointRef.current = null;
      setStrokeCount(0);
      setDirty(false);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [resizeCanvas]);

  const drawDot = useCallback(
    (x: number, y: number) => {
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.fillStyle = activeColor;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(brushSize / 2, 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    [activeColor, brushSize],
  );

  const scratchState = useScratch(canvasRef, {
    onScratchStart: (state) => {
      lastPointRef.current = null;
      setDirty(true);
      setStrokeCount((count) => count + 1);
      if (state.x !== undefined && state.y !== undefined) drawDot(state.x, state.y);
    },
    onScratch: (state) => {
      if (state.x === undefined || state.y === undefined) return;
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      const previous = lastPointRef.current;
      if (!previous) {
        drawDot(state.x, state.y);
      } else {
        ctx.save();
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = brushSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(previous.x, previous.y);
        ctx.lineTo(state.x, state.y);
        ctx.stroke();
        ctx.restore();
      }
      lastPointRef.current = { x: state.x, y: state.y };
    },
  });

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    lastPointRef.current = null;
    setStrokeCount(0);
    setDirty(false);
  }, []);

  const statusLabel = scratchState.isScratching
    ? t('interaction.canvas.statusDrawing')
    : pressed
      ? t('interaction.canvas.statusPressed')
      : inside
        ? t('interaction.canvas.statusHover')
        : t('interaction.canvas.statusIdle');

  return (
    <DemoCard
      title={t('interaction.canvas.title')}
      desc={t('interaction.canvas.desc')}
      className="xl:col-span-2"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t('interaction.dropper.palette')}
        >
          {palette.map((color) => {
            const active = activeColor.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                aria-label={t('interaction.canvas.colorAria', { color })}
                aria-pressed={active}
                onClick={() => onSelectColor(color)}
                className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 focus-visible:scale-110 ${
                  active ? 'border-[var(--color-text)]' : 'border-transparent'
                }`}
                style={{ backgroundColor: color }}
              />
            );
          })}
        </div>
        <Button
          variant="glass"
          size="sm"
          icon={<Pipette />}
          onClick={onPick}
          disabled={!pickerSupported}
        >
          {t('interaction.canvas.pick')}
        </Button>
        <Button variant="glass" size="sm" icon={<Eraser />} onClick={clearCanvas} disabled={!dirty}>
          {t('interaction.canvas.clear')}
        </Button>
        <div className="flex min-w-40 flex-1 items-center gap-2">
          <span className="shrink-0 text-caption tabular-nums text-text-secondary">
            {t('interaction.canvas.brush', { size: brushSize })}
          </span>
          <Slider
            className="min-w-0 flex-1"
            min={2}
            max={24}
            step={1}
            value={brushSize}
            onValueChange={(value) => setBrushSize(Math.round(value))}
            aria-label={t('interaction.canvas.brushAria')}
          />
        </div>
      </div>

      {pickError && (
        <p className="text-caption text-[var(--color-error-text)]" role="alert">
          {t('interaction.dropper.failed')}
        </p>
      )}

      <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-inset)]">
        <canvas
          ref={canvasRef}
          aria-label={t('interaction.canvas.canvasAria')}
          className="block h-64 w-full cursor-crosshair touch-none"
        />
      </div>

      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption tabular-nums text-text-secondary"
      >
        <span>
          {t('interaction.canvas.status')}: {statusLabel}
        </span>
        <span>
          {t('interaction.canvas.cursor')}:{' '}
          {inside
            ? `${Math.round(elementX)}, ${Math.round(elementY)}`
            : t('interaction.canvas.outside')}
        </span>
        <span>
          {t('interaction.canvas.strokes')}: {strokeCount}
        </span>
      </div>
    </DemoCard>
  );
}

export default function InteractionPage() {
  const { t } = useI18n();
  const setPageScrollNode = useRubberBandScroll();
  const [pickerSupported, openPicker] = useEyeDropper();
  const [palette, setPalette] = useState<string[]>(DEFAULT_PALETTE);
  const [activeColor, setActiveColor] = useState(DEFAULT_COLOR);
  const [pickError, setPickError] = useState(false);

  const handlePick = useCallback(async () => {
    if (!pickerSupported) return;
    setPickError(false);
    try {
      const result = await openPicker();
      const hex = result.sRGBHex;
      if (!hex) return;
      setActiveColor(hex);
      setPalette((previous) =>
        [hex, ...previous.filter((color) => color.toLowerCase() !== hex.toLowerCase())].slice(
          0,
          PALETTE_LIMIT,
        ),
      );
    } catch (error) {
      // 用户按 Esc 取消会抛出 AbortError，不视为失败
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setPickError(true);
    }
  }, [openPicker, pickerSupported]);

  const handleRemoveColor = useCallback(
    (color: string) => {
      const next = palette.filter((item) => item !== color);
      setPalette(next);
      if (activeColor.toLowerCase() === color.toLowerCase()) {
        setActiveColor(next[0] ?? DEFAULT_COLOR);
      }
    },
    [activeColor, palette],
  );

  return (
    <div className="flex h-full flex-col px-8 py-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden surface-card">
        <header className="shrink-0 border-b border-[var(--color-border)] px-6 py-4">
          <h1 className="text-title-lg font-semibold text-text">{t('interaction.title')}</h1>
          <p className="mt-1 text-body text-text-tertiary">{t('interaction.subtitle')}</p>
        </header>

        <div ref={setPageScrollNode} className="min-h-0 flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <SpotlightDemo />
            <PressDemo />
            <BoundingDemo />
            <ScratchDemo />
            <DropperDemo
              palette={palette}
              activeColor={activeColor}
              pickerSupported={pickerSupported}
              pickError={pickError}
              onPick={handlePick}
              onSelectColor={setActiveColor}
              onRemoveColor={handleRemoveColor}
            />
            <DrawingBoard
              palette={palette}
              activeColor={activeColor}
              pickerSupported={pickerSupported}
              pickError={pickError}
              onPick={handlePick}
              onSelectColor={setActiveColor}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
