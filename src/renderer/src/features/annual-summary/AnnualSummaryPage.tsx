/**
 * 年度总结 · 沙画页面
 *
 * 职责：
 * 1. 通过 `window.api.annual.getSummary` 读取本年度聚合数据（加载 / 出错 / 留白三态）
 * 2. 把 payload 本地化为画面模型（分类名、关键词、金句、chips 跟随界面语言）
 * 3. 挂载 `SandEngine` 并把引擎状态映射到九幕 DOM 文案层
 * 4. 终章导出 1080×1920 海报；屏幕阅读器播报切幕 / 揭晓 / 导出结果
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { AnnualSummaryPayload } from '../../../../shared/annual';
import { isBlankAnnual, resolveAnnualYear } from '../../../../shared/annual';
import { useI18n } from '../../stores/languageStore';
import StarTunnelLoading from '../../components/StarTunnelLoading';
import { AnnualScenes } from './AnnualScenes';
import { getAnnualCopy, type AnnualCopy } from './copy';
import { SandEngine, selectAnnualArts } from './engine';
import { buildAnnualView, hasSideData, type AnnualViewModel } from './model';
import { createAnnualMusic, type AnnualMusic } from './music';
import {
  buildAnnualPalette,
  detectAnnualDarkMode,
  readAnnualThemeTokens,
  type AnnualThemeTokens,
} from './palette';
import { buildPosterCanvas } from './poster';
import type { AnnualLang, ArtContext, EngineViewState } from './types';
import './annual-summary.css';

type LoadPhase = 'loading' | 'error' | 'ready';

const INITIAL_VIEW: EngineViewState = { current: 0, phase: 'raining', revealed: false };

// 缓存命中时读取几乎瞬时完成，至少展示一小段隧道加载，避免动画只闪一帧
const MIN_LOADING_MS = 420;

interface AnnualTheme {
  dark: boolean;
  tokens: AnnualThemeTokens;
}

function readAnnualTheme(): AnnualTheme {
  return { dark: detectAnnualDarkMode(), tokens: readAnnualThemeTokens() };
}

function sameTokens(a: AnnualThemeTokens, b: AnnualThemeTokens): boolean {
  return (Object.keys(a) as (keyof AnnualThemeTokens)[]).every((key) => a[key] === b[key]);
}

/**
 * 跟随应用主题（深浅色 / 主题色）实时取色：
 * 沙画配色在每次进入页面时读取一次，并在 <html> 的主题属性变化时刷新，
 * 这样切换主题色后无需刷新页面即可让画布与海报同时换色。
 */
function useAnnualTheme(): AnnualTheme {
  const [theme, setTheme] = useState<AnnualTheme>(readAnnualTheme);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => {
      const next = readAnnualTheme();
      setTheme((prev) =>
        prev.dark === next.dark && sameTokens(prev.tokens, next.tokens) ? prev : next,
      );
    };
    const observer = new MutationObserver(sync);
    observer.observe(el, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-accent', 'style'],
    });
    // 首次挂载后补读一次，覆盖「读取主题 → 订阅变化」之间发生的切换
    sync();
    return () => observer.disconnect();
  }, []);
  return theme;
}

/* ========================================================================== */
/* 数据加载                                                                   */
/* ========================================================================== */

/**
 * 解析页面级「查看哪一年」：
 * - 合法 `?year=YYYY`（2000–2100）优先，未来年份收敛到当前年（与主进程一致）
 * - 缺省或非法值交给共享的 `resolveAnnualYear(now)`：1–11 月看上一年，12 月看当年
 */
export function resolvePageYear(rawYear: string | null, now: Date = new Date()): number {
  const nowYear = now.getFullYear();
  if (rawYear && /^\d{4}$/.test(rawYear)) {
    const parsed = Number(rawYear);
    if (parsed >= 2000 && parsed <= 2100) return Math.min(parsed, nowYear);
  }
  return resolveAnnualYear(now);
}

export default function AnnualSummaryPage() {
  const [searchParams] = useSearchParams();
  const rawYear = searchParams.get('year');
  const year = useMemo(() => resolvePageYear(rawYear), [rawYear]);
  // 以年份作为 key：切换 ?year= 时重新走一遍加载态，避免短暂展示上一年数据
  return <AnnualSummaryContent key={year} year={year} />;
}

function AnnualSummaryContent({ year }: { year: number }) {
  const navigate = useNavigate();
  const { resolvedLanguage } = useI18n();
  const lang: AnnualLang = resolvedLanguage === 'en' ? 'en' : 'zh';
  const copy = useMemo(() => getAnnualCopy(lang), [lang]);
  const theme = useAnnualTheme();

  const [phase, setPhase] = useState<LoadPhase>('loading');
  const [payload, setPayload] = useState<AnnualSummaryPayload | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestSeq = useRef(0);

  useEffect(() => {
    const seq = ++requestSeq.current;
    let alive = true;
    let timer: number | undefined;
    let finishWait: (() => void) | undefined;
    const startedAt = Date.now();

    (async () => {
      try {
        const data = await window.api.annual.getSummary({ year, refresh: reloadToken > 0 });
        if (!alive || seq !== requestSeq.current) return;
        const remaining = MIN_LOADING_MS - (Date.now() - startedAt);
        if (remaining > 0) {
          await new Promise<void>((resolve) => {
            finishWait = resolve;
            timer = window.setTimeout(resolve, remaining);
          });
        }
        if (!alive || seq !== requestSeq.current) return;
        setPayload(data);
        setPhase('ready');
      } catch (err) {
        if (!alive || seq !== requestSeq.current) return;
        console.error('读取年度总结失败:', err);
        setPhase('error');
      }
    })();

    return () => {
      alive = false;
      if (timer !== undefined) window.clearTimeout(timer);
      finishWait?.();
    };
  }, [year, reloadToken]);

  const retry = useCallback(() => {
    setPhase('loading');
    setReloadToken((t) => t + 1);
  }, []);

  const goWorklog = useCallback(() => {
    navigate('/worklog');
  }, [navigate]);

  // 返回上一页；若没有站内历史（直接打开该路由）则回到工作日志
  const goBack = useCallback(() => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/worklog');
  }, [navigate]);

  if (phase === 'loading') {
    return (
      <div className="as-page">
        <StarTunnelLoading
          theme={theme.dark ? 'dark' : 'light'}
          lang={lang}
          kicker={copy.blank.kicker(year)}
          message={copy.state.loading}
        />
      </div>
    );
  }

  if (phase === 'error' || !payload) {
    return (
      <div className="as-page">
        <div
          className="annual-sand as-state"
          data-theme={theme.dark ? 'dark' : 'light'}
          lang={lang}
          data-state="error"
          role="alert"
        >
          <div className="as-state-inner">
            <p className="as-state-kicker">{copy.blank.kicker(year)}</p>
            <h1 className="as-state-title">{copy.state.errorTitle}</h1>
            <p className="as-state-body">{copy.state.errorBody}</p>
            <div className="as-state-actions">
              <button type="button" className="as-btn as-btn-primary" onClick={retry}>
                {copy.state.retry}
              </button>
              <button type="button" className="as-btn as-btn-ghost" onClick={goBack}>
                {copy.back}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isBlankAnnual(payload)) {
    return (
      <div className="as-page">
        <div
          className="annual-sand as-state"
          data-theme={theme.dark ? 'dark' : 'light'}
          lang={lang}
          data-state="blank"
        >
          <div className="as-state-inner">
            <p className="as-state-kicker">{copy.blank.kicker(year)}</p>
            <h1 className="as-state-title">{copy.blank.title}</h1>
            <p className="as-state-body">{copy.blank.body}</p>
            <div className="as-state-actions">
              <button type="button" className="as-btn as-btn-primary" onClick={goWorklog}>
                {copy.blank.action}
              </button>
              <button type="button" className="as-btn as-btn-ghost" onClick={retry}>
                {copy.blank.replay}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="as-page">
      <SandPlayer
        key={lang}
        payload={payload}
        lang={lang}
        copy={copy}
        theme={theme}
        onBack={goBack}
      />
    </div>
  );
}

/* ========================================================================== */
/* 沙画播放器                                                                 */
/* ========================================================================== */

interface SandPlayerProps {
  payload: AnnualSummaryPayload;
  lang: AnnualLang;
  copy: AnnualCopy;
  theme: AnnualTheme;
  onBack: () => void;
}

function SandPlayer({ payload, lang, copy, theme, onBack }: SandPlayerProps) {
  const model = useMemo<AnnualViewModel>(() => buildAnnualView(payload, lang), [payload, lang]);
  const arts = useMemo(() => selectAnnualArts(hasSideData(model.data)), [model.data]);
  const palette = useMemo(
    () => buildAnnualPalette(theme.dark ? 'dark' : 'light', theme.tokens),
    [theme],
  );
  const artContext = useMemo<ArtContext>(
    () => ({
      data: model.data,
      year: model.yearInfo,
      fmt: model.fmt,
      finalePhrase: copy.poster.footerBig,
      lang,
      palette,
      tokens: theme.tokens,
    }),
    [model, copy, lang, palette, theme.tokens],
  );

  const [view, setView] = useState<EngineViewState>(INITIAL_VIEW);
  const [musicOn, setMusicOn] = useState(false);
  const [posterBusy, setPosterBusy] = useState(false);
  const posterBusyRef = useRef(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef(0);
  const announceTimer = useRef(0);
  const aliveRef = useRef(true);
  const musicRef = useRef<AnnualMusic | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SandEngine | null>(null);
  const liveRef = useRef<HTMLDivElement | null>(null);
  const prevViewRef = useRef<EngineViewState>({ current: -1, phase: 'idle', revealed: false });
  // 主题切换只更新配色上下文，不重建引擎（否则会回到封面并重播）
  const artContextRef = useRef(artContext);

  /* ---------- 背景音乐生命周期 ---------- */

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      musicRef.current?.dispose();
      musicRef.current = null;
    };
  }, []);

  const getMusic = useCallback((): AnnualMusic => {
    if (!musicRef.current) musicRef.current = createAnnualMusic();
    return musicRef.current;
  }, []);

  const handleToggleMusic = useCallback(() => {
    void getMusic()
      .toggle()
      .then((on) => {
        if (aliveRef.current) setMusicOn(on);
      });
  }, [getMusic]);

  /* ---------- 引擎生命周期 ---------- */

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    let engine: SandEngine | null = null;
    try {
      engine = new SandEngine({
        root,
        canvas,
        arts,
        artContext: artContextRef.current,
        onState: (next) => setView(next),
      });
      engineRef.current = engine;
      engine.start();
    } catch (err) {
      console.error('初始化沙画引擎失败:', err);
      // 下一帧再降级到静态视图，避免在 effect 内同步触发重渲染
      window.setTimeout(() => setView({ current: 0, phase: 'ready', revealed: false }), 0);
    }
    return () => {
      engine?.dispose();
      if (engineRef.current === engine) engineRef.current = null;
    };
    // 仅当幕列表（是否存在「另一面」）变化时才重建引擎；配色变化走 setArtContext
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arts]);

  useEffect(() => {
    artContextRef.current = artContext;
    engineRef.current?.setArtContext(artContext);
  }, [artContext]);

  /* ---------- 轻提示与播报 ---------- */

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimer.current);
      window.clearTimeout(announceTimer.current);
    };
  }, []);

  const announce = useCallback((text: string) => {
    const el = liveRef.current;
    if (!el) return;
    window.clearTimeout(announceTimer.current);
    el.textContent = '';
    // 先清空再写入，保证同一句提示也能被重复播报
    announceTimer.current = window.setTimeout(() => {
      if (liveRef.current === el) el.textContent = text;
    }, 40);
  }, []);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  // 切幕 / 沙幕就绪 / 关键词揭晓时更新 aria-live
  useEffect(() => {
    const prev = prevViewRef.current;
    prevViewRef.current = view;
    if (view.current < 0 || view.current >= arts.length) return;
    const kind = arts[view.current].kind;
    if (view.current !== prev.current) {
      if (view.current === 0) announce(copy.cover.kicker(model.data.year));
      else announce(copy.sceneAnnounce(view.current, copy.sceneNames[kind]));
      return;
    }
    if (kind !== 'keyword') return;
    if (view.revealed && !prev.revealed) {
      const primary = model.data.keywords[0];
      announce(
        copy.a11y.keywordReveal(
          primary?.label ?? model.data.persona.keyword,
          primary?.meaning ?? model.data.persona.meaning,
        ),
      );
    } else if (view.phase === 'ready' && !view.revealed && prev.phase !== 'ready') {
      announce(copy.a11y.veilReady);
    }
  }, [view, arts, copy, model, announce]);

  /* ---------- 操作回调 ---------- */

  const handleStart = useCallback(() => {
    // 背景音乐必须由用户手势启动：开始按钮就是这场沙画的「开场手势」
    void getMusic()
      .enable()
      .then((on) => {
        if (aliveRef.current) setMusicOn(on);
      });
    engineRef.current?.next();
  }, [getMusic]);

  const handleNext = useCallback(() => {
    if (musicOn) musicRef.current?.accent(0.8);
    engineRef.current?.next();
  }, [musicOn]);

  const handlePrev = useCallback(() => {
    if (musicOn) musicRef.current?.accent(0.8);
    engineRef.current?.prev();
  }, [musicOn]);

  const handleGoTo = useCallback(
    (index: number) => {
      if (musicOn) musicRef.current?.accent(0.8);
      engineRef.current?.goTo(index);
    },
    [musicOn],
  );

  const handleReveal = useCallback(() => {
    if (musicOn) musicRef.current?.accent(1.2);
    engineRef.current?.revealKeyword();
  }, [musicOn]);

  const handleReplay = useCallback(() => {
    engineRef.current?.replay();
  }, []);

  /* ---------- 海报导出 ---------- */

  const handlePoster = useCallback(async () => {
    if (posterBusyRef.current) return;
    posterBusyRef.current = true;
    setPosterBusy(true);
    try {
      // 让按钮的忙碌态先绘制一帧，再开始同步采样与绘制
      await new Promise<void>((resolve) => window.setTimeout(resolve, 40));
      const canvas = buildPosterCanvas({ model, copy, artContext, tokens: theme.tokens });
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('海报导出为空');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = copy.poster.fileName(model.data.year);
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      // 下载由浏览器接管后再回收 URL，避免部分环境还没开始读就失效
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast(copy.toast.posterSuccess);
      announce(copy.a11y.posterSaved);
    } catch (err) {
      console.error('年度总结海报生成失败:', err);
      showToast(copy.toast.posterFail);
      announce(copy.a11y.posterFailed);
    } finally {
      posterBusyRef.current = false;
      setPosterBusy(false);
    }
  }, [announce, artContext, copy, model, showToast, theme.tokens]);

  return (
    <div
      ref={rootRef}
      className="annual-sand"
      data-theme={theme.dark ? 'dark' : 'light'}
      lang={lang}
      data-year={model.data.year}
    >
      <div className="as-stage-bg" aria-hidden="true" />
      <canvas ref={canvasRef} className="as-stage" aria-hidden="true" />
      <div className="as-stage-light" aria-hidden="true" />
      <div className="as-grain" aria-hidden="true" />
      <AnnualScenes
        view={view}
        model={model}
        copy={copy}
        lang={lang}
        arts={arts}
        toast={toast}
        posterBusy={posterBusy}
        musicOn={musicOn}
        onToggleMusic={handleToggleMusic}
        onBack={onBack}
        onStart={handleStart}
        onNext={handleNext}
        onPrev={handlePrev}
        onGoTo={handleGoTo}
        onReveal={handleReveal}
        onReplay={handleReplay}
        onPoster={handlePoster}
      />
      <div ref={liveRef} className="as-sr-only" aria-live="polite" aria-atomic="true" />
    </div>
  );
}
