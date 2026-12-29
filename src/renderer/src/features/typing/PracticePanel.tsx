import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RotateCcw, Trophy } from 'lucide-react';
import { Button } from 'glisse';
import confetti from 'canvas-confetti';
import { useI18n } from '../../stores/languageStore';
import { KeyboardCard } from './KeyboardCard';
import { StatTile } from './StatTile';
import {
  ARTICLES,
  COMMON_WORDS,
  LESSONS,
  TEST_WORD_COUNT,
  WORD_LISTS,
  WORD_PRACTICE_COUNT,
} from './content';
import {
  generateDrillText,
  generateWordText,
  getKeyHint,
  type KeyboardThemePreference,
  type TypingMode,
  type TypingPrefs,
  type TypingRecord,
  type TypingRecordMap,
  type TypingStats,
} from './engine';
import type { KbTheme } from './VirtualKeyboard';
import { useTypingSession } from './useTypingSession';
import './typing.css';

export type PracticeMode = Exclude<TypingMode, 'game'>;

const TEST_DURATIONS = [15, 30, 60] as const;

export interface PracticePanelProps {
  mode: PracticeMode;
  prefs: TypingPrefs;
  kbTheme: KbTheme;
  onKeyboardThemeChange: (preference: KeyboardThemePreference) => void;
  records: TypingRecordMap;
  /** 保存成绩，返回是否刷新纪录 */
  saveRecord: (recordKey: string, stats: TypingStats) => boolean;
}

function fireCelebration() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24'];
  confetti({ particleCount: 70, spread: 70, origin: { x: 0.3, y: 0.65 }, colors });
  confetti({ particleCount: 70, spread: 70, origin: { x: 0.7, y: 0.65 }, colors });
}

interface PracticeRunnerProps {
  target: string;
  timedSeconds?: number;
  soundEnabled: boolean;
  showKeyboard: boolean;
  kbTheme: KbTheme;
  keyboardThemePreference: KeyboardThemePreference;
  onKeyboardThemeChange: (preference: KeyboardThemePreference) => void;
  recordKey: string;
  best: TypingRecord | null;
  saveRecord: (recordKey: string, stats: TypingStats) => boolean;
  onRetry: () => void;
  onNext?: (() => void) | null;
  nextLabel?: string;
}

/** 当前行在滚动容器中的固定视觉焦点位置（占容器高度比例） */
const LINE_FOCUS_ANCHOR_RATIO = 0.38;

/** 单次练习会话：文本流渲染、按行自动滚动、结算浮层与虚拟键盘 */
function PracticeRunner({
  target,
  timedSeconds,
  soundEnabled,
  showKeyboard,
  kbTheme,
  keyboardThemePreference,
  onKeyboardThemeChange,
  recordKey,
  best,
  saveRecord,
  onRetry,
  onNext,
  nextLabel,
}: PracticeRunnerProps) {
  const { t } = useI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastScrollLineRef = useRef<{ target: string; lineTop: number } | null>(null);
  const [result, setResult] = useState<{ isNew: boolean; stats: TypingStats } | null>(null);

  const { state, stats, remainingMs, progress } = useTypingSession({
    target,
    timedSeconds,
    soundEnabled,
    onFinish: (finalStats) => {
      const isNew = saveRecord(recordKey, finalStats);
      setResult({ isNew, stats: finalStats });
      if (isNew) fireCelebration();
    },
  });

  const chars = useMemo(() => target.split(''), [target]);

  // 仅在光标换行时滚动，并把当前行稳定在固定视觉焦点位置，避免逐字滚动造成视线漂移
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>('[data-typing-current="true"]');
    if (!el) return;
    const lineTop = el.offsetTop;
    const last = lastScrollLineRef.current;
    if (last?.target === target && last.lineTop === lineTop) return;
    lastScrollLineRef.current = { target, lineTop };

    if (container.scrollHeight <= container.clientHeight) return;
    const anchor = container.clientHeight * LINE_FOCUS_ANCHOR_RATIO;
    const maxScroll = container.scrollHeight - container.clientHeight;
    const nextTop = Math.min(maxScroll, Math.max(0, lineTop - anchor));
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    container.scrollTo({ top: nextTop, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [state.cursor, target]);

  const finished = state.status === 'finished';
  const nextChar = finished ? null : (target[state.cursor] ?? null);
  const hint = nextChar !== null ? getKeyHint(nextChar) : null;

  const timeDisplay = timedSeconds !== undefined ? (remainingMs ?? 0) : state.elapsedMs;
  const timeLabel = timedSeconds !== undefined ? t('typing.stat.timeLeft') : t('typing.stat.time');

  const layoutClass = showKeyboard
    ? 'grid flex-1 grid-cols-1 gap-4 min-[1500px]:grid-cols-[minmax(0,1fr)_725px]'
    : 'flex flex-1 flex-col gap-4';

  return (
    <div className={layoutClass}>
      <section className="surface-card flex min-h-0 min-w-0 flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] p-4 md:p-5">
        <div className="grid shrink-0 grid-cols-2 gap-2.5 md:grid-cols-4">
          <StatTile
            label={t('typing.stat.wpm')}
            value={stats.wpm}
            duration={260}
            hint={best ? `${t('typing.best')} ${best.wpm}` : `${t('typing.best')} —`}
          />
          <StatTile
            label={t('typing.stat.accuracy')}
            value={stats.accuracy}
            decimals={1}
            suffix="%"
            duration={260}
          />
          <StatTile
            label={timeLabel}
            value={timeDisplay / 1000}
            decimals={1}
            suffix="s"
            duration={160}
            animateOnMount={false}
            className={
              timedSeconds !== undefined && timeDisplay <= 5000 && !finished
                ? 'ring-1 ring-red-400/60'
                : undefined
            }
          />
          <StatTile label={t('typing.stat.cpm')} value={stats.cpm} duration={260} />
        </div>

        <div className="h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-[var(--color-surface-inset)]">
          <div
            className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-150"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        <div className="relative min-h-[240px] flex-1">
          <div ref={scrollRef} className="typing-text-scroll absolute inset-0">
            <p className="typing-text" aria-label={t('typing.textLabel')}>
              {chars.map((char, index) => {
                const isCurrent = index === state.cursor && !finished;
                const isDone = index < state.cursor;
                const isError = isCurrent && state.lastInputCorrect === false;
                const cls = isError
                  ? 'error'
                  : isDone
                    ? 'correct'
                    : isCurrent
                      ? 'current'
                      : 'pending';
                return (
                  <span
                    // 当前字符的 key 随错误计数变化，重新挂载以重放抖动动画
                    key={isCurrent ? `${index}-${state.errorPulse}` : index}
                    data-typing-current={isCurrent ? 'true' : undefined}
                    className={`typing-char typing-char--${cls}${char === '\n' ? ' typing-char--newline' : ''}`}
                  >
                    {char === '\n' ? '↵\n' : char}
                  </span>
                );
              })}
            </p>
          </div>

          {result ? (
            <div className="typing-result-overlay">
              <div className="w-full max-w-md space-y-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface-card)] p-5 text-center shadow-xl">
                <div className="space-y-1.5">
                  {result.isNew ? (
                    <div className="typing-record-badge inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-caption font-medium text-amber-600 dark:text-amber-400">
                      <Trophy className="w-3.5 h-3.5" />
                      {t('typing.newRecord')}
                    </div>
                  ) : null}
                  <h2 className="text-lg font-semibold text-text">
                    {state.finishReason === 'timeout'
                      ? t('typing.finished.timeout')
                      : t('typing.finished.completed')}
                  </h2>
                  <p className="text-caption text-text-tertiary">
                    {t('typing.bestWpm')}: {Math.max(best?.wpm ?? 0, result.stats.wpm)}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <StatTile label={t('typing.stat.wpm')} value={result.stats.wpm} duration={700} />
                  <StatTile
                    label={t('typing.stat.accuracy')}
                    value={result.stats.accuracy}
                    decimals={1}
                    suffix="%"
                    duration={700}
                  />
                  <StatTile
                    label={t('typing.stat.time')}
                    value={state.elapsedMs / 1000}
                    decimals={1}
                    suffix="s"
                    duration={700}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="filled"
                    icon={<RotateCcw />}
                    onClick={() => {
                      (document.activeElement as HTMLElement | null)?.blur?.();
                      onRetry();
                    }}
                  >
                    {t('typing.tryAgain')}
                  </Button>
                  {onNext ? (
                    <Button
                      variant="glass"
                      icon={<ArrowRight />}
                      onClick={() => {
                        (document.activeElement as HTMLElement | null)?.blur?.();
                        onNext();
                      }}
                    >
                      {nextLabel ?? t('typing.nextLesson')}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-caption text-text-tertiary">
          <span className="min-w-0">
            {state.status === 'idle' ? t('typing.idleHint') : t('typing.backspaceHint')}
          </span>
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.blur();
              onRetry();
            }}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-caption text-text-secondary transition-colors hover:bg-[var(--color-surface-inset)] hover:text-text"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t('typing.restart')}
          </button>
        </div>
      </section>

      {showKeyboard ? (
        <KeyboardCard
          theme={kbTheme}
          themePreference={keyboardThemePreference}
          onThemePreferenceChange={(preference) => {
            onKeyboardThemeChange(preference);
            (document.activeElement as HTMLElement | null)?.blur?.();
          }}
          hint={hint}
          hintChar={nextChar}
        />
      ) : null}
    </div>
  );
}

/** 练习面板：模式内选择 + 每次会话的重挂载键 */
export function PracticePanel({
  mode,
  prefs,
  kbTheme,
  onKeyboardThemeChange,
  records,
  saveRecord,
}: PracticePanelProps) {
  const { t } = useI18n();
  const [lessonId, setLessonId] = useState<string>(LESSONS[0].id);
  const [wordListId, setWordListId] = useState<string>(WORD_LISTS[0].id);
  const [articleId, setArticleId] = useState<string>(ARTICLES[0].id);
  const [testSeconds, setTestSeconds] = useState<number>(30);
  const [seed, setSeed] = useState(0);

  const lesson = LESSONS.find((item) => item.id === lessonId) ?? LESSONS[0];
  const wordList = WORD_LISTS.find((item) => item.id === wordListId) ?? WORD_LISTS[0];
  const article = ARTICLES.find((item) => item.id === articleId) ?? ARTICLES[0];

  const target = useMemo(() => {
    switch (mode) {
      case 'lesson':
        return generateDrillText(lesson.drill);
      case 'words':
        return generateWordText(wordList.words, WORD_PRACTICE_COUNT);
      case 'article':
        return article.paragraphs.join('\n');
      case 'test':
        return generateWordText(COMMON_WORDS, TEST_WORD_COUNT);
      default:
        return '';
    }
    // seed 用于「再来一次」时重新生成随机题目
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, lesson, wordList, article, seed]);

  const recordKey =
    mode === 'lesson'
      ? `lesson:${lesson.id}`
      : mode === 'words'
        ? `words:${wordList.id}`
        : mode === 'article'
          ? `article:${article.id}`
          : `test:${testSeconds}`;

  const sessionKey = `${mode}:${lesson.id}:${wordList.id}:${article.id}:${testSeconds}:${seed}`;

  const retry = useCallback(() => setSeed((value) => value + 1), []);

  const lessonIndex = LESSONS.findIndex((item) => item.id === lesson.id);
  const nextLesson =
    lessonIndex >= 0 && lessonIndex < LESSONS.length - 1 ? LESSONS[lessonIndex + 1] : null;

  const chipClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-caption transition-colors ${
      active
        ? 'border-transparent bg-[var(--color-accent)] text-[var(--color-accent-text)]'
        : 'border-[var(--color-border)] bg-[var(--color-surface-inset)] text-text-secondary hover:text-text'
    }`;

  const description =
    mode === 'lesson'
      ? t(lesson.descKey)
      : mode === 'words'
        ? t(wordList.descKey)
        : mode === 'article'
          ? t(article.descKey)
          : t('typing.test.desc');

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="shrink-0 space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {mode === 'lesson'
            ? LESSONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={chipClass(item.id === lesson.id)}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    setLessonId(item.id);
                  }}
                >
                  {t(item.titleKey)}
                </button>
              ))
            : null}
          {mode === 'words'
            ? WORD_LISTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={chipClass(item.id === wordList.id)}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    setWordListId(item.id);
                  }}
                >
                  {t(item.titleKey)}
                </button>
              ))
            : null}
          {mode === 'article'
            ? ARTICLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={chipClass(item.id === article.id)}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    setArticleId(item.id);
                  }}
                >
                  {t(item.titleKey)}
                </button>
              ))
            : null}
          {mode === 'test'
            ? TEST_DURATIONS.map((seconds) => (
                <button
                  key={seconds}
                  type="button"
                  className={chipClass(seconds === testSeconds)}
                  onClick={(event) => {
                    event.currentTarget.blur();
                    setTestSeconds(seconds);
                  }}
                >
                  {t('typing.test.seconds', { n: seconds })}
                </button>
              ))
            : null}
        </div>
        <p className="text-caption text-text-tertiary">{description}</p>
      </div>

      <PracticeRunner
        key={sessionKey}
        target={target}
        timedSeconds={mode === 'test' ? testSeconds : undefined}
        soundEnabled={prefs.sound}
        showKeyboard={prefs.showKeyboard}
        kbTheme={kbTheme}
        keyboardThemePreference={prefs.keyboardTheme}
        onKeyboardThemeChange={onKeyboardThemeChange}
        recordKey={recordKey}
        best={records[recordKey] ?? null}
        saveRecord={saveRecord}
        onRetry={retry}
        onNext={mode === 'lesson' && nextLesson ? () => setLessonId(nextLesson.id) : null}
      />
    </div>
  );
}
