/**
 * TTSButtons — 语音播报控制按钮组
 *
 * 根据播报状态渲染「播报 / 暂停·继续 / 停止」按钮，
 * 供报告页工具栏与周报页概览卡复用，视觉与各页既有描边按钮一致。
 */
import type { ReactNode } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { Button } from 'glisse';
import type { TTSController } from '../../hooks/useTTS';
import { useI18n } from '../../stores/languageStore';
import { Tooltip } from './Tooltip';

interface TTSButtonsProps {
  /** useTTS 返回的控制器 */
  tts: TTSController;
  /** 待播报文本（原始内容即可，内部剥离 markdown） */
  text: string;
  /** 容器额外样式 */
  className?: string;
}

function TTSButtons({ tts, text, className }: TTSButtonsProps): ReactNode {
  const { t } = useI18n();

  // 不支持语音合成时给出禁用按钮 + 悬停说明，而不是凭空消失
  if (!tts.supported) {
    return (
      <Tooltip label={t('tts.unsupported')} className={className}>
        <Button variant="glass" disabled icon={<Volume2 />}>
          {t('tts.play')}
        </Button>
      </Tooltip>
    );
  }

  const hasText = text.trim().length > 0;

  return (
    <div className={`flex items-center gap-2 ${className ?? ''}`}>
      {tts.status === 'idle' && (
        <Button
          variant="glass"
          onClick={() => tts.speak(text)}
          disabled={!hasText}
          icon={<Volume2 />}
        >
          {t('tts.play')}
        </Button>
      )}
      {tts.status === 'speaking' && (
        <>
          <Button
            variant="glass"
            onClick={tts.pause}
            icon={<Pause className="animate-pulse-soft" />}
          >
            {t('tts.pause')}
          </Button>
          <Button variant="glass" onClick={tts.stop} icon={<Square />}>
            {t('tts.stop')}
          </Button>
        </>
      )}
      {tts.status === 'paused' && (
        <>
          <Button variant="glass" onClick={tts.resume} icon={<Play />}>
            {t('tts.resume')}
          </Button>
          <Button variant="glass" onClick={tts.stop} icon={<Square />}>
            {t('tts.stop')}
          </Button>
        </>
      )}
    </div>
  );
}

export default TTSButtons;
