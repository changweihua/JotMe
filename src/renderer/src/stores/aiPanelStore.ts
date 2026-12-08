import { create } from 'zustand';

/** AI 面板视图：对话主界面 / 会话导航列表 */
export type AIPanelTab = 'chat' | 'conversations';

interface AIPanelStore {
  /** AI 聊天抽屉是否打开 */
  open: boolean;
  /** 当前面板视图 — 悬浮 TabBar 与面板内 TabBar 共享此状态 */
  tab: AIPanelTab;
  /** 打开面板 */
  openPanel: () => void;
  /** 关闭面板 */
  closePanel: () => void;
  /** 切换面板 */
  togglePanel: () => void;
  /** 仅设定视图，不改变开合 */
  setTab: (tab: AIPanelTab) => void;
  /** 打开面板并进入指定视图（悬浮 TabBar 入口） */
  openTab: (tab: AIPanelTab) => void;
}

export const useAIPanelStore = create<AIPanelStore>()((set) => ({
  open: false,
  tab: 'chat',
  openPanel: () => set({ open: true }),
  closePanel: () => set({ open: false }),
  togglePanel: () => set((s) => ({ open: !s.open })),
  setTab: (tab) => set({ tab }),
  openTab: (tab) => set({ open: true, tab }),
}));
