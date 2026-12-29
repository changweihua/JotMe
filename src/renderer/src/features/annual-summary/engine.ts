/**
 * 年度总结 · 沙画引擎
 *
 * 流程：离屏目标画面 → 像素采样为沙粒 → 沿贝塞尔曲线飞入并落定盖印
 * → 转场扬沙；关键词幕先铺一层沙幕，按住拖动刮开后显影。
 * 渲染循环只操作 canvas，不驱动 React 逐帧重渲染；
 * 仅在「换幕 / 落定 / 显影」等节点通过 onState 通知界面层。
 */
import { ANNUAL_ART, runWithArtContext } from './art';
import type {
  ArtContext,
  ArtEntry,
  ArtEnv,
  ArtPalette,
  EngineStateListener,
  Grain,
  ScenePhase,
} from './types';
import { TAU, clamp, mulberry32 } from './utils';

interface SceneData {
  grains: Grain[];
  landed: Grain[];
  total: number;
  endAt: number;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  r: number;
  g: number;
  b: number;
  a: number;
  drag: number;
  grav: number;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  ph: number;
  sp: number;
  a: number;
}

export interface SandEngineOptions {
  /** 页面根元素（负责尺寸测量、指针与滚轮事件） */
  root: HTMLElement;
  /** 主舞台画布 */
  canvas: HTMLCanvasElement;
  /** 当前可播放的幕列表（已按数据过滤，例如跳过「另一面」） */
  arts: ArtEntry[];
  /** 绘制上下文（数据、年份信息、格式化、语言） */
  artContext: ArtContext;
  /** 状态回调：换幕 / 落定 / 显影时触发，不随每帧触发 */
  onState: EngineStateListener;
}

const GRID_N = 20;
/** 刮开沙幕的格子占比达到该值即自动揭晓关键词 */
const SCRATCH_NEED = 0.165;
const MAX_DUST = 560;

export class SandEngine {
  private readonly opts: SandEngineOptions;
  private readonly root: HTMLElement;
  private readonly arts: ArtEntry[];
  private readonly keywordIndex: number;

  /** 当前主题调色板（由 ArtContext 注入，随主题重建引擎而更新） */
  private get pal(): ArtPalette {
    return this.opts.artContext.palette;
  }

  private readonly stageC: HTMLCanvasElement;
  private readonly mainCtx: CanvasRenderingContext2D;
  private readonly pileC: HTMLCanvasElement;
  private readonly pileCtx: CanvasRenderingContext2D;
  private readonly veilC: HTMLCanvasElement;
  private readonly veilCtx: CanvasRenderingContext2D;
  private readonly prevC: HTMLCanvasElement;
  private readonly prevCtx: CanvasRenderingContext2D;

  private W = 0;
  private H = 0;
  private DPR = 1;
  private clock = 0;
  private sceneT = 0;
  private prevAlpha = 0;

  private current = -1;
  private phase: ScenePhase = 'idle';
  private revealed = false;
  private veilOn = false;
  private veilAlpha = 0;

  private readonly pointer = { x: 0, y: 0, on: false };
  private scratching = false;
  private readonly scratchLast = { x: 0, y: 0 };
  private scratchGrid = new Uint8Array(GRID_N * GRID_N);
  private scratchCells = 0;

  private rafId = 0;
  private lastFrame = 0;
  private destroyed = false;
  private started = false;

  private readonly scenes: (SceneData | null)[] = [];
  private readonly dust: DustParticle[] = [];
  private readonly motes: Mote[] = [];

  private reduced = false;
  private readonly reduceMQ: MediaQueryList;
  private readonly onReduceChange = (e: MediaQueryListEvent) => {
    this.reduced = e.matches;
  };

  private wheelAcc = 0;
  private wheelLock = 0;
  private resizeTimer = 0;
  private readonly warmTimers: number[] = [];
  private resizeObserver: ResizeObserver | null = null;

  constructor(opts: SandEngineOptions) {
    this.opts = opts;
    this.root = opts.root;
    this.arts = opts.arts;
    this.keywordIndex = opts.arts.findIndex((a) => a.kind === 'keyword');
    this.scenes = Array.from<SceneData | null>({ length: opts.arts.length }).fill(null);

    this.stageC = opts.canvas;
    const mainCtx = this.stageC.getContext('2d');
    if (!mainCtx) throw new Error('无法初始化沙画画布');
    this.mainCtx = mainCtx;

    this.pileC = document.createElement('canvas');
    this.pileCtx = this.pileC.getContext('2d') as CanvasRenderingContext2D;
    this.veilC = document.createElement('canvas');
    this.veilCtx = this.veilC.getContext('2d') as CanvasRenderingContext2D;
    this.prevC = document.createElement('canvas');
    this.prevCtx = this.prevC.getContext('2d') as CanvasRenderingContext2D;

    this.reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = this.reduceMQ.matches;
    if (typeof this.reduceMQ.addEventListener === 'function') {
      this.reduceMQ.addEventListener('change', this.onReduceChange);
    }

    this.sizeCanvases();
    this.initMotes();
    this.bindStageInput();
    this.bindKeyboard();
    this.bindVisibility();
    this.bindResize();
    this.startLoop();
  }

  /* ---------- 对外控制 ---------- */

  /** 进入封面并开始播放（由界面层在挂载后调用一次） */
  start(): void {
    if (this.started || this.destroyed) return;
    this.started = true;
    this.enterScene(0, { force: true, noSnap: true });
    this.prewarm();
  }

  next(): void {
    if (this.destroyed) return;
    // 关键词幕在沙幕铺好但尚未揭晓时，phase 同样是 ready，用 revealed 区分
    if (this.current === this.keywordIndex && this.phase === 'ready' && !this.revealed) {
      this.revealKeyword();
      return;
    }
    if (this.current < this.arts.length - 1) this.enterScene(this.current + 1);
  }

  prev(): void {
    if (this.destroyed) return;
    if (this.current > 0) this.enterScene(this.current - 1);
  }

  replay(): void {
    if (this.destroyed) return;
    this.enterScene(0, { force: true });
  }

  /** 跳到指定幕（进度条点击、Home / End 键） */
  goTo(index: number, opts: { force?: boolean } = {}): void {
    if (this.destroyed) return;
    this.enterScene(index, opts);
  }

  /**
   * 运行中切换主题（深浅色 / 主题色）时更新配色上下文：
   * 只重建配色相关的场景缓存与粒子，不改变当前幕、不重播落沙、不把已揭晓的关键词重新盖住。
   */
  setArtContext(ctx: ArtContext): void {
    if (this.destroyed || this.opts.artContext === ctx) return;
    this.opts.artContext = ctx;
    this.applyContextChange();
  }

  private applyContextChange(): void {
    const wasSettled = this.phase === 'ready';
    const wasRevealed = this.revealed;
    for (const t of this.warmTimers) window.clearTimeout(t);
    this.warmTimers.length = 0;
    for (let k = 0; k < this.scenes.length; k++) this.scenes[k] = null;
    this.dust.length = 0;
    this.initMotes();
    this.prevAlpha = 0;
    if (this.current >= 0) {
      this.enterScene(this.current, {
        force: true,
        noSnap: true,
        instant: wasSettled,
        reveal: wasRevealed,
      });
    }
    this.prewarm();
  }

  /** 直接揭晓关键词（「不想刮？直接揭晓」按钮 / 空格 / 右方向键） */
  revealKeyword(): void {
    if (this.destroyed) return;
    if (this.current !== this.keywordIndex || this.phase !== 'ready' || this.revealed) return;
    this.revealed = true;
    this.root.classList.remove('is-scratchable');
    this.spawnDust(150, { cx: this.W / 2, cy: this.H * 0.46, spread: 1.05, speed: 0.9 });
    this.emit();
  }

  /** 停止动画与全部事件监听（组件卸载时调用） */
  dispose(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopLoop();
    window.clearTimeout(this.resizeTimer);
    for (const t of this.warmTimers) window.clearTimeout(t);
    this.warmTimers.length = 0;
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    window.removeEventListener('resize', this.onResizeObserved);
    if (typeof this.reduceMQ.removeEventListener === 'function') {
      this.reduceMQ.removeEventListener('change', this.onReduceChange);
    }
    this.unbindStageInput();
    window.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.root.classList.remove('is-scratchable');
    this.scenes.length = 0;
    this.dust.length = 0;
    this.motes.length = 0;
  }

  /** 供调试 / 自动化测试读取的轻量状态 */
  state(): {
    current: number;
    phase: ScenePhase;
    revealed: boolean;
    grains: number;
    landed: number;
    dust: number;
  } {
    const sc = this.current >= 0 ? this.scenes[this.current] : null;
    return {
      current: this.current,
      phase: this.phase,
      revealed: this.revealed,
      grains: sc ? sc.total : 0,
      landed: sc ? sc.landed.length : 0,
      dust: this.dust.length,
    };
  }

  private emit(): void {
    if (this.destroyed) return;
    this.opts.onState({ current: this.current, phase: this.phase, revealed: this.revealed });
  }

  private isKeyword(i: number): boolean {
    return i >= 0 && i === this.keywordIndex;
  }

  /* ---------- 画布尺寸 ---------- */

  private sizeCanvases(): void {
    this.DPR = Math.min(2, window.devicePixelRatio || 1);
    const r = this.root.getBoundingClientRect();
    this.W = Math.max(320, Math.round(r.width || window.innerWidth));
    this.H = Math.max(480, Math.round(r.height || window.innerHeight));
    for (const c of [this.stageC, this.pileC, this.veilC, this.prevC]) {
      c.width = Math.max(1, Math.round(this.W * this.DPR));
      c.height = Math.max(1, Math.round(this.H * this.DPR));
    }
    for (const c of [this.mainCtx, this.pileCtx, this.veilCtx, this.prevCtx]) {
      c.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);
    }
  }

  /* ---------- 采样 ---------- */

  /** 把某一幕画到离屏画布上并取回像素（w/h 为 CSS 尺寸，dpr 为缩放） */
  private renderTarget(art: ArtEntry, w: number, h: number, dpr: number): ImageData {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * dpr));
    c.height = Math.max(1, Math.round(h * dpr));
    const t = c.getContext('2d', { willReadFrequently: true });
    if (!t) throw new Error('无法创建离屏画布');
    t.scale(dpr, dpr);
    runWithArtContext(this.opts.artContext, () => {
      art.draw(t, { w, h, cx: w / 2, cy: h / 2 });
    });
    return t.getImageData(0, 0, c.width, c.height);
  }

  private shuffleWith<T>(list: T[], rnd: () => number): T[] {
    for (let k = list.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1));
      const tmp = list[k];
      list[k] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  /** 像素采样为沙粒：按 grainSize 网格取色，alpha 越低出现概率越小 */
  private sampleGrains(
    img: ImageData,
    w: number,
    h: number,
    grainSize: number,
    maxGrains: number,
    seed: number,
  ): Grain[] {
    const tw = img.width;
    const th = img.height;
    const d = img.data;
    const cols = Math.max(1, Math.floor(w / grainSize));
    const rows = Math.max(1, Math.floor(h / grainSize));
    const cw = w / cols;
    const ch = h / rows;
    let list: Grain[] = [];
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const ix = Math.min(tw - 1, Math.floor(((col + 0.5) / cols) * tw));
        const iy = Math.min(th - 1, Math.floor(((r + 0.5) / rows) * th));
        const k = (iy * tw + ix) * 4;
        const a = d[k + 3] / 255;
        if (a < 0.2 + Math.random() * 0.24) continue;
        list.push({
          x: (col + 0.5) * cw + (Math.random() - 0.5) * cw * 0.5,
          y: (r + 0.5) * ch + (Math.random() - 0.5) * ch * 0.5,
          r: d[k],
          g: d[k + 1],
          b: d[k + 2],
          a,
          rr: grainSize * 0.4 + Math.random() * grainSize * 0.22,
          ang: Math.random() * TAU,
          alpha: 0.74 + Math.random() * 0.26,
          delay: 0,
          dur: 0.6,
          sx: w / 2,
          sy: -30,
          cx: w / 2,
          cy: h * 0.3,
          ox: 0,
          oy: 0,
          done: false,
        });
      }
    }
    if (list.length > maxGrains) {
      list = this.shuffleWith(list, mulberry32(seed * 13 + 5)).slice(0, maxGrains);
    }
    return list;
  }

  private buildSceneData(i: number): SceneData {
    const art = this.arts[i];
    const img = this.renderTarget(art, this.W, this.H, this.DPR);
    const grains = this.sampleGrains(img, this.W, this.H, art.grainSize, art.maxGrains, art.seed);
    const rnd = mulberry32(art.seed * 31 + 7);
    const env: ArtEnv = { w: this.W, h: this.H, cx: this.W / 2, cy: this.H / 2 };
    runWithArtContext(this.opts.artContext, () => {
      art.plan(grains, rnd, env);
    });
    let endAt = 0;
    for (const g of grains) {
      g.done = false;
      if (g.delay + g.dur > endAt) endAt = g.delay + g.dur;
    }
    return { grains, landed: [], total: grains.length, endAt };
  }

  /** 空闲时逐幕预采样，避免切幕瞬间卡顿（不阻塞当前幕的落沙） */
  private prewarm(): void {
    if (this.destroyed || this.reduced) return;
    let i = 0;
    const step = () => {
      if (this.destroyed) return;
      while (i < this.arts.length) {
        const idx = i++;
        if (idx === this.current || this.scenes[idx]) continue;
        try {
          this.scenes[idx] = this.buildSceneData(idx);
        } catch (err) {
          console.error('[annual-summary] 预采样场景失败', err);
        }
        this.warmTimers.push(window.setTimeout(step, 90));
        return;
      }
    };
    this.warmTimers.push(window.setTimeout(step, 140));
  }

  /** 一粒沙落定：在目标位置盖一枚带朝向的色块 */
  private stampGrain(p: CanvasRenderingContext2D, g: Grain): void {
    const s = g.rr;
    p.save();
    p.translate(g.x, g.y);
    p.rotate(g.ang);
    p.fillStyle = `rgba(${g.r | 0},${g.g | 0},${g.b | 0},${(g.a * g.alpha).toFixed(3)})`;
    p.fillRect(-s, -s * 0.78, s * 2, s * 1.56);
    // 高光：浅色主题用白色提亮柔化，深色主题用冷白
    const hl = this.pal.mode === 'light' ? '255,255,255' : '224,231,255';
    p.fillStyle = `rgba(${hl},${((this.pal.mode === 'light' ? 0.3 : 0.14) * g.a).toFixed(3)})`;
    p.fillRect(-s * 0.62, -s * 0.66, s * 0.72, s * 0.56);
    p.restore();
  }

  /* ---------- 落沙 ---------- */

  private stepRain(dt: number): void {
    if (this.phase !== 'raining') return;
    const sc = this.scenes[this.current];
    if (!sc) return;
    this.sceneT += dt;
    for (const g of sc.grains) {
      if (g.done) continue;
      const p = this.sceneT - g.delay;
      if (p < 0) continue;
      const t = p / g.dur;
      if (t >= 1) {
        g.done = true;
        this.stampGrain(this.pileCtx, g);
        sc.landed.push(g);
        continue;
      }
      // 二次贝塞尔：A(sx,sy) → 控制点 C(cx,cy) → B(x,y)
      const u = 1 - t;
      const x = u * u * g.sx + 2 * u * t * g.cx + t * t * g.x;
      const y = u * u * g.sy + 2 * u * t * g.cy + t * t * g.y;
      const s = g.rr * (0.72 + 0.5 * t);
      const al = (g.a * (0.55 + 0.45 * t)).toFixed(3);
      this.mainCtx.fillStyle = `rgba(${g.r | 0},${g.g | 0},${g.b | 0},${al})`;
      this.mainCtx.fillRect(x - s, y - s * 0.8, s * 2, s * 1.6);
    }
    if (this.sceneT >= sc.endAt + 0.12) this.finishScene();
  }

  private finishScene(): void {
    const i = this.current;
    const kw = this.isKeyword(i);
    // 关键词幕落沙结束后即进入 ready：此时沙幕已铺好、等待刮开或揭晓（revealed 仍为 false）
    this.phase = 'ready';
    this.root.classList.toggle('is-scratchable', kw);
    this.emit();
  }

  /** 直接落定（减少动态效果偏好 / 调试用） */
  private settleAll(sc: SceneData): void {
    for (const g of sc.grains) {
      if (g.done) continue;
      g.done = true;
      this.stampGrain(this.pileCtx, g);
      sc.landed.push(g);
    }
  }

  /* ---------- 扬沙粒子 ---------- */

  private spawnDust(
    n: number,
    o: { cx?: number; cy?: number; spread?: number; speed?: number } = {},
  ): void {
    const cx = o.cx ?? this.W / 2;
    const cy = o.cy ?? this.H * 0.42;
    const spread = o.spread ?? 0.7;
    const speed = o.speed ?? 1;
    for (let k = 0; k < n; k++) {
      if (this.dust.length > MAX_DUST - 1) break;
      const ang = Math.random() * TAU;
      const rad = Math.pow(Math.random(), 0.65) * Math.min(this.W, this.H) * spread * 0.5;
      const x = clamp(cx + Math.cos(ang) * rad * 1.6, -20, this.W + 20);
      const y = clamp(cy + Math.sin(ang) * rad * 0.8, -20, this.H + 20);
      const tone = Math.random();
      const dustCols = this.pal.dust;
      const col = tone < 0.5 ? dustCols[0] : tone < 0.82 ? dustCols[1] : dustCols[2];
      this.dust.push({
        x,
        y,
        vx: (Math.random() - 0.35) * 190 * speed + Math.cos(ang) * 40,
        vy: (Math.random() - 0.5) * 110 * speed - 24,
        life: 0,
        max: 0.75 + Math.random() * 0.95,
        size: 1.1 + Math.random() * 2.6,
        r: col[0],
        g: col[1],
        b: col[2],
        a: 0.22 + Math.random() * 0.42,
        drag: 0.55 + Math.random() * 0.9,
        grav: 18 + Math.random() * 26,
      });
    }
  }

  private updateDust(dt: number): void {
    const c = this.mainCtx;
    for (let k = this.dust.length - 1; k >= 0; k--) {
      const p = this.dust[k];
      p.life += dt;
      if (p.life >= p.max) {
        this.dust.splice(k, 1);
        continue;
      }
      const damp = Math.pow(0.3, dt * p.drag);
      p.vx *= damp;
      p.vy = p.vy * damp + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const kk = p.life / p.max;
      const al = p.a * Math.sin(Math.PI * Math.min(1, kk * 1.12)) * (1 - kk * 0.3);
      if (al <= 0.004) continue;
      c.fillStyle = `rgba(${p.r},${p.g},${p.b},${al.toFixed(3)})`;
      const s = p.size * (1 - kk * 0.35);
      c.fillRect(p.x, p.y, s * 1.7, s * 1.25);
    }
  }

  /* ---------- 环境浮尘 ---------- */

  private initMotes(): void {
    this.motes.length = 0;
    const rnd = mulberry32(4242);
    const n = Math.round(clamp((this.W * this.H) / 26000, 26, 54));
    for (let k = 0; k < n; k++) {
      this.motes.push({
        x: rnd() * this.W,
        y: rnd() * this.H,
        vx: -(6 + rnd() * 18),
        vy: 2 + rnd() * 9,
        s: 0.8 + rnd() * 1.8,
        ph: rnd() * TAU,
        sp: 0.3 + rnd() * 0.6,
        a: 0.05 + rnd() * 0.13,
      });
    }
  }

  private drawMotes(dt: number): void {
    const c = this.mainCtx;
    for (const m of this.motes) {
      m.x += (m.vx + Math.sin(this.clock * m.sp + m.ph) * 7) * dt;
      m.y += (m.vy + Math.cos(this.clock * m.sp * 0.8 + m.ph) * 5) * dt;
      if (m.x < -8) {
        m.x = this.W + 8;
        m.y = Math.random() * this.H;
      }
      if (m.y > this.H + 8) {
        m.y = -8;
        m.x = Math.random() * this.W;
      }
      const tw = 0.6 + 0.4 * Math.sin(this.clock * 1.3 + m.ph);
      c.fillStyle = `rgba(${this.pal.moteRgb},${(m.a * tw).toFixed(3)})`;
      c.fillRect(m.x, m.y, m.s * 1.8, m.s);
    }
  }

  /* ---------- 关键词幕：沙幕与刮除 ---------- */

  private drawVeilTexture(): void {
    const W = this.W;
    const H = this.H;
    const v = this.veilCtx;
    v.save();
    v.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);
    v.clearRect(0, 0, W, H);
    const vv = this.pal.veil;
    const lightMode = this.pal.mode === 'light';
    const g = v.createLinearGradient(0, H * 0.1, W * 0.4, H * 0.95);
    g.addColorStop(0, vv.base[0]);
    g.addColorStop(0.45, vv.base[1]);
    g.addColorStop(0.75, vv.base[2]);
    g.addColorStop(1, vv.base[3]);
    v.fillStyle = g;
    v.fillRect(0, 0, W, H);
    const rnd = mulberry32(7001);
    // 大块明暗起伏（被抹平的平滑表面）
    for (let k = 0; k < 26; k++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const rx = W * (0.12 + rnd() * 0.3);
      const ry = H * (0.03 + rnd() * 0.09);
      const light = rnd() > 0.5;
      v.save();
      v.translate(x, y);
      v.scale(rx, ry);
      const rg = v.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(
        0,
        light
          ? `rgba(${vv.light},${lightMode ? 0.5 : 0.2})`
          : `rgba(${vv.dark},${lightMode ? 0.1 : 0.34})`,
      );
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      v.fillStyle = rg;
      v.beginPath();
      v.arc(0, 0, 1, 0, TAU);
      v.fill();
      v.restore();
    }
    // 被抹平的沙纹
    v.lineCap = 'round';
    for (let k = 0; k < 92; k++) {
      const y0 = H * 0.26 + rnd() * H * 0.66;
      const x0 = rnd() * W * 1.1 - W * 0.05;
      const len = W * (0.06 + rnd() * 0.2);
      v.beginPath();
      v.moveTo(x0, y0);
      v.quadraticCurveTo(x0 + len / 2, y0 + (rnd() - 0.5) * 26, x0 + len, y0 + (rnd() - 0.5) * 14);
      v.strokeStyle =
        rnd() > 0.45
          ? `rgba(${vv.light},${(0.1 + rnd() * 0.2).toFixed(3)})`
          : `rgba(${vv.dark},${(0.05 + rnd() * 0.1).toFixed(3)})`;
      v.lineWidth = 1 + rnd() * 2.2;
      v.stroke();
    }
    // 细沙颗粒
    for (let k = 0; k < 5200; k++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const s = 0.8 + rnd() * 2.2;
      const l = rnd();
      v.fillStyle =
        l > 0.55
          ? `rgba(${vv.grainLight},${(0.08 + rnd() * 0.24).toFixed(3)})`
          : `rgba(${vv.grainDark},${(0.08 + rnd() * 0.2).toFixed(3)})`;
      v.fillRect(x, y, s, s * 0.8);
    }
    // 中央光晕，暗示沙下藏着东西
    const cg = v.createRadialGradient(
      W / 2,
      H * 0.46,
      0,
      W / 2,
      H * 0.46,
      Math.min(W * 0.42, H * 0.4),
    );
    cg.addColorStop(0, vv.halo);
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    v.fillStyle = cg;
    v.fillRect(0, 0, W, H);
    // 上下渐隐
    const vg = v.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, `rgba(${vv.edgeRgb},.6)`);
    vg.addColorStop(0.16, `rgba(${vv.edgeRgb},0)`);
    vg.addColorStop(0.84, `rgba(${vv.edgeRgb},0)`);
    vg.addColorStop(1, `rgba(${vv.edgeRgb},.62)`);
    v.fillStyle = vg;
    v.fillRect(0, 0, W, H);
    v.restore();
    this.resetScratchGrid();
  }

  private resetScratchGrid(): void {
    this.scratchGrid = new Uint8Array(GRID_N * GRID_N);
    this.scratchCells = 0;
  }

  private markScratch(x: number, y: number, r: number): void {
    const cx = (x / this.W) * GRID_N;
    const cy = (y / this.H) * GRID_N;
    const cr = (r / this.W) * GRID_N + 0.9;
    const gy0 = Math.max(0, Math.floor(cy - cr));
    const gy1 = Math.min(GRID_N - 1, Math.floor(cy + cr));
    const gx0 = Math.max(0, Math.floor(cx - cr));
    const gx1 = Math.min(GRID_N - 1, Math.floor(cx + cr));
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        if ((gx - cx) * (gx - cx) + (gy - cy) * (gy - cy) > cr * cr) continue;
        const idx = gy * GRID_N + gx;
        if (!this.scratchGrid[idx]) {
          this.scratchGrid[idx] = 1;
          this.scratchCells++;
        }
      }
    }
  }

  private scratchRadius(): number {
    return Math.max(22, Math.min(this.W, this.H) * 0.044);
  }

  private scratchAt(x: number, y: number): void {
    const rad = this.scratchRadius() * 1.12;
    const v = this.veilCtx;
    v.save();
    v.globalCompositeOperation = 'destination-out';
    v.lineCap = 'round';
    v.lineJoin = 'round';
    // 外圈软边
    v.filter = 'blur(4px)';
    v.strokeStyle = 'rgba(0,0,0,.6)';
    v.lineWidth = rad * 2.4;
    v.beginPath();
    v.moveTo(this.scratchLast.x, this.scratchLast.y);
    v.lineTo(x, y);
    v.stroke();
    // 内圈实心
    v.filter = 'none';
    v.strokeStyle = 'rgba(0,0,0,1)';
    v.lineWidth = rad * 1.72;
    v.beginPath();
    v.moveTo(this.scratchLast.x, this.scratchLast.y);
    v.lineTo(x, y);
    v.stroke();
    v.fillStyle = 'rgba(0,0,0,1)';
    v.beginPath();
    v.arc(x, y, rad * 0.78, 0, TAU);
    v.fill();
    v.restore();
    // 扬起的沙粒
    const dx = x - this.scratchLast.x;
    const dy = y - this.scratchLast.y;
    const n = Math.min(14, Math.max(3, Math.round(Math.hypot(dx, dy) / 5)));
    for (let k = 0; k < n; k++) {
      if (this.dust.length > MAX_DUST - 1) break;
      const px = x + (Math.random() - 0.5) * rad * 1.8;
      const py = y + (Math.random() - 0.5) * rad * 1.8;
      const tone = Math.random();
      const dustCols = this.pal.dust;
      const col = tone < 0.45 ? dustCols[0] : tone < 0.8 ? dustCols[1] : dustCols[2];
      this.dust.push({
        x: px,
        y: py,
        vx: dx * 0.9 + (Math.random() - 0.5) * 150,
        vy: dy * 0.9 - 30 - Math.random() * 90,
        life: 0,
        max: 0.55 + Math.random() * 0.7,
        size: 1.2 + Math.random() * 2.4,
        r: col[0],
        g: col[1],
        b: col[2],
        a: 0.34 + Math.random() * 0.42,
        drag: 1.6 + Math.random() * 1.2,
        grav: 70 + Math.random() * 60,
      });
    }
    this.markScratch(x, y, rad);
    this.scratchLast.x = x;
    this.scratchLast.y = y;
    if (this.scratchCells / (GRID_N * GRID_N) >= SCRATCH_NEED) this.revealKeyword();
  }

  private drawScratchRing(): void {
    if (
      this.current !== this.keywordIndex ||
      this.phase !== 'ready' ||
      this.revealed ||
      !this.scratching
    )
      return;
    const c = this.mainCtx;
    c.save();
    c.strokeStyle = this.pal.ring;
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(this.pointer.x, this.pointer.y, 21, 0, TAU);
    c.stroke();
    c.fillStyle = this.pal.ringDot;
    c.beginPath();
    c.arc(this.pointer.x, this.pointer.y, 2.6, 0, TAU);
    c.fill();
    c.restore();
  }

  /* ---------- 场景切换 ---------- */

  private enterScene(
    i: number,
    opts: { force?: boolean; noSnap?: boolean; instant?: boolean; reveal?: boolean } = {},
  ): void {
    if (this.destroyed || this.arts.length === 0) return;
    i = clamp(Math.round(i), 0, this.arts.length - 1);
    if (i === this.current && !opts.force) return;
    // 当前画面快照 → 转场时快速淡出
    if (this.current >= 0 && !opts.noSnap) {
      this.prevCtx.save();
      this.prevCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.prevCtx.clearRect(0, 0, this.prevC.width, this.prevC.height);
      if (this.W > 0) this.prevCtx.drawImage(this.stageC, 0, 0);
      this.prevCtx.restore();
      this.prevAlpha = 1;
    } else {
      this.prevAlpha = 0;
    }
    this.current = i;
    this.sceneT = 0;
    this.revealed = false;
    this.veilOn = false;
    this.veilAlpha = 0;
    this.scratching = false;

    // 清空沙盘
    const pile = this.pileCtx;
    pile.save();
    pile.setTransform(1, 0, 0, 1, 0, 0);
    pile.clearRect(0, 0, this.pileC.width, this.pileC.height);
    pile.restore();
    const main = this.mainCtx;
    main.save();
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.clearRect(0, 0, this.stageC.width, this.stageC.height);
    main.restore();

    const kw = this.isKeyword(i);
    let sc = this.scenes[i];
    if (!sc) {
      sc = this.scenes[i] = this.buildSceneData(i);
    }
    for (const g of sc.landed) g.done = false;
    sc.landed.length = 0;

    if (kw) {
      this.veilOn = true;
      this.drawVeilTexture();
    }

    if (this.reduced || opts.instant) {
      this.settleAll(sc);
      this.sceneT = sc.endAt;
      if (kw) this.veilAlpha = 1;
      this.finishScene();
      if (kw && opts.reveal) this.revealKeyword();
    } else {
      this.phase = 'raining';
      this.spawnDust(i === 0 ? 110 : 170, {
        cx: this.W / 2,
        cy: this.H * 0.42,
        spread: 0.85,
        speed: 1,
      });
      this.root.classList.remove('is-scratchable');
      this.emit();
    }
  }

  /* ---------- 渲染循环 ---------- */

  private renderFrame(dt: number): void {
    this.clock += dt;
    const main = this.mainCtx;
    main.clearRect(0, 0, this.W, this.H);
    // 上一幕残影
    if (this.prevAlpha > 0) {
      main.save();
      main.globalAlpha = this.prevAlpha * this.prevAlpha;
      main.drawImage(this.prevC, 0, 0, this.W, this.H);
      main.restore();
      this.prevAlpha = Math.max(0, this.prevAlpha - dt / 0.55);
    }
    // 飞行中的沙粒 + 落定盖印
    this.stepRain(dt);
    // 已落定的沙画
    main.drawImage(this.pileC, 0, 0, this.W, this.H);
    // 关键词幕沙幕
    if (this.current === this.keywordIndex && this.veilOn) {
      if (!this.revealed) this.veilAlpha = Math.min(1, this.veilAlpha + dt / 0.65);
      else {
        this.veilAlpha = Math.max(0, this.veilAlpha - dt / 0.95);
        if (this.veilAlpha === 0) this.veilOn = false;
      }
      if (this.veilAlpha > 0) {
        main.save();
        main.globalAlpha = this.veilAlpha;
        main.drawImage(this.veilC, 0, 0, this.W, this.H);
        main.restore();
      }
    }
    this.drawMotes(dt);
    this.updateDust(dt);
    this.drawScratchRing();
  }

  private readonly frame = (now: number): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.renderFrame(dt);
  };

  private startLoop(): void {
    if (this.rafId || this.destroyed) return;
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private stopLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  /* ---------- 输入：刮沙、滚轮、键盘 ---------- */

  private canScratch(): boolean {
    return (
      this.current === this.keywordIndex && this.phase === 'ready' && !this.revealed && this.veilOn
    );
  }

  private updatePointer(e: PointerEvent): void {
    const r = this.root.getBoundingClientRect();
    this.pointer.x = e.clientX - r.left;
    this.pointer.y = e.clientY - r.top;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointer.on = true;
    this.updatePointer(e);
    if (!this.canScratch() || e.button > 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      typeof target.closest === 'function' &&
      target.closest('button, a, input, .no-scratch')
    )
      return;
    this.scratching = true;
    this.scratchLast.x = this.pointer.x;
    this.scratchLast.y = this.pointer.y;
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* 指针捕获失败不影响刮沙 */
    }
    this.scratchAt(this.pointer.x, this.pointer.y);
    e.preventDefault();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    this.pointer.on = true;
    this.updatePointer(e);
    if (this.scratching && this.canScratch()) this.scratchAt(this.pointer.x, this.pointer.y);
  };

  private readonly onPointerEnd = (e: PointerEvent): void => {
    this.scratching = false;
    if (e) {
      try {
        this.root.releasePointerCapture(e.pointerId);
      } catch {
        /* 已释放则忽略 */
      }
    }
  };

  private readonly onPointerLeave = (): void => {
    this.pointer.on = false;
  };

  private readonly onWindowBlur = (): void => {
    this.scratching = false;
    this.pointer.on = false;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (this.scratching) return; // 刮沙期间不抢滚轮
    e.preventDefault();
    const now = performance.now();
    if (now < this.wheelLock) return;
    this.wheelAcc += e.deltaY;
    if (Math.abs(this.wheelAcc) >= 36) {
      const dir = this.wheelAcc > 0 ? 1 : -1;
      this.wheelAcc = 0;
      this.wheelLock = now + 750;
      if (dir > 0) this.next();
      else this.prev();
    }
  };

  private bindStageInput(): void {
    this.root.style.touchAction = 'none';
    this.root.addEventListener('pointerdown', this.onPointerDown);
    this.root.addEventListener('pointermove', this.onPointerMove);
    this.root.addEventListener('pointerup', this.onPointerEnd);
    this.root.addEventListener('pointercancel', this.onPointerEnd);
    this.root.addEventListener('pointerleave', this.onPointerLeave);
    this.root.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('blur', this.onWindowBlur);
  }

  private unbindStageInput(): void {
    this.root.removeEventListener('pointerdown', this.onPointerDown);
    this.root.removeEventListener('pointermove', this.onPointerMove);
    this.root.removeEventListener('pointerup', this.onPointerEnd);
    this.root.removeEventListener('pointercancel', this.onPointerEnd);
    this.root.removeEventListener('pointerleave', this.onPointerLeave);
    this.root.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('blur', this.onWindowBlur);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.destroyed || e.defaultPrevented) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    const tag = (target && target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (target && target.isContentEditable)) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.prev();
    } else if (e.key === ' ' || e.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      e.preventDefault();
      this.next();
    } else if (e.key === 'Home') {
      e.preventDefault();
      this.goTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      this.goTo(this.arts.length - 1);
    }
  };

  private bindKeyboard(): void {
    window.addEventListener('keydown', this.onKeyDown);
  }

  /* ---------- 尺寸变化与可见性 ---------- */

  private readonly onResizeObserved = (): void => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => {
      if (this.destroyed) return;
      const r = this.root.getBoundingClientRect();
      const w = Math.max(320, Math.round(r.width || window.innerWidth));
      const h = Math.max(480, Math.round(r.height || window.innerHeight));
      if (w === this.W && h === this.H) return;
      // 尺寸变化不应该让已经落定的画面重播落沙，也不应该把已揭晓的关键词重新盖上沙幕
      const wasSettled = this.phase === 'ready';
      const wasRevealed = this.revealed;
      // 先暂停预采样任务，重建尺寸与场景缓存
      for (const t of this.warmTimers) window.clearTimeout(t);
      this.warmTimers.length = 0;
      this.sizeCanvases();
      for (let k = 0; k < this.scenes.length; k++) this.scenes[k] = null;
      this.initMotes();
      this.prevAlpha = 0;
      if (this.current >= 0) {
        this.enterScene(this.current, {
          force: true,
          noSnap: true,
          instant: wasSettled,
          reveal: wasRevealed,
        });
      }
      this.prewarm();
    }, 180);
  };

  private bindResize(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResizeObserved);
      this.resizeObserver.observe(this.root);
    } else {
      window.addEventListener('resize', this.onResizeObserved);
    }
  }

  private readonly onVisibilityChange = (): void => {
    if (this.destroyed) return;
    if (document.hidden) this.stopLoop();
    else if (this.current >= 0) this.startLoop();
  };

  private bindVisibility(): void {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }
}

/** 根据数据过滤出实际要播放的幕：没有会议 / 阅读 / AI 对话时跳过「另一面」 */
export function selectAnnualArts(includeSide: boolean): ArtEntry[] {
  return ANNUAL_ART.filter((a) => includeSide || a.kind !== 'side');
}
