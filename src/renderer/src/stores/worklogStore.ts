import { create } from 'zustand';

interface WorkLog {
  id: number;
  content: string;
  category: string;
  created_at: string;
  task_id: number | null;
}

interface WorkLogStore {
  logs: WorkLog[];
  loading: boolean;
  hasMore: boolean;
  searchKeyword: string;
  lastDeleted: WorkLog | null;
  fetchLogs: () => Promise<void>;
  loadMore: () => Promise<void>;
  prefetchNext: () => Promise<void>;
  searchLogs: (keyword: string, limit?: number) => Promise<void>;
  clearSearch: () => Promise<void>;
  addLog: (content: string, category?: string) => Promise<WorkLog>;
  deleteLog: (id: number) => Promise<void>;
  undoDelete: () => Promise<void>;
  dismissUndo: () => void;
  updateLog: (id: number, content: string, category: string, created_at?: string) => Promise<void>;
}

const PAGE_SIZE = 50;

/** 搜索结果条数上限：超过时截断展示，并在信息区提示「已显示前 N 条」 */
export const SEARCH_LIMIT = 50;

// 预取缓存：携带所属列表代数与游标，loadMore 校验两者一致后才消费，
// 避免列表切换后把旧列表的分页数据拼进新列表
interface PrefetchedPage {
  /** 预取发起时的列表代数 */
  generation: number;
  /** 预取发起时的游标（当时的 logs.length） */
  offset: number;
  data: WorkLog[];
}

// 代数守卫（沿用 usePPOCR.ts 的代数计数器模式）：每次列表切换递增，
// 用于丢弃过期的预取缓存与等待期间晚到的旧响应
let listGeneration = 0;
let prefetchedData: PrefetchedPage | null = null;

/** 列表切换统一入口：递增代数并清空预取缓存，使在途预取结果全部作废，返回新代数 */
function invalidatePrefetch(): number {
  listGeneration += 1;
  prefetchedData = null;
  return listGeneration;
}

export const useWorkLogStore = create<WorkLogStore>()((set, get) => ({
  logs: [],
  loading: false,
  hasMore: true,
  searchKeyword: '',
  lastDeleted: null,

  fetchLogs: async () => {
    // 列表切换（含刷新）：递增代数并清空预取缓存，旧列表的分页数据不再被消费
    const generation = invalidatePrefetch();
    set({ loading: true });
    try {
      const logs = await window.api.worklog.list(PAGE_SIZE, 0);
      // 过期响应丢弃：等待期间又发生了列表切换，避免旧响应后到覆盖新数据
      if (generation !== listGeneration) return;
      set({ logs, hasMore: logs.length >= PAGE_SIZE });
    } finally {
      set({ loading: false });
    }
  },

  loadMore: async () => {
    if (get().loading || !get().hasMore || get().searchKeyword) return;
    set({ loading: true });
    // 记录发起时的代数与游标：返回后若任一已变化，说明期间发生列表切换/列表变动，丢弃本次结果
    const generation = listGeneration;
    const offset = get().logs.length;
    try {
      // 优先消费预取缓存：仅当代数与游标都与当前列表一致才可用，否则视为旧列表数据丢弃
      const cached = prefetchedData;
      let more: WorkLog[];
      if (cached && cached.generation === generation && cached.offset === offset) {
        more = cached.data;
        prefetchedData = null;
      } else {
        // 校验不通过的缓存（旧列表或旧游标的数据）直接丢弃，按当前游标重新拉取
        prefetchedData = null;
        more = await window.api.worklog.list(PAGE_SIZE, offset);
      }
      // 过期结果丢弃：等待期间列表已切换或长度已变化，再追加会造成错位拼接
      if (generation !== listGeneration || offset !== get().logs.length) return;
      set({
        logs: [...get().logs, ...more],
        hasMore: more.length >= PAGE_SIZE,
      });
    } finally {
      set({ loading: false });
    }
  },

  prefetchNext: async () => {
    if (!get().hasMore || get().searchKeyword) return;
    const generation = listGeneration;
    const offset = get().logs.length;
    const data = await window.api.worklog.list(PAGE_SIZE, offset);
    // 过期响应丢弃：等待期间列表已切换（代数变化）或列表长度已变化（游标错位）
    if (generation !== listGeneration || offset !== get().logs.length) return;
    prefetchedData = data.length > 0 ? { generation, offset, data } : null;
  },

  searchLogs: async (keyword: string, limit: number = SEARCH_LIMIT) => {
    // 搜索即切换列表：递增代数并清空预取缓存，防止旧列表预取数据被搜索列表消费
    const generation = invalidatePrefetch();
    set({ loading: true, searchKeyword: keyword });
    try {
      // limit 透传至 IPC/db 收窄查询，再在前端截断一次兜底（向量模式 topK 可能超过或少于 limit）
      const logs = await window.api.worklog.search(keyword, limit);
      // 过期响应丢弃：等待期间已切换到其他列表（如快速连续搜索、切回默认列表）
      if (generation !== listGeneration) return;
      set({ logs: logs.slice(0, limit) });
    } finally {
      set({ loading: false });
    }
  },

  clearSearch: async () => {
    set({ searchKeyword: '' });
    await get().fetchLogs();
  },

  addLog: async (content: string, category?: string) => {
    const log = await window.api.worklog.add(content, category);
    // 若处于搜索中则重跑搜索，否则前置插入
    if (get().searchKeyword) {
      await get().searchLogs(get().searchKeyword);
    } else {
      set({ logs: [log, ...get().logs] });
    }
    return log;
  },

  deleteLog: async (id: number) => {
    const deleted = get().logs.find((l) => l.id === id);
    await window.api.worklog.delete(id);
    set({ logs: get().logs.filter((l) => l.id !== id), lastDeleted: deleted || null });
  },

  undoDelete: async () => {
    const deleted = get().lastDeleted;
    if (!deleted) return;
    await window.api.worklog.restore(deleted);
    set({ lastDeleted: null });
    // 刷新以获得正确的排序
    if (get().searchKeyword) {
      await get().searchLogs(get().searchKeyword);
    } else {
      await get().fetchLogs();
    }
  },

  dismissUndo: () => {
    set({ lastDeleted: null });
  },

  updateLog: async (id: number, content: string, category: string, created_at?: string) => {
    const updated = await window.api.worklog.update(id, content, category, created_at);
    if (updated) {
      set({ logs: get().logs.map((l) => (l.id === id ? updated : l)) });
    }
  },
}));
