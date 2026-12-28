import { useCallback, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Smile } from 'lucide-react';
import { Button } from 'glisse';
import { Tooltip } from './Tooltip';
import { usePopover } from '../../lib/usePopover';
import { SegmentedControlFill } from '../SegmentedControl';
import { useI18n } from '../../stores/languageStore';
import type { TranslationKey } from '../../lib/i18n';

interface EmojiPickerProps {
  /** 选中表情后回调，由调用方插入到输入框光标处 */
  onSelect: (emoji: string) => void;
  ariaLabel: string;
  disabled?: boolean;
  /** 触发钮尺寸，默认 md（32px）；嵌入输入框时可传 sm（28px） */
  size?: 'sm' | 'md' | 'lg';
}

type CategoryId = 'recent' | 'frequent' | 'people' | 'gestures' | 'work' | 'symbols';

const CATEGORIES: { id: CategoryId; label: TranslationKey }[] = [
  { id: 'frequent', label: 'emoji.frequent' },
  { id: 'people', label: 'emoji.people' },
  { id: 'gestures', label: 'emoji.gestures' },
  { id: 'work', label: 'emoji.work' },
  { id: 'symbols', label: 'emoji.symbols' },
];

const EMOJIS: Record<Exclude<CategoryId, 'recent'>, string[]> = {
  frequent: [
    '😀',
    '😂',
    '🥰',
    '😍',
    '🤔',
    '👍',
    '👏',
    '🙏',
    '💪',
    '✅',
    '🎉',
    '🔥',
    '❤️',
    '🚀',
    '💡',
    '📝',
  ],
  people: [
    '😀',
    '😃',
    '😄',
    '😁',
    '😆',
    '😅',
    '😂',
    '🤣',
    '😊',
    '😇',
    '🙂',
    '🙃',
    '😉',
    '😌',
    '😍',
    '🥰',
    '😘',
    '😋',
    '😛',
    '😜',
    '🤗',
    '🤭',
    '🤫',
    '🤔',
    '😐',
    '😑',
    '😶',
    '😏',
    '😒',
    '🙄',
    '😬',
    '😴',
    '🤯',
    '🤓',
    '🧐',
    '😎',
    '🥳',
    '😭',
    '😢',
    '😡',
    '😱',
    '🥺',
    '😳',
    '🤩',
    '🤝',
    '👋',
    '🤗',
    '😌',
  ],
  gestures: [
    '👍',
    '👎',
    '👌',
    '✌️',
    '🤞',
    '🤟',
    '🤘',
    '🤙',
    '👈',
    '👉',
    '👆',
    '👇',
    '☝️',
    '✋',
    '🤚',
    '🖐️',
    '🖖',
    '👏',
    '🙌',
    '🤝',
    '🙏',
    '💪',
    '🫶',
    '👊',
    '✊',
    '🤛',
    '🤜',
    '🫰',
  ],
  work: [
    '💼',
    '📅',
    '📌',
    '📎',
    '📝',
    '📋',
    '📊',
    '📈',
    '📉',
    '💻',
    '🖥️',
    '⌨️',
    '🖱️',
    '🔧',
    '⚙️',
    '🔍',
    '🔔',
    '📧',
    '📁',
    '📂',
    '🗂️',
    '📑',
    '🔖',
    '🏷️',
    '⏰',
    '⏳',
    '🎯',
    '🚀',
    '💡',
    '🔥',
    '✅',
    '❌',
    '⚠️',
    '🛠️',
    '🧩',
    '📦',
    '🔗',
    '💬',
  ],
  symbols: [
    '❤️',
    '🧡',
    '💛',
    '💚',
    '💙',
    '💜',
    '🖤',
    '🤍',
    '💔',
    '⭐',
    '🌟',
    '✨',
    '⚡',
    '☀️',
    '🌈',
    '🎉',
    '🎊',
    '🎁',
    '🌸',
    '🍀',
    '☕',
    '🍵',
    '🍕',
    '🐛',
    '🔒',
    '🔑',
    '⚠️',
    '❗',
    '❓',
    '💯',
    '🆗',
    '🆕',
  ],
};

const RECENT_STORAGE_KEY = 'workpulse.emoji.recent';
const RECENT_LIMIT = 16;
const POPOVER_WIDTH = 336;
// 面板高度 = 标签行 + 7 整行表情，避免滚动容器把最后一行切成半截
const POPOVER_HEIGHT = 348;

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, RECENT_LIMIT)
      : [];
  } catch {
    return [];
  }
}

/**
 * 应用内风格的表情选择器：图标按钮 + portal 弹层，分类切换并记住最近使用。
 * 弹层挂到 body，避免被工具栏的卡片层叠或滚动容器裁剪。
 */
export function EmojiPicker({
  onSelect,
  ariaLabel,
  disabled = false,
  size = 'md',
}: EmojiPickerProps): ReactNode {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  /**
   * 弹层挂载点（层级修复）：表情面板常在 glisse Modal（原生 dialog，浏览器 top layer）内打开，
   * 挂 body 会被压在弹窗下面——打开瞬间挂进当前 `dialog[open]`，兜底回落 body。
   */
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const [category, setCategory] = useState<CategoryId>('frequent');
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const { triggerRef, panelRef, placement, close } = usePopover({
    open,
    onClose: () => setOpen(false),
    align: 'center',
    gap: 6,
    margin: 8,
    width: POPOVER_WIDTH,
    height: POPOVER_HEIGHT,
    onScroll: 'reposition',
    // 表情面板常嵌在弹窗里，Esc 只关面板，不能连带关掉外层
    stopEscape: true,
  });

  const handleSelect = useCallback(
    (emoji: string): void => {
      const next = [emoji, ...recent.filter((item) => item !== emoji)].slice(0, RECENT_LIMIT);
      setRecent(next);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // 隐私模式下 localStorage 可能不可用，忽略即可
      }
      onSelect(emoji);
      close(false);
    },
    [onSelect, recent, close],
  );

  const list: string[] = category === 'recent' ? recent : EMOJIS[category];

  return (
    <>
      <Tooltip label={ariaLabel}>
        <Button
          ref={triggerRef}
          variant="glass"
          size={size}
          onClick={() => {
            // 多层弹窗并存时取 DOM 序最后一个（最内层/后开者），兜底回落 body
            const dialogs = document.querySelectorAll<HTMLElement>('dialog[open]');
            setPortalRoot(dialogs[dialogs.length - 1] ?? document.body);
            setOpen((value) => !value);
          }}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-expanded={open}
          icon={<Smile />}
        />
      </Tooltip>
      {open &&
        placement &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={ariaLabel}
            className="fixed z-[70] popover-material border border-[var(--color-border)] rounded-[var(--radius-popover)] shadow-xl p-2.5 flex flex-col overflow-hidden"
            style={{ top: placement.top, left: placement.left, width: POPOVER_WIDTH }}
          >
            <div className="shrink-0 pb-2 mb-2 border-b border-[var(--color-border)]">
              <SegmentedControlFill
                aria-label={ariaLabel}
                value={category}
                onValueChange={(next) => setCategory(next as CategoryId)}
                items={[
                  ...(recent.length > 0 ? [{ value: 'recent', label: t('emoji.recent') }] : []),
                  ...CATEGORIES.map((item) => ({ value: item.id, label: t(item.label) })),
                ]}
              />
            </div>
            <div
              className="grid grid-cols-8 gap-1 flex-1 min-h-0 overflow-y-auto overscroll-contain"
              style={{ maxHeight: 276 }}
            >
              {list.length === 0 ? (
                <p className="col-span-8 py-8 text-center text-caption text-text-tertiary">
                  {t('emoji.empty')}
                </p>
              ) : (
                list.map((emoji, index) => (
                  <button
                    key={`${emoji}-${index}`}
                    type="button"
                    aria-label={emoji}
                    onClick={() => handleSelect(emoji)}
                    className="flex items-center justify-center aspect-square min-w-0 rounded-lg text-xl hover:bg-zinc-500/[0.06] dark:hover:bg-zinc-100/[0.04] active:scale-95 transition-[background-color,transform]"
                  >
                    {emoji}
                  </button>
                ))
              )}
            </div>
          </div>,
          portalRoot ?? document.body,
        )}
    </>
  );
}

export default EmojiPicker;
