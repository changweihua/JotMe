import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { Message } from '@fauzitech/ai-ui';
// @ts-ignore
import '@fauzitech/ai-ui/styles.css';
import {
  recoverConversations,
  recoverConfigs,
  saveConversation,
  saveConversationsBatch,
  onSyncEvent,
  deleteConversation as deleteConversationFromDB,
} from '../lib/chat-storage';
import { useStreamingReveal } from '../hooks/useStreamingReveal';
import { useRubberBandScroll } from '../hooks/useRubberBandScroll';
import { SkeletonLine, SkeletonRect } from '../components/Skeleton';
import { ChatMessageActions } from '../components/ChatMessageActions';
import {
  Bot,
  User,
  Plus,
  Trash2,
  Send,
  Loader2,
  Coins,
  BarChart3,
  Copy,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  MessageSquare,
  Clock,
  Zap,
  PanelRightOpen,
  PanelRightClose,
  MoreVertical,
  Eye,
  EyeOff,
  Download,
  Upload,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  Key,
  Server,
  Thermometer,
  Hash,
  FileJson,
  ChevronDown,
} from 'lucide-react';
import { pressable } from '../lib/pressable';
import { Tooltip } from '../components/common/Tooltip';
import { AutoGrowTextarea } from '../components/common/AutoGrowTextarea';
import { useI18n } from '../stores/languageStore';
import { formatRelativeTime } from '../lib/conversationTime';
import { formatNumber, formatUsd } from '../lib/format';
import { Button, Combobox } from 'glisse';

// ---------- 类型定义 ----------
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
  /** 错误提示消息：用专用红色气泡渲染，避免长错误文本撑破 markdown 气泡 */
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

interface TokenStats {
  totalInput: number;
  totalOutput: number;
  totalTokens: number;
  messageCount: number;
  avgTokensPerMessage: number;
}

// ---------- Token 估算（共享延迟加载编码器，见 lib/tokenizer） ----------
import { estimateTokens } from '../lib/tokenizer';

// ---------- 日期格式化 ----------
// 相对时间与月份分组的文案在各处复用，统一走 lib/conversationTime

// ---------- 默认配置（从全局配置加载，此处为 fallback）----------
const DEFAULT_CONFIGS: ModelConfig[] = [];

// ---------- 加载动画 ----------
function LoadingDots() {
  return (
    <span className="inline-flex gap-1.5 items-center py-1">
      <span className="w-1.5 h-1.5 bg-zinc-400 dark:bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
      <span className="w-1.5 h-1.5 bg-zinc-400 dark:bg-zinc-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
      <span className="w-1.5 h-1.5 bg-zinc-400 dark:bg-zinc-500 rounded-full animate-bounce" />
    </span>
  );
}

// ---------- 消息操作栏 ----------
// 由 ChatMessageActions 统一提供：glisse Toolbar + 「更多」菜单

// ---------- 流式消息渲染（独立组件，避免 IIFE 导致的 diff 抖动） ----------
interface StreamingMessageProps {
  content: string;
  reasoning?: string;
}

const StreamingMessage = memo(function StreamingMessage({
  content,
  reasoning,
}: StreamingMessageProps) {
  const revealed = useStreamingReveal(content, true);
  return (
    <div
      className="flex items-start gap-3 group"
      style={{ contain: 'layout style' } as React.CSSProperties}
    >
      <div className="shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-zinc-600 to-zinc-700 dark:from-zinc-500 dark:to-zinc-600 flex items-center justify-center text-white shadow-sm">
        <Bot size={15} />
      </div>
      <div className="max-w-[75%] space-y-2 items-start">
        {reasoning && <ThinkingPanel reasoning={reasoning} />}
        <div className="surface-card rounded-[var(--radius-lg)] rounded-bl-[var(--radius-sm)] px-4 py-3 text-body leading-relaxed text-text">
          {revealed ? <Message role="assistant" content={revealed} /> : <LoadingDots />}
        </div>
        {revealed && (
          <>
            <div className="text-caption text-text-tertiary">{estimateTokens(content)} tokens</div>
            <div className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150">
              <ChatMessageActions content={content} />
            </div>
          </>
        )}
      </div>
    </div>
  );
});

// ---------- 思考面板 ----------
function ThinkingPanel({ reasoning }: { reasoning: string }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  if (!reasoning) return null;

  return (
    <div className="mb-2 border border-[var(--color-border)] rounded-lg overflow-hidden">
      <Button
        variant="glass"
        className="w-full justify-start"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="text-body">🧠</span>
        <span>{t('chat.thinking')}</span>
        <span className="text-text-tertiary">
          {t('chat.thinkingChars', { n: reasoning.length })}
        </span>
        <span className="ml-auto text-caption">{expanded ? '▼' : '▶'}</span>
      </Button>
      {expanded && (
        <div className="px-3 py-2 surface-inset text-caption text-text-secondary dark:text-text-tertiary whitespace-pre-wrap font-mono max-h-48 overflow-y-auto leading-relaxed">
          {reasoning}
        </div>
      )}
    </div>
  );
}

// ---------- 侧栏：会话列表 ----------
function ConversationSidebar({
  conversations,
  currentId,
  onSelect,
  onNew,
  onDelete,
}: {
  conversations: Conversation[];
  currentId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  const { t, resolvedLanguage } = useI18n();
  const setScrollNode = useRubberBandScroll();
  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 px-3 py-3 border-b border-[var(--color-border)]">
        <Button variant="filled" icon={<Plus />} className="w-full" onClick={onNew}>
          {t('chat.newConversation')}
        </Button>
      </div>
      {/* 普通滚动容器：避免 glisse ScrollArea 顶部 24px 软化遮罩把首项内容淡出 */}
      <div
        ref={setScrollNode}
        className="hide-scrollbar min-h-0 flex-1 overflow-y-auto py-2 space-y-1.5"
      >
        {conversations.length === 0 && (
          <div className="px-4 py-8 text-center text-text-tertiary text-body">
            <MessageSquare size={32} className="mx-auto mb-2 opacity-40" />
            {t('chat.emptyConversations')}
          </div>
        )}
        {conversations.map((conv) => (
          <div
            key={conv.id}
            {...pressable(() => onSelect(conv.id))}
            className={`group flex items-center gap-2 px-3 py-2.5 min-h-[var(--lg-control-size)] mx-2 rounded-[var(--radius-md)] cursor-pointer transition-all ${
              currentId === conv.id
                ? 'bg-[var(--color-blue-50)] dark:bg-[var(--color-blue-900)]/30 text-[var(--color-blue-700)] dark:text-[var(--color-blue-300)]'
                : 'text-text  hover:bg-zinc-500/[0.06] dark:hover:bg-zinc-100/[0.04]'
            }`}
          >
            <MessageSquare size={15} className="shrink-0 opacity-50" />
            <div className="flex-1 min-w-0">
              <div className="text-body truncate">{conv.title}</div>
              <div className="text-caption text-text-tertiary mt-0.5">
                {t('chat.messageCount', { n: conv.messages.length })} ·{' '}
                {formatRelativeTime(conv.updatedAt, t, resolvedLanguage)}
              </div>
            </div>
            <Button
              destructive
              icon={<Trash2 />}
              aria-label={t('chat.deleteConversation')}
              className="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(conv.id);
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- 侧栏：Token 统计 ----------
function TokenStatsPanel({ stats, messages }: { stats: TokenStats; messages: ChatMessage[] }) {
  const { t, resolvedLanguage } = useI18n();
  const setScrollNode = useRubberBandScroll();
  const [copied, setCopied] = useState(false);

  const costEstimate = useMemo(() => {
    const outputCost = (stats.totalOutput / 1_000_000) * 2;
    const inputCost = (stats.totalInput / 1_000_000) * 0.5;
    return { inputCost, outputCost, totalCost: inputCost + outputCost };
  }, [stats]);

  const copyStats = useCallback(() => {
    // 复制到剪贴板的纯文本，同样走 i18n 标签，避免中英混排
    const text = [
      t('chat.tokenStats'),
      `${t('chat.costInput')}: ${formatNumber(stats.totalInput, resolvedLanguage)}`,
      `${t('chat.costOutput')}: ${formatNumber(stats.totalOutput, resolvedLanguage)}`,
      `${t('chat.totalTokens')}: ${formatNumber(stats.totalTokens, resolvedLanguage)}`,
      `${t('chat.messageNumber')}: ${stats.messageCount}`,
      `${t('chat.avgPerMessage')}: ${stats.avgTokensPerMessage}`,
      `${t('chat.costEstimate')}: ${formatUsd(costEstimate.totalCost, 4, resolvedLanguage)}`,
    ].join('\n');
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [stats, costEstimate, t, resolvedLanguage]);

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 px-4 py-3 border-b border-[var(--color-border)]">
        <div className="flex items-center justify-between">
          <h3 className="text-lead font-semibold text-text flex items-center gap-2">
            <BarChart3 size={15} className="text-[var(--color-blue-500)]" />
            {t('chat.tokenStats')}
          </h3>
          <Tooltip label={t('chat.copyStats')}>
            <Button
              variant="glass"
              icon={copied ? <Check className="text-green-500" /> : <Copy />}
              aria-label={t('chat.copyStats')}
              onClick={copyStats}
            />
          </Tooltip>
        </div>
      </div>
      <div ref={setScrollNode} className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* 总览 */}
        <div className="space-y-2">
          <StatCard
            icon={<Coins size={14} className="text-[var(--color-blue-500)]" />}
            label={t('chat.inputTokens')}
            value={formatNumber(stats.totalInput, resolvedLanguage)}
            color="blue"
          />
          <StatCard
            icon={<Zap size={14} className="text-amber-500" />}
            label={t('chat.outputTokens')}
            value={formatNumber(stats.totalOutput, resolvedLanguage)}
            color="amber"
          />
          <StatCard
            icon={<Sparkles size={14} className="text-purple-500" />}
            label={t('chat.totalTokens')}
            value={formatNumber(stats.totalTokens, resolvedLanguage)}
            color="purple"
            highlight
          />
        </div>

        {/* 会话信息 */}
        <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
          <h4 className="text-caption font-medium text-text-tertiary uppercase tracking-wider">
            {t('chat.sessionInfo')}
          </h4>
          <div className="space-y-1.5">
            <InfoRow label={t('chat.messageNumber')} value={String(stats.messageCount)} />
            <InfoRow label={t('chat.avgPerMessage')} value={String(stats.avgTokensPerMessage)} />
          </div>
        </div>

        {/* 费用估算 */}
        <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
          <h4 className="text-caption font-medium text-text-tertiary uppercase tracking-wider">
            {t('chat.costEstimate')}
          </h4>
          <div className="surface-card p-3 space-y-1.5">
            <div className="flex justify-between text-caption">
              <span className="text-text-tertiary">{t('chat.costInput')}</span>
              <span className="font-mono text-text">
                {formatUsd(costEstimate.inputCost, 4, resolvedLanguage)}
              </span>
            </div>
            <div className="flex justify-between text-caption">
              <span className="text-text-tertiary">{t('chat.costOutput')}</span>
              <span className="font-mono text-text">
                {formatUsd(costEstimate.outputCost, 4, resolvedLanguage)}
              </span>
            </div>
            <div className="flex justify-between text-caption font-medium pt-1 border-t border-[var(--color-border)]">
              <span className="text-text">{t('chat.costTotal')}</span>
              <span className="font-mono text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)]">
                {formatUsd(costEstimate.totalCost, 4, resolvedLanguage)}
              </span>
            </div>
          </div>
          <p className="text-caption text-text-tertiary leading-tight">{t('chat.costNote')}</p>
        </div>

        {/* 每条消息的 Token 使用 */}
        {messages.filter((m) => m.tokenUsage).length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
            <h4 className="text-caption font-medium text-text-tertiary uppercase tracking-wider">
              {t('chat.perMessage')}
            </h4>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {messages
                .filter((m) => m.tokenUsage)
                .slice(-20)
                .map((m, i) => (
                  <div key={m.id} className="flex items-center gap-2 text-caption">
                    <span
                      className={`shrink-0 w-1 h-1 rounded-full ${m.role === 'user' ? 'bg-[var(--color-blue-400)]' : 'bg-emerald-400'}`}
                    />
                    <span className="text-text-tertiary shrink-0">
                      {m.role === 'user' ? t('chat.roleUser') : 'AI'}
                    </span>
                    <span className="flex-1 truncate text-text-tertiary">
                      {m.content.slice(0, 30)}...
                    </span>
                    <span className="font-mono text-text-secondary shrink-0">
                      {m.tokenUsage?.total}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  color,
  highlight,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
  highlight?: boolean;
}) {
  // 与 AI 用量页的 StatCard 同一块材质：surface-card + 彩色图标，不再用彩色渐变底
  const iconTone: Record<string, string> = {
    blue: 'text-[var(--color-blue-600)] dark:text-[var(--color-blue-400)]',
    amber: 'text-amber-600 dark:text-amber-400',
    purple: 'text-purple-600 dark:text-purple-400',
  };
  return (
    <div
      className={`surface-card rounded-[var(--radius-md)] px-3 py-2.5 ${highlight ? 'ring-1 ring-purple-200 dark:ring-purple-800' : ''}`}
    >
      <div className="flex items-center gap-2 mb-1">
        <span className={iconTone[color] || iconTone.blue}>{icon}</span>
        <span className="text-caption text-text-tertiary">{label}</span>
      </div>
      <div className="text-lg font-bold text-text font-mono">{value}</div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-caption">
      <span className="text-text-tertiary">{label}</span>
      <span className="font-mono text-text">{value}</span>
    </div>
  );
}

// ========== 主组件 ==========
export default function ChatPage() {
  const { t, resolvedLanguage } = useI18n();
  // 配置
  const [configs, setConfigs] = useState<ModelConfig[]>(DEFAULT_CONFIGS);
  const [currentConfigId, setCurrentConfigId] = useState('');

  // 会话
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConvId, setCurrentConvId] = useState('');
  const [isHydrated, setIsHydrated] = useState(false);

  // 聊天
  const [isStreaming, setIsStreaming] = useState(false);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const currentRequestIdRef = useRef<string>('');
  const [retryInfo, setRetryInfo] = useState<{
    attempt: number;
    maxRetries: number;
    waitMs: number;
  } | null>(null);

  // UI
  const [showStats, setShowStats] = useState(true);
  const [showSidebar, setShowSidebar] = useState(true);

  // Hydrate: 全局配置 → 旧 localStorage 兜底 → 自动迁移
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
          const savedConfigs = await recoverConfigs('chat');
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
            console.log(`[ChatPage] 迁移了 ${withTokens.length} 个旧配置到全局配置`);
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
        const savedConvs = await recoverConversations('chat');
        setConversations(savedConvs);
        const savedConvId = localStorage.getItem('chatCurrentConvId') || '';
        setCurrentConvId(savedConvId);
      } catch (err) {
        console.warn('Config hydration failed:', err);
      } finally {
        setIsHydrated(true);
      }
    })();
  }, []);

  const currentConfig = configs.find((c) => c.id === currentConfigId) || configs[0];
  const currentConv = conversations.find((c) => c.id === currentConvId);
  // 用 useMemo 稳定引用：避免 `|| []` 在每次渲染产生新数组，
  // 从而导致下游 useMemo/useEffect 的 messages 依赖每渲染必变
  const messages = useMemo(() => currentConv?.messages || [], [currentConv]);

  // Token 统计
  const tokenStats = useMemo<TokenStats>(() => {
    let totalInput = 0;
    let totalOutput = 0;
    let messageCount = 0;
    for (const m of messages) {
      if (m.tokenUsage) {
        totalInput += m.tokenUsage.input;
        totalOutput += m.tokenUsage.output;
      }
      messageCount++;
    }
    return {
      totalInput,
      totalOutput,
      totalTokens: totalInput + totalOutput,
      messageCount,
      avgTokensPerMessage:
        messageCount > 0 ? Math.round((totalInput + totalOutput) / messageCount) : 0,
    };
  }, [messages]);

  // 持久化 — tokens 通过 IPC 加密存储，配置通过 setGlobalConfig 存入 SQLite
  useEffect(() => {
    if (!isHydrated) return;
    // Save tokens to encrypted storage via IPC
    configs.forEach((config) => {
      if (config.token && window.ai?.saveLLMToken) {
        window.ai.saveLLMToken(config.id, config.token);
      }
    });
  }, [configs, isHydrated]);
  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('chatCurrentConfigId', currentConfigId);
  }, [currentConfigId, isHydrated]);
  useEffect(() => {
    if (!isHydrated) return;
    // Save conversations to IndexedDB (only those with messages)
    conversations
      .filter((conv) => conv.messages.length > 0)
      .forEach((conv) => {
        saveConversation(conv).catch(console.error);
      });
  }, [conversations, isHydrated]);
  useEffect(() => {
    if (!isHydrated) return;
    localStorage.setItem('chatCurrentConvId', currentConvId);
  }, [currentConvId, isHydrated]);

  // Cross-tab sync: reload from IndexedDB when another tab updates data
  useEffect(() => {
    const unsubscribe = onSyncEvent((event) => {
      if (event.type === 'conversation-updated' || event.type === 'conversation-deleted') {
        recoverConversations('chat').then(setConversations).catch(console.warn);
      }
    });
    return unsubscribe;
  }, []);

  // 自动滚动 — 仅在用户已接近底部时平滑滚动，避免流式输出时的抖动
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const setScrollContainerNode = useRubberBandScroll(scrollContainerRef);
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    // 距底部 120px 以内才自动滚动（留出 buffer 区域）
    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 120;
    if (isNearBottom) {
      // 只滚动消息容器本身。scrollIntoView 会连带滚动所有可滚动祖先
      // （NavLayout 主区），导致整页被顶上去、顶栏消失的错位。
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [messages]);

  // 监听流式事件
  useEffect(() => {
    if (!window.ai) return;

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
                content: t('chat.error', { message: error }),
                timestamp: Date.now(),
                isError: true,
              },
            ],
          };
        }),
      );
    };

    // 收集各通道的 unsubscribe，cleanup 时只移除本 effect 注册的监听，
    // 不再用 removeAllListeners 全清，避免误杀常驻 AIChatPanel 的同通道监听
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
  }, [currentConvId, t]);

  // 新建会话
  const newConversation = useCallback(() => {
    setCurrentConvId(crypto.randomUUID());
  }, []);

  // 删除会话
  const deleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (currentConvId === id) {
        setCurrentConvId('');
      }
      deleteConversationFromDB(id).catch(console.error);
    },
    [currentConvId],
  );

  // 发送
  const handleSend = async () => {
    if (!input.trim() || isStreaming || !currentConfig) return;

    let convId = currentConvId;
    let conv = conversations.find((c) => c.id === convId);

    // 自动创建会话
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

    // 计算输入 token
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

    // 更新标题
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

  // 模型切换
  const handleConfigChange = (newConfigId: string) => {
    setCurrentConfigId(newConfigId);
    window.api?.models?.setActiveChat?.(newConfigId);
  };

  return (
    // 外层只做边距（与其他页面一致），不加整体底板；三列各自独立成卡。
    <div className="h-full w-full overflow-hidden px-6 py-4">
      <div className="h-full w-full flex gap-4">
        {/* 加载骨架屏 */}
        {!isHydrated ? (
          <div className="flex-1 min-w-0 min-h-0 flex gap-4">
            {/* 侧边栏骨架 */}
            <div className="shrink-0 w-[240px] h-full surface-card p-4 space-y-3">
              <SkeletonLine width="7rem" height="1.25rem" />
              <SkeletonRect className="w-full h-9 rounded-lg" />
              <div className="space-y-2 pt-2">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="flex items-center gap-2 px-2 py-2 rounded-lg">
                    <SkeletonRect className="shrink-0 w-8 h-8 rounded-full" />
                    <div className="flex-1 space-y-1">
                      <SkeletonLine width={`${50 + i * 6}%`} height="0.75rem" />
                      <SkeletonLine width={`${35 + i * 4}%`} height="0.5rem" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* 消息区骨架 —— 第二列整体一张卡 */}
            <div className="flex-1 min-w-0 min-h-0 flex flex-col surface-card overflow-hidden">
              <div className="shrink-0 px-4 py-2.5 border-b border-[var(--color-border)]">
                <SkeletonLine width="10rem" height="0.875rem" />
              </div>
              <div className="flex-1 px-4 py-4 space-y-4">
                {Array.from({ length: 4 }, (_, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-3 ${i % 2 === 1 ? 'flex-row-reverse' : ''}`}
                  >
                    <SkeletonRect className="shrink-0 w-8 h-8 rounded-full" />
                    <div className={`max-w-[60%] space-y-1.5 ${i % 2 === 1 ? 'items-end' : ''}`}>
                      <SkeletonRect
                        className={`app-squircle rounded-[var(--radius-lg)] ${i % 2 === 1 ? 'rounded-br-[var(--radius-sm)]' : 'rounded-bl-[var(--radius-sm)]'}`}
                        height={`${1.5 + (i % 3) * 0.5}rem`}
                        width={`${45 + (i % 4) * 10}%`}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="shrink-0 px-4 py-3 border-t border-[var(--color-border)]">
                <SkeletonRect className="w-full h-10 rounded-md" />
              </div>
            </div>
            {/* 右侧 Token 统计骨架 —— 第三列，与真实 TokenStatsPanel 同宽同卡 */}
            {showStats && (
              <div className="shrink-0 w-[260px] h-full surface-card overflow-hidden">
                <div className="flex flex-col h-full">
                  <div className="shrink-0 px-4 py-3 border-b border-[var(--color-border)] flex items-center justify-between">
                    <SkeletonLine width="5.5rem" height="0.875rem" />
                    <SkeletonRect width="2rem" height="2rem" rounded="var(--radius-pill)" />
                  </div>
                  <div className="flex-1 overflow-hidden px-4 py-3 space-y-4">
                    <div className="space-y-2">
                      {Array.from({ length: 3 }, (_, i) => (
                        <div
                          key={i}
                          className="surface-card rounded-[var(--radius-md)] px-3 py-2.5 h-[70px] space-y-2"
                        >
                          <SkeletonLine width="3.5rem" height="0.75rem" />
                          <SkeletonLine width="4.5rem" height="1.125rem" rounded="0.375rem" />
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
                      <SkeletonLine width="4.5rem" height="0.625rem" />
                      <div className="space-y-1.5">
                        <div className="flex justify-between">
                          <SkeletonLine width="3rem" height="0.625rem" />
                          <SkeletonLine width="1.5rem" height="0.625rem" />
                        </div>
                        <div className="flex justify-between">
                          <SkeletonLine width="4rem" height="0.625rem" />
                          <SkeletonLine width="1.5rem" height="0.625rem" />
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
                      <SkeletonLine width="4.5rem" height="0.625rem" />
                      <div className="surface-card rounded-[var(--radius-md)] p-3 space-y-2">
                        <div className="flex justify-between">
                          <SkeletonLine width="3rem" height="0.625rem" />
                          <SkeletonLine width="2.5rem" height="0.625rem" />
                        </div>
                        <div className="flex justify-between">
                          <SkeletonLine width="3.5rem" height="0.625rem" />
                          <SkeletonLine width="2.5rem" height="0.625rem" />
                        </div>
                        <div className="flex justify-between pt-1 border-t border-[var(--color-border)]">
                          <SkeletonLine width="2.5rem" height="0.625rem" />
                          <SkeletonLine width="2.5rem" height="0.625rem" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* 左侧：会话列表 */}
            {showSidebar && (
              <div className="shrink-0 w-[240px] h-full surface-card overflow-hidden">
                <ConversationSidebar
                  conversations={conversations}
                  currentId={currentConvId}
                  onSelect={setCurrentConvId}
                  onNew={newConversation}
                  onDelete={deleteConversation}
                />
              </div>
            )}

            {/* 中间：聊天区 —— 顶栏 / 消息 / 输入整体一张卡 */}
            <div className="flex-1 min-w-0 min-h-0 h-full flex flex-col surface-card overflow-hidden">
              {/* 顶部栏 */}
              <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 border-b border-[var(--color-border)]">
                <Tooltip label={t('chat.toggleSidebar')}>
                  <Button
                    variant="glass"
                    aria-label={t('chat.toggleSidebar')}
                    onClick={() => setShowSidebar(!showSidebar)}
                    icon={showSidebar ? <ChevronLeft /> : <ChevronRight />}
                  />
                </Tooltip>

                <Combobox
                  className="flex-1 max-w-[320px]"
                  items={configs.map((c) => ({
                    value: String(c.id),
                    label: `${c.name} — ${c.model}`,
                  }))}
                  value={String(currentConfigId)}
                  aria-label={t('chat.modelConfig')}
                  onValueChange={(next) => handleConfigChange(next ?? '')}
                />

                <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-700" />

                <Tooltip label={t('chat.tokenStats')}>
                  <Button
                    variant="glass"
                    aria-label={t('chat.tokenStats')}
                    aria-pressed={showStats}
                    onClick={() => setShowStats(!showStats)}
                    icon={showStats ? <PanelRightClose /> : <PanelRightOpen />}
                  />
                </Tooltip>
              </div>

              {/* 消息列表 */}
              <div
                ref={setScrollContainerNode}
                className="hide-scrollbar flex-1 min-h-0 overflow-y-auto"
              >
                <div className="px-4 py-4 space-y-4">
                  {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <div className="w-16 h-16 rounded-lg bg-gradient-to-br from-[var(--color-blue-500)] to-purple-600 flex items-center justify-center mb-4 shadow-lg">
                        <Bot size={28} className="text-white" />
                      </div>
                      <h2 className="text-lg font-semibold text-text mb-2">
                        {t('chat.assistantTitle')}
                      </h2>
                      <p className="text-body text-text-tertiary max-w-md">{t('chat.emptyHint')}</p>
                    </div>
                  )}

                  {messages
                    .filter((msg) => msg.id !== 'streaming')
                    .map((msg) => {
                      const isUser = msg.role === 'user';
                      const msgTokens = estimateTokens(msg.content);
                      return (
                        <div
                          key={msg.id}
                          className={`cv-auto flex items-start gap-3 group ${isUser ? 'flex-row-reverse' : ''}`}
                        >
                          <div
                            className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center shadow-sm ${
                              isUser
                                ? 'bg-[var(--color-blue-500)] text-white'
                                : 'bg-gradient-to-br from-zinc-600 to-zinc-700 dark:from-zinc-500 dark:to-zinc-600 text-white'
                            }`}
                          >
                            {isUser ? <User size={15} /> : <Bot size={15} />}
                          </div>

                          <div
                            className={`max-w-[75%] min-w-0 space-y-2 ${isUser ? 'items-end' : 'items-start'}`}
                          >
                            {!isUser && msg.reasoning && (
                              <ThinkingPanel reasoning={msg.reasoning} />
                            )}
                            <div
                              className={`app-squircle rounded-[var(--radius-lg)] px-4 py-2.5 text-body leading-relaxed break-words [overflow-wrap:anywhere] ${
                                isUser
                                  ? 'bg-[var(--color-blue-500)] text-white rounded-br-[var(--radius-sm)]'
                                  : msg.isError
                                    ? 'border border-red-300/70 dark:border-red-500/40 bg-red-50/90 dark:bg-red-950/30 text-red-700 dark:text-red-300 rounded-bl-md'
                                    : 'surface-card text-text  rounded-bl-md'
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
                            <div
                              className={`text-caption text-text-tertiary ${isUser ? 'text-right' : ''}`}
                            >
                              {msgTokens} tokens
                            </div>
                            {/* 操作栏：hover 时显示 */}
                            <div
                              className={`opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-150 ${isUser ? 'flex justify-end' : ''}`}
                            >
                              <ChatMessageActions content={msg.content} isUser={isUser} />
                            </div>
                          </div>
                        </div>
                      );
                    })}

                  {/* Streaming indicator — 独立组件，避免 IIFE diff 抖动 */}
                  {isStreaming && messages[messages.length - 1]?.id === 'streaming' && (
                    <StreamingMessage
                      content={messages[messages.length - 1].content}
                      reasoning={messages[messages.length - 1].reasoning}
                    />
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* 输入区：与 AI 面板同一套输入卡（圆角、内边距、发送钮位置一致） */}
              <div className="shrink-0 px-4 py-3 border-t border-[var(--color-border)]">
                <div className="app-squircle max-w-4xl mx-auto flex items-end gap-2 bg-[var(--color-surface-input)] rounded-[var(--radius-lg)] border border-[var(--color-border)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--color-blue-400)]/70 focus-within:border-[var(--color-blue-400)]/55 transition-all duration-300">
                  <AutoGrowTextarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    aria-label={t('chat.inputLabel')}
                    placeholder={t('chat.placeholder')}
                    disabled={isStreaming}
                    minRows={1}
                    maxHeight={140}
                    className="flex-1 min-w-0 bg-transparent text-body text-text outline-none placeholder:text-text-tertiary dark:placeholder:text-text-tertiary disabled:opacity-50 leading-relaxed py-1"
                  />
                  <Tooltip label={isStreaming ? t('chat.stop') : t('chat.send')}>
                    <Button
                      variant="filled"
                      aria-label={isStreaming ? t('chat.stop') : t('chat.send')}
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
                    />
                  </Tooltip>
                </div>
                <div className="max-w-4xl mx-auto mt-1.5 px-1 flex items-center justify-between text-caption text-text-tertiary">
                  {retryInfo && (
                    <span className="text-amber-500 dark:text-amber-400">
                      {t('chat.retry', {
                        attempt: retryInfo.attempt,
                        max: retryInfo.maxRetries,
                      })}
                    </span>
                  )}
                  {!retryInfo && (
                    <span>
                      {currentConfig
                        ? `${currentConfig.name} · ${currentConfig.model}`
                        : t('chat.noModel')}
                    </span>
                  )}
                  <span>
                    {tokenStats.totalTokens > 0 &&
                      `${formatNumber(tokenStats.totalTokens, resolvedLanguage)} tokens`}
                  </span>
                </div>
              </div>
            </div>

            {/* 右侧：Token 统计 */}
            {showStats && (
              <div className="shrink-0 w-[260px] h-full surface-card overflow-hidden">
                <TokenStatsPanel stats={tokenStats} messages={messages} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
