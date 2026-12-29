/**
 * AIChatPanel —— AI 对话的侧滑抽屉面板。
 * 以右侧覆盖层（z-40）形式滑入，盖在当前页面内容之上。
 * 使用 useAIPanelStore 管理开合状态，并通过 IndexedDB 持久化聊天数据。
 *
 * Liquid Glass Design — 亮色基底 + 多色渐变点缀 + 轻量层次，
 * 参考 ChatGPT / Claude / Gemini 2025-2026 设计趋势。
 */
import React, { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { SPRING_PANEL } from './Motion';
import { useInfiniteScroll } from '@reactuses/core';
import { Bot, User, X, Plus, Trash2, Send } from 'lucide-react';
import { pressable } from '../lib/pressable';
import { Message } from '@fauzitech/ai-ui';
import { Button, Spinner } from 'glisse';
import { SegmentedControl } from './SegmentedControl';
import { ChatMessageActions } from './ChatMessageActions';
import { useAIPanelStore } from '../stores/aiPanelStore';
import { useShallow } from 'zustand/react/shallow';
import {
  recoverConversations,
  recoverConfigs,
  saveConversation,
  onSyncEvent,
  deleteConversation as deleteConversationFromDB,
} from '../lib/chat-storage';
import { useStreamingReveal } from '../hooks/useStreamingReveal';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import { formatRelativeTime, groupConversationsByMonth } from '../lib/conversationTime';
import { useI18n } from '../stores/languageStore';
import { trapFocusKeyDown } from '../lib/focusTrap';
import { estimateTokens } from '../lib/tokenizer';
import { Combobox } from 'glisse';
import { AutoGrowTextarea } from './common/AutoGrowTextarea';
import { DialogTitleBar } from './common/DialogTitleBar';

// ─── 常量 ────────────────────────────────────────────────────────────────────
const INITIAL_MESSAGE_COUNT = 50;
/** 流式期间持久化的最小落盘间隔（ms）：固定间隔最多写一次 IndexedDB */
const SAVE_THROTTLE_MS = 500;

// ─── 会话时间分组走 lib/conversationTime（与 ChatPage 共用一份实现） ──────────
interface ModelConfig {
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

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  tokenUsage?: { input: number; output: number; total: number };
  timestamp: number;
  /** 错误提示消息：用专用气泡渲染，避免长错误文本撑破 markdown 气泡 */
  isError?: boolean;
}

interface Conversation {
  id: string;
  title: string;
  modelId: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

// ─── 常量 ────────────────────────────────────────────────────────────────────

// ─── 子组件 ─────────────────────────────────────────────────────────────────

/** 动画渐变打字点 */
function LoadingDots() {
  return (
    <div className="flex gap-1.5 items-center py-1">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-violet-400 via-[var(--color-blue-400)] to-cyan-400"
          animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
    </div>
  );
}

// ─── 流式消息渲染（独立组件，避免 IIFE 导致的 diff 抖动） ──────────────
interface PanelStreamingMessageProps {
  content: string;
  reasoning?: string;
  isDark: boolean;
}

const PanelStreamingMessage = memo(function PanelStreamingMessage({
  content,
  reasoning,
  isDark,
}: PanelStreamingMessageProps) {
  const revealed = useStreamingReveal(content, true);
  const { t } = useI18n();
  return (
    <div className="group w-full" style={{ contain: 'layout style' } as React.CSSProperties}>
      {/* 全宽AI消息 — 左侧微灰背景条 */}
      <div className="app-squircle w-full px-4 py-3.5 bg-zinc-500/[0.03] dark:bg-zinc-100/[0.04] rounded-[var(--radius-lg)] border border-[var(--color-border)]">
        <div className="max-w-[768px] mx-auto">
          {/* AI 标签 — 多色渐变图标 */}
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-violet-500 via-[var(--color-blue-500)] to-cyan-400 flex items-center justify-center shadow-sm shadow-violet-500/20">
              <Bot size={11} className="text-white" />
            </div>
            <span className="text-caption font-medium text-text-tertiary">
              {t('chat.assistantName')}
            </span>
          </div>
          {/* 思考过程 — 可折叠 */}
          {reasoning && (
            <details className="mb-2 group/reasoning">
              <summary className="text-caption text-text-tertiary cursor-pointer hover:text-text-secondary select-none flex items-center gap-1">
                <span className="text-body">🧠</span>
                {t('chat.thinking')}
                <span className="text-text-secondary">
                  {t('chat.thinkingChars', { n: reasoning.length })}
                </span>
              </summary>
              <div className="mt-1 pl-4 text-caption text-text-tertiary leading-relaxed border-l-2 border-[var(--color-border-strong)] whitespace-pre-wrap">
                {reasoning}
              </div>
            </details>
          )}
          {/* 消息内容 */}
          <div className="text-body leading-relaxed text-text">
            {revealed ? <Message role="assistant" content={revealed} /> : <LoadingDots />}
          </div>
          {/* 流式光标 — 多色渐变闪烁竖线 */}
          {revealed && content.length > 0 && (
            <span className="inline-block w-[2px] h-[14px] bg-gradient-to-b from-violet-400 via-[var(--color-blue-400)] to-cyan-400 ml-0.5 animate-pulse rounded-full" />
          )}
        </div>
      </div>
      {/* 操作栏 — hover 显示，右对齐 */}
      {revealed && (
        <div className="px-4 max-w-[768px] mx-auto">
          <div className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 mt-1">
            <ChatMessageActions content={content} />
          </div>
        </div>
      )}
    </div>
  );
});

// ─── 消息操作栏由 ChatMessageActions 统一提供（glisse Toolbar + 更多菜单） ──────────────

// ─── 主组件 ─────────────────────────────────────────────────────────────────

export default function AIChatPanel() {
  const { t, resolvedLanguage } = useI18n();
  const { open, closePanel } = useAIPanelStore(
    useShallow((s) => ({ open: s.open, closePanel: s.closePanel })),
  );

  // ── 状态 ──
  const [configs, setConfigs] = useState<ModelConfig[]>([]);
  const [currentConfigId, setCurrentConfigId] = useState<string>('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConvId, setCurrentConvId] = useState<string>('');
  const [isHydrated, setIsHydrated] = useState(false);
  const [input, setInput] = useState('');
  // 面板视图：对话（全宽聊天区）/ 会话（全宽列表）
  // 视图状态在 aiPanelStore — 与悬浮 TabBar 入口共享，两处切换联动
  const panelTab = useAIPanelStore((s) => s.tab);
  const setPanelTab = useAIPanelStore((s) => s.setTab);
  const [isStreaming, setIsStreaming] = useState(false);
  const currentRequestIdRef = useRef<string>('');
  const [retryInfo, setRetryInfo] = useState<{
    attempt: number;
    maxRetries: number;
    waitMs: number;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const setScrollContainerNode = useRubberBandScroll(scrollContainerRef);
  const setConversationScrollNode = useRubberBandScroll();
  const panelRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();

  // 仅从标题栏空白处起拖，避免抢占关闭/切换等按钮的点击
  const handlePanelDragStart = useCallback(
    (e: React.PointerEvent) => {
      if (
        (e.target as HTMLElement).closest('button, [role="button"], input, textarea, select, a')
      ) {
        return;
      }
      dragControls.start(e);
    },
    [dragControls],
  );

  // ── 暗色模式检测 ──
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );
  useEffect(() => {
    const classObs = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    classObs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => classObs.disconnect();
  }, []);

  // ── 无限滚动状态 ──
  const [visibleCount, setVisibleCount] = useState(INITIAL_MESSAGE_COUNT);

  // 水合：全局配置 → 旧 localStorage 兜底 → 自动迁移
  useEffect(() => {
    (async () => {
      try {
        let loadedConfigs: ModelConfig[] = [];
        let loadedConfigId = '';

        // 1. 优先从全局配置加载
        const globalConfig = await window.api?.models?.getGlobalConfig?.();
        if (globalConfig && globalConfig.chatConfigs.length > 0) {
          loadedConfigs = globalConfig.chatConfigs;
          loadedConfigId = globalConfig.activeChatConfigId || globalConfig.chatConfigs[0]?.id || '';
        } else {
          // 2. 全局配置为空，从旧 localStorage 恢复配置
          const savedConfigs = await recoverConfigs('chatPanel');
          if (savedConfigs.length > 0) {
            // 从加密存储恢复 token
            const withTokens = await Promise.all(
              savedConfigs.map(async (config: any) => {
                try {
                  const token = await window.ai?.getLLMToken?.(config.id);
                  return { ...config, token: token || '' };
                } catch {
                  return { ...config, token: '' };
                }
              }),
            );
            loadedConfigs = withTokens;
            loadedConfigId = withTokens[0].id;
            // 自动迁移到全局配置（带完整 token）
            const migrationPayload = {
              chatConfigs: withTokens,
              activeChatConfigId: loadedConfigId,
              embeddingConfigs: [
                {
                  id: 'openai-embedding',
                  name: 'OpenAI Embedding',
                  baseURL: 'https://api.openai.com/v1',
                  model: 'text-embedding-3-small',
                  dimension: 1536,
                  headers: '',
                  token: '',
                },
              ],
              activeEmbeddingConfigId: 'openai-embedding',
            };
            await window.api?.models?.setGlobalConfig?.(migrationPayload);
            console.log(`[AIChatPanel] 迁移了 ${withTokens.length} 个旧配置到全局配置`);
          }
        }

        // 3. 加载 token 到每个配置
        if (loadedConfigs.length > 0) {
          const withTokens = await Promise.all(
            loadedConfigs.map(async (config: any) => {
              try {
                const token = await window.ai?.getLLMToken?.(config.id);
                return { ...config, token: token || '' };
              } catch {
                return { ...config, token: '' };
              }
            }),
          );
          setConfigs(withTokens);
          setCurrentConfigId(loadedConfigId || withTokens[0].id);
        }

        // 4. 恢复会话列表
        const savedConversations = await recoverConversations('chatPanel');
        if (savedConversations.length > 0) {
          setConversations(savedConversations);
        }
        const savedConvId = localStorage.getItem('chatPanelCurrentConvId') || '';
        setCurrentConvId(savedConvId);
      } catch (err) {
        console.warn('配置水合失败：', err);
      } finally {
        setIsHydrated(true);
      }
    })();
  }, []);

  // 派生值
  const currentConfig = configs.find((c) => c.id === currentConfigId) || configs[0];
  const currentConv = conversations.find((c) => c.id === currentConvId);
  const allMessages = currentConv?.messages || [];
  // ── 无限滚动：仅显示最新 `visibleCount` 条消息 ──
  const visibleMessages = allMessages.slice(Math.max(0, allMessages.length - visibleCount));
  const hasMoreMessages = visibleCount < allMessages.length;

  // ── 持久化 —— 会话仅走 IndexedDB ──
  useEffect(() => {
    if (!isHydrated) return;
    // 通过 IPC 把 token 存入加密存储
    configs.forEach((config) => {
      if (config.token && window.ai?.saveLLMToken) {
        window.ai.saveLLMToken(config.id, config.token);
      }
    });
  }, [configs, isHydrated]);
  // ── 节流落盘：流式响应期间每个 token 都会更新 conversations，
  // 若每次变更都全量写 IndexedDB，1000 token 就是 1000 次写库。
  // 固定 500ms 最多写一次；尾部定时器与组件卸载时 flush 最终数据，保证不丢。──
  const dirtyConversationsRef = useRef<Conversation[]>([]);
  const saveTimerRef = useRef<number | null>(null);
  const lastSaveAtRef = useRef(0);

  const flushConversations = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = dirtyConversationsRef.current;
    dirtyConversationsRef.current = [];
    if (pending.length === 0) return;
    lastSaveAtRef.current = Date.now();
    pending.forEach((conv) => saveConversation(conv).catch(console.error));
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    dirtyConversationsRef.current = conversations.filter((conv) => conv.messages.length > 0);
    const elapsed = Date.now() - lastSaveAtRef.current;
    if (elapsed >= SAVE_THROTTLE_MS) {
      // 距上次落盘已超过间隔：立即写，并丢弃可能残留的尾部定时器，避免重复写入
      flushConversations();
    } else if (saveTimerRef.current === null) {
      // 间隔内只排一次尾部定时器，期间的多次变更合并为一次写入
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        flushConversations();
      }, SAVE_THROTTLE_MS - elapsed);
    }
  }, [conversations, isHydrated, flushConversations]);

  // 卸载时 flush 尚未落盘的最终数据并清理定时器，避免流式中途卸载丢数据/泄漏定时器
  useEffect(() => flushConversations, [flushConversations]);
  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('chatPanelCurrentConvId', currentConvId);
  }, [currentConvId, isHydrated]);

  // ── 会话切换时重置可见条数 ──
  // 在 render 期间根据会话变化派生重置，避免 effect 内同步 setState 触发级联渲染
  const [prevCountConvId, setPrevCountConvId] = useState(currentConvId);
  if (prevCountConvId !== currentConvId) {
    setPrevCountConvId(currentConvId);
    setVisibleCount(INITIAL_MESSAGE_COUNT);
  }

  // ── Auto-scroll — 仅在用户已接近底部时平滑滚动，避免流式输出时的抖动 ──
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 120;
    if (isNearBottom) {
      // 只滚动消息容器本身，避免 scrollIntoView 连带滚动祖先容器造成错位
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [visibleMessages]);

  // ── 打开面板或切换会话时，强制滚动到底部显示最新消息 ──
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!open || !container) return;
    // 用 rAF 确保 DOM 渲染完成后再滚动
    requestAnimationFrame(() => {
      container.scrollTo({ top: container.scrollHeight, behavior: 'auto' });
    });
  }, [open, currentConvId]);

  // ── 无限滚动：滚动到顶部时加载更早的消息 ──
  useInfiniteScroll(
    scrollContainerRef,
    async () => {
      if (!hasMoreMessages) return;
      setVisibleCount((prev) => Math.min(prev + INITIAL_MESSAGE_COUNT, allMessages.length));
    },
    {
      direction: 'top',
      preserveScrollPosition: true,
      distance: 80,
    },
  );

  // ── Escape 关闭面板 ──
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePanel();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, closePanel]);

  // ── 跨标签同步：其他标签更新数据时从 IndexedDB 重新加载 ──
  useEffect(() => {
    const unsubscribe = onSyncEvent((event) => {
      if (event.type === 'conversation-updated' || event.type === 'conversation-deleted') {
        recoverConversations('chatPanel').then(setConversations).catch(console.warn);
      }
    });
    return unsubscribe;
  }, []);

  const tRef = useRef(t);
  // 在 effect 中维护 latest-ref，避免 render 期间访问 ref
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  // ── IPC 流式监听 ──
  useEffect(() => {
    if (!window.ai || !open) return;

    const onReasoning = (_: any, reasoning: string) => {
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== currentConvId) return conv;
          const last = conv.messages[conv.messages.length - 1];
          if (last?.role === 'assistant' && last.id === 'streaming') {
            return {
              ...conv,
              updatedAt: Date.now(),
              messages: [
                ...conv.messages.slice(0, -1),
                { ...last, reasoning: (last.reasoning || '') + reasoning },
              ],
            };
          }
          return conv;
        }),
      );
    };

    const onChunk = (_: any, chunk: string) => {
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== currentConvId) return conv;
          const last = conv.messages[conv.messages.length - 1];
          if (last?.role === 'assistant' && last.id === 'streaming') {
            return {
              ...conv,
              updatedAt: Date.now(),
              messages: [...conv.messages.slice(0, -1), { ...last, content: last.content + chunk }],
            };
          }
          return conv;
        }),
      );
    };

    const onDone = () => {
      setIsStreaming(false);
      setRetryInfo(null);
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== currentConvId) return conv;
          const last = conv.messages[conv.messages.length - 1];
          if (last?.id === 'streaming') {
            const outputTokens = estimateTokens(last.content);
            return {
              ...conv,
              updatedAt: Date.now(),
              messages: [
                ...conv.messages.slice(0, -1),
                {
                  ...last,
                  id: crypto.randomUUID(),
                  tokenUsage: {
                    input: last.tokenUsage?.input || 0,
                    output: outputTokens,
                    total: (last.tokenUsage?.input || 0) + outputTokens,
                  },
                },
              ],
            };
          }
          return conv;
        }),
      );
    };

    const onError = (_: any, error: string) => {
      setIsStreaming(false);
      setRetryInfo(null);
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== currentConvId) return conv;
          return {
            ...conv,
            updatedAt: Date.now(),
            messages: [
              ...conv.messages.slice(0, -1),
              {
                id: crypto.randomUUID(),
                role: 'assistant',
                content: tRef.current('chat.error', { message: error }),
                timestamp: Date.now(),
                isError: true,
              },
            ],
          };
        }),
      );
    };

    // 收集各通道的 unsubscribe，cleanup 时只移除本 effect 注册的监听，
    // 不再用 removeAllListeners 全清，避免误杀 ChatPage 的同通道监听；
    // 依赖 [currentConvId, open] 变化重注册时由 preload 的去重逻辑保证不叠加
    const unsubscribes: Array<() => void> = [];
    unsubscribes.push(window.ai.on('ai-stream-reasoning', onReasoning));
    unsubscribes.push(window.ai.on('ai-stream-chunk', onChunk));
    unsubscribes.push(window.ai.on('ai-stream-done', onDone));
    unsubscribes.push(window.ai.on('ai-stream-error', onError));

    const onRetry = (_: any, info: { attempt: number; maxRetries: number; waitMs: number }) => {
      setRetryInfo(info);
    };
    const onRequestId = (_: any, requestId: string) => {
      currentRequestIdRef.current = requestId;
    };
    unsubscribes.push(window.ai.on('ai-stream-retry', onRetry));
    unsubscribes.push(window.ai.on('ai-stream-request-id', onRequestId));

    return () => {
      // 依次取消本 effect 注册的监听，与其他组件的同通道监听互不影响
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [currentConvId, open]);

  // ── 操作 ──
  const newConversation = useCallback(() => {
    setCurrentConvId(crypto.randomUUID());
  }, []);

  const deleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      // 同步从待落盘列表剔除，避免挂起的尾部 flush 把刚删除的会话写回 IndexedDB
      dirtyConversationsRef.current = dirtyConversationsRef.current.filter((c) => c.id !== id);
      if (currentConvId === id) {
        setCurrentConvId('');
      }
      deleteConversationFromDB(id).catch(console.error);
    },
    [currentConvId],
  );

  const handleSend = async () => {
    if (!input.trim() || isStreaming || !currentConfig) return;

    let convId = currentConvId;
    let conv = conversations.find((c) => c.id === convId);

    if (!conv) {
      const newConv: Conversation = {
        id: crypto.randomUUID(),
        title: input.trim().slice(0, 30),
        modelId: currentConfigId,
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setConversations((prev) => [newConv, ...prev]);
      setCurrentConvId(newConv.id);
      convId = newConv.id;
      conv = newConv;
    }

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input.trim(),
      timestamp: Date.now(),
    };

    const history = (conv?.messages || []).map((m) => ({ role: m.role, content: m.content }));
    const fullHistory = [...history, { role: 'user' as const, content: userMsg.content }];
    const inputTokens = fullHistory.reduce((acc, m) => acc + estimateTokens(m.content), 0);

    const assistantMsg: ChatMessage = {
      id: 'streaming',
      role: 'assistant',
      content: '',
      reasoning: '',
      timestamp: Date.now(),
      tokenUsage: { input: inputTokens, output: 0, total: inputTokens },
    };

    const isFirstMessage = conv.messages.length === 0;
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        return {
          ...c,
          title: isFirstMessage ? input.trim().slice(0, 30) : c.title,
          updatedAt: Date.now(),
          messages: [...c.messages, userMsg, assistantMsg],
        };
      }),
    );

    setIsStreaming(true);
    setInput('');

    await window.ai.invoke('ai-chat-stream', {
      userMessage: userMsg.content,
      history: conv?.messages.map((m) => ({ role: m.role, content: m.content })) || [],
      config: {
        id: currentConfig.id,
        baseURL: currentConfig.baseURL,
        model: currentConfig.model,
        token: currentConfig.token,
        headers: currentConfig.headers,
        temperature: currentConfig.temperature,
        max_tokens: currentConfig.max_tokens,
        top_p: currentConfig.top_p,
      },
    });
  };

  const handleConfigChange = (newConfigId: string) => {
    setCurrentConfigId(newConfigId);
    // 通知主进程更新活跃配置
    window.api?.models?.setActiveChat?.(newConfigId);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // ── 渲染 ──
  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop — 自适应遮罩 */}
          <motion.div
            key="ai-panel-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-40 bg-black/20 dark:bg-black/55 backdrop-blur-[2px]"
            style={{ top: 44, pointerEvents: 'auto' }}
            onClick={closePanel}
          />

          {/* Panel — 两栏布局：左侧导航 + 右侧主内容区 */}
          <motion.div
            key="ai-panel"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('chat.assistantTitle')}
            onKeyDown={(e) => trapFocusKeyDown(e, panelRef.current)}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SPRING_PANEL}
            drag="x"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ left: 0, right: 720 }}
            dragElastic={0.12}
            dragMomentum={false}
            dragSnapToOrigin
            onDragEnd={(_, info) => {
              // 跟手拖过阈值或快速甩动即关闭，否则弹回原位（过程中仍可从新位置反向拖回）
              if (info.offset.x > 160 || info.velocity.x > 650) closePanel();
            }}
            className="fixed top-[44px] right-0 bottom-0 z-40 w-[680px]
                                   flex flex-col overflow-hidden
                                   bg-[var(--lg-glass,var(--color-surface-card))] backdrop-blur-2xl
                                   border-l border-[var(--color-border)]
                                   shadow-[-8px_0_40px_rgba(0,0,0,0.08)] dark:shadow-[-8px_0_40px_rgba(0,0,0,0.5)]"
          >
            {/* ── 顶部：统一标题栏 + SegmentedControl 视图切换 + 关闭（空白区可向右拖拽关闭） ── */}
            <div
              onPointerDown={handlePanelDragStart}
              className="shrink-0 cursor-grab active:cursor-grabbing select-none touch-none"
            >
              <DialogTitleBar
                title={t('chat.assistantTitle')}
                onClose={closePanel}
                closeLabel={t('chat.closePanel')}
                className="border-b border-[var(--color-border)]"
                extra={
                  <SegmentedControl
                    aria-label={t('chat.viewSwitch')}
                    value={panelTab}
                    onValueChange={(next) => setPanelTab(next as 'chat' | 'conversations')}
                    items={[
                      { value: 'chat', label: t('chat.viewChat') },
                      { value: 'conversations', label: t('chat.viewConversations') },
                    ]}
                  />
                }
              />
            </div>

            {/* ── 左侧栏：会话导航（会话视图全宽显示） ── */}
            <div
              className={`flex flex-col min-w-0 border-r border-[var(--color-border)] bg-transparent ${
                panelTab === 'conversations' ? 'w-full' : 'hidden'
              }`}
            >
              {/* 新建会话按钮 */}
              <div className="p-3 shrink-0">
                <Button
                  variant="filled"
                  className="w-full"
                  onClick={() => {
                    newConversation();
                    setPanelTab('chat');
                  }}
                  icon={<Plus />}
                >
                  {t('chat.newConversation')}
                </Button>
              </div>

              {/* 会话列表 — 按月分组，占满剩余空间 */}
              <div
                ref={setConversationScrollNode}
                className="hide-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-2"
              >
                {conversations.length === 0 && (
                  <div className="text-center py-8 px-4">
                    <div className="w-10 h-10 rounded-md bg-[var(--color-surface-inset)] flex items-center justify-center mx-auto mb-3">
                      <Bot size={18} className="text-text-tertiary" />
                    </div>
                    <p className="text-caption text-text-tertiary leading-relaxed">
                      {t('chat.emptyConversations')}
                    </p>
                    <p className="text-caption text-text-tertiary mt-1">{t('chat.startHint')}</p>
                  </div>
                )}
                {groupConversationsByMonth(conversations, t, resolvedLanguage).map((group) => (
                  <div key={group.label} className="mb-2">
                    <div className="px-2 py-1.5 text-caption font-medium text-text-tertiary uppercase tracking-wider">
                      {group.label}
                    </div>
                    <div className="space-y-0.5">
                      {group.items.map((conv) => (
                        <div
                          key={conv.id}
                          {...pressable(() => {
                            setCurrentConvId(conv.id);
                            setPanelTab('chat');
                          })}
                          className={`group flex items-center justify-between px-3 py-2 min-h-[var(--lg-control-size)] rounded-[var(--radius-md)] text-caption cursor-pointer transition-all duration-200 ${
                            conv.id === currentConvId
                              ? 'bg-[var(--color-blue-50)] text-[var(--color-blue-700)] dark:bg-[var(--color-blue-900)]/30 dark:text-[var(--color-blue-300)] border border-[var(--color-blue-200)] dark:border-[var(--color-blue-800)]/50'
                              : 'text-text-tertiary hover:bg-zinc-500/[0.06] dark:hover:bg-zinc-100/[0.04] hover:text-text  border border-transparent'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate leading-relaxed">{conv.title}</div>
                            <div className="text-caption text-text-tertiary mt-0.5">
                              {formatRelativeTime(conv.updatedAt, t, resolvedLanguage)}
                              {conv.messages.length > 0 && (
                                <span className="ml-1.5">
                                  · {t('chat.messageCount', { n: conv.messages.length })}
                                </span>
                              )}
                            </div>
                          </div>
                          <Button
                            variant="glass"
                            destructive
                            aria-label={t('chat.deleteConversation')}
                            className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 ml-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteConversation(conv.id);
                            }}
                            icon={<Trash2 />}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ── 右侧主区：对话内容（对话视图全宽显示） ── */}
            <div
              className={`flex flex-col min-w-0 overflow-hidden ${
                panelTab === 'chat' ? 'flex-1' : 'hidden'
              }`}
            >
              {/* Header — 简化：模型选择 + 关闭 */}
              <div className="flex items-center justify-between px-4 py-2.5 shrink-0 border-b border-[var(--color-border)] bg-transparent">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 via-[var(--color-blue-500)] to-cyan-400 flex items-center justify-center shrink-0 shadow-md shadow-violet-500/20">
                    <Bot size={14} className="text-white" />
                  </div>
                  {currentConfig && (
                    <Combobox
                      value={currentConfigId}
                      aria-label={t('chat.modelConfig')}
                      onValueChange={(next) => handleConfigChange(next ?? '')}
                      items={configs.map((c) => ({ value: c.id, label: `${c.name} — ${c.model}` }))}
                      className="max-w-[280px]"
                    />
                  )}
                </div>
              </div>

              {/* 消息区域 */}
              <div
                ref={setScrollContainerNode}
                className="hide-scrollbar flex-1 min-h-0 overflow-y-auto"
              >
                <div className="px-5 py-4 space-y-4">
                  {/* 加载更多指示器 — 向上滚动自动加载，也可手动点击 */}
                  {hasMoreMessages && (
                    <div className="flex justify-center py-2">
                      <Button
                        variant="glass"
                        onClick={() =>
                          setVisibleCount((prev) =>
                            Math.min(prev + INITIAL_MESSAGE_COUNT, allMessages.length),
                          )
                        }
                        icon={<Spinner />}
                      >
                        {t('chat.loadMore', { n: allMessages.length - visibleCount })}
                      </Button>
                    </div>
                  )}
                  {visibleMessages.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full text-center px-6">
                      <div className="w-14 h-14 rounded-lg bg-gradient-to-br from-violet-500 via-[var(--color-blue-500)] to-cyan-400 flex items-center justify-center mb-4 shadow-xl shadow-violet-500/25">
                        <Bot size={28} className="text-white" />
                      </div>
                      <p className="text-base font-semibold text-text mb-1">
                        {t('chat.assistantName')}
                      </p>
                      <p className="text-caption text-text-tertiary max-w-[320px] mb-6 leading-relaxed">
                        {t('chat.panelHint')}
                      </p>
                      <div className="flex flex-col gap-2.5 w-full max-w-[340px]">
                        {[
                          { icon: '💻', text: t('chat.suggestionCode') },
                          { icon: '📖', text: t('chat.suggestionExplain') },
                          { icon: '🌐', text: t('chat.suggestionTranslate') },
                        ].map((item) => (
                          <Button
                            key={item.text}
                            variant="glass"
                            onClick={() => setInput(item.text)}
                            className="w-full"
                            style={{
                              height: 'auto',
                              padding: '10px 14px',
                              gap: 10,
                              borderRadius: 'var(--radius-md)',
                              border: '1px solid var(--color-border)',
                              justifyContent: 'flex-start',
                              textAlign: 'left',
                              fontSize: '12px',
                              color: 'var(--color-text-secondary)',
                            }}
                          >
                            <span className="text-base">{item.icon}</span>
                            <span>{item.text}</span>
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}

                  {visibleMessages
                    .filter((msg) => msg.id !== 'streaming')
                    .map((msg) => {
                      const isUser = msg.role === 'user';
                      const msgTokens = estimateTokens(msg.content);
                      return (
                        <div key={msg.id} className="cv-auto group w-full">
                          {/* 用户消息 — 右对齐气泡 + 下方操作栏 */}
                          {isUser ? (
                            <div className="flex flex-col items-end w-full min-w-0">
                              <div className="app-squircle max-w-[80%] min-w-0 break-words [overflow-wrap:anywhere] bg-[var(--color-surface-elevated)] backdrop-blur-sm text-text rounded-[var(--radius-lg)] rounded-br-[var(--radius-sm)] px-4 py-3 text-body leading-relaxed border border-[var(--color-border)] shadow-sm">
                                <Message role={msg.role} content={msg.content} />
                              </div>
                              <div className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 mt-1 mr-1 flex justify-end">
                                <ChatMessageActions content={msg.content} isUser />
                              </div>
                            </div>
                          ) : (
                            /* AI消息 — 全宽，微渐变背景 */
                            <div
                              className={`app-squircle w-full px-4 py-3 rounded-[var(--radius-lg)] border ${
                                msg.isError
                                  ? 'bg-red-50/90 dark:bg-red-950/30 border-red-300/70 dark:border-red-500/40'
                                  : 'bg-zinc-500/[0.03] dark:bg-zinc-100/[0.04] border-[var(--color-border)]'
                              }`}
                            >
                              <div className="max-w-[768px] mx-auto min-w-0">
                                <div className="flex items-center gap-2 mb-1.5">
                                  <div className="w-5 h-5 rounded-md bg-gradient-to-br from-violet-500 via-[var(--color-blue-500)] to-cyan-400 flex items-center justify-center shadow-sm shadow-violet-500/15">
                                    <Bot size={11} className="text-white" />
                                  </div>
                                  <span className="text-caption font-medium text-text-tertiary">
                                    {currentConfig?.name || t('chat.assistantName')}
                                  </span>
                                </div>
                                <div
                                  className={`text-body leading-relaxed break-words [overflow-wrap:anywhere] ${
                                    msg.isError ? 'text-red-700 dark:text-red-300' : 'text-text'
                                  }`}
                                >
                                  {msg.isError ? (
                                    <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                                      {msg.content}
                                    </span>
                                  ) : (
                                    <Message role={msg.role} content={msg.content} />
                                  )}
                                </div>
                              </div>
                              <div className="max-w-[768px] mx-auto px-0">
                                <div className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 mt-1">
                                  <ChatMessageActions content={msg.content} />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                  {/* 流式指示器 — 独立组件，避免 IIFE diff 抖动 */}
                  {isStreaming && allMessages[allMessages.length - 1]?.id === 'streaming' && (
                    <PanelStreamingMessage
                      content={allMessages[allMessages.length - 1].content}
                      reasoning={allMessages[allMessages.length - 1].reasoning}
                      isDark={isDark}
                    />
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* 输入区 — 亮/暗自适应 */}
              <div className="shrink-0 p-3 border-t border-[var(--color-border)] bg-transparent">
                <div className="app-squircle flex items-end gap-2 bg-[var(--color-surface-input)] rounded-[var(--radius-lg)] border border-[var(--color-border)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--color-blue-400)]/70 focus-within:border-[var(--color-blue-400)]/55 transition-all duration-300">
                  <AutoGrowTextarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    aria-label={t('chat.inputLabel')}
                    placeholder={t('chat.placeholderShort')}
                    disabled={isStreaming}
                    minRows={1}
                    maxHeight={140}
                    className="flex-1 min-w-0 bg-transparent text-body text-text outline-none placeholder:text-text-tertiary dark:placeholder:text-text-tertiary disabled:opacity-50 leading-relaxed py-1"
                  />
                  <Button
                    variant="filled"
                    className="shrink-0"
                    onClick={() => {
                      if (isStreaming && currentRequestIdRef.current) {
                        window.ai.cancel?.(currentRequestIdRef.current);
                      } else {
                        handleSend();
                      }
                    }}
                    disabled={!isStreaming && !input.trim()}
                    aria-busy={isStreaming}
                    icon={isStreaming ? <X /> : <Send />}
                    aria-label={isStreaming ? t('chat.stop') : t('chat.send')}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-caption text-text-secondary px-1">
                  {retryInfo ? (
                    <span className="text-amber-500 truncate">
                      {t('chat.retry', {
                        attempt: retryInfo.attempt,
                        max: retryInfo.maxRetries,
                      })}
                    </span>
                  ) : (
                    <>
                      <span className="truncate">
                        {currentConfig ? currentConfig.name : t('chat.noModel')}
                      </span>
                      <span className="shrink-0 ml-2 opacity-60">{t('chat.enterToSend')}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
