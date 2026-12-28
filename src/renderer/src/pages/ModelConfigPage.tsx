/**
 * ModelConfigPage — AI 模型统一配置页面
 * Chat 模型和 Embedding 模型分别管理，支持：
 * - 按 Provider 筛选模型列表
 * - 选择 Provider 快速添加（自动填充 URL/模型名）
 * - 计费类型标记（按次数 / 按 Token / 无限制）
 * - 每月 Token 限额设置
 */
import React, { useState, useEffect, useMemo, type ReactNode } from 'react';
import { Plus, Trash2, Settings, Zap, Coins, Hash, SlidersHorizontal } from 'lucide-react';
import { pressable } from '../lib/pressable';
import { Tooltip } from '../components/common/Tooltip';
import { Button, Input, Modal, RadioGroup, Switch } from 'glisse';
import { SegmentedControl, SegmentedControlFill } from '../components/SegmentedControl';
import { Icon } from '@iconify/react';
import defaultModelSvg from '../assets/icons/default-model.svg';
import { useToast } from '../components/Toast';
import { useConfirmDialog } from '../components/common/ConfirmDialog';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { EmptyState } from '../components/common/EmptyState';
import { useThemeStore } from '../stores/themeStore';
import { useI18n } from '../stores/languageStore';
import { recoverConfigs } from '../lib/chat-storage';

// ── 类型 ──
interface ChatModel {
  id: string;
  name: string;
  baseURL: string;
  model: string;
  token: string;
  headers: string;
  temperature: number;
  max_tokens: number;
  top_p: number;
  top_k: number;
  prompt: string;
  stream: boolean;
  provider: string;
  billingType: 'calls' | 'tokens' | 'none';
  dailyLimit: number;
  tokenQuota: number;
  quotaGroup: string;
}
interface EmbeddingModel {
  id: string;
  name: string;
  baseURL: string;
  model: string;
  dimension: number;
  headers: string;
  token: string;
  provider: string;
  billingType: 'calls' | 'tokens' | 'none';
  dailyLimit: number;
  tokenQuota: number;
  quotaGroup: string;
}

// ── Provider 定义 ──
const CHAT_PROVIDERS = [
  {
    key: 'deepseek',
    name: 'DeepSeek',
    baseURL: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    icon: 'thesvg-color:deepseek',
  },
  {
    key: 'openai',
    name: 'OpenAI',
    baseURL: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    icon: 'thesvg-color:openai-light',
  },
  {
    key: 'anthropic',
    name: 'Anthropic',
    baseURL: 'https://api.anthropic.com',
    model: 'claude-sonnet-4-20250514',
    icon: 'thesvg-color:anthropic-light',
  },
  {
    key: 'zhipu',
    name: 'Zhipu AI',
    baseURL: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    icon: 'thesvg-color:zhipu',
  },
  {
    key: 'qwen',
    name: 'Qwen',
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    icon: 'thesvg-color:qwen-light',
  },
  {
    key: 'gitee',
    name: 'Gitee AI',
    baseURL: 'https://ai.gitee.com/v1',
    model: 'Qwen3-8B',
    icon: 'thesvg-color:giteeai',
  },
  {
    key: 'ollama',
    name: 'Ollama',
    baseURL: 'http://localhost:11434/v1',
    model: '',
    icon: 'thesvg-color:ollama-light',
  },
  { key: 'custom', name: 'Custom', baseURL: '', model: '', icon: 'mdi:pencil' },
];
const EMBED_PROVIDERS = [
  {
    key: 'deepseek',
    name: 'DeepSeek',
    baseURL: 'https://api.deepseek.com',
    model: 'deepseek-embedding',
    dimension: 4096,
    icon: 'thesvg-color:deepseek',
  },
  {
    key: 'openai',
    name: 'OpenAI',
    baseURL: 'https://api.openai.com/v1',
    model: 'text-embedding-3-small',
    dimension: 1536,
    icon: 'thesvg-color:openai-light',
  },
  {
    key: 'anthropic',
    name: 'Anthropic',
    baseURL: 'https://api.anthropic.com',
    model: '',
    dimension: 1024,
    icon: 'thesvg-color:anthropic-light',
  },
  {
    key: 'zhipu',
    name: 'Zhipu AI',
    baseURL: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'embedding-3',
    dimension: 2048,
    icon: 'thesvg-color:zhipu',
  },
  {
    key: 'qwen',
    name: 'Qwen',
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'text-embedding-v3',
    dimension: 1024,
    icon: 'thesvg-color:qwen-light',
  },
  {
    key: 'gitee',
    name: 'Gitee AI',
    baseURL: 'https://ai.gitee.com/v1',
    model: 'bge-m3',
    dimension: 1024,
    icon: 'thesvg-color:giteeai',
  },
  {
    key: 'ollama',
    name: 'Ollama',
    baseURL: 'http://localhost:11434/v1',
    model: 'nomic-embed-text',
    dimension: 768,
    icon: 'thesvg-color:ollama-light',
  },
  { key: 'custom', name: 'Custom', baseURL: '', model: '', dimension: 1536, icon: 'mdi:pencil' },
];

const EMPTY_CHAT: ChatModel = {
  id: '',
  name: '',
  baseURL: '',
  model: '',
  token: '',
  headers: '',
  temperature: 0.7,
  max_tokens: 4096,
  top_p: 0.9,
  top_k: 50,
  prompt: '',
  stream: true,
  provider: 'deepseek',
  billingType: 'calls',
  dailyLimit: 0,
  tokenQuota: 0,
  quotaGroup: '',
};
const EMPTY_EMBED: EmbeddingModel = {
  id: '',
  name: '',
  baseURL: '',
  model: '',
  dimension: 1536,
  token: '',
  headers: '',
  provider: 'deepseek',
  billingType: 'calls',
  dailyLimit: 0,
  tokenQuota: 0,
  quotaGroup: '',
};

// 比较编辑前后的模型配置：逐字段比较，避免 JSON 键顺序或新增默认字段造成误报
function configsEqual<T extends object>(a: T, b: T): boolean {
  const keys = new Set<keyof T>([
    ...(Object.keys(a) as Array<keyof T>),
    ...(Object.keys(b) as Array<keyof T>),
  ]);
  for (const key of keys) {
    if (!Object.is(a[key], b[key])) return false;
  }
  return true;
}

const BILLING_KEYS: Record<string, string> = {
  calls: 'model.billingCalls',
  tokens: 'model.billingTokens',
  none: 'model.billingNone',
};
const BILLING_ICONS: Record<string, typeof Hash> = { calls: Hash, tokens: Coins, none: Zap };

// ── 通用样式 ──
const inputCls =
  'w-full px-3 py-1.5 min-h-[var(--lg-control-size)] text-body leading-5 outline-none surface-input ';
const monoCls = `${inputCls} font-mono`;

// ── 计费类型选择器 ──
function BillingTypeSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: 'calls' | 'tokens' | 'none') => void;
}) {
  const { t } = useI18n();
  return (
    <SegmentedControl
      aria-label={t('model.billingAria')}
      items={(['calls', 'tokens', 'none'] as const).map((key) => {
        const IconComp = BILLING_ICONS[key];
        return {
          value: key,
          label: (
            <span className="flex items-center gap-1">
              <IconComp className="w-3 h-3" />
              {t(BILLING_KEYS[key] as Parameters<typeof t>[0])}
            </span>
          ),
        };
      })}
      value={value}
      onValueChange={(next) => onChange(next as 'calls' | 'tokens' | 'none')}
    />
  );
}

// ── Chat 编辑表单 ──
function ChatEditForm({
  editing,
  onChange,
  onSave,
}: {
  editing: ChatModel;
  onChange: (v: ChatModel) => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const handleProviderSelect = (p: (typeof CHAT_PROVIDERS)[number]) => {
    onChange({ ...editing, provider: p.key, baseURL: p.baseURL });
  };
  return (
    <>
      <div>
        {/* Provider 类型选择器 — 新增和编辑均显示，点击可切换 */}
        {
          <div className="mb-4">
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-2">
              {t('model.providerType')}
            </label>
            <RadioGroup
              aria-label={t('model.providerType')}
              // glisse 组是 flex + gap10px，用 important 拉回原 grid-cols-4 布局；
              // 原生单选点（20px 蓝点）隐藏，键盘聚焦环改画在卡片上
              className="grid! grid-cols-4 gap-2! [&_input]:sr-only [&_.lg-radio:has(input:focus-visible)_.prov-option]:ring-2 [&_.lg-radio:has(input:focus-visible)_.prov-option]:ring-[var(--color-blue-400)]"
              items={CHAT_PROVIDERS.map((p) => ({
                value: p.key,
                label: (
                  <span
                    className={`prov-option flex items-center gap-2 px-3 py-2 min-h-[var(--lg-control-size)] text-caption rounded-lg border transition ${editing.provider === p.key ? 'border-[var(--color-blue-400)] dark:border-[var(--color-blue-600)] bg-[var(--color-blue-50)] dark:bg-[var(--color-blue-900)]/30 text-[var(--color-blue-700)] dark:text-[var(--color-blue-300)]' : 'border-[var(--color-border)] text-text  hover:border-[var(--color-blue-300)] dark:hover:border-[var(--color-blue-700)] hover:bg-[var(--color-blue-50)] dark:hover:bg-[var(--color-blue-900)]/20'}`}
                  >
                    <Icon icon={p.icon} className="w-5 h-5 shrink-0" />
                    <span className="truncate">{p.name}</span>
                  </span>
                ),
              }))}
              value={editing.provider}
              onValueChange={(key) => {
                const p = CHAT_PROVIDERS.find((x) => x.key === key);
                if (p) handleProviderSelect(p);
              }}
            />
          </div>
        }

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.name')}
            </label>
            <Input
              value={editing.name}
              onValueChange={(next) => onChange({ ...editing, name: next })}
              placeholder={t('model.namePlaceholder')}
              aria-label={t('model.name')}
            />
          </div>
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.modelName')}
            </label>
            <Input
              value={editing.model}
              onValueChange={(next) => onChange({ ...editing, model: next })}
              placeholder="deepseek-chat"
              aria-label={t('model.modelName')}
              className="font-mono"
            />
          </div>
        </div>
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
            {t('model.apiUrl')}
          </label>
          <Input
            value={editing.baseURL}
            onValueChange={(next) => onChange({ ...editing, baseURL: next })}
            placeholder="https://api.deepseek.com"
            aria-label={t('model.apiUrl')}
            className="font-mono"
          />
        </div>
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
            API Key
          </label>
          <Input
            type="password"
            value={editing.token}
            onValueChange={(next) => onChange({ ...editing, token: next })}
            placeholder="sk-..."
            aria-label="API Key"
            className="font-mono"
          />
        </div>
        <div className="mb-3">
          <label
            htmlFor="chat-headers"
            className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1"
          >
            {t('model.customHeaders')}
          </label>
          <textarea
            id="chat-headers"
            value={editing.headers}
            onChange={(e) => onChange({ ...editing, headers: e.target.value })}
            placeholder='{"X-Custom": "value"}'
            rows={2}
            className={`${monoCls} resize-none`}
          />
        </div>
        <div className="grid grid-cols-4 gap-3 mb-3">
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              Temperature
            </label>
            <Input
              type="number"
              step={0.1}
              min={0}
              max={2}
              value={String(editing.temperature)}
              onValueChange={(next) =>
                onChange({ ...editing, temperature: parseFloat(next) || 0.7 })
              }
              aria-label="Temperature"
              className="font-mono"
            />
          </div>
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              Max Tokens
            </label>
            <Input
              type="number"
              step={256}
              min={256}
              value={String(editing.max_tokens)}
              onValueChange={(next) => onChange({ ...editing, max_tokens: parseInt(next) || 4096 })}
              aria-label="Max Tokens"
              className="font-mono"
            />
          </div>
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              Top P
            </label>
            <Input
              type="number"
              step={0.05}
              min={0}
              max={1}
              value={String(editing.top_p)}
              onValueChange={(next) => onChange({ ...editing, top_p: parseFloat(next) || 0.9 })}
              aria-label="Top P"
              className="font-mono"
            />
          </div>
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              Top K
            </label>
            <Input
              type="number"
              step={1}
              min={0}
              value={String(editing.top_k)}
              onValueChange={(next) => onChange({ ...editing, top_k: parseInt(next) || 50 })}
              aria-label="Top K"
              className="font-mono"
            />
          </div>
        </div>
        <div className="mb-3">
          <label
            htmlFor="chat-system-prompt"
            className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1"
          >
            {t('model.systemPrompt')}
          </label>
          <textarea
            id="chat-system-prompt"
            value={editing.prompt}
            onChange={(e) => onChange({ ...editing, prompt: e.target.value })}
            placeholder={t('model.systemPromptPlaceholder')}
            rows={3}
            className={`${monoCls} resize-none`}
          />
        </div>
        <div className="flex items-center gap-3 mb-3">
          <label className="text-caption font-medium text-text-secondary dark:text-text-tertiary">
            {t('model.stream')}
          </label>
          <Switch
            checked={editing.stream}
            onCheckedChange={(next) => onChange({ ...editing, stream: next })}
            aria-label={t('model.stream')}
          />
          <span className="text-caption text-text-tertiary">
            {t(editing.stream ? 'model.on' : 'model.off')}
          </span>
        </div>

        {/* 计费类型 */}
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1.5">
            {t('model.billing')}
          </label>
          <BillingTypeSelector
            value={editing.billingType}
            onChange={(v) => onChange({ ...editing, billingType: v })}
          />
        </div>

        {/* 配额限制 */}
        {editing.billingType === 'calls' && (
          <div className="mb-3">
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.dailyLimit')}
            </label>
            <Input
              type="number"
              step={100}
              min={0}
              value={String(editing.dailyLimit)}
              onValueChange={(next) => onChange({ ...editing, dailyLimit: parseInt(next) || 0 })}
              placeholder={t('model.zeroUnlimited')}
              aria-label={t('model.dailyLimit')}
              className="font-mono"
            />
          </div>
        )}
        {editing.billingType === 'tokens' && (
          <div className="mb-3">
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.monthlyTokens')}
            </label>
            <Input
              type="number"
              step={100000}
              min={0}
              value={String(editing.tokenQuota)}
              onValueChange={(next) => onChange({ ...editing, tokenQuota: parseInt(next) || 0 })}
              placeholder={t('model.zeroUnlimited')}
              aria-label={t('model.monthlyTokens')}
              className="font-mono"
            />
          </div>
        )}
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
            {t('model.quotaGroup')}
          </label>
          <Input
            value={editing.quotaGroup}
            onValueChange={(next) => onChange({ ...editing, quotaGroup: next })}
            placeholder={t('model.quotaGroupPlaceholder')}
            aria-label={t('model.quotaGroup')}
            className="font-mono"
          />
        </div>
      </div>
    </>
  );
}

// ── Embedding 编辑表单 ──
function EmbedEditForm({
  editing,
  onChange,
  onSave,
}: {
  editing: EmbeddingModel;
  onChange: (v: EmbeddingModel) => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const handleProviderSelect = (p: (typeof EMBED_PROVIDERS)[number]) => {
    onChange({ ...editing, provider: p.key, baseURL: p.baseURL });
  };
  return (
    <>
      <div>
        {/* Provider 类型选择器 — 新增和编辑均显示，点击可切换 */}
        {
          <div className="mb-4">
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-2">
              {t('model.providerType')}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {EMBED_PROVIDERS.map((p, i) => (
                <button
                  key={`${p.key}-${i}`}
                  onClick={() => handleProviderSelect(p)}
                  className={`flex items-center gap-2 px-3 py-2 min-h-[var(--lg-control-size)] text-caption rounded-lg border transition ${editing.provider === p.key ? 'border-[var(--color-blue-400)] dark:border-[var(--color-blue-600)] bg-[var(--color-blue-50)] dark:bg-[var(--color-blue-900)]/30 text-[var(--color-blue-700)] dark:text-[var(--color-blue-300)]' : 'border-[var(--color-border)] text-text  hover:border-[var(--color-blue-300)] dark:hover:border-[var(--color-blue-700)] hover:bg-[var(--color-blue-50)] dark:hover:bg-[var(--color-blue-900)]/20'}`}
                >
                  <Icon icon={p.icon} className="w-5 h-5 shrink-0" />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        }

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.name')}
            </label>
            <Input
              value={editing.name}
              onValueChange={(next) => onChange({ ...editing, name: next })}
              placeholder={t('model.embedNamePlaceholder')}
              aria-label={t('model.name')}
            />
          </div>
          <div>
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.modelName')}
            </label>
            <Input
              value={editing.model}
              onValueChange={(next) => onChange({ ...editing, model: next })}
              placeholder="text-embedding-3-small"
              aria-label={t('model.modelName')}
              className="font-mono"
            />
          </div>
        </div>
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
            {t('model.dimension')}
          </label>
          <Input
            type="number"
            value={String(editing.dimension)}
            onValueChange={(next) => onChange({ ...editing, dimension: parseInt(next) || 1536 })}
            aria-label={t('model.dimension')}
            placeholder="1536"
            className="font-mono"
          />
        </div>
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
            {t('model.apiUrl')}
          </label>
          <Input
            value={editing.baseURL}
            onValueChange={(next) => onChange({ ...editing, baseURL: next })}
            placeholder="https://api.openai.com/v1"
            aria-label={t('model.apiUrl')}
            className="font-mono"
          />
        </div>
        <div className="mb-3">
          <label
            htmlFor="embed-headers"
            className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1"
          >
            {t('model.customHeaders')}
          </label>
          <textarea
            id="embed-headers"
            value={editing.headers}
            onChange={(e) => onChange({ ...editing, headers: e.target.value })}
            placeholder='{"X-Custom": "value"}'
            rows={2}
            className={`${monoCls} resize-none`}
          />
        </div>
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
            API Key
          </label>
          <Input
            type="password"
            value={editing.token}
            onValueChange={(next) => onChange({ ...editing, token: next })}
            placeholder="sk-..."
            aria-label="API Key"
            className="font-mono"
          />
        </div>

        {/* 计费类型 */}
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1.5">
            {t('model.billing')}
          </label>
          <BillingTypeSelector
            value={editing.billingType}
            onChange={(v) => onChange({ ...editing, billingType: v })}
          />
        </div>

        {editing.billingType === 'calls' && (
          <div className="mb-3">
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.dailyLimit')}
            </label>
            <Input
              type="number"
              step={100}
              min={0}
              value={String(editing.dailyLimit)}
              onValueChange={(next) => onChange({ ...editing, dailyLimit: parseInt(next) || 0 })}
              placeholder={t('model.zeroUnlimited')}
              aria-label={t('model.dailyLimit')}
              className="font-mono"
            />
          </div>
        )}
        {editing.billingType === 'tokens' && (
          <div className="mb-3">
            <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
              {t('model.monthlyTokens')}
            </label>
            <Input
              type="number"
              step={100000}
              min={0}
              value={String(editing.tokenQuota)}
              onValueChange={(next) => onChange({ ...editing, tokenQuota: parseInt(next) || 0 })}
              placeholder={t('model.zeroUnlimited')}
              aria-label={t('model.monthlyTokens')}
              className="font-mono"
            />
          </div>
        )}
        <div className="mb-3">
          <label className="block text-caption font-medium text-text-secondary dark:text-text-tertiary mb-1">
            {t('model.quotaGroup')}
          </label>
          <Input
            value={editing.quotaGroup}
            onValueChange={(next) => onChange({ ...editing, quotaGroup: next })}
            placeholder={t('model.quotaGroupPlaceholder')}
            aria-label={t('model.quotaGroup')}
            className="font-mono"
          />
        </div>
      </div>
    </>
  );
}

// ══════════════════════════════════════════
// 主页面
// ══════════════════════════════════════════
export default function ModelConfigPage(): ReactNode {
  const { t } = useI18n();
  const toast = useToast();
  const { confirm, dialog: confirmDialog } = useConfirmDialog();
  const isDark = useThemeStore(
    (s) =>
      s.theme === 'dark' ||
      (s.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches),
  );
  const [tab, setTab] = useState<'chat' | 'embedding'>('chat');
  const [chatConfigs, setChatConfigs] = useState<ChatModel[]>([]);
  const [activeChatId, setActiveChatId] = useState('');
  const [editingChat, setEditingChat] = useState<ChatModel | null>(null);
  const [chatIsNew, setChatIsNew] = useState(false);
  const [embedConfigs, setEmbedConfigs] = useState<EmbeddingModel[]>([]);
  const [activeEmbedId, setActiveEmbedId] = useState('');
  const [editingEmbed, setEditingEmbed] = useState<EmbeddingModel | null>(null);
  const [embedIsNew, setEmbedIsNew] = useState(false);

  // ── 筛选状态 ──
  const [chatProviderFilter, setChatProviderFilter] = useState<string>('');
  const [embedProviderFilter, setEmbedProviderFilter] = useState<string>('');

  const loadData = async () => {
    let dbChatCount = 0;
    try {
      const cfg = await window.api?.models?.getGlobalConfig?.();
      if (cfg?.chatConfigs?.length) {
        dbChatCount = cfg.chatConfigs.length;
        setChatConfigs(cfg.chatConfigs);
        setActiveChatId(cfg.activeChatConfigId || cfg.chatConfigs[0]?.id || '');
      }
      if (cfg?.embeddingConfigs?.length) {
        setEmbedConfigs(cfg.embeddingConfigs);
        setActiveEmbedId(cfg.activeEmbeddingConfigId || cfg.embeddingConfigs[0]?.id || '');
      }
    } catch (err) {
      // 不再静默：读取失败时页面会退回默认配置，必须留下可排查日志
      console.error('[ModelConfigPage] 读取模型配置失败', err);
    }

    if (dbChatCount === 0) {
      try {
        const savedChat = await recoverConfigs('chat');
        const savedPanel = await recoverConfigs('chatPanel');
        const allSaved = [...savedChat];
        const ids = new Set(savedChat.map((c: any) => c.id));
        for (const c of savedPanel) {
          if (!ids.has(c.id)) {
            allSaved.push(c);
            ids.add(c.id);
          }
        }

        const [oldEmbProvider, oldEmbUrl, oldEmbModel] = await Promise.all([
          window.api?.settings?.get?.('ai_embedding_provider'),
          window.api?.settings?.get?.('ai_embedding_baseUrl'),
          window.api?.settings?.get?.('ai_embedding_model'),
        ]);

        const withTokens =
          allSaved.length > 0
            ? await Promise.all(
                allSaved.map(async (c: any) => {
                  try {
                    const token = await window.ai?.getLLMToken?.(c.id);
                    return { ...c, token: token || '' };
                  } catch {
                    return { ...c, token: '' };
                  }
                }),
              )
            : [];

        const embDefault: EmbeddingModel = {
          id: 'openai-embedding',
          name: 'OpenAI Embedding',
          provider: 'openai',
          baseURL: 'https://api.openai.com/v1',
          model: 'text-embedding-3-small',
          dimension: 1536,
          token: '',
          headers: '',
          billingType: 'calls',
          dailyLimit: 0,
          tokenQuota: 0,
          quotaGroup: '',
        };
        const embList: EmbeddingModel[] = [];
        if (oldEmbProvider || oldEmbUrl || oldEmbModel) {
          embList.push({
            id: crypto.randomUUID(),
            name: t('model.legacyEmbedding'),
            provider: oldEmbProvider || 'openai',
            baseURL: oldEmbUrl || 'https://api.openai.com/v1',
            model: oldEmbModel || 'text-embedding-3-small',
            dimension: 1536,
            token: '',
            headers: '',
            billingType: 'calls',
            dailyLimit: 0,
            tokenQuota: 0,
            quotaGroup: '',
          });
        }
        embList.push(embDefault);

        if (withTokens.length > 0) {
          setChatConfigs(withTokens);
          setActiveChatId(withTokens[0].id);
          setEmbedConfigs(embList);
          setActiveEmbedId(embList[0].id);
          await window.api?.models?.setGlobalConfig?.({
            chatConfigs: withTokens,
            activeChatConfigId: withTokens[0].id,
            embeddingConfigs: embList,
            activeEmbeddingConfigId: embList[0].id,
          });
        }
      } catch (err) {
        console.error('[ModelConfigPage] 旧版配置迁移失败', err);
      }
    }
  };

  useEffect(() => {
    // async 边界包裹：loadData 本身是异步加载，await 后再 setState，
    // 避免被规则误判为「在 effect 中同步调用 setState」
    void (async () => {
      await loadData();
    })();
  }, []);

  const saveGlobal = async (
    chats: ChatModel[],
    chatActive: string,
    embeds: EmbeddingModel[],
    embedActive: string,
  ) => {
    await window.api?.models?.setGlobalConfig?.({
      chatConfigs: chats,
      activeChatConfigId: chatActive,
      embeddingConfigs: embeds,
      activeEmbeddingConfigId: embedActive,
    });
  };

  // ── Chat CRUD ──
  const saveChat = async () => {
    if (!editingChat?.name || !editingChat?.baseURL || !editingChat?.model || !editingChat?.token)
      return;
    const cfg = { ...editingChat, id: chatIsNew ? crypto.randomUUID() : editingChat.id };
    const next = chatIsNew
      ? [...chatConfigs, cfg]
      : chatConfigs.map((c) => (c.id === cfg.id ? cfg : c));
    const active = chatIsNew ? cfg.id : activeChatId;
    setChatConfigs(next);
    setActiveChatId(active);
    setEditingChat(null);
    // 保存成功后必须同步复位新增标记，否则弹窗条件 (editingChat || chatIsNew)
    // 在 editingChat 为 null 时仍成立，表单会拿到 null 崩溃
    setChatIsNew(false);
    await saveGlobal(next, active, embedConfigs, activeEmbedId);
    await window.api?.models?.setActiveChat?.(active);
    toast.success(t(chatIsNew ? 'model.chatAdded' : 'model.chatSaved'));
  };
  const deleteChat = async (id: string) => {
    const name = chatConfigs.find((c) => c.id === id)?.name ?? '';
    const ok = await confirm({
      title: t('model.deleteTitle', { name }),
      description: t('model.deleteChatDesc'),
      tone: 'destructive',
    });
    if (!ok) return;
    const next = chatConfigs.filter((c) => c.id !== id);
    const active = activeChatId === id ? next[0]?.id || '' : activeChatId;
    setChatConfigs(next);
    setActiveChatId(active);
    await saveGlobal(next, active, embedConfigs, activeEmbedId);
    // 合并式保存不会删除未传入的行，删除必须显式调用
    await window.api?.models?.deleteConfigs?.([id]);
    await window.api?.models?.setActiveChat?.(active);
    toast.success(t('model.deleted'));
  };

  // ── Embedding CRUD ──
  const saveEmbed = async () => {
    if (
      !editingEmbed?.name ||
      !editingEmbed?.baseURL ||
      !editingEmbed?.model ||
      !editingEmbed?.token
    )
      return;
    const cfg = { ...editingEmbed, id: embedIsNew ? crypto.randomUUID() : editingEmbed.id };
    const next = embedIsNew
      ? [...embedConfigs, cfg]
      : embedConfigs.map((e) => (e.id === cfg.id ? cfg : e));
    const active = embedIsNew ? cfg.id : activeEmbedId;
    setEmbedConfigs(next);
    setActiveEmbedId(active);
    setEditingEmbed(null);
    // 同 saveChat：保存后复位新增标记，避免空 editing 触发崩溃
    setEmbedIsNew(false);
    await saveGlobal(chatConfigs, activeChatId, next, active);
    toast.success(t(embedIsNew ? 'model.embedAdded' : 'model.embedSaved'));
  };
  const deleteEmbed = async (id: string) => {
    const name = embedConfigs.find((e) => e.id === id)?.name ?? '';
    const ok = await confirm({
      title: t('model.deleteTitle', { name }),
      description: t('model.deleteEmbedDesc'),
      tone: 'destructive',
    });
    if (!ok) return;
    const next = embedConfigs.filter((e) => e.id !== id);
    const active = activeEmbedId === id ? next[0]?.id || '' : activeEmbedId;
    setEmbedConfigs(next);
    setActiveEmbedId(active);
    await saveGlobal(chatConfigs, activeChatId, next, active);
    await window.api?.models?.deleteConfigs?.([id]);
    toast.success(t('model.deleted'));
  };

  // ── 筛选后的列表 ──
  const filteredChat = useMemo(
    () =>
      chatProviderFilter
        ? chatConfigs.filter((c) => c.provider === chatProviderFilter)
        : chatConfigs,
    [chatConfigs, chatProviderFilter],
  );
  const filteredEmbed = useMemo(
    () =>
      embedProviderFilter
        ? embedConfigs.filter((e) => e.provider === embedProviderFilter)
        : embedConfigs,
    [embedConfigs, embedProviderFilter],
  );

  // ── 从模型列表中提取已有 provider ──
  const chatProviders = useMemo(() => {
    const fromModels = new Set(chatConfigs.map((c) => c.provider).filter(Boolean));
    const all = new Set([...fromModels, ...CHAT_PROVIDERS.map((p) => p.key)]);
    return [...all];
  }, [chatConfigs]);
  const embedProviders = useMemo(() => {
    const fromModels = new Set(embedConfigs.map((e) => e.provider).filter(Boolean));
    const all = new Set([...fromModels, ...EMBED_PROVIDERS.map((p) => p.key)]);
    return [...all];
  }, [embedConfigs]);

  const getProviderName = (key: string) =>
    CHAT_PROVIDERS.find((p) => p.key === key)?.name ||
    EMBED_PROVIDERS.find((p) => p.key === key)?.name ||
    key;

  const isAnyChatEditing = !!editingChat && !chatIsNew;
  const isAnyEmbedEditing = !!editingEmbed;

  // 编辑弹窗内有未保存改动时，拦截路由离开
  const isEditingDirty = useMemo(() => {
    if (editingChat) {
      if (chatIsNew) {
        return !configsEqual(editingChat, { ...EMPTY_CHAT, id: editingChat.id });
      }
      const savedChat = chatConfigs.find((c) => c.id === editingChat.id);
      return savedChat ? !configsEqual(editingChat, savedChat) : true;
    }
    if (editingEmbed) {
      if (embedIsNew) {
        return !configsEqual(editingEmbed, { ...EMPTY_EMBED, id: editingEmbed.id });
      }
      const savedEmbed = embedConfigs.find((e) => e.id === editingEmbed.id);
      return savedEmbed ? !configsEqual(editingEmbed, savedEmbed) : true;
    }
    return false;
  }, [editingChat, chatIsNew, chatConfigs, editingEmbed, embedIsNew, embedConfigs]);
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(isEditingDirty);

  // ── 筛选栏折叠状态（小屏幕） ──
  const [chatFilterCollapsed, setChatFilterCollapsed] = useState(true);
  const [embedFilterCollapsed, setEmbedFilterCollapsed] = useState(true);

  return (
    <div className="flex flex-col h-full px-8 py-4">
      {confirmDialog}
      {unsavedDialog}
      <main className="flex-1">
        <div className="surface-card h-full p-6">
          {/* 标题和 Tab */}
          <div className="mb-4">
            <h1 className="text-lg font-semibold text-text mb-1">{t('model.title')}</h1>
            <p className="text-caption text-text-tertiary mb-3">{t('model.subtitle')}</p>

            {/* Tab */}
            <SegmentedControlFill
              aria-label={t('model.tabAria')}
              items={[
                { value: 'chat', label: t('model.tabChat') },
                { value: 'embedding', label: t('model.tabEmbedding') },
              ]}
              value={tab}
              onValueChange={(next) => setTab(next as 'chat' | 'embedding')}
            />
          </div>

          {/* ═══ Chat Tab ═══ */}
          {tab === 'chat' && (
            <div className="flex flex-col lg:flex-row gap-4">
              {/* 左侧：筛选 + 模型列表 */}
              <div className="flex-1 min-w-0">
                {/* Provider 筛选栏 */}
                <div className="mb-3">
                  <div className="flex items-center gap-2 mb-2 sm:hidden">
                    <Button
                      variant="glass"
                      onClick={() => setChatFilterCollapsed(!chatFilterCollapsed)}
                      icon={<SlidersHorizontal />}
                    >
                      {t(chatFilterCollapsed ? 'model.expandFilter' : 'model.collapseFilter')}
                    </Button>
                    {chatProviderFilter && (
                      <span className="text-caption text-[var(--color-blue-500)]">
                        {t('model.filtered')}
                      </span>
                    )}
                  </div>
                  <div
                    className={`flex items-center gap-2 flex-wrap ${chatFilterCollapsed ? 'hidden sm:flex' : 'flex'}`}
                  >
                    <span className="text-caption text-text-tertiary mr-1">
                      {t('model.filter')}
                    </span>
                    <SegmentedControlFill
                      className="flex-1"
                      aria-label={t('model.filterAria')}
                      items={[
                        { value: '', label: t('model.all') },
                        ...chatProviders.map((p) => ({ value: p, label: getProviderName(p) })),
                      ]}
                      value={chatProviderFilter}
                      // 「全部」是清除项；再次点击已选项等价原来的取消筛选
                      onValueChange={(next) =>
                        setChatProviderFilter(next === chatProviderFilter ? '' : next)
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between mb-3">
                  <span className="text-body font-medium text-text">
                    {t('model.listTitle')}
                    {chatProviderFilter && (
                      <span className="text-caption text-text-tertiary ml-2">
                        {t('model.count', { n: filteredChat.length })}
                      </span>
                    )}
                  </span>
                  <Button
                    variant="filled"
                    icon={<Plus />}
                    disabled={isAnyChatEditing}
                    onClick={() => {
                      setEditingChat({ ...EMPTY_CHAT, id: crypto.randomUUID() });
                      setChatIsNew(true);
                    }}
                  >
                    {t('model.add')}
                  </Button>
                </div>

                {filteredChat.length === 0 && !chatIsNew && (
                  <EmptyState
                    size="compact"
                    title={
                      chatProviderFilter
                        ? t('model.emptyFiltered', { name: getProviderName(chatProviderFilter) })
                        : t('model.empty')
                    }
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2">
                  {filteredChat.map((c) => {
                    const isEditing = editingChat?.id === c.id && !chatIsNew;
                    return (
                      <React.Fragment key={c.id}>
                        <div
                          {...(isAnyChatEditing
                            ? {}
                            : pressable(
                                () => {
                                  setActiveChatId(c.id);
                                  window.api?.models?.setActiveChat?.(c.id);
                                },
                                {
                                  pressed: activeChatId === c.id,
                                  label: t('model.setDefault', { name: c.name }),
                                },
                              ))}
                          className={`relative flex items-center gap-3 px-3 py-2.5 min-h-[100px] rounded-lg border transition cursor-pointer ${activeChatId === c.id ? 'border-[var(--color-blue-300)] dark:border-[var(--color-blue-700)] bg-[var(--color-blue-50)] dark:bg-[var(--color-blue-900)]/20' : 'border-zinc-200/50 dark:border-zinc-700/50 hover:bg-[var(--color-surface-inset)]'} ${isEditing ? 'ring-2 ring-[var(--color-blue-400)]/50' : ''}`}
                        >
                          {activeChatId === c.id && (
                            <img
                              src={defaultModelSvg}
                              alt={t('model.defaultBadge')}
                              className="absolute top-2 right-2 w-[var(--app-ctl-h)] h-[var(--app-ctl-h)]"
                            />
                          )}
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <span className="text-body font-medium text-text break-all leading-tight">
                              {c.name || t('model.unnamed')}
                            </span>
                            <div className="text-caption text-text-tertiary truncate">
                              {c.model} · {c.baseURL?.replace(/https?:\/\//, '').slice(0, 40)}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 bg-[var(--color-blue-500)] text-white text-caption font-medium rounded-full">
                                {t('model.defaultBadge')}
                              </span>
                              {c.provider && (
                                <span className="px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-text-tertiary text-caption font-medium rounded">
                                  {getProviderName(c.provider)}
                                </span>
                              )}
                              {c.billingType && c.billingType !== 'none' && (
                                <span
                                  className={`px-1.5 py-0.5 text-caption font-medium rounded ${c.billingType === 'tokens' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400' : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400'}`}
                                >
                                  {t(BILLING_KEYS[c.billingType] as Parameters<typeof t>[0])}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Tooltip label={t('model.edit')}>
                              <Button
                                variant="glass"
                                aria-label={t('model.edit')}
                                disabled={isAnyChatEditing && !isEditing}
                                onClick={(e2) => {
                                  e2.stopPropagation();
                                  setEditingChat({ ...c });
                                  setChatIsNew(false);
                                }}
                                icon={<Settings />}
                              />
                            </Tooltip>
                            {chatConfigs.length > 1 && (
                              <Tooltip label={t('model.delete')}>
                                <Button
                                  destructive
                                  aria-label={t('model.delete')}
                                  disabled={isAnyChatEditing}
                                  onClick={(e2) => {
                                    e2.stopPropagation();
                                    void deleteChat(c.id);
                                  }}
                                  icon={<Trash2 />}
                                />
                              </Tooltip>
                            )}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ═══ Embedding Tab ═══ */}
          {tab === 'embedding' && (
            <div className="flex flex-col lg:flex-row gap-4">
              {/* 左侧：筛选 + 模型列表 */}
              <div className="flex-1 min-w-0">
                <div className="mb-3">
                  <div className="flex items-center gap-2 mb-2 sm:hidden">
                    <Button
                      variant="glass"
                      onClick={() => setEmbedFilterCollapsed(!embedFilterCollapsed)}
                      icon={<SlidersHorizontal />}
                    >
                      {t(embedFilterCollapsed ? 'model.expandFilter' : 'model.collapseFilter')}
                    </Button>
                    {embedProviderFilter && (
                      <span className="text-caption text-[var(--color-blue-500)]">
                        {t('model.filtered')}
                      </span>
                    )}
                  </div>
                  <div
                    className={`flex items-center gap-2 flex-wrap ${embedFilterCollapsed ? 'hidden sm:flex' : 'flex'}`}
                  >
                    <span className="text-caption text-text-tertiary mr-1">
                      {t('model.filter')}
                    </span>
                    <SegmentedControlFill
                      className="flex-1"
                      aria-label={t('model.filterAria')}
                      items={[
                        { value: '', label: t('model.all') },
                        ...embedProviders.map((p) => ({ value: p, label: getProviderName(p) })),
                      ]}
                      value={embedProviderFilter}
                      // 「全部」是清除项；再次点击已选项等价原来的取消筛选
                      onValueChange={(next) =>
                        setEmbedProviderFilter(next === embedProviderFilter ? '' : next)
                      }
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between mb-3">
                  <span className="text-body font-medium text-text">
                    {t('model.listTitle')}
                    {embedProviderFilter && (
                      <span className="text-caption text-text-tertiary ml-2">
                        {t('model.count', { n: filteredEmbed.length })}
                      </span>
                    )}
                  </span>
                  <Button
                    variant="filled"
                    icon={<Plus />}
                    disabled={isAnyEmbedEditing}
                    onClick={() => {
                      setEditingEmbed({ ...EMPTY_EMBED, id: crypto.randomUUID() });
                      setEmbedIsNew(true);
                    }}
                  >
                    {t('model.add')}
                  </Button>
                </div>

                {filteredEmbed.length === 0 && !embedIsNew && (
                  <EmptyState
                    size="compact"
                    title={
                      embedProviderFilter
                        ? t('model.emptyFiltered', { name: getProviderName(embedProviderFilter) })
                        : t('model.empty')
                    }
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2">
                  {filteredEmbed.map((e) => {
                    const isEditing = editingEmbed?.id === e.id && !embedIsNew;
                    return (
                      <React.Fragment key={e.id}>
                        <div
                          {...(isAnyEmbedEditing
                            ? {}
                            : pressable(() => setActiveEmbedId(e.id), {
                                pressed: activeEmbedId === e.id,
                                label: t('model.setDefault', { name: e.name }),
                              }))}
                          className={`relative flex items-center gap-3 px-3 py-2.5 min-h-[100px] rounded-lg border transition cursor-pointer ${activeEmbedId === e.id ? 'border-[var(--color-blue-300)] dark:border-[var(--color-blue-700)] bg-[var(--color-blue-50)] dark:bg-[var(--color-blue-900)]/20' : 'border-zinc-200/50 dark:border-zinc-700/50 hover:bg-[var(--color-surface-inset)]'} ${isEditing ? 'ring-2 ring-[var(--color-blue-400)]/50' : ''}`}
                        >
                          {activeEmbedId === e.id && (
                            <img
                              src={defaultModelSvg}
                              alt={t('model.defaultBadge')}
                              className="absolute top-2 right-2 w-[var(--app-ctl-h)] h-[var(--app-ctl-h)]"
                            />
                          )}
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <span className="text-body font-medium text-text break-all leading-tight">
                              {e.name || t('model.unnamed')}
                            </span>
                            <div className="text-caption text-text-tertiary truncate">
                              {e.model} · {e.baseURL?.replace(/https?:\/\//, '').slice(0, 40)} ·
                              dim=
                              {e.dimension}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 bg-[var(--color-blue-500)] text-white text-caption font-medium rounded-full">
                                {t('model.defaultBadge')}
                              </span>
                              {e.provider && (
                                <span className="px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-text-tertiary text-caption font-medium rounded">
                                  {getProviderName(e.provider)}
                                </span>
                              )}
                              {e.billingType && e.billingType !== 'none' && (
                                <span
                                  className={`px-1.5 py-0.5 text-caption font-medium rounded ${e.billingType === 'tokens' ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400' : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400'}`}
                                >
                                  {t(BILLING_KEYS[e.billingType] as Parameters<typeof t>[0])}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Tooltip label={t('model.edit')}>
                              <Button
                                variant="glass"
                                aria-label={t('model.edit')}
                                disabled={isAnyEmbedEditing && !isEditing}
                                onClick={(e2) => {
                                  e2.stopPropagation();
                                  setEditingEmbed({ ...e });
                                  setEmbedIsNew(false);
                                }}
                                icon={<Settings />}
                              />
                            </Tooltip>
                            {embedConfigs.length > 1 && (
                              <Tooltip label={t('model.delete')}>
                                <Button
                                  destructive
                                  aria-label={t('model.delete')}
                                  disabled={isAnyEmbedEditing}
                                  onClick={(e2) => {
                                    e2.stopPropagation();
                                    void deleteEmbed(e.id);
                                  }}
                                  icon={<Trash2 />}
                                />
                              </Tooltip>
                            )}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Chat 编辑：glisse Modal（原自研 z-50 遮罩已迁移，标题/按钮走 Modal 规范） */}
      <Modal
        open={editingChat !== null}
        onOpenChange={(next) => {
          if (!next) {
            setEditingChat(null);
            setChatIsNew(false);
          }
        }}
        title={t(chatIsNew ? 'model.addChatTitle' : 'model.editChatTitle')}
        footer={
          <>
            <Modal.Close>{t('model.cancel')}</Modal.Close>
            <Button
              variant="filled"
              disabled={
                !editingChat ||
                !editingChat.name ||
                !editingChat.baseURL ||
                !editingChat.model ||
                !editingChat.token
              }
              onClick={saveChat}
            >
              {t(chatIsNew ? 'model.addBtn' : 'model.save')}
            </Button>
          </>
        }
      >
        {editingChat && (
          <ChatEditForm editing={editingChat} onChange={setEditingChat} onSave={saveChat} />
        )}
      </Modal>

      {/* Embedding 编辑：glisse Modal（原自研 z-50 遮罩已迁移） */}
      <Modal
        open={editingEmbed !== null}
        onOpenChange={(next) => {
          if (!next) {
            setEditingEmbed(null);
            setEmbedIsNew(false);
          }
        }}
        title={t(embedIsNew ? 'model.addEmbedTitle' : 'model.editEmbedTitle')}
        footer={
          <>
            <Modal.Close>{t('model.cancel')}</Modal.Close>
            <Button
              variant="filled"
              disabled={
                !editingEmbed ||
                !editingEmbed.name ||
                !editingEmbed.baseURL ||
                !editingEmbed.model ||
                !editingEmbed.token
              }
              onClick={saveEmbed}
            >
              {t(embedIsNew ? 'model.addBtn' : 'model.save')}
            </Button>
          </>
        }
      >
        {editingEmbed && (
          <EmbedEditForm editing={editingEmbed} onChange={setEditingEmbed} onSave={saveEmbed} />
        )}
      </Modal>
    </div>
  );
}
