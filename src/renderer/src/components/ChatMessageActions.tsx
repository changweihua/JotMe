import { useCallback, useEffect, useRef, useState } from 'react';
import { Toolbar } from 'glisse';
import { MoreHorizontal, ThumbsDown, ThumbsUp, Volume2, Square, Copy, Type } from 'lucide-react';
import { OverlayMenu } from './OverlayMenu';
import { useI18n } from '../stores/languageStore';

interface ChatMessageActionsProps {
  /** 消息原文（Markdown） */
  content: string;
  /** 是否为用户消息：用户消息只保留复制与文字操作 */
  isUser?: boolean;
  /** 外层对齐方式由调用方决定 */
  className?: string;
}

/** 保留代码块内容，去掉 Markdown 标记，供纯文本复制与朗读使用 */
function toPlainText(markdown: string): string {
  return markdown
    .replace(/```[\w-]*\n?/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // 权限被拒或非安全上下文时回退到 execCommand
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      area.style.pointerEvents = 'none';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * AI 聊天消息操作栏：glisse Toolbar 承载复制/反馈，「更多」菜单扩展
 * 纯文本复制、Markdown 复制与朗读等低频操作。
 */
export function ChatMessageActions({
  content,
  isUser = false,
  className,
}: ChatMessageActionsProps) {
  const { t, resolvedLanguage } = useI18n();
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState<'up' | 'down' | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const resetTimer = useRef<number | null>(null);
  const speakingRef = useRef(false);
  const supportsSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const flashCopied = useCallback(() => {
    setCopied(true);
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), 1800);
  }, []);

  const handleCopy = useCallback(
    async (text: string) => {
      if (await copyText(text)) flashCopied();
    },
    [flashCopied],
  );

  const stopSpeaking = useCallback(() => {
    if (!supportsSpeech) return;
    window.speechSynthesis.cancel();
    speakingRef.current = false;
    setSpeaking(false);
  }, [supportsSpeech]);

  const toggleSpeak = useCallback(() => {
    if (!supportsSpeech) return;
    if (speakingRef.current) {
      stopSpeaking();
      return;
    }
    const text = toPlainText(content);
    if (!text) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = resolvedLanguage === 'zh' ? 'zh-CN' : 'en-US';
    utterance.onend = () => {
      speakingRef.current = false;
      setSpeaking(false);
    };
    utterance.onerror = () => {
      speakingRef.current = false;
      setSpeaking(false);
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    speakingRef.current = true;
    setSpeaking(true);
  }, [content, stopSpeaking, supportsSpeech, resolvedLanguage]);

  // 卸载或消息被回收时停止朗读，避免悬浮组件继续发声
  useEffect(
    () => () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
      if (speakingRef.current && supportsSpeech) window.speechSynthesis.cancel();
    },
    [supportsSpeech],
  );

  const primaryItems = [
    { label: copied ? t('chat.copied') : t('chat.copy'), onSelect: () => void handleCopy(content) },
    ...(isUser
      ? []
      : [
          {
            label: t('chat.helpful'),
            icon: <ThumbsUp />,
            pressed: liked === 'up',
            onSelect: () => setLiked(liked === 'up' ? null : 'up'),
          },
          {
            label: t('chat.notHelpful'),
            icon: <ThumbsDown />,
            pressed: liked === 'down',
            onSelect: () => setLiked(liked === 'down' ? null : 'down'),
          },
        ]),
  ];

  return (
    <Toolbar
      aria-label={isUser ? t('chat.myMessageActions') : t('chat.aiMessageActions')}
      className={className}
      items={[
        primaryItems,
        <OverlayMenu
          key="more"
          aria-label={t('chat.moreActions')}
          icon={<MoreHorizontal />}
          align={isUser ? 'end' : 'start'}
          items={[
            {
              label: t('chat.copyMarkdown'),
              icon: <Copy />,
              onSelect: () => void handleCopy(content),
            },
            {
              label: t('chat.copyPlain'),
              icon: <Type />,
              onSelect: () => void handleCopy(toPlainText(content)),
            },
            'separator',
            {
              label: speaking ? t('chat.stopReading') : t('chat.readAloud'),
              icon: speaking ? <Square /> : <Volume2 />,
              disabled: !supportsSpeech,
              onSelect: toggleSpeak,
            },
          ]}
        />,
      ]}
    />
  );
}

export default ChatMessageActions;
