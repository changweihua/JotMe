/**
 * AIFloatingButton — 全局 AI 助手入口：悬浮 TabBar（替代原圆形悬浮按钮）。
 * 固定于右下角的玻璃 TabBar，点击「对话 / 会话」任一 tab
 * 直接打开 AIChatPanel 并进入对应视图；面板打开时该入口被面板覆盖
 * （面板自带顶部 TabBar 继续切换），两处共用 aiPanelStore.tab，状态联动。
 *
 * 移动端（< 768px）不渲染。原按钮的拖拽 / 避让 / 呼吸动画随圆形按钮一并移除：
 * TabBar 是标准贴边入口，不再需要自由定位。
 */
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Bot, History } from 'lucide-react';
import { TabBar } from 'glisse';
import { useAIPanelStore, type AIPanelTab } from '../stores/aiPanelStore';
import { useShallow } from 'zustand/react/shallow';
import { SPRING_FAB } from './Motion';

const MOBILE_BREAKPOINT = 768;

export default function AIFloatingButton() {
  const { open, tab, openTab } = useAIPanelStore(
    useShallow((s) => ({ open: s.open, tab: s.tab, openTab: s.openTab })),
  );
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches
      : false,
  );

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  if (isMobile) return null;

  return (
    <motion.div
      key="ai-tabbar-entry"
      initial={{ opacity: 0, y: 12, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING_FAB}
      className="fixed bottom-4 right-4 z-[35]"
    >
      <TabBar
        aria-label="AI 助手"
        // 面板关闭时无选中态（入口形态）；打开后跟随 store 视图
        value={open ? tab : null}
        onValueChange={(next) => openTab(next as AIPanelTab)}
        items={[
          { value: 'chat', label: '对话', icon: <Bot size={16} /> },
          { value: 'conversations', label: '会话', icon: <History size={16} /> },
        ]}
      />
    </motion.div>
  );
}
