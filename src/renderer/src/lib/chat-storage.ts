import { formatBytes } from './format';

/**
 * ChatStorage —— 聊天会话的 IndexedDB 持久化层。
 * 以结构化存储替代 localStorage 承载聊天数据。
 *
 * 特性：
 * - Async API (non-blocking)
 * - Structured object storage
 * - Larger capacity (~50MB+ vs 5MB localStorage limit)
 * - Stable snapshot filtering (only completed messages)
 * - Local-first recovery strategy
 * - Read-only cache degradation
 */

// ─── 类型 ────────────────────────────────────────────────────────────────────
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  tokenUsage?: { input: number; output: number; total: number };
  timestamp: number;
  /** 错误提示消息：用专用气泡渲染，避免长错误文本撑破 markdown 气泡 */
  isError?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  modelId: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  revision?: number;
}

export interface ModelConfig {
  id: string;
  name: string;
  baseURL: string;
  model: string;
  token: string;
  headers: string;
  temperature: number;
  max_tokens: number;
  top_p: number;
}

export interface Snapshot {
  id: string;
  type: 'conversation' | 'config';
  data: Conversation | ModelConfig;
  updatedAt: number;
  version: number;
}

// ─── 稳定快照过滤 ─────────────────────────────────────────────────────────────
// 仅保存已完成的消息（不含 streaming/pending）
function filterCompletedMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter((msg) => {
    // 排除 streaming 消息（id === 'streaming'）
    if (msg.id === 'streaming') return false;
    // 排除空的助手消息
    if (msg.role === 'assistant' && !msg.content?.trim()) return false;
    return true;
  });
}

// ─── 容量限制 ────────────────────────────────────────────────────────────────
const MAX_MESSAGES_PER_CONVERSATION = 200;
const MAX_CONVERSATIONS = 50;

function trimMessages(messages: ChatMessage[]): ChatMessage[] {
  if (messages.length > MAX_MESSAGES_PER_CONVERSATION) {
    return messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
  }
  return messages;
}

// ─── 多标签同步（BroadcastChannel）──────────────────────────────────────────
type SyncEvent = {
  type: 'conversation-updated' | 'conversation-deleted' | 'config-updated';
  id: string;
};
let syncChannel: BroadcastChannel | null = null;
let syncListeners: Array<(event: SyncEvent) => void> = [];

function getSyncChannel(): BroadcastChannel {
  if (!syncChannel) {
    syncChannel = new BroadcastChannel('workpulse-chat-sync');
    syncChannel.onmessage = (event: MessageEvent<SyncEvent>) => {
      syncListeners.forEach((fn) => fn(event.data));
    };
  }
  return syncChannel;
}

function broadcastSync(event: SyncEvent): void {
  try {
    getSyncChannel().postMessage(event);
  } catch {
    /* 不支持 BroadcastChannel */
  }
}

export function onSyncEvent(listener: (event: SyncEvent) => void): () => void {
  syncListeners.push(listener);
  getSyncChannel();
  return () => {
    syncListeners = syncListeners.filter((fn) => fn !== listener);
  };
}

// ─── 数据库建立 ──────────────────────────────────────────────────────────────
const DB_NAME = 'workpulse-chat';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const STORE_CONVERSATIONS = 'conversations';

let dbInstance: IDBDatabase | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // snapshots 存储 —— 存放会话与配置
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const snapshotStore = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        snapshotStore.createIndex('type', 'type', { unique: false });
        snapshotStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }

      // conversations 存储 —— 存放完整会话数据
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        const convStore = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
        convStore.createIndex('updatedAt', 'updatedAt', { unique: false });
        convStore.createIndex('title', 'title', { unique: false });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;

      dbInstance.onclose = () => {
        console.warn('[chat-storage] DB connection closed unexpectedly');
        dbInstance = null;
      };
      dbInstance.onversionchange = () => {
        console.warn('[chat-storage] DB version change detected, closing connection');
        dbInstance?.close();
        dbInstance = null;
      };

      dbPromise = null;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      dbPromise = null;
      reject((event.target as IDBOpenDBRequest).error);
    };
  });

  return dbPromise;
}

// ─── 会话增删改查 ───────────────────────────────────────────────────────────

/**
 * 将会话保存到 IndexedDB（稳定快照）。
 * 仅保存已完成的消息，过滤掉 streaming 消息。
 * 应用容量裁剪以保证存储有界。
 */
export async function saveConversation(conversation: Conversation): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORE_CONVERSATIONS);

    const filteredConversation: Conversation = {
      ...conversation,
      messages: trimMessages(filterCompletedMessages(conversation.messages)),
      updatedAt: Date.now(),
    };

    const request = store.put(filteredConversation);

    request.onsuccess = () => {
      broadcastSync({ type: 'conversation-updated', id: conversation.id });
      resolve();
    };
    request.onerror = (event) => reject((event.target as IDBRequest).error);
  });
}

/**
 * 带版本号检查保存会话（乐观锁）。
 * 不会覆盖其他标签页写入的更新版本。
 * 保存成功返回 true，被拒绝（其他标签页更新）返回 false。
 */
export async function saveConversationSafe(conversation: Conversation): Promise<boolean> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORE_CONVERSATIONS);

    const getRequest = store.get(conversation.id);
    getRequest.onsuccess = () => {
      const existing = getRequest.result as Conversation | undefined;
      const currentRevision = existing?.revision ?? 0;

      // 若已有版本更新则拒绝（其他标签页先写入了）
      if (
        existing &&
        existing.revision !== undefined &&
        existing.revision !== null &&
        existing.revision > (conversation.revision ?? 0)
      ) {
        resolve(false);
        return;
      }

      const newRevision = currentRevision + 1;
      const updated: Conversation = {
        ...conversation,
        messages: trimMessages(filterCompletedMessages(conversation.messages)),
        updatedAt: Date.now(),
        revision: newRevision,
      };

      const putRequest = store.put(updated);
      putRequest.onsuccess = () => {
        broadcastSync({ type: 'conversation-updated', id: conversation.id });
        resolve(true);
      };
      putRequest.onerror = (event) => reject((event.target as IDBRequest).error);
    };
    getRequest.onerror = (event) => reject((event.target as IDBRequest).error);
  });
}

/**
 * 从 IndexedDB 读取一个会话。
 */
export async function getConversation(id: string): Promise<Conversation | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
    const store = tx.objectStore(STORE_CONVERSATIONS);
    const request = store.get(id);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = (event) => reject((event.target as IDBRequest).error);
  });
}

/**
 * 从 IndexedDB 读取全部会话。
 * 按 updatedAt 降序排列（最新的在前）。
 */
export async function getAllConversations(): Promise<Conversation[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
    const store = tx.objectStore(STORE_CONVERSATIONS);
    const index = store.index('updatedAt');
    const request = index.openCursor(null, 'prev'); // Reverse order

    const conversations: Conversation[] = [];

    request.onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
      if (cursor) {
        conversations.push(cursor.value);
        cursor.continue();
      } else {
        resolve(conversations);
      }
    };

    request.onerror = (event) => reject((event.target as IDBRequest).error);
  });
}

/**
 * 从 IndexedDB 删除一个会话。
 */
export async function deleteConversation(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORE_CONVERSATIONS);
    const request = store.delete(id);

    request.onsuccess = () => {
      broadcastSync({ type: 'conversation-deleted', id });
      resolve();
    };
    request.onerror = (event) => reject((event.target as IDBRequest).error);
  });
}

/**
 * 分页读取会话中的消息（用于无限滚动）。
 * 按时间倒序返回（最新的在前，便于顶部加载）。
 * offset=0 表示最新 `limit` 条消息；增大 offset 会露出更早的消息。
 */
export async function getConversationMessages(
  conversationId: string,
  limit: number = 50,
  offset: number = 0,
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const conv = await getConversation(conversationId);
  if (!conv) return { messages: [], hasMore: false };

  const allMessages = conv.messages;
  const total = allMessages.length;
  const start = Math.max(0, total - offset - limit);
  const end = total - offset;
  const sliced = allMessages.slice(start, end);

  return {
    messages: sliced,
    hasMore: start > 0,
  };
}

/**
 * 批量保存多个会话（用于迁移/同步）。
 * 对消息数与会话数都强制执行容量限制。
 */
export async function saveConversationsBatch(conversations: Conversation[]): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    const store = tx.objectStore(STORE_CONVERSATIONS);

    const sorted = [...conversations]
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, MAX_CONVERSATIONS);

    for (const conv of sorted) {
      const filtered: Conversation = {
        ...conv,
        messages: trimMessages(filterCompletedMessages(conv.messages)),
        updatedAt: Date.now(),
      };
      store.put(filtered);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = (event) => reject((event.target as IDBTransaction).error);
  });
}

// ─── 本地优先恢复 ────────────────────────────────────────────────────────────

/**
 * 使用 local-first 策略恢复聊天数据：
 * 1. Read from IndexedDB (fast, offline)
 * 2. If empty, attempt to migrate from localStorage
 * 3. Return recovered data
 */
export async function recoverConversations(prefix: string = 'chat'): Promise<Conversation[]> {
  // 第 1 步：先尝试 IndexedDB
  const indexedDBConversations = await getAllConversations();

  if (indexedDBConversations.length > 0) {
    return indexedDBConversations;
  }

  // 第 2 步：IndexedDB 为空时从 localStorage 迁移
  try {
    const localStorageKey = prefix === 'chatPanel' ? 'chatPanelConversations' : 'chatConversations';
    const saved = localStorage.getItem(localStorageKey);

    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // 迁移到 IndexedDB
        await saveConversationsBatch(parsed);
        return parsed;
      }
    }
  } catch (error) {
    console.warn('localStorage 迁移失败：', error);
  }

  return [];
}

/**
 * 使用 local-first 策略恢复模型配置。
 * token 不在本地保存（安全考虑）。
 */
export async function recoverConfigs(prefix: string = 'chat'): Promise<ModelConfig[]> {
  // 从 localStorage 恢复旧配置
  try {
    const localStorageKey = prefix === 'chatPanel' ? 'chatPanelModelConfigs' : 'chatModelConfigs';
    const saved = localStorage.getItem(localStorageKey);

    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (error) {
    console.warn('recoverConfigs 失败：', error);
  }

  return [];
}

// ─── 只读缓存降级 ───────────────────────────────────────────────────────────

/**
 * 用于只读降级的缓存状态跟踪器。
 */
let isOnline = true;
let lastSyncTime = 0;

/**
 * 将缓存标记为只读（服务不可用）。
 */
export function markReadOnly(): void {
  isOnline = false;
}

/**
 * 将缓存标记为可写（服务可用）。
 */
export function markWritable(): void {
  isOnline = true;
  lastSyncTime = Date.now();
}

/**
 * 检查是否允许写入。
 */
export function canWrite(): boolean {
  return isOnline;
}

/**
 * 获取缓存状态供 UI 展示。
 */
export function getCacheStatus(): {
  isOnline: boolean;
  lastSyncTime: number;
  canWrite: boolean;
} {
  return {
    isOnline,
    lastSyncTime,
    canWrite: isOnline,
  };
}

// ─── 迁移辅助 ────────────────────────────────────────────────────────────────

/**
 * 清空所有 IndexedDB 数据（用于调试/重置）。
 */
export async function clearAll(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_SNAPSHOTS, STORE_CONVERSATIONS], 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).clear();
    tx.objectStore(STORE_CONVERSATIONS).clear();

    tx.oncomplete = () => resolve();
    tx.onerror = (event) => reject((event.target as IDBTransaction).error);
  });
}

/**
 * 获取存储统计信息（用于调试）。
 */
export async function getStorageStats(): Promise<{
  conversations: number;
  estimatedSize: string;
}> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_CONVERSATIONS], 'readonly');
    const convStore = tx.objectStore(STORE_CONVERSATIONS);

    const convCount = convStore.count();

    let totalSize = 0;

    convStore.openCursor().onsuccess = (event) => {
      const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
      if (cursor) {
        totalSize += JSON.stringify(cursor.value).length;
        cursor.continue();
      } else {
        resolve({
          conversations: convCount.result,
          estimatedSize: formatBytes(totalSize, 1),
        });
      }
    };

    tx.onerror = (event) => reject((event.target as IDBTransaction).error);
  });
}
