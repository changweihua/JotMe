import { useRef, useState, useCallback, useEffect, lazy, Suspense } from 'react';
import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useMouse } from '@reactuses/core';
import { Link, useLocation, useMatches } from 'react-router';
import {
  Button,
  ScrollArea,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from 'glisse';
import AnimatedOutlet from '../components/AnimatedOutlet';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { QuickCreate } from '../components/QuickCreate';
import { Search } from 'lucide-react';
import {
  NAV_SECTIONS,
  NAV_SETTINGS,
  renderNavIcon,
  resolveNavLabel,
  type NavSectionConfig,
} from '../config/navigation';
import { useI18n } from '../stores/languageStore';
import WebGLFluid from '../components/WebGLFluid';
import { ScrollToTopButton } from '../components/ScrollToTopButton';
import { LiveRegion } from '../components/common/LiveRegion';
import { useCommandPalette, MOD_KEY_HINT } from '../hooks/useCommandPalette';
import { useAppNavigate } from '../hooks/useAppNavigate';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import { canUseViewTransition } from '../lib/viewTransition';
import { prefetchRouteChunk } from '../lib/routeChunks';
// 入口按钮样式与面板样式同源（面板本体由 lazy chunk 按需加载）
import '../components/CommandPalette.css';

// 命令面板按需加载：不进首屏主包，首次打开才拉取 chunk
const CommandPalette = lazy(() => import('../components/CommandPalette'));

const STORAGE_KEY = 'sidebar-collapsed';

/**
 * 侧栏指针聚光灯：useMouse 读取指针相对面板的坐标，写入百分比 CSS 变量驱动径向渐变。
 * 独立小组件承载 rAF 级位置更新，避免鼠标移动引起 NavLayout 整树重渲染；
 * 指针离开时保留最后坐标并淡出光斑，避免光斑回跳中心。
 */
function SidebarSpotlight({ targetRef }: { targetRef: RefObject<HTMLElement | null> }) {
  const getTarget = useCallback(() => targetRef.current, [targetRef]);
  const { elementX, elementY, elementW, elementH } = useMouse(getTarget);
  const [inside, setInside] = useState(false);
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = targetRef.current;
    if (!panel) return;
    const handleEnter = () => setInside(true);
    const handleLeave = () => setInside(false);
    panel.addEventListener('pointerenter', handleEnter);
    panel.addEventListener('pointerleave', handleLeave);
    return () => {
      panel.removeEventListener('pointerenter', handleEnter);
      panel.removeEventListener('pointerleave', handleLeave);
    };
  }, [targetRef]);

  const inPanel =
    inside &&
    Number.isFinite(elementX) &&
    Number.isFinite(elementY) &&
    elementW > 0 &&
    elementH > 0 &&
    elementX >= 0 &&
    elementX <= elementW &&
    elementY >= 0 &&
    elementY <= elementH;

  // 指针进入/离开由面板事件维护，不依赖 useMouse 的坐标初值（全 NaN）
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.style.setProperty('--flg-glow', inPanel ? '1' : '0');
  }, [inPanel]);

  // 只在面板内写入相对坐标；离开时保留最后坐标，仅淡出光斑
  useEffect(() => {
    if (!inPanel) return;
    const layer = layerRef.current;
    if (!layer) return;
    const xPct = Math.max(0, Math.min(100, (elementX / elementW) * 100));
    const yPct = Math.max(0, Math.min(100, (elementY / elementH) * 100));
    layer.style.setProperty('--flg-mx', `${xPct.toFixed(2)}%`);
    layer.style.setProperty('--flg-my', `${yPct.toFixed(2)}%`);
  }, [inPanel, elementX, elementY, elementW, elementH]);

  return <div ref={layerRef} className="sidebar-liquid-glass" aria-hidden="true" />;
}

export default function NavLayout() {
  const location = useLocation();
  const matches = useMatches();
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const setScrollNode = useRubberBandScroll(scrollRef);

  // 侧栏面板 DOM 引用：交给 SidebarSpotlight，由 useMouse 计算指针相对坐标
  const sidebarRef = useRef<HTMLElement>(null);

  // 折叠状态，持久化到 localStorage
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // 记录用户是否手动切换过 —— 手动操作后抑制自动调整大小
  const userToggledRef = useRef(false);

  // 响应式自动收起/展开：小屏幕（<768px）自动收起，大屏幕（≥768px）自动展开
  // 仅在用户未手动操作时生效
  useEffect(() => {
    const RESPONSIVE_BREAKPOINT = 768;

    const handleResize = () => {
      if (userToggledRef.current) return;
      const width = window.innerWidth;
      setCollapsed(width < RESPONSIVE_BREAKPOINT);
    };

    // 初始化时根据窗口宽度设置
    handleResize();

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 持久化折叠状态
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(collapsed));
    } catch {
      // 忽略
    }
  }, [collapsed]);

  // 监听主进程导航 IPC（从径向菜单/托盘/快捷键触发）
  const navigate = useAppNavigate();
  // 全局命令面板（Ctrl/⌘ + K），入口按钮与快捷键共用同一状态
  const palette = useCommandPalette();
  // 快速创建（主进程全局快捷键/托盘触发）
  const [quickCreate, setQuickCreate] = useState<'log' | 'task' | null>(null);
  /**
   * QuickCreate 挂载点（层级修复）：全局热键触发时若已有弹窗开着，glisse Modal 是原生
   * <dialog>（浏览器 top layer），inline 渲染的面板会被整个压住——挂进该 dialog 内即可同层显示。
   */
  const [quickCreateRoot, setQuickCreateRoot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const cleanup = window.api.on.quickCreate((type) => {
      // 多层弹窗并存时取 DOM 序最后一个（最内层/后开者），兜底回落 body
      const dialogs = document.querySelectorAll<HTMLElement>('dialog[open]');
      setQuickCreateRoot(dialogs[dialogs.length - 1] ?? document.body);
      setQuickCreate(type);
    });
    return cleanup;
  }, []);
  useEffect(() => {
    const cleanup = window.api.on.navigate((page) => {
      navigate(`/${page}`);
    });
    return cleanup;
  }, [navigate]);

  // ---- 键盘快捷键（与导航体系保持一致）----
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (quickCreate) return;
      // P1-6①：焦点在输入框/可编辑元素内时，所有快捷键静默跳过，
      // 避免打字时按 Mod+数字/Escape 被劫持跳页。
      const target = e.target as HTMLElement | null;
      const inEditable =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable) return;
      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && e.key === '1') {
        e.preventDefault();
        navigate('/worklog');
      } else if (isMod && e.key === '2') {
        e.preventDefault();
        navigate('/kanban');
      } else if (isMod && e.key === '3') {
        e.preventDefault();
        navigate('/report');
      } else if (isMod && e.key === '4') {
        e.preventDefault();
        navigate('/stats');
      } else if (isMod && e.key === '5') {
        e.preventDefault();
        navigate('/calendar');
      } else if (isMod && e.key === ',') {
        e.preventDefault();
        navigate('/settings');
      } else if (e.key === 'Escape' && location.pathname === '/settings') {
        // P1-6②：有打开的弹层/对话框时，Escape 交给弹层关闭，不跳离设置页
        const overlayOpen = document.querySelector(
          '[role="dialog"], dialog[open], [aria-modal="true"], [data-overlay]',
        );
        if (overlayOpen) return;
        navigate('/worklog');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate, location.pathname, quickCreate]);

  const fluid = (matches[matches.length - 1]?.handle as { fluid?: boolean })?.fluid ?? false;

  // glisse SidebarProvider 受控回流：折叠状态仍是本组件唯一数据源
  // （localStorage 持久化与 <768px 响应式逻辑均基于 collapsed，不随 glisse 改变）
  const handleSidebarOpenChange = useCallback((open: boolean) => {
    userToggledRef.current = true;
    setCollapsed(!open);
  }, []);

  // ---- 导航分区（来自 config/navigation 单一数据源）----
  const sections: NavSectionConfig[] = NAV_SECTIONS;

  const isActive = (path: string) =>
    location.pathname === `/${path}` || (path === 'worklog' && location.pathname === '/');

  return (
    <div className="flex h-full">
      {/* 全局读屏播报区：异步流程节点（识别/下载/生成完成）通过 announce() 写入 */}
      <LiveRegion />
      {/* ===== Global Background Layers ===== */}
      <WebGLFluid opacity={0.04} speed={0.25} />

      {/* ===== Sidebar（glisse Sidebar，icon 折叠模式）=====
          open={!collapsed} 受控：折叠状态唯一数据源仍是本组件的 collapsed；
          breakpoint={0} 关闭 glisse 移动端覆层（<768px 收起仍走上方响应式逻辑）；
          minHeight:0 覆盖 glisse 默认 min-height:100svh —— 本布局位于标题栏下方的
          overflow-hidden 容器内，100svh 会超出可视区并裁掉侧栏底部。 */}
      <SidebarProvider
        open={!collapsed}
        onOpenChange={handleSidebarOpenChange}
        breakpoint={0}
        style={{ minHeight: 0 }}
      >
        <Sidebar ref={sidebarRef} collapsible="icon" className="select-none">
          {/* 液态玻璃饰面层：Apple 式中性镜面边缘与跟随指针的聚光灯；置于内容之下 */}
          <SidebarSpotlight targetRef={sidebarRef} />
          {/* -- 顶部：品牌 + 触发按钮 -- */}
          <SidebarHeader>
            <div className="flex items-center justify-between gap-2">
              {!collapsed && (
                <span className="text-body font-semibold tracking-[0.01em] truncate">
                  {t('nav.workbench')}
                </span>
              )}
              <SidebarTrigger />
            </div>

            {/* -- 全局命令面板入口：Ctrl/⌘ + K（收起态仅图标） -- */}
            <Button
              type="button"
              variant="glass"
              onClick={palette.open}
              className={`shrink-0 ${collapsed ? 'justify-center px-0' : 'w-full justify-start'}`}
              aria-label={t('commandPalette.openButton')}
              aria-keyshortcuts={navigator.userAgent.includes('Mac') ? 'Meta+K' : 'Control+K'}
              icon={<Search aria-hidden="true" />}
            >
              {!collapsed && (
                <>
                  <span className="flex-1 text-left text-body truncate whitespace-nowrap">
                    {t('commandPalette.openButton')}
                  </span>
                  <kbd className="cp-kbd">{MOD_KEY_HINT}</kbd>
                </>
              )}
            </Button>
          </SidebarHeader>

          {/* -- Scrollable nav body：bar/foot 深度使 header/footer 覆叠在滚动区上（glisse 官方侧栏组合） -- */}
          <ScrollArea bar="calc(62px + var(--lg-control-size))" foot={51}>
            <SidebarContent>
              {sections.map((section) => (
                <SidebarGroup key={section.id}>
                  <SidebarGroupLabel>{t(section.labelKey)}</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {section.items.map((item) => (
                        <SidebarMenuItem key={item.path}>
                          <SidebarMenuButton
                            isActive={isActive(item.path)}
                            tooltip={resolveNavLabel(item, t)}
                            render={
                              <Link
                                to={`/${item.path}`}
                                viewTransition={canUseViewTransition()}
                                onPointerEnter={() => prefetchRouteChunk(item.path)}
                                onFocus={() => prefetchRouteChunk(item.path)}
                              />
                            }
                          >
                            {renderNavIcon(item.icon)}
                            <span>{resolveNavLabel(item, t)}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      ))}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              ))}
            </SidebarContent>
          </ScrollArea>

          {/* -- 底部：设置 -- */}
          <SidebarFooter className="border-t border-[var(--color-border)]">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={isActive('settings')}
                  tooltip={resolveNavLabel(NAV_SETTINGS, t)}
                  render={
                    <Link
                      to="/settings"
                      viewTransition={canUseViewTransition()}
                      onPointerEnter={() => prefetchRouteChunk('settings')}
                      onFocus={() => prefetchRouteChunk('settings')}
                    />
                  }
                >
                  {renderNavIcon(NAV_SETTINGS.icon)}
                  <span>{resolveNavLabel(NAV_SETTINGS, t)}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>

        {/* ===== Main content area ===== */}
        <SidebarInset>
          {/* 主内容用普通滚动容器：glisse ScrollArea 在内容可滚动时会给顶部 24px 加软化遮罩，反而遮住页面工具栏 */}
          <div
            ref={setScrollNode}
            className="hide-scrollbar flex-1 min-w-0 min-h-0 overflow-y-auto"
          >
            <div className={fluid ? 'relative h-full' : 'relative max-w-5xl mx-auto px-4 py-6'}>
              <ErrorBoundary resetKey={location.pathname}>
                <AnimatedOutlet />
              </ErrorBoundary>
            </div>

            {/* 回到顶部按钮 */}
            <ScrollToTopButton scrollRef={scrollRef} />
          </div>
        </SidebarInset>
      </SidebarProvider>

      {/* 快速创建面板（全局快捷键/托盘触发；经 portal 挂载以穿透原生 dialog 的 top layer） */}
      {quickCreate &&
        createPortal(
          <QuickCreate initialMode={quickCreate} onClose={() => setQuickCreate(null)} />,
          quickCreateRoot ?? document.body,
        )}

      {/* 全局命令面板（Ctrl/⌘ + K） */}
      <Suspense fallback={null}>
        <CommandPalette open={palette.isOpen} onClose={palette.close} />
      </Suspense>
    </div>
  );
}
