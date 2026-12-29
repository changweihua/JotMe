/**
 * 打字音效：基于 Web Audio 合成，无需额外音频资源。
 */
export type TypingSoundKind = 'click' | 'error' | 'word' | 'finish' | 'start';

interface ToneSpec {
  freq: number;
  /** 相对当前时间的起播延迟（秒） */
  delay?: number;
  /** 持续时长（秒） */
  duration: number;
  /** 波形 */
  type: OscillatorType;
  /** 峰值音量 */
  gain: number;
  /** 结束频率（用于滑音） */
  endFreq?: number;
}

const SOUND_SPECS: Record<TypingSoundKind, ToneSpec[]> = {
  click: [{ freq: 660, duration: 0.035, type: 'triangle', gain: 0.05 }],
  error: [{ freq: 190, duration: 0.12, type: 'sawtooth', gain: 0.045, endFreq: 120 }],
  word: [
    { freq: 660, duration: 0.07, type: 'triangle', gain: 0.05 },
    { freq: 990, delay: 0.06, duration: 0.09, type: 'triangle', gain: 0.05 },
  ],
  finish: [
    { freq: 523.25, duration: 0.1, type: 'triangle', gain: 0.055 },
    { freq: 659.25, delay: 0.09, duration: 0.1, type: 'triangle', gain: 0.055 },
    { freq: 783.99, delay: 0.18, duration: 0.1, type: 'triangle', gain: 0.055 },
    { freq: 1046.5, delay: 0.27, duration: 0.18, type: 'triangle', gain: 0.06 },
  ],
  start: [
    { freq: 440, duration: 0.08, type: 'triangle', gain: 0.045 },
    { freq: 660, delay: 0.07, duration: 0.1, type: 'triangle', gain: 0.05 },
  ],
};

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioContext) return audioContext;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioContext = new Ctor();
    return audioContext;
  } catch {
    return null;
  }
}

/** 播放指定音效；失败时静默忽略，不影响打字流程 */
export function playTypingSound(kind: TypingSoundKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;
  for (const spec of SOUND_SPECS[kind]) {
    try {
      const oscillator = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const start = now + (spec.delay ?? 0);
      const end = start + spec.duration;
      oscillator.type = spec.type;
      oscillator.frequency.setValueAtTime(spec.freq, start);
      if (spec.endFreq) {
        oscillator.frequency.exponentialRampToValueAtTime(spec.endFreq, end);
      }
      gainNode.gain.setValueAtTime(0.0001, start);
      gainNode.gain.exponentialRampToValueAtTime(spec.gain, start + 0.012);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, end);
      oscillator.connect(gainNode);
      gainNode.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(end + 0.02);
    } catch {
      // 忽略单次发声异常
    }
  }
}
