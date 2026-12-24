import { useEffect, useState, useRef, useCallback, useMemo, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { SPRING_SPRING } from './Motion';
import { HardwareStatusRing } from './HardwareStatusRing';
import WidgetIcon from './WidgetIcon';
import { writeLiquidSpotLocal, fadeLiquidSpot } from '../hooks/useLiquidGlass';
import { translate } from '../stores/languageStore';
import type { ResolvedLanguage, TranslationKey } from '../lib/i18n';
// 径向 overlay 专用 token 层：本组件跑在独立透明窗口（radial.html → radial-entry.tsx），
// 该窗口只加载 radial-only.css、不加载 index.css，也没有 .dark / data-accent，
// 因此由 RadialTheme.css 提供同名语义 token；HardwareStatusRing 也在首帧 getComputedStyle 读取它。
// 必须在首次渲染前完成注入 → 放在组件模块顶层 import。
import './RadialTheme.css';

/* ── 尺寸参数（所有派生值均从这里计算，无硬编码） ── */
const OUTER_R = 94;
const INNER_R = 38;
const GAP_PX = 3;
const CENTER_R = 24;
const WIDGET_SIZE = 206;
const CX = WIDGET_SIZE / 2;
const CY = WIDGET_SIZE / 2;
const ICON_R = (INNER_R + OUTER_R) / 2; // 图标中心半径 = 66
const TOOLTIP_R = CENTER_R + 12; // tooltip 半径，在中心和环之间
const EXPANDED_CLIP_R = OUTER_R + GAP_PX + 2; // 玻璃盘直径半径（=99；原 clip 展开半径已不再动画）
const ICON_SIZE = 24; // 图标渲染尺寸
const ICON_CONTAINER = 40; // 图标容器尺寸
/** 收起态缩放起点：scale(0.55→1) 以圆心为基点承载「从中心长大」的揭示观感
 *  （透明度 0 兜底隐藏，起幅取 0.55 避免从过小半径起步的弹簧抖动感） */
const REVEAL_COLLAPSED_SCALE = 0.55;
/** 动画短路窗口上限（ms）：以 onAnimationComplete 提前解除，此值只作防泄漏兜底
 *  （SPRING_SPRING stiffness 180 / damping 28 临界阻尼实际收尾 ~600-700ms > 旧 400ms 固定窗口） */
const ANIM_GATE_CAP_MS = 900;

// 记了么程序图标（与 resources/icon.svg 同源，base64 内嵌供径向菜单独立窗口使用）
const ICON_SVG = `data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPCEtLQogIEpvdE1l44CM6K6w5LqG5LmI44CN5Li75Zu+5qCH77yI55+i6YeP5rqQ77yJCiAg6K6+6K6h77ya5Lqu6JOd57Sr5ZyG6KeS5bqV77yIIzU5QTJGRiDihpIgIzdENTNGNe+8iSsg55m96Imy6Zq25Lmm44CM6K6w44CN5Y2V5a2X5pS+5aSn5bGF5LitICsg6Z2S57qi5Y+M6Imy55+t6ISJ5pCP5LiL5YiS57q/44CCCiAg5bCP5bC65a+455So5Y2V5a2X5L+d6K+BIDE2fjMycHgg5Y+v6L6o6K+G77yb5a6M5pW055qE44CM6K6w5LqG5LmI44CN5LiJ5a2X6Zq25Lmm5a2X5qCH6KeBIHJlc291cmNlcy9sb2dvL+OAggogIOa0vueUn+aWh+S7tu+8mmljb24ucG5nIC8gaWNvbi5pY28gLyBpY29uLmljbnPvvIjnlLEgc2NyaXB0cy9nZW4tYnJhbmQtaWNvbnMudHMg57uf5LiA55Sf5oiQ77yM5Yu/55So5YW25a6D5bel5YW35riy5p+T77yJ44CCCi0tPgo8c3ZnIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgdmlld0JveD0iMCAwIDEwMjQgMTAyNCIgd2lkdGg9IjEwMjQiIGhlaWdodD0iMTAyNCI+CjxkZWZzPgogIDxsaW5lYXJHcmFkaWVudCBpZD0iYmciIHgxPSIwIiB5MT0iMCIgeDI9IjEiIHkyPSIxIj48c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiM1OUEyRkYiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiM3RDUzRjUiLz48L2xpbmVhckdyYWRpZW50PgogIDxsaW5lYXJHcmFkaWVudCBpZD0icHVsc2UiIHgxPSIwIiB5MT0iMCIgeDI9IjEiIHkyPSIwIj48c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiMyMkQzRUUiLz48c3RvcCBvZmZzZXQ9IjAuNSIgc3RvcC1jb2xvcj0iIzIyRDNFRSIvPjxzdG9wIG9mZnNldD0iMC41IiBzdG9wLWNvbG9yPSIjRkY0RDZEIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjRkY0RDZEIi8+PC9saW5lYXJHcmFkaWVudD4KPC9kZWZzPgo8cmVjdCB3aWR0aD0iMTAyNCIgaGVpZ2h0PSIxMDI0IiByeD0iMTgwIiBmaWxsPSJ1cmwoI2JnKSIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSg2MS45LDY0Mi41KSBzY2FsZSgwLjg1KSI+PHBhdGggZD0iTTc1Ni02MzNRNzcwLTYzOCA3ODAtNjQyUTc5MC02NDYgNzk0LTY0N1E3OTUtNjQ3IDc4Ni01NDZRNzg0LTUxMiA3ODItNDk1UTc3NS00MjMgNzcwLjUwLTM4MlE3NjYtMzQxIDc2NC0zNDBRNzYyLTMzNyA3MzItMzM2UTcwMi0zMzUgNjQwLTMzNUw1MjAtMzM1TDUxOS0zMTdRNTE5LTI3NCA1MjQtMjM0UTUyNS0yMTUgNTI3LjUwLTIwM1E1MzAtMTkxIDUzMy41MC0xODZRNTM3LTE4MSA1NDktMTcxUTU2OC0xNTUgNTgxLTE0OFE2MDItMTM4IDY1MS41MC0xMzBRNzAxLTEyMiA3NjItMTIwTDgxNC0xMTlMODMzLTEyNlE4NTMtMTMzIDg2My0xNDBRODc5LTE1MCA5MDItMTY2UTkyNS0xODIgOTQyLTE5NUw5NTQtMjA0TDk1NC0xOTVROTU3LTE2OCA5MzMtMTA5LjUwUTkwOS01MSA4ODQtMjNRODc0LTEzIDg2My04UTg1Mi0zIDgzNi0zUTgxOC0zIDc5Mi04LjUwUTc2Ni0xNCA3MTgtMjZMNjE1LTUzUTU1NC02OSA1MjYuNTAtODBRNDk5LTkxIDQ4My0xMDdRNDY1LTEyNSA0NTgtMTUwLjUwUTQ1MS0xNzYgNDQ3LTIzMlE0NDUtMjc2IDQzNi0zNDZRNDI5LTQxNyA0MzAtNDE3UTQ0Mi00MTYgNDU1LTQxM1E0NjktNDEwIDQ4MS41MC00MDlRNDk0LTQwOCA1MTctNDA4TDU4MC00MDhMNjM0LTQxMFE2ODUtNDEyIDY4Ni00MTJRNjg4LTQxMyA2OTAtNDE1UTY5Mi00MTcgNjkzLTQyMFE2OTUtNDMxIDY5OC41MC00NTMuNTBRNzAyLTQ3NiA3MDQtNTAxTDcwNS01MTlMNjYyLTUxOFE2MzQtNTE1IDU3My01MTVRNTY2LTUxNCA1NTItNTE0TDUwOC01MTNRNDkzLTUxMyA0ODguNTAtNTE0UTQ4NC01MTUgNDgzLTUxOFE0ODEtNTIzIDQ3NC41MC01NThRNDY4LTU5MyA0NjYtNjA2TDQ3Ny02MDRRNDg4LTYwMCA1MTAuNTAtNTk3LjUwUTUzMy01OTUgNTU4LTU5NVE2MTctNTk1IDY1OS41MC02MDMuNTBRNzAyLTYxMiA3NTYtNjMzTTMyMi02NDBRMzQ0LTY0NiAzNDQtNjQyUTM0NC02MzggMzIwLTU3OFEyOTYtNTE4IDI5MS01MTBRMjg0LTUwMCAyODAtNTAwUTI3Ni01MDAgMjYxLTUxMlEyNTYtNTE1IDIxNS01NDhRMjA0LTU1OSAxOTItNTY4UTE4NS01NzMgMTc2LTU4MlExNTUtNTk4IDE2Ni01OThRMTY4LTU5OCAyMDAtNjA2UTIzNC02MTYgMjc5LTYyOFEyOTQtNjMzIDMyMi02NDBNMjczLTQ1NVEzMzYtNDY1IDMzNi00NjFMMzMzLTQ0OVEzMjgtNDMwIDMxMi41MC0zNDFRMjk3LTI1MiAyOTItMjA3UTI5MS0xOTUgMjkxLTE4OVEyOTEtMTgzIDI5My0xODJRMjk2LTE3OCAzMDctMTgxUTMxOC0xODQgMzYyLTIwMkw0MDQtMjE4UTQwNS0yMTUgMzc4LTE3N1EzNjEtMTUxIDM1Mi41MC0xNDAuNTBRMzQ0LTEzMCAzMjktMTE4UTI5My04NiAyNjItNjNRMjMxLTQwIDIyNi00MFEyMTktNDAgMjAwLTY4UTE4MS05NiAxNjgtMTI2UTE2Ni0xMzAgMTYyLjUwLTE0MFExNTktMTUwIDE1OC41MC0xNTMuNTBRMTU4LTE1NyAxNTktMTU4UTE2MC0xNjAgMTg1LTE2MlEyMDQtMTY0IDIwOS0xNjUuNTBRMjE0LTE2NyAyMTUtMTczUTIxNS0xODEgMjM3LTMyOVEyNDQtMzcxIDI0NC0zODJRMjQ0LTM4NiAyMzktMzg2LjUwUTIzNC0zODcgMjIyLTM4NlExNTgtMzgxIDE0NC0zNzVRMTM3LTM3MCAxMzQtMzcwTDEyOC0zODdRMTE4LTQxNCAxMTMtNDIzUTEwNS00NDIgMTA1LTQ0NlExMDUtNDQ3IDE2OC00NDlRMjI4LTQ1MCAyNzMtNDU1IiBmaWxsPSIjRkZGRkZGIi8+PC9nPgo8cGF0aCBkPSJNIDMwMCA3OTAgTCA0MzYgNzkwIEwgNDc0IDc1OCBMIDUxMiA4MjIgTCA1NTAgNzU4IEwgNTg4IDc5MCBMIDcyNCA3OTAiCiAgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ1cmwoI3B1bHNlKSIgc3Ryb2tlLXdpZHRoPSIyOCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+Cjwvc3ZnPg==`;

/** 内置项 tooltip 的 i18n 键（与 BUILTIN_ITEMS.key 对齐）；程序项无词条 → 用持久化 label 兜底 */
const TIP_KEYS: Partial<Record<string, TranslationKey>> = {
  log: 'radial.tip.log',
  task: 'radial.tip.task',
  ai: 'radial.tip.ai',
  screenshot: 'radial.tip.screenshot',
  settings: 'radial.tip.settings',
};

/**
 * 内置项 tooltip 文案：走 i18n 词典按读取时语言渲染（不再依赖本地中英对照表，
 * 也不消费 radial_items 里持久化的显示文本）。
 * radial 是独立窗口，没有 languageStore 初始化，沿用本组件原有的
 * document.documentElement.lang 判定（radial.html 的 lang 静态为 zh-CN）。
 */
function tipLabel(key: string, fallback: string): string {
  const tipKey = TIP_KEYS[key];
  if (!tipKey) return fallback;
  const lang: ResolvedLanguage = document.documentElement.lang?.startsWith('zh') ? 'zh' : 'en';
  return translate(lang, tipKey);
}

/** 径向菜单是独立窗口（无 languageStore 初始化），品牌名按 document.lang 判定 */
function brandName(): string {
  const lang: ResolvedLanguage = document.documentElement.lang?.startsWith('zh') ? 'zh' : 'en';
  return translate(lang, 'app.name');
}

const CENTER_SIZE = CENTER_R * 2;

/**
 * 中心按钮字形开关（拆成两枚独立开关）：
 *   ① SHOW_CENTER_LOGO = false —— 收起态 logo（ICON_SVG 的 motion.img）暂时隐藏：
 *      会与状态环新加的中部图标叠在一起（用户要求）。
 *   ② SHOW_CLOSE_GLYPH = true —— 展开态 ✕ 关闭字形必须显示：菜单唯一的关闭入口，
 *      藏掉它就关不了菜单（可用性缺陷；之前的单开关把两者一起藏了）。
 * 只控制字形显隐：玻璃底（backdropFilter / border / 渐变）、点击、拖拽、光标判定全部不受影响。
 */
const SHOW_CENTER_LOGO: boolean = false;
const SHOW_CLOSE_GLYPH: boolean = true;

interface RadialItem {
  key: string;
  label: string;
  emoji?: string;
  icon?: string; // base64 data URL for program icons
  angle: number;
  route?: string; // for builtin navigation items
  type?: 'builtin' | 'program';
  programPath?: string; // for program items
}

// Default builtin items — angles evenly distributed
const BUILTIN_ITEMS: RadialItem[] = [
  { key: 'log', label: 'Work Log', emoji: '📝', angle: -90, route: 'worklog', type: 'builtin' },
  { key: 'task', label: 'Task', emoji: '📋', angle: -18, route: 'kanban', type: 'builtin' },
  { key: 'ai', label: 'AI Generate', emoji: '🤖', angle: 90, route: 'chat', type: 'builtin' },
  { key: 'screenshot', label: 'Screenshot', emoji: '📸', angle: 162, route: '', type: 'builtin' },
  {
    key: 'settings',
    label: 'Settings',
    emoji: '⚙️',
    angle: 234,
    route: 'settings',
    type: 'builtin',
  },
];

/**
 * 配置条目的原始形状：radial:get-config / radial:config-changed 回传的是未校验 JSON
 * （设置页保存的 RadialMenuItem，或历史格式），逐字段收窄后再消费，杜绝 `as any`。
 */
interface RawConfigEntry {
  key?: unknown;
  label?: unknown;
  emoji?: unknown;
  icon?: unknown;
  enabled?: unknown;
  type?: unknown;
  programPath?: unknown;
}

/** 归一化后的两种合法形态：条目数组（可见性 + 程序项）或历史布尔映射 */
type NormalizedConfig =
  | { kind: 'items'; vis: Record<string, boolean>; items: RadialItem[] }
  | { kind: 'map'; map: Record<string, boolean> };

/**
 * 收窄主进程回传的未校验配置 JSON。
 * - 形态 1：条目数组（设置页 radial_items）→ 可见性映射 + 合并后的菜单项
 * - 形态 2：历史布尔映射 { key: boolean } → 仅可见性
 * 非法输入返回 null，消费方直接忽略（与旧实现 `if (!cfg) return` 行为一致）。
 */
function normalizeConfig(raw: unknown): NormalizedConfig | null {
  if (!raw) return null;

  // 形态 1：条目数组
  if (Array.isArray(raw)) {
    const vis: Record<string, boolean> = {};
    const programs: RadialItem[] = [];
    const builtinOverrides: Partial<Record<string, { emoji?: string }>> = {};
    const builtinKeys = new Set(BUILTIN_ITEMS.map((b) => b.key));

    for (const value of raw) {
      if (typeof value !== 'object' || value === null) continue;
      const entry = value as RawConfigEntry;
      const key = typeof entry.key === 'string' ? entry.key : '';
      if (key && typeof entry.enabled === 'boolean') {
        vis[key] = entry.enabled;
        // 内置项文案不再被持久化显示文本覆盖（radial_items 存的是历史语言的 label），
        // 由 tipLabel 走 i18n 词典按读取时语言渲染；emoji 属用户自定义，保留覆盖
        if (builtinKeys.has(key) && typeof entry.emoji === 'string' && entry.emoji) {
          builtinOverrides[key] = { emoji: entry.emoji };
        }
      }
      if (
        entry.type === 'program' &&
        key &&
        typeof entry.programPath === 'string' &&
        entry.programPath
      ) {
        programs.push({
          key,
          label: typeof entry.label === 'string' && entry.label ? entry.label : key,
          emoji: typeof entry.emoji === 'string' ? entry.emoji : undefined,
          icon: typeof entry.icon === 'string' ? entry.icon : undefined,
          angle: 0,
          type: 'program',
          programPath: entry.programPath,
        });
      }
    }

    const merged = BUILTIN_ITEMS.map((b) => ({ ...b, ...builtinOverrides[b.key] })).concat(
      programs,
    );
    merged.forEach((item, i) => {
      item.angle = (360 / merged.length) * i - 90;
    });
    return { kind: 'items', vis, items: merged };
  }

  // 形态 2：历史布尔映射（只保留布尔值，其余键忽略）
  if (typeof raw === 'object') {
    const map: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'boolean') map[k] = v;
    }
    return { kind: 'map', map };
  }

  return null;
}

/**
 * 混合方案：Meel 原则 + DOM 交互
 *
 * - 窗口创建一次复用（Meel 原则）
 * - focusable:false + alwaysOnTop re-assert（Meel 原则）
 * - 光标轮询做 hover 高亮（Meel 原则）
 * - DOM 事件处理点击/拖拽（与 Meel 的全局 hook 不同）
 * - clip-path 圆形揭示动画（视觉效果）
 */
export function RadialMenu(): ReactNode {
  const [hovered, setHovered] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [config, setConfig] = useState<Record<string, boolean> | null>(null);
  const expandedRef = useRef(false);
  // 液态玻璃跟随高光写入目标：展开态玻璃盘。ref 直写 CSS 变量，不走 setState。
  const glassSurfaceRef = useRef<HTMLDivElement>(null);
  // ─── 展开卡顿修复：进出场动画窗口（±400ms）内挂起 hover / 状态更新 ───
  // Spring 的 clip-path 揭示 + 玻璃淡入需要主线程专注合成；这个窗口里任何 setState
  // （30ms 光标轮询、1s 硬件推送）触发的重渲染都会造成掉帧，动画结束后自动放行。
  const transitionUntilRef = useRef(0);

  // ─── 主题标记：硬件状态推送里带 theme 与壁纸亮度 → 挂 .hw-dark + 透传 --wallpaper-luma ───
  //（RadialTheme.css 的暗色变体靠 .hw-dark 落位：玻璃底 / 扇区染色的暗色 token 全部挂在 .hw-dark 下；
  //  G11 起玻璃底色由 --wallpaper-luma 的 color-mix 线性驱动，深浅平滑过渡，二值类只兜底。）
  const [dark, setDark] = useState(false);
  const [wallpaperLuma, setWallpaperLuma] = useState<number | null>(null);
  // 强调色（主进程随 hw-stats 推送，与主窗口材质 accent 对齐）
  const [accent, setAccent] = useState<string>('#3b82f6');
  useEffect(() => {
    const cleanup = window.radialApi.onHwStats((s) => {
      setDark(s.theme === 'dark');
      setWallpaperLuma(s.wallpaperLuma);
      setAccent(s.accent);
    });
    return cleanup;
  }, []);

  // 设置页改强调色时立即换色，不等下一帧 hw-stats
  useEffect(() => {
    const cleanup = window.radialApi.onAccentChanged((next) => setAccent(next));
    return cleanup;
  }, []);

  const gapOuterDeg = (GAP_PX / OUTER_R) * (180 / Math.PI);
  const gapInnerDeg = (GAP_PX / INNER_R) * (180 / Math.PI);

  // Dynamic items: builtin defaults + custom programs loaded from config
  const [allItems, setAllItems] = useState<RadialItem[]>(BUILTIN_ITEMS);

  // Ref: 让 hover/click 回调始终读到最新的可见项列表（避免 useEffect([]) 闭包陈旧）
  const visibleItemsRef = useRef<RadialItem[]>(allItems);

  // ─── 可见项：过滤 + 重新均匀分布角度（核心修复：角度基于 visibleItems 而非 allItems） ───
  const visibleItems = useMemo(() => {
    const filtered = config ? allItems.filter((item) => config[item.key] !== false) : allItems;
    // 重新均匀分配角度，确保关掉几个后剩余项仍然均匀分布
    return filtered.map((item, i) => ({
      ...item,
      angle: filtered.length > 0 ? (360 / filtered.length) * i - 90 : item.angle,
    }));
  }, [config, allItems]);

  const visibleCount = visibleItems.length;
  const segAngle = visibleCount > 0 ? 360 / visibleCount : 72;

  // 保持 ref 同步（渲染期间禁止写 ref，改为在提交后的 effect 中同步）
  useEffect(() => {
    visibleItemsRef.current = visibleItems;
  }, [visibleItems]);

  // ─── 加载配置（控制扇区可见性 + 合并自定义程序项目） ───
  useEffect(() => {
    window.radialApi.getConfig().then((cfg) => {
      // 主进程回传未校验 JSON，先经 normalizeConfig 运行时收窄（原为 `cfg as any`）
      const normalized = normalizeConfig(cfg);
      if (!normalized) return;
      if (normalized.kind === 'items') {
        setAllItems(normalized.items);
        setConfig(normalized.vis);
      } else {
        setAllItems(BUILTIN_ITEMS);
        setConfig(normalized.map);
      }
    });
  }, []);

  // ─── 监听配置变更（设置页保存后实时刷新菜单） ───
  useEffect(() => {
    const cleanup = window.radialApi.onConfigChanged?.((inlineData?: unknown) => {
      // 优先使用事件携带的内联数据，避免重新 fetch 的竞态
      const processConfig = (cfg: unknown): void => {
        // 与加载通道共用归一化收窄（原为 `cfg as any`）
        const normalized = normalizeConfig(cfg);
        if (!normalized) return;
        if (normalized.kind === 'items') {
          setAllItems(normalized.items);
          setConfig(normalized.vis);
        } else {
          setAllItems(BUILTIN_ITEMS);
          setConfig(normalized.map);
        }
      };

      if (inlineData !== undefined) {
        processConfig(inlineData);
      } else {
        // 兜底：如果没有内联数据，重新 fetch
        window.radialApi.getConfig().then(processConfig);
      }
    });
    return () => cleanup?.();
  }, []);

  // ─── 监听主进程状态（展开/收起） ───
  useEffect(() => {
    const handler = (info: any) => {
      expandedRef.current = info.expanded;
      setExpanded(info.expanded);
      // 动画短路窗口：onAnimationComplete 时提前解除；此上限只防完成回调缺失时泄漏
      transitionUntilRef.current = performance.now() + ANIM_GATE_CAP_MS;
      if (!info.expanded) {
        setHovered(null);
        // 收起即淡出跟随高光：主进程隐藏窗口后不再发 cursor，轮询路径收不到淡出信号
        fadeLiquidSpot(glassSurfaceRef.current);
      }
    };
    const cleanup = window.radialApi.onState(handler);
    return cleanup;
  }, []);

  // ─── 光标轮询 hover 高亮（Meel 原则） ───
  // 使用 visibleItemsRef 避免 useEffect([]) 闭包陈旧，始终检测当前可见项
  useEffect(() => {
    const handler = (info: any) => {
      // 展开卡顿修复：进出场动画窗口内不更新 hover（避免光标轮询 setState 掉帧）；
      // 窗口由揭示动画 onAnimationComplete 提前解除（上限 ANIM_GATE_CAP_MS 兜底），
      // 收起后的清空不受影响（setHovered(null) 已在 onState 里做）
      if (performance.now() < transitionUntilRef.current) return;
      if (!expandedRef.current) {
        setHovered(null);
        fadeLiquidSpot(glassSurfaceRef.current);
        return;
      }

      const dx = info.x - CX;
      const dy = info.y - CY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // ─── 液态玻璃镜面高光跟随（ref 直写 CSS 变量，零 setState / 零重渲染）───
      // 光标落在展开玻璃盘（半径 EXPANDED_CLIP_R）内才点亮；盘外淡出。
      // 位置交给 CSS @property transition 做果冻式插值，每帧只是一次 paint。
      if (dist <= EXPANDED_CLIP_R) {
        writeLiquidSpotLocal(glassSurfaceRef.current, info.x, info.y, 1);
      } else {
        fadeLiquidSpot(glassSurfaceRef.current);
      }

      if (dist < INNER_R || dist > OUTER_R) {
        setHovered(null);
        return;
      }
      let angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      if (angle < 0) angle += 360;
      const items = visibleItemsRef.current;
      const curSegAngle = items.length > 0 ? 360 / items.length : 72;
      let bestKey: string | null = null;
      let bestDist = Infinity;
      for (const item of items) {
        // 将 itemAngle 归一化到 [0, 360)，防止负角度与接近 360° 的光标角度
        // 计算 Math.abs 后产生 >360 的值，导致 360 - diff 出现负数
        const itemAngle = ((item.angle % 360) + 360) % 360;
        let diff = Math.abs(angle - itemAngle);
        if (diff > 180) diff = 360 - diff;
        if (diff < curSegAngle / 2 && diff < bestDist) {
          bestDist = diff;
          bestKey = item.key;
        }
      }
      setHovered(bestKey);
    };
    const cleanup = window.radialApi.onCursor(handler);
    return cleanup;
  }, []);

  // ─── 中心按钮：mousedown/mouseup 交互，5px 阈值区分点击与拖拽 ───
  // 收起态：移动 >5px 拖拽窗口，≤5px 展开；展开态 ✕：≤5px 收起，>5px 无操作 ───
  const isDraggingRef = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const handleCenterMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    let totalDist = 0;
    const isExpanded = expandedRef.current;

    // 收起态：开始拖拽跟踪；展开态：✕ 按钮不可拖动
    if (!isExpanded) {
      isDraggingRef.current = false;
      window.radialApi.dragStart();
    }

    const onMouseMove = (me: MouseEvent) => {
      if (!isExpanded) {
        if (Math.abs(me.movementX) > 2 || Math.abs(me.movementY) > 2) {
          if (!isDraggingRef.current) {
            isDraggingRef.current = true;
            // 设在根元素 + document.documentElement 上，确保透明窗口也生效
            if (rootRef.current) rootRef.current.style.cursor = 'move';
            document.documentElement.style.cursor = 'move';
            document.body.style.cursor = 'move';
            document.body.style.userSelect = 'none';
          }
        }
        // 位移由主进程用 screen.getCursorScreenPoint() 绝对差分计算（渲染层 movementX/Y 会因窗口移动反向），
        // 渲染层仅需在移动时触发通知
        window.radialApi.dragMove();
      }
      totalDist += Math.sqrt(me.movementX * me.movementX + me.movementY * me.movementY);
    };
    const onMouseUp = () => {
      if (rootRef.current) rootRef.current.style.cursor = '';
      document.documentElement.style.cursor = '';
      document.body.style.cursor = '';
      document.body.style.userSelect = '';

      if (!isExpanded) {
        window.radialApi.dragEnd();
        // 收起态：移动超过阈值视为拖拽，否则视为单击展开
        if (totalDist <= 5) {
          window.radialApi.centerClick();
        }
      } else {
        // 展开态：✕ 按钮不可拖动，仅单击（未拖动）时收起
        if (totalDist <= 5) {
          window.radialApi.centerClick();
        }
      }

      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, []);

  // ─── 扇区点击 ───
  const handleSegmentClick = useCallback(
    (key: string) => {
      const item = allItems.find((it) => it.key === key);
      window.radialApi.segmentClick(key, item ?? undefined);
    },
    [allItems],
  );

  // ─── 动画完成即解除 setState 短路 ───
  // 以揭示动画的 onAnimationComplete 为准提前放行（hover 恢复不再等固定窗口）；
  // 挂载时 initial==animate 也会触发一次 release，无副作用（gate 本来就只在翻转运行期有效）
  const releaseTransitionGate = useCallback(() => {
    transitionUntilRef.current = 0;
  }, []);

  return (
    <div
      ref={rootRef}
      className={`select-none${dark ? ' hw-dark' : ''}`}
      style={{
        position: 'fixed',
        width: WIDGET_SIZE,
        height: WIDGET_SIZE,
        // G11：壁纸亮度透传给 RadialTheme.css 的 color-mix（0~1，null 用中性 0.5）
        ['--wallpaper-luma' as string]: String(wallpaperLuma ?? 0.5),
        // 强调色透传（关闭按钮玻璃 tint 与主窗口 accent 统一）
        ['--color-radial-accent' as string]: accent,
        left: 0,
        top: 0,
      }}
    >
      {/* ═══ 展开态共享玻璃底（整个组件唯一一处「表面级」blur 声明）═══
          磨砂 backdrop-filter 只落在这层 198×198 圆盘上：扇区半透明染色、扇区间隙、
          中心~扇区之间的环带都透过它读到底下的壁纸 —— 每个扇区 path 不能再各挂 blur
          （玻璃审计按声明计数，5 个扇区会成倍翻倍导致超预算）。
          圆盘放在 clip 容器之外、zIndex 0（低于中心按钮 / 环带 / 扇区层）→
          中心按钮自己的玻璃与描边不被这层染色盖住。
          ⚠️ 性能（展开卡顿修复）：backdrop-filter 元素自身做 opacity 动画时，
          Chromium 每帧都要对滤镜链重新采样（非纯合成层动画）→ 拆成两层：
          外层 motion.div 只动 opacity（+ willChange 提升独立合成层），
          内层静态玻璃（backdrop-filter 恒定、从不参与动画）。 ═══ */}
      <motion.div
        key="radial-glass"
        aria-hidden
        className="absolute"
        style={{
          left: CX - EXPANDED_CLIP_R,
          top: CY - EXPANDED_CLIP_R,
          width: EXPANDED_CLIP_R * 2,
          height: EXPANDED_CLIP_R * 2,
          zIndex: 0,
          pointerEvents: 'none',
          // 修复展开卡顿：opacity 动画走独立合成层，避开 backdrop-filter 重采样
          willChange: 'opacity',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: expanded ? 1 : 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <div
          ref={glassSurfaceRef}
          className="relative h-full w-full rounded-full flg-glass"
          style={{
            background: 'var(--color-radial-glass-base)',
            // 玻璃预算硬约束：单声明仅 1 处 blur、radius ≤24px、≤2 个滤镜函数（同中心圆规格）
            backdropFilter: 'blur(12px) saturate(150%)',
            WebkitBackdropFilter: 'blur(12px) saturate(150%)',
            // rim 描边不在这层（见下方 radial-content 内的 rim 盘沿）：
            // 盘沿若挂在玻璃盘上会以完整直径先于内容出现（0.2s 淡入 vs 0.6s spring 揭示），
            // 视觉是「先一个空圈再填内容」——描边改成纯边框层挂进内容缩放缓存
          }}
        />
      </motion.div>

      {/* ═══ 环形扇区 + 图标 + tooltip（合成层缩放揭示动画） ═══
          ⚠️ 性能（展开中段停顿的根因修复）：原实现用 clip-path circle() 弹簧做「圆从中心长大」，
          但 clip-path 不是合成器动画 —— framer-motion 只能逐帧 JS 计算半径写回样式，
          每帧触发被裁剪内容（SVG 渐变扇区 + 图标 + tooltip 层）按「半径平方增长」的面积重栅格化，
          动画中段超出帧预算 → 用户看到「展开一半停顿一下再继续」。
          现改为 wrapper 上做 transform: scale + opacity（合成器动画，栅格化只在起止各一次）；
          clip 容器整个移除，「从中心展开」的感觉由 transformOrigin 50% 的缩放承载，
          扇区形态 / hover 染色增强（浅盘墨染加深 / 深盘白染提亮，token 侧已对称）/ 图标错峰入场 / tooltip 行为全部不变。
          收起态命中防护：原来靠 clip-path 裁掉命中区，CSS 的 pointer-events:none 父层
          不会挡住显式设 auto 的子元素 —— 扇区 path 改为按 expanded 显式开关命中。 ═══ */}
      <motion.div
        key="radial-content"
        className="absolute inset-0"
        style={{
          width: WIDGET_SIZE,
          height: WIDGET_SIZE,
          zIndex: 3,
          pointerEvents: 'none',
          transformOrigin: '50% 50%', // 以圆心为基点缩放（视觉原点与 clip 揭示一致）
          willChange: 'transform, opacity', // 常驻合成层：动画期间零主线程栅格化
        }}
        initial={{ scale: REVEAL_COLLAPSED_SCALE, opacity: 0 }}
        animate={{
          scale: expanded ? 1 : REVEAL_COLLAPSED_SCALE,
          opacity: expanded ? 1 : 0,
        }}
        transition={{
          scale: SPRING_SPRING,
          opacity: { duration: 0.18, ease: 'easeOut' },
        }}
        onAnimationComplete={releaseTransitionGate}
      >
        {/* 盘沿 rim — 与内容共用同一缩放变换：纯 1px 描边层（无 blur），随 scale 揭示同步出现；
            视觉原因：玻璃盘 0.2s 淡入即以完整直径出现，而内容是 scale 0.55→1 的 spring 缓慢长大 ——
            描边若留在玻璃盘上，动画早期就是一圈空框、内容再填进去。
            挂进这里后 rim 从 55% 直径与扇区同起止，随 spring 同步长到满圈。 */}
        <div
          key="radial-rim"
          aria-hidden
          className="absolute rounded-full"
          style={{
            left: CX - EXPANDED_CLIP_R,
            top: CY - EXPANDED_CLIP_R,
            width: EXPANDED_CLIP_R * 2,
            height: EXPANDED_CLIP_R * 2,
            zIndex: 0,
            pointerEvents: 'none',
            border: '1px solid var(--color-radial-glass-rim)',
          }}
        />

        {/* SVG 环形扇区 */}
        <svg
          key="ring"
          width={WIDGET_SIZE}
          height={WIDGET_SIZE}
          className="absolute inset-0"
          style={{ zIndex: 1 }}
        >
          <defs>
            <linearGradient id="segGlass" x1="0" y1="0" x2="0" y2="1">
              {/* stop-color 用 style 声明而非 stopColor 属性：SVG 表现属性不保证支持 var()，
                  CSS 声明里的 var() 一定生效 */}
              <stop offset="0%" style={{ stopColor: 'var(--color-radial-seg-top)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--color-radial-seg-bottom)' }} />
            </linearGradient>
          </defs>
          {visibleItems.map((item) => {
            const segStart = item.angle - segAngle / 2;
            const segEnd = item.angle + segAngle / 2;
            const path = describeArc(
              CX,
              CY,
              INNER_R,
              OUTER_R,
              segStart + gapOuterDeg / 2,
              segEnd - gapOuterDeg / 2,
              segStart + gapInnerDeg / 2,
              segEnd - gapInnerDeg / 2,
            );
            const isHover = hovered === item.key;
            return (
              <path
                key={item.key}
                d={path}
                style={{
                  // 悬停实色 / 常态玻璃渐变都走 CSS 变量（fill 表现属性同样不保证支持 var()）
                  fill: isHover ? 'var(--color-radial-seg-hover)' : 'url(#segGlass)',
                  cursor: 'pointer',
                  transition: 'fill 0.2s ease',
                  // 命中防护：reveal 改为 scale+opacity 后已无 clip-path 裁剪命中区，
                  // opacity:0 的元素仍可被点击穿透 → 收起态显式关闭命中
                  pointerEvents: expanded ? 'auto' : 'none',
                }}
                onClick={() => handleSegmentClick(item.key)}
              />
            );
          })}
        </svg>

        {/* 扇区图标 — 错峰弹簧入场 */}
        {visibleItems.map((item, idx) => {
          const pos = angleToXY(item.angle, ICON_R, CX, CY);
          return (
            <motion.div
              key={`icon-${item.key}`}
              className="absolute flex items-center justify-center pointer-events-none"
              style={{
                left: pos.x - ICON_CONTAINER / 2,
                top: pos.y - ICON_CONTAINER / 2,
                zIndex: 3,
                width: ICON_CONTAINER,
                height: ICON_CONTAINER,
              }}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{
                // 弹簧做 scale 位移，opacity 独立过渡
                scale: { ...SPRING_SPRING, delay: idx * 0.04 },
                opacity: { duration: 0.15, ease: 'easeOut', delay: idx * 0.04 },
              }}
            >
              {item.icon ? (
                <img
                  src={item.icon}
                  alt={item.label}
                  style={{ width: ICON_SIZE, height: ICON_SIZE, objectFit: 'contain' }}
                  /* 不加 drop-shadow：透明悬浮窗禁阴影（截图规范），玻璃底的透亮感也足够衬托图标 */
                />
              ) : (
                <WidgetIcon
                  itemKey={item.key}
                  isProgram={item.type === 'program'}
                  emoji={item.emoji}
                  variant="radial"
                />
              )}
            </motion.div>
          );
        })}

        {/* Hover tooltip — 在 reveal 容器内：仅在 scale=1（动画完成、hover 短路解除）后
            才可能显示，因此不会被缩放形变；收起时 hovered 已清空、随容器一起淡出。
            AnimatePresence 包裹：0.12s 淡入淡出，消除「瞬现瞬灭」；
            只动 opacity（paint-only），不碰 transform / filter，符合透明窗 GPU 规范 */}
        <AnimatePresence>
          {(() => {
            const item = visibleItems.find((it) => it.key === hovered);
            if (!item) return null;
            const tipPos = angleToXY(item.angle, TOOLTIP_R, CX, CY);
            return (
              <motion.div
                key="tooltip"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                className="absolute pointer-events-none whitespace-nowrap rounded-lg px-3 py-1.5
                         text-body font-medium"
                style={{
                  left: tipPos.x,
                  top: tipPos.y,
                  zIndex: 10,
                  transform: 'translate(-50%, -50%)',
                  // 文字色改走 token：overlay 恒为浅玻璃，若留 ，
                  // 系统暗色（prefers-color-scheme）会让浅底配浅字 → 不可读
                  color: 'var(--color-radial-tooltip-text)',
                  background: 'var(--color-radial-tooltip-bg)',
                  boxShadow: 'var(--shadow-radial-tooltip)',
                  border: '1px solid var(--color-radial-tooltip-border)',
                }}
              >
                {tipLabel(item.key, item.label)}
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </motion.div>

      {/* ═══ 中心圆形：玻璃底 + 拖拽（收起态 logo 隐藏、展开态显示 ✕ 关闭字形） ═══ */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{ zIndex: 1 }}
      >
        <div
          className="relative flex items-center justify-center rounded-full flg-glass flg-glass--rimless"
          style={
            {
              // 窗口 zoomFactor 已在主进程按收起态尺寸放大（CSS 视口恒 206），
              // 玻璃圆恒用设计尺寸 —— 禁止再用祖先 transform/zoom，否则 backdrop-filter 失效
              width: CENTER_SIZE,
              height: CENTER_SIZE,
              // 展开 = 强调色 tint 玻璃（与主窗口材质 accent 统一）/ 收起 = 斜向淡玻璃渐变
              background: expanded
                ? 'var(--color-radial-center-glass)'
                : 'var(--gradient-radial-center-glass)',
              // 玻璃预算硬约束：单声明仅 1 处 blur、radius ≤24px、≤2 个滤镜函数（统一 blur(12px) saturate(150%)）
              backdropFilter: 'blur(12px) saturate(150%)',
              WebkitBackdropFilter: 'blur(12px) saturate(150%)',
              boxShadow: expanded
                ? '0 0 14px color-mix(in srgb, var(--color-radial-accent) 28%, transparent), inset 0 1px 3px rgba(255,255,255,0.8), inset 0 -1px 0 rgba(0,0,0,0.05)'
                : 'inset 0 2px 4px rgba(255,255,255,0.7), inset 0 -2px 3px rgba(0,0,0,0.08)',
              // 透明悬浮窗禁外阴影（截图规范，与图标不加 drop-shadow 同口径）：
              // 只保留 inset 内高光与展开态 accent 辉光（辉光是发光不是投影）
              border: expanded
                ? '1px solid color-mix(in srgb, var(--color-radial-accent) 55%, transparent)'
                : '1px solid var(--color-radial-center-border)',
              cursor: expanded ? 'pointer' : 'grab',
              // transform 恒定（仅 className 的居中 translate），只过渡实际会变的 background
              transition: 'background 0.2s ease',
            } as React.CSSProperties
          }
          onMouseDown={handleCenterMouseDown}
        >
          <AnimatePresence mode="wait" initial={false}>
            {/* 两个独立开关：展开态显示 ✕（关闭交互必需）、收起态 logo 暂时隐藏。
                动画与 key 均未改动，恢复 logo 只需把 SHOW_CENTER_LOGO 改回 true。 */}
            {expanded
              ? SHOW_CLOSE_GLYPH && (
                  <motion.svg
                    key="close"
                    width={CENTER_R}
                    height={CENTER_R}
                    viewBox="0 0 24 24"
                    fill="none"
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    // stroke 走 style 声明读 token（stroke 是继承属性，子 <line> 自动继承）
                    style={{ stroke: 'var(--color-radial-icon)' }}
                    initial={{ rotate: -90, scale: 0, opacity: 0 }}
                    animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    exit={{ rotate: 90, scale: 0, opacity: 0 }}
                    transition={SPRING_SPRING}
                  >
                    <line x1="6" y1="6" x2="18" y2="18" />
                    <line x1="18" y1="6" x2="6" y2="18" />
                  </motion.svg>
                )
              : SHOW_CENTER_LOGO && (
                  <motion.img
                    key="logo"
                    src={ICON_SVG}
                    alt={brandName()}
                    style={{ width: CENTER_R, height: CENTER_R, objectFit: 'contain' }}
                    initial={{ rotate: 90, scale: 0, opacity: 0 }}
                    animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    exit={{ rotate: -90, scale: 0, opacity: 0 }}
                    transition={SPRING_SPRING}
                  />
                )}
          </AnimatePresence>
        </div>
      </div>

      {/* ═══ 硬件状态环（内环：CPU/内存弧 + 电量圆点，围绕中心圆圈）：纯展示层，pointer-events 不拦截点击；
          菜单展开时隐藏、收起时显示（expanded 由 RadialMenu 的 radial:state 订阅状态透传） ═══ */}
      <HardwareStatusRing expanded={expanded} />
    </div>
  );
}

/**
 * 生成环形扇区 SVG path（平行切口版本）
 */
function describeArc(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  outerStart: number,
  outerEnd: number,
  innerStart: number,
  innerEnd: number,
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const oS = toRad(outerStart),
    oE = toRad(outerEnd);
  const iS = toRad(innerStart),
    iE = toRad(innerEnd);

  const ox1 = cx + outerR * Math.cos(oS),
    oy1 = cy + outerR * Math.sin(oS);
  const ox2 = cx + outerR * Math.cos(oE),
    oy2 = cy + outerR * Math.sin(oE);
  const ix1 = cx + innerR * Math.cos(iE),
    iy1 = cy + innerR * Math.sin(iE);
  const ix2 = cx + innerR * Math.cos(iS),
    iy2 = cy + innerR * Math.sin(iS);

  const largeO = outerEnd - outerStart > 180 ? 1 : 0;
  const largeI = innerEnd - innerStart > 180 ? 1 : 0;

  return `M ${ox1} ${oy1} A ${outerR} ${outerR} 0 ${largeO} 1 ${ox2} ${oy2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeI} 0 ${ix2} ${iy2} Z`;
}

/** 角度转坐标（0=上方，顺时针） */
function angleToXY(deg: number, radius: number, cx: number, cy: number): { x: number; y: number } {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + Math.cos(rad) * radius, y: cy + Math.sin(rad) * radius };
}
