/**
 * 年度总结 · 九幕 DOM 文案层
 *
 * 全部幕常驻 DOM，仅当前幕带 `is-visible` 并对其它幕设 `inert`，
 * 这样交叉淡入无需重建节点，同时键盘焦点不会落进不可见的幕里。
 */
import type { AnnualCopy, CaptionToken } from './copy';
import type { AnnualViewModel } from './model';
import type { AnnualLang, ArtEntry, ArtKind, EngineViewState } from './types';
import { pad2 } from './utils';

export interface AnnualScenesProps {
  view: EngineViewState;
  model: AnnualViewModel;
  copy: AnnualCopy;
  lang: AnnualLang;
  arts: ArtEntry[];
  toast: string | null;
  posterBusy: boolean;
  musicOn: boolean;
  onToggleMusic: () => void;
  onBack: () => void;
  onStart: () => void;
  onNext: () => void;
  onPrev: () => void;
  onGoTo: (index: number) => void;
  onReveal: () => void;
  onReplay: () => void;
  onPoster: () => void;
}

function ChevronLeft() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14.5 5.5 8 12l6.5 6.5" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9.5 5.5 16 12l-6.5 6.5" />
    </svg>
  );
}

/** 刮沙提示里的小手图标 */
function HandIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 11.5V5.8a1.4 1.4 0 0 1 2.8 0v4.9" />
      <path d="M11.8 10V4.6a1.4 1.4 0 0 1 2.8 0V10" />
      <path d="M14.6 10.4V6.2a1.4 1.4 0 0 1 2.8 0v7.2" />
      <path d="M9 11.2 7.3 9.6a1.5 1.5 0 0 0-2.2 2l3.4 4.8A4 4 0 0 0 11.7 18h3.1a2.6 2.6 0 0 0 2.6-2.6v-2" />
    </svg>
  );
}

/** 行内富文本片段：普通文字 / 加粗 / 高亮 */
function Caption({ tokens }: { tokens: CaptionToken[] }) {
  return (
    <>
      {tokens.map((tok, i) => {
        if (typeof tok === 'string') return <span key={i}>{tok}</span>;
        if ('b' in tok) return <b key={i}>{tok.b}</b>;
        return (
          <span className="as-up" key={i}>
            {tok.up}
          </span>
        );
      })}
    </>
  );
}

function StatInline({ value, label }: { value: string; label: string }) {
  return (
    <div className="as-stat-inline">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

export function AnnualScenes(props: AnnualScenesProps) {
  const { view, model, copy, lang, arts, toast, posterBusy } = props;
  const { data, yearInfo, fmt } = model;
  const current = view.current;
  const currentKind: ArtKind | null =
    current >= 0 && current < arts.length ? arts[current].kind : null;
  const sceneName = (kind: ArtKind) => copy.sceneNames[kind];

  /** 每一幕的 DOM 内容 */
  const renderSceneBody = (kind: ArtKind, visible: boolean) => {
    switch (kind) {
      case 'cover':
        return (
          <>
            <div className="as-ui-top is-cover">
              <p className="as-kicker">{copy.cover.kicker(data.year)}</p>
              <h1 className="as-cover-title">{copy.cover.title}</h1>
              <p className="as-lede">{copy.cover.lede}</p>
            </div>
            <div className="as-ui-bottom">
              <button
                type="button"
                className="as-btn as-btn-primary as-btn-lg"
                onClick={props.onStart}
              >
                {copy.cover.start}
              </button>
              <p className="as-hint">{copy.cover.hint(arts.length)}</p>
            </div>
          </>
        );

      case 'logs': {
        const delta = data.logs.deltaPct === null ? null : Math.round(data.logs.deltaPct);
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.logs.kicker}</p>
              <h2 className="as-title">
                {copy.logs.titleMain}
                <span className="as-thin">{copy.logs.titleThin}</span>
              </h2>
            </div>
            <div className="as-ui-bottom">
              <p className="as-caption">
                <Caption
                  tokens={copy.logs.caption({
                    total: fmt(data.logs.total),
                    avg: fmt(data.logs.avgPerActiveDay),
                    delta,
                  })}
                />
              </p>
            </div>
          </>
        );
      }

      case 'months': {
        // peakMonth 为主进程下发的 0-based 月份下标
        const peakIdx = Math.min(11, Math.max(0, Math.round(data.peakMonth)));
        const peakName = copy.monthLong[peakIdx] ?? '';
        const peakCount = data.monthly[peakIdx] ?? 0;
        const busyMonths = data.monthly.filter((v) => v > 100).length;
        // 沙丘绘图区为横向 15%–85%，12 等分后峰值柱中心即标签的水平位置
        const peakLeft = `${15 + (70 / 12) * (peakIdx + 0.5)}%`;
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.months.kicker}</p>
              <h2 className="as-title">
                {copy.months.titleMain(peakName)}
                <span className="as-thin">{copy.months.titleThin}</span>
              </h2>
            </div>
            <div className="as-peak-tag" style={{ left: peakLeft }}>
              {copy.months.peakTag(peakName, fmt(peakCount))}
            </div>
            <div className="as-months-row" aria-hidden="true">
              {copy.monthShort.map((name, i) => (
                <span key={name} className={i === peakIdx ? 'is-peak' : undefined}>
                  {name}
                </span>
              ))}
            </div>
            <div className="as-ui-bottom">
              <p className="as-caption">
                <Caption tokens={copy.months.caption({ busyMonths, peakName })} />
              </p>
            </div>
          </>
        );
      }

      case 'categories': {
        const cats = data.categories.slice(0, 5);
        const top = cats.length > 0 ? cats[0] : null;
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.categories.kicker}</p>
              <h2 className="as-title">
                {copy.categories.titleMain}
                <span className="as-thin">{copy.categories.titleThin}</span>
              </h2>
            </div>
            {top && (
              <div className="as-pile-tag" aria-hidden="true">
                {copy.categories.pileTag(top.name, Math.round(top.share))}
              </div>
            )}
            <div className="as-piles-row">
              {cats.map((cat, i) => (
                <div
                  key={`${cat.name}-${i}`}
                  className={`as-pile-label${i === 0 ? ' is-top' : ''}`}
                >
                  <span className="name" title={cat.name}>
                    {cat.name}
                  </span>
                  <span className="pct">{Math.round(cat.share)}%</span>
                </div>
              ))}
            </div>
            {top && (
              <div className="as-ui-bottom">
                <p className="as-caption">
                  <Caption
                    tokens={copy.categories.caption({
                      name: top.name,
                      share: Math.round(top.share),
                    })}
                  />
                </p>
              </div>
            )}
          </>
        );
      }

      case 'streak': {
        const hasStreak =
          yearInfo.longest >= 2 &&
          yearInfo.longestStart <= yearInfo.longestEnd &&
          !!yearInfo.longestFrom &&
          !!yearInfo.longestTo;
        const hasBest = yearInfo.bestLogs > 0 && yearInfo.bestDayI >= 0;
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.streak.kicker}</p>
              <h2 className="as-title">
                {copy.streak.titleMain}
                <span className="as-thin">{copy.streak.titleThin}</span>
              </h2>
            </div>
            <div className="as-ui-bottom">
              <div className="as-stat-row">
                <StatInline value={fmt(yearInfo.activeDays)} label={copy.streak.statActive} />
                <StatInline value={fmt(yearInfo.longest)} label={copy.streak.statLongest} />
                <StatInline value={fmt(yearInfo.bestLogs)} label={copy.streak.statBest} />
              </div>
              <p className="as-hint">
                {copy.streak.hint({
                  hasStreak,
                  longest: yearInfo.longest,
                  from: yearInfo.longestFrom,
                  to: yearInfo.longestTo,
                  hasBest,
                  bestLabel: yearInfo.bestDayLabel,
                  bestLogs: yearInfo.bestLogs,
                })}
              </p>
            </div>
          </>
        );
      }

      case 'tasks': {
        const rate = Math.min(100, Math.max(0, Math.round(data.tasks.rate)));
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.tasks.kicker}</p>
              <h2 className="as-title">
                {copy.tasks.titleMain}
                <span className="as-thin">{copy.tasks.titleThin}</span>
              </h2>
            </div>
            <div className="as-ui-bottom">
              <div className="as-stat-row">
                <StatInline value={fmt(data.tasks.completed)} label={copy.tasks.statCompleted} />
                <StatInline value={fmt(data.tasks.created)} label={copy.tasks.statCreated} />
                <StatInline value={fmt(data.tasks.inProgress)} label={copy.tasks.statInProgress} />
              </div>
              <p className="as-hint">{copy.tasks.hint({ created: data.tasks.created, rate })}</p>
            </div>
          </>
        );
      }

      case 'side': {
        const values = [data.side.meetings, data.side.readArticles, data.side.aiChats];
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.side.kicker}</p>
              <h2 className="as-title">
                {copy.side.titleMain}
                <span className="as-thin">{copy.side.titleThin}</span>
              </h2>
            </div>
            <div className="as-medals-row">
              {values.map((value, i) => (
                <div className="as-medal-metric" key={copy.side.medalLabels[i]}>
                  <strong>{fmt(value)}</strong>
                  <span>{copy.side.medalLabels[i]}</span>
                </div>
              ))}
            </div>
            <div className="as-ui-bottom">
              <p className="as-caption">{copy.side.caption}</p>
            </div>
          </>
        );
      }

      case 'keyword': {
        const isScratchReady = visible && view.phase === 'ready' && !view.revealed;
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.keyword.kicker}</p>
              <h2 className="as-title">
                {copy.keyword.titleMain}
                <span className="as-thin">{copy.keyword.titleThin(data.year)}</span>
              </h2>
            </div>
            <div className="as-for-before">
              <div className="as-scratch-hint">
                <div className="as-scratch-pill">
                  <HandIcon />
                  <span>{copy.keyword.scratchPill}</span>
                </div>
                <button
                  type="button"
                  className="as-link-btn"
                  onClick={props.onReveal}
                  tabIndex={isScratchReady ? 0 : -1}
                  aria-hidden={!isScratchReady}
                >
                  {copy.keyword.skipReveal}
                </button>
              </div>
            </div>
            <div className="as-for-after">
              <div className="as-ui-bottom as-post-reveal">
                {data.keywords.length > 1 && (
                  <div className="as-keyword-pills">
                    {data.keywords.slice(1).map((kw) => (
                      <span className="as-kw-pill" data-tone={kw.tone} key={kw.id}>
                        {kw.label}
                      </span>
                    ))}
                  </div>
                )}
                <div className="as-chips">
                  {data.persona.chips.map((chip) => (
                    <span className="as-chip" key={chip}>
                      {chip}
                    </span>
                  ))}
                </div>
                <p className="as-keyword-meaning">
                  {copy.poster.meaningEnvelope(data.keywords[0]?.meaning ?? data.persona.meaning)}
                </p>
                <button type="button" className="as-btn as-btn-primary" onClick={props.onNext}>
                  {copy.keyword.nextFinale}
                </button>
              </div>
            </div>
          </>
        );
      }

      case 'finale': {
        const delta = data.logs.deltaPct === null ? null : Math.round(data.logs.deltaPct);
        return (
          <>
            <div className="as-ui-top">
              <p className="as-kicker">{copy.finale.kicker(data.year)}</p>
            </div>
            <div className="as-ui-bottom as-finale">
              <div className="as-finale-panel">
                <div className="as-finale-stats">
                  <StatInline value={fmt(data.logs.total)} label={copy.finale.statLogs} />
                  <StatInline value={fmt(data.logs.activeDays)} label={copy.finale.statActive} />
                  <StatInline value={fmt(data.tasks.completed)} label={copy.finale.statCompleted} />
                  <StatInline
                    value={
                      delta === null
                        ? copy.finale.deltaEmptyValue
                        : `${delta >= 0 ? '+' : ''}${delta}%`
                    }
                    label={delta === null ? copy.finale.deltaEmptyLabel : copy.finale.statDelta}
                  />
                </div>
                <div className="as-finale-actions">
                  <button
                    type="button"
                    className="as-btn as-btn-primary"
                    onClick={props.onPoster}
                    disabled={posterBusy}
                    aria-busy={posterBusy || undefined}
                  >
                    {copy.finale.savePoster}
                  </button>
                  <button type="button" className="as-btn as-btn-ghost" onClick={props.onReplay}>
                    {copy.finale.replay}
                  </button>
                </div>
              </div>
            </div>
          </>
        );
      }
    }
  };

  const isLast = current === arts.length - 1;
  const isCover = current === 0;
  const isKeywordVeil = currentKind === 'keyword' && view.phase === 'ready' && !view.revealed;

  return (
    <>
      {/* 顶栏：品牌、进度段、计数器 */}
      <header className="as-topbar">
        <div className="as-topbar-left">
          <button type="button" className="as-back" onClick={props.onBack}>
            <ChevronLeft />
            <span>{copy.back}</span>
          </button>
          <div className="as-brand">
            <span className="as-brand-mark" aria-hidden="true" />
            <span className="as-brand-name">JotMe</span>
            <span className="as-brand-sub">{copy.brandSub}</span>
            <span className="as-brand-year">{data.year}</span>
          </div>
        </div>
        <nav className="as-progress" aria-label={copy.progressAria}>
          {arts.map((art, i) => (
            <button
              key={art.kind}
              type="button"
              className={`as-seg${i === current ? ' is-active' : ''}${i < current ? ' is-done' : ''}`}
              aria-label={copy.progressLabel(i, sceneName(art.kind))}
              aria-current={i === current ? 'step' : undefined}
              onClick={() => props.onGoTo(i)}
            />
          ))}
        </nav>
        <div className="as-topbar-right">
          <button
            type="button"
            className={`as-music${props.musicOn ? ' is-playing' : ''}`}
            aria-label={copy.musicToggle(props.musicOn)}
            aria-pressed={props.musicOn}
            title={copy.musicToggle(props.musicOn)}
            onClick={props.onToggleMusic}
          >
            <span className="as-eq" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="as-music-label">{copy.musicLabel}</span>
          </button>
          <div className="as-counter" aria-hidden="true">
            <span>{pad2(Math.max(0, current + 1))}</span> / {pad2(arts.length)}
          </div>
        </div>
      </header>

      {/* 九幕文案层 */}
      <div className="as-ui-layer">
        {arts.map((art, i) => {
          const visible = i === current;
          const isKw = art.kind === 'keyword';
          const sceneClass = [
            'as-scene',
            visible ? 'is-visible' : '',
            isKw && visible && view.phase === 'ready' && !view.revealed ? 'is-ready' : '',
            isKw && visible && view.revealed ? 'is-revealed' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <section
              key={art.kind}
              className={sceneClass}
              data-kind={art.kind}
              aria-label={sceneName(art.kind)}
              aria-hidden={!visible}
              inert={!visible}
            >
              {renderSceneBody(art.kind, visible)}
            </section>
          );
        })}
      </div>

      {/* 底部翻页与键位提示 */}
      <div
        className={`as-controls${current <= 0 ? ' is-hidden' : ''}${isLast ? ' is-last' : ''}`}
        // 封面幕的翻页按钮只是视觉隐藏；加 inert 防止被 Tab 聚焦后回车误触发
        inert={isCover || undefined}
      >
        <button
          type="button"
          className="as-nav-btn"
          onClick={props.onPrev}
          disabled={current <= 0}
          aria-label={copy.prev}
        >
          <ChevronLeft />
        </button>
        <button
          type="button"
          className="as-nav-btn"
          onClick={props.onNext}
          aria-label={isKeywordVeil ? copy.nextReveal : copy.next}
        >
          <ChevronRight />
        </button>
      </div>
      <div
        className={`as-key-hint${isCover || current < 0 ? ' is-hidden' : ''}`}
        aria-hidden="true"
      >
        {copy.keyHint}
      </div>

      {/* 轻提示 */}
      <div className={`as-toast${toast ? ' is-show' : ''}`} role="status" aria-live="polite">
        {toast ?? ''}
      </div>

      {/* 为屏幕阅读器保留的年份语义（lang 也用于英文排版微调） */}
      <span className="as-sr-only" lang={lang}>
        {copy.finale.kicker(data.year)}
      </span>
    </>
  );
}
