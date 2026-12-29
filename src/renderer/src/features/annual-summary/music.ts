/**
 * 年度总结 · 生成式背景音乐（Web Audio API，无外部音频资源）
 *
 * 听觉气质：通透的玻璃感 + 柔和的暖垫底，配合沙画「落沙、扬沙」的呼吸感。
 * - Pad：D 大调四和弦循环，慢起慢收，低通滤波 + 缓慢 LFO；
 * - Bell：D 大调五声音阶的琶音铃音，轻混响；
 * - Accent：切幕 / 刮沙时的轻「沙沙」气声。
 * 浏览器要求用户手势后才能出声：页面在点击「开始」或「下一幕」时调用 enable()。
 */

const BEAT = 0.6; // 秒
const LOOKAHEAD = 0.55;

/** D 大调五声音阶（D E F# A B），覆盖两个多八度 */
const BELL_FREQS = [
  293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66,
];
/** 16 拍循环的铃音旋律走向（-1 表示留白） */
const BELL_PATTERN = [
  0, -1, 2, 4, -1, 3, 5, -1, 4, 6, -1, 5, 3, -1, 2, -1, 0, 4, -1, 5, 7, -1, 6, 4, -1, 3, 5, -1, 2,
  -1, 1, -1,
];

/** 四和弦循环（每个和弦 4 拍 × 4 = 16 拍），D 大调：D → Bm → G → A(sus2) */
const CHORDS: number[][] = [
  [146.83, 220.0, 369.99, 587.33], // D3 A3 F#4 D5
  [123.47, 185.0, 293.66, 493.88], // B2 F#3 D4 B4
  [98.0, 146.83, 246.94, 392.0], // G2 D3 B3 G4
  [110.0, 164.81, 277.18, 440.0], // A2 E3 C#4 A4
];

type AudioCtor = typeof AudioContext;

function getAudioCtor(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export class AnnualMusic {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private dry: GainNode | null = null;
  private wet: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private step = 0;
  private nextBeat = 0;
  private nextChord = 0;
  private padBus: GainNode | null = null;
  private _enabled = false;
  private disposed = false;
  private _volume = 0.9;

  get enabled(): boolean {
    return this._enabled;
  }

  /** 是否已实际出声（测试环境 / 不支持 Web Audio 时为 false） */
  get supported(): boolean {
    return getAudioCtor() !== null;
  }

  get volume(): number {
    return this._volume;
  }

  set volume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(0.5 * this._volume, this.ctx.currentTime, 0.08);
    }
  }

  /** 首次用户手势时启动；重复调用幂等 */
  async enable(): Promise<boolean> {
    if (this.disposed) return false;
    if (this._enabled && this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return true;
    }
    const Ctor = getAudioCtor();
    if (!Ctor) return false;
    try {
      if (!this.ctx) this.build(new Ctor());
      if (!this.ctx) return false;
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this._enabled = true;
      const now = this.ctx.currentTime;
      this.master?.gain.cancelScheduledValues(now);
      this.master?.gain.setValueAtTime(this.master.gain.value, now);
      this.master?.gain.linearRampToValueAtTime(0.5 * this._volume, now + 1.2);
      if (this.padBus) {
        this.padBus.gain.cancelScheduledValues(now);
        this.padBus.gain.setValueAtTime(0.5, now);
      }
      this.step = 0;
      this.nextBeat = now + 0.25;
      this.nextChord = now;
      this.startScheduler();
      return true;
    } catch {
      this._enabled = false;
      return false;
    }
  }

  /** 暂停（淡出，不销毁音频上下文，便于再次开启） */
  disable(): void {
    this._enabled = false;
    this.stopScheduler();
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.45);
    this.fadeOutChord(now, 0.45);
  }

  async toggle(): Promise<boolean> {
    if (this._enabled) {
      this.disable();
      return false;
    }
    return this.enable();
  }

  /** 切幕 / 刮沙时的轻气声点缀（仅在开启时出声） */
  accent(strength = 1): void {
    if (!this._enabled || !this.ctx || !this.dry || !this.noise) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = false;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(2100, t);
    bp.frequency.exponentialRampToValueAtTime(520, t + 0.42);
    const g = ctx.createGain();
    const peak = 0.055 * strength * this._volume;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(bp).connect(g);
    g.connect(this.dry);
    if (this.wet) g.connect(this.wet);
    src.start(t);
    src.stop(t + 0.55);
  }

  dispose(): void {
    this.disposed = true;
    this._enabled = false;
    this.stopScheduler();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.master = null;
    this.dry = null;
    this.wet = null;
    this.noise = null;
    this.padBus = null;
  }

  /* ---------- 内部构建 ---------- */

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.4;
    this.master.connect(comp).connect(ctx.destination);

    this.dry = ctx.createGain();
    this.dry.gain.value = 0.9;
    this.dry.connect(this.master);

    // 混响：指数衰减噪声脉冲
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.8);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6);
      }
    }
    conv.buffer = impulse;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.42;
    this.wet.connect(conv).connect(this.master);

    // 垫底总线：低通 + 缓慢 LFO
    this.padBus = ctx.createGain();
    this.padBus.gain.value = 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 820;
    lp.Q.value = 0.4;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain).connect(lp.frequency);
    lfo.start();
    this.padBus.connect(lp);
    lp.connect(this.dry);
    lp.connect(this.wet);

    // 白噪声缓冲（气声点缀用）
    const nlen = Math.floor(ctx.sampleRate * 0.7);
    this.noise = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;
  }

  private startScheduler(): void {
    this.stopScheduler();
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 180);
  }

  private stopScheduler(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this._enabled || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // 每次至少排一个和弦，避免后台节流后落后
    while (this.nextChord <= now + LOOKAHEAD) {
      const chordIdx = Math.floor(this.nextChord / (BEAT * 16)) % CHORDS.length;
      this.playChord(CHORDS[chordIdx], this.nextChord, BEAT * 16);
      this.nextChord += BEAT * 16;
    }
    // 若页面从后台回来，重新对齐节拍
    if (this.nextBeat < now - BEAT * 4) {
      this.nextBeat = now + 0.12;
    }
    while (this.nextBeat <= now + LOOKAHEAD) {
      const idx = BELL_PATTERN[this.step % BELL_PATTERN.length];
      if (idx >= 0) {
        const freq = BELL_FREQS[idx % BELL_FREQS.length];
        this.playBell(freq, this.nextBeat, 0.055 + (this.step % 4 === 0 ? 0.02 : 0));
      }
      this.step++;
      this.nextBeat += BEAT / 2;
    }
  }

  private playChord(freqs: number[], at: number, dur: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.padBus) return;
    // 各和弦振荡器已自行按 dur + release 收尾，这里只负责新和弦
    const attack = 2.4;
    const release = 2.8;
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : i === 3 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      osc.detune.value = (i % 2 === 0 ? -1 : 1) * (3 + i);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(i === 0 ? 0.085 : 0.05, at + attack);
      g.gain.setValueAtTime(i === 0 ? 0.085 : 0.05, at + dur - release * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur + release * 0.2);
      osc.connect(g).connect(this.padBus!);
      osc.start(at);
      osc.stop(at + dur + release + 0.2);
    });
  }

  private fadeOutChord(at: number, time: number): void {
    if (!this.padBus || !this.ctx) return;
    const g = this.padBus.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(g.value, at);
    g.linearRampToValueAtTime(0, at + time);
  }

  private playBell(freq: number, at: number, peak: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.dry || !this.wet) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = freq * 2.004;
    const g = ctx.createGain();
    const g2 = ctx.createGain();
    const decay = 2.2;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    g2.gain.setValueAtTime(0.0001, at);
    g2.gain.exponentialRampToValueAtTime(peak * 0.22, at + 0.012);
    g2.gain.exponentialRampToValueAtTime(0.0001, at + decay * 0.55);
    osc.connect(g);
    osc2.connect(g2);
    g.connect(this.dry);
    g.connect(this.wet);
    g2.connect(this.dry);
    osc.start(at);
    osc.stop(at + decay + 0.05);
    osc2.start(at);
    osc2.stop(at + decay + 0.05);
  }
}

/** 创建一份背景音乐控制器（页面卸载时记得 dispose） */
export function createAnnualMusic(): AnnualMusic {
  return new AnnualMusic();
}
