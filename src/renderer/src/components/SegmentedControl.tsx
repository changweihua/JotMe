import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { SegmentedControl as GlisseSegmentedControl, type SegmentedControlProps } from 'glisse';

/** glisse 每段默认宽度（无标签内容时的兜底） */
const BASE_TAB_WIDTH = 84;
/** 独立分段控件：标签左右各留约 10px，胶囊内再扣掉 2px 内缩，视觉不贴边 */
const TAB_HORIZONTAL_PADDING = 24;
/** 撑满型分段控件：容器不足时的最小左右留白（保证文字不裁切） */
const FILL_MIN_HORIZONTAL_PADDING = 8;

/** 测量所有标签中渲染最宽的一项（含图标、间距与字体加载后的真实宽度） */
function useMaxLabelWidth(
  controlRef: RefObject<HTMLDivElement | null>,
  items: SegmentedControlProps['items'],
  size: SegmentedControlProps['size'],
): number {
  const [maxWidth, setMaxWidth] = useState(0);

  const measure = useCallback(() => {
    const root = controlRef.current;
    if (!root) return;
    let widest = 0;
    root.querySelectorAll<HTMLElement>('.lg-tab .lg-tab-text').forEach((label) => {
      // scrollWidth 兜底：若标签被外层宽度约束，仍能拿到未裁切的文本宽度
      widest = Math.max(widest, label.getBoundingClientRect().width, label.scrollWidth);
    });
    // 向上取整，避免亚像素宽度在相邻帧间来回跳动
    const next = Math.ceil(widest);
    setMaxWidth((prev) => (prev === next ? prev : next));
  }, [controlRef]);

  // 每次渲染后重测：语言切换、选项增删、选中字重变化都会改变标签宽度
  useLayoutEffect(() => {
    measure();
  });

  // 字体异步加载完成或样式/内容尺寸变化（如响应式字号）时实时重测
  useLayoutEffect(() => {
    const root = controlRef.current;
    if (!root) return;
    const remeasure = () => measure();

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(remeasure);
      root.querySelectorAll<HTMLElement>('.lg-tab .lg-tab-text').forEach((label) => {
        observer?.observe(label);
      });
    }

    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener('loadingdone', remeasure);
    void fonts?.ready.then(remeasure).catch(() => {});

    return () => {
      observer?.disconnect();
      fonts?.removeEventListener('loadingdone', remeasure);
    };
  }, [items, size, controlRef, measure]);

  return maxWidth;
}

/**
 * 自适应标签宽度的 SegmentedControl（透传 glisse 全部属性）。
 *
 * glisse 每段固定 84px，中英文标签长度差异很大（英文更宽、中文更紧凑），
 * 写死 `--lg-tab-width` 容易文字贴边或溢出。这里在真实 DOM 上实时测量每个
 * `.lg-tab-text` 的渲染宽度（包含图标/间距/字体），把最宽项加上左右留白写入
 * CSS 变量；切换语言、字体加载完成、标签内容变化都会自动重新测量。
 */
export const SegmentedControl = forwardRef<HTMLDivElement, SegmentedControlProps>(
  function SegmentedControl({ items, className, style, size, ...rest }, forwardedRef) {
    const controlRef = useRef<HTMLDivElement | null>(null);
    const setControlRef = useCallback(
      (node: HTMLDivElement | null) => {
        controlRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef],
    );
    const maxLabelWidth = useMaxLabelWidth(controlRef, items, size);
    const tabWidth = Math.max(BASE_TAB_WIDTH, maxLabelWidth + TAB_HORIZONTAL_PADDING);

    return (
      <GlisseSegmentedControl
        ref={setControlRef}
        items={items}
        size={size}
        className={`flg-segmented${className ? ` ${className}` : ''}`}
        style={
          {
            ...style,
            '--lg-tab-width': `${tabWidth}px`,
          } as CSSProperties
        }
        {...rest}
      />
    );
  },
);

/**
 * 占满容器宽度的 SegmentedControl。
 *
 * glisse 无原生撑满支持：标签宽度与选中块位移都由 `--lg-tab-width`（长度值）决定，
 * 百分比会让 thumb 的 translateX 相对自身宽度错位。这里用容器查询单位 `cqw`
 * 把「容器宽 ÷ 项数」直接写进该变量，首帧即正确，无需 ResizeObserver。
 *
 * 同时实时测量最宽标签得到最小段宽：容器足够时均分撑满，标签始终留有呼吸空间；
 * 容器放不下时保持最小段宽并允许横向滚动，避免多项筛选栏里标签互相重叠或裁切。
 */
export function SegmentedControlFill({ items, className, style, ...rest }: SegmentedControlProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlRef = useRef<HTMLDivElement | null>(null);
  const maxLabelWidth = useMaxLabelWidth(controlRef, items, rest.size);
  const itemCount = Math.max(items.length, 1);
  const minTabWidth =
    maxLabelWidth > 0 ? Math.ceil(maxLabelWidth + FILL_MIN_HORIZONTAL_PADDING) : 0;
  const fillWidth = `calc(100cqw / ${itemCount})`;
  const tabWidth = minTabWidth > 0 ? `max(${minTabWidth}px, ${fillWidth})` : fillWidth;
  const [needsScroll, setNeedsScroll] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateScrollState = () => {
      const available = container.getBoundingClientRect().width;
      const next = minTabWidth > 0 && available > 0 && minTabWidth * itemCount > available;
      setNeedsScroll((prev) => (prev === next ? prev : next));
    };

    updateScrollState();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(container);
    return () => observer.disconnect();
  }, [minTabWidth, itemCount]);

  return (
    <div
      ref={containerRef}
      className={`flg-seg-fill w-full min-w-0 flex ${
        needsScroll ? 'overflow-x-auto hide-scrollbar' : ''
      } ${className ?? ''}`}
      style={{ containerType: 'inline-size' }}
    >
      <GlisseSegmentedControl
        ref={controlRef}
        items={items}
        className="flg-segmented"
        style={
          {
            ...style,
            flexShrink: 0,
            '--lg-tab-width': tabWidth,
          } as CSSProperties
        }
        {...rest}
      />
    </div>
  );
}
