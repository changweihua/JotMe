import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Flame, Heart, Play, RotateCcw, Trophy } from 'lucide-react';
import { Button } from 'glisse';
import confetti from 'canvas-confetti';
import { useI18n } from '../../stores/languageStore';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { KeyboardCard } from './KeyboardCard';
import { StatTile } from './StatTile';
import { GAME_WORDS } from './content';
import {
  computeTypingStats,
  getKeyHint,
  isEditableTarget,
  type KeyboardThemePreference,
  type TypingPrefs,
  type TypingRecord,
  type TypingRecordMap,
  type TypingStats,
} from './engine';
import { playTypingSound } from './sound';
import type { KbTheme } from './VirtualKeyboard';
import './typing.css';

/** 一局游戏时长 */
const GAME_DURATION_MS = 60_000;
/** 初始生命数 */
const GAME_MAX_LIVES = 3;
/** 单词中心抵达该纵向位置（百分比）即算漏掉 */
const GAME_MAX_Y = 94;
/** 新单词生成间隔：初始值、下限与每秒递减量 */
const BASE_SPAWN_INTERVAL_MS = 1500;
const MIN_SPAWN_INTERVAL_MS = 800;
const SPAWN_RAMP_MS_PER_SEC = 11;
/** 下落速度：初始百分比/秒，以及每秒增加量 */
const BASE_FALL_SPEED = 9.5;
const FALL_SPEED_RAMP = 0.055;
/** 状态快照节流间隔（毫秒） */
const PUBLISH_INTERVAL_MS = 33;

type GameStatus = 'ready' | 'playing' | 'over';
type GameEndReason = 'timeout' | 'lives';

interface Enemy {
  id: number;
  word: string;
  /** 横向位置（百分比） */
  x: number;
  /** 纵向位置（百分比，0 顶部） */
  y: number;
  /** 下落速度（百分比/秒） */
  speed: number;
}

interface GameSnapshot {
  status: GameStatus;
  enemies: Enemy[];
  targetId: number | null;
  /** 当前目标已输入的字符数 */
  typedCount: number;
  timeLeftMs: number;
  score: number;
  lives: number;
  combo: number;
  maxCombo: number;
  cleared: number;
  correctChars: number;
  errors: number;
  lastMistake: boolean;
  mistakePulse: number;
}

interface GameResult {
  reason: GameEndReason;
  stats: TypingStats;
  isNew: boolean;
  score: number;
  maxCombo: number;
  cleared: number;
}

function createReadySnapshot(): GameSnapshot {
  return {
    status: 'ready',
    enemies: [],
    targetId: null,
    typedCount: 0,
    timeLeftMs: GAME_DURATION_MS,
    score: 0,
    lives: GAME_MAX_LIVES,
    combo: 0,
    maxCombo: 0,
    cleared: 0,
    correctChars: 0,
    errors: 0,
    lastMistake: false,
    mistakePulse: 0,
  };
}

function fireGameCelebration() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24'];
  confetti({ particleCount: 80, spread: 75, origin: { x: 0.35, y: 0.6 }, colors });
  confetti({ particleCount: 80, spread: 75, origin: { x: 0.65, y: 0.6 }, colors });
}

export interface TypingGameProps {
  prefs: TypingPrefs;
  kbTheme: KbTheme;
  onKeyboardThemeChange: (preference: KeyboardThemePreference) => void;
  records: TypingRecordMap;
  saveRecord: (recordKey: string, stats: TypingStats, score?: number) => boolean;
}

/** 单词陨落：60 秒内敲掉从顶部落下的单词，漏掉或敲错会付出代价 */
export function TypingGame({
  prefs,
  kbTheme,
  onKeyboardThemeChange,
  records,
  saveRecord,
}: TypingGameProps) {
  const { t } = useI18n();
  const best: TypingRecord | null = records.game ?? null;

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => createReadySnapshot());
  const [result, setResult] = useState<GameResult | null>(null);

  const statusRef = useRef<GameStatus>('ready');
  const enemiesRef = useRef<Enemy[]>([]);
  const targetIdRef = useRef<number | null>(null);
  const typedCountRef = useRef(0);
  const elapsedRef = useRef(0);
  const timeLeftRef = useRef(GAME_DURATION_MS);
  const scoreRef = useRef(0);
  const livesRef = useRef(GAME_MAX_LIVES);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const clearedRef = useRef(0);
  const correctCharsRef = useRef(0);
  const errorsRef = useRef(0);
  const spawnAccRef = useRef(0);
  const nextIdRef = useRef(1);
  const lastSpawnXRef = useRef(-100);
  const lastWordRef = useRef('');
  const lastMistakeRef = useRef(false);
  const mistakePulseRef = useRef(0);
  const soundEnabledRef = useRef(prefs.sound);
  soundEnabledRef.current = prefs.sound;
  const saveRecordRef = useRef(saveRecord);
  saveRecordRef.current = saveRecord;

  const publish = useCallback(() => {
    setSnapshot({
      status: statusRef.current,
      enemies: enemiesRef.current.map((enemy) => ({ ...enemy })),
      targetId: targetIdRef.current,
      typedCount: typedCountRef.current,
      timeLeftMs: timeLeftRef.current,
      score: scoreRef.current,
      lives: livesRef.current,
      combo: comboRef.current,
      maxCombo: maxComboRef.current,
      cleared: clearedRef.current,
      correctChars: correctCharsRef.current,
      errors: errorsRef.current,
      lastMistake: lastMistakeRef.current,
      mistakePulse: mistakePulseRef.current,
    });
  }, []);

  const finishGame = useCallback(
    (reason: GameEndReason) => {
      if (statusRef.current !== 'playing') return;
      statusRef.current = 'over';
      const elapsedMs =
        reason === 'timeout' ? GAME_DURATION_MS : Math.max(1, Math.round(elapsedRef.current));
      if (reason === 'timeout') timeLeftRef.current = 0;
      const stats = computeTypingStats({
        typedChars: correctCharsRef.current,
        correctKeys: correctCharsRef.current,
        errors: errorsRef.current,
        elapsedMs,
      });
      let isNew = false;
      try {
        isNew = saveRecordRef.current('game', stats, scoreRef.current);
      } catch (error) {
        console.error('[typing] 保存游戏成绩失败', error);
      }
      publish();
      setResult({
        reason,
        stats,
        isNew,
        score: scoreRef.current,
        maxCombo: maxComboRef.current,
        cleared: clearedRef.current,
      });
      playTypingSound('finish', soundEnabledRef.current);
      if (isNew) fireGameCelebration();
    },
    [publish],
  );

  const spawnEnemy = useCallback(() => {
    const activeWords = new Set(enemiesRef.current.map((enemy) => enemy.word));
    let word = '';
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const candidate = GAME_WORDS[Math.floor(Math.random() * GAME_WORDS.length)];
      if (!activeWords.has(candidate) && candidate !== lastWordRef.current) {
        word = candidate;
        break;
      }
    }
    if (!word) {
      word = GAME_WORDS[Math.floor(Math.random() * GAME_WORDS.length)];
    }
    lastWordRef.current = word;

    // 横向位置与上一个单词错开，避免重叠
    let x = 50;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidateX = 14 + Math.random() * 72;
      x = candidateX;
      if (Math.abs(candidateX - lastSpawnXRef.current) >= 14) break;
    }
    lastSpawnXRef.current = x;

    const elapsedSec = elapsedRef.current / 1000;
    enemiesRef.current.push({
      id: nextIdRef.current,
      word,
      x,
      y: 7,
      speed: BASE_FALL_SPEED + elapsedSec * FALL_SPEED_RAMP,
    });
    nextIdRef.current += 1;
  }, []);

  const registerMistake = useCallback(() => {
    errorsRef.current += 1;
    comboRef.current = 0;
    lastMistakeRef.current = true;
    mistakePulseRef.current += 1;
    playTypingSound('error', soundEnabledRef.current);
  }, []);

  const completeTarget = useCallback((target: Enemy) => {
    comboRef.current += 1;
    maxComboRef.current = Math.max(maxComboRef.current, comboRef.current);
    const multiplier = 1 + Math.min(comboRef.current - 1, 10) * 0.1;
    scoreRef.current += Math.round(target.word.length * 10 * multiplier);
    clearedRef.current += 1;
    enemiesRef.current = enemiesRef.current.filter((enemy) => enemy.id !== target.id);
    targetIdRef.current = null;
    typedCountRef.current = 0;
    lastMistakeRef.current = false;
    playTypingSound('word', soundEnabledRef.current);
  }, []);

  const startGame = useCallback(() => {
    enemiesRef.current = [];
    targetIdRef.current = null;
    typedCountRef.current = 0;
    elapsedRef.current = 0;
    timeLeftRef.current = GAME_DURATION_MS;
    scoreRef.current = 0;
    livesRef.current = GAME_MAX_LIVES;
    comboRef.current = 0;
    maxComboRef.current = 0;
    clearedRef.current = 0;
    correctCharsRef.current = 0;
    errorsRef.current = 0;
    // 让第一个单词在开局约 350ms 后出现
    spawnAccRef.current = BASE_SPAWN_INTERVAL_MS - 350;
    nextIdRef.current = 1;
    lastSpawnXRef.current = -100;
    lastWordRef.current = '';
    lastMistakeRef.current = false;
    mistakePulseRef.current = 0;
    statusRef.current = 'playing';
    setResult(null);
    playTypingSound('start', soundEnabledRef.current);
    publish();
  }, [publish]);

  const status = snapshot.status;

  // 主循环：推进敌人、生成单词、倒计时与节流发布快照
  useEffect(() => {
    if (status !== 'playing') return;
    let rafId = 0;
    let last = performance.now();
    let lastPublish = 0;

    const loop = (now: number) => {
      // 切后台或掉帧时限制步长，保证计时与下落速度稳定
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      elapsedRef.current += dt * 1000;

      // 推进掉落的单词，越线的扣除生命
      const escaped: Enemy[] = [];
      const alive: Enemy[] = [];
      for (const enemy of enemiesRef.current) {
        enemy.y += enemy.speed * dt;
        if (enemy.y >= GAME_MAX_Y) escaped.push(enemy);
        else alive.push(enemy);
      }
      if (escaped.length > 0) {
        enemiesRef.current = alive;
        for (const enemy of escaped) {
          if (targetIdRef.current === enemy.id) {
            targetIdRef.current = null;
            typedCountRef.current = 0;
            lastMistakeRef.current = false;
          }
          livesRef.current = Math.max(0, livesRef.current - 1);
          comboRef.current = 0;
        }
        playTypingSound('error', soundEnabledRef.current);
        if (livesRef.current <= 0) {
          finishGame('lives');
          return;
        }
      }

      // 生成新单词：间隔随时间缩短
      spawnAccRef.current += dt * 1000;
      const interval = Math.max(
        MIN_SPAWN_INTERVAL_MS,
        BASE_SPAWN_INTERVAL_MS - (elapsedRef.current / 1000) * SPAWN_RAMP_MS_PER_SEC,
      );
      if (spawnAccRef.current >= interval) {
        spawnAccRef.current = 0;
        spawnEnemy();
      }

      // 倒计时
      timeLeftRef.current = Math.max(0, GAME_DURATION_MS - elapsedRef.current);
      if (timeLeftRef.current <= 0) {
        finishGame('timeout');
        return;
      }

      if (now - lastPublish >= PUBLISH_INTERVAL_MS) {
        lastPublish = now;
        publish();
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [status, finishGame, publish, spawnEnemy]);

  // 游戏进行中监听键盘输入
  useEffect(() => {
    if (status !== 'playing') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (event.repeat) return;

      if (event.key === 'Escape' || event.key === 'Backspace') {
        event.preventDefault();
        if (targetIdRef.current !== null) {
          targetIdRef.current = null;
          typedCountRef.current = 0;
          lastMistakeRef.current = false;
          playTypingSound('click', soundEnabledRef.current);
          publish();
        }
        return;
      }
      if (event.key.length !== 1) return;
      event.preventDefault();
      const key = event.key.toLowerCase();
      if (key < 'a' || key > 'z') return;

      // 尚未锁定目标：找以该字母开头且最接近底部的单词
      if (targetIdRef.current === null) {
        let candidate: Enemy | null = null;
        for (const enemy of enemiesRef.current) {
          if (enemy.word[0] === key && (!candidate || enemy.y > candidate.y)) {
            candidate = enemy;
          }
        }
        if (!candidate) {
          registerMistake();
          publish();
          return;
        }
        targetIdRef.current = candidate.id;
        typedCountRef.current = 1;
        correctCharsRef.current += 1;
        lastMistakeRef.current = false;
        if (typedCountRef.current >= candidate.word.length) {
          completeTarget(candidate);
        } else {
          playTypingSound('click', soundEnabledRef.current);
        }
        publish();
        return;
      }

      const target = enemiesRef.current.find((enemy) => enemy.id === targetIdRef.current);
      if (!target) {
        targetIdRef.current = null;
        typedCountRef.current = 0;
        publish();
        return;
      }
      const expected = target.word[typedCountRef.current];
      if (key === expected) {
        typedCountRef.current += 1;
        correctCharsRef.current += 1;
        lastMistakeRef.current = false;
        if (typedCountRef.current >= target.word.length) {
          completeTarget(target);
        } else {
          playTypingSound('click', soundEnabledRef.current);
        }
      } else {
        registerMistake();
      }
      publish();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status, publish, registerMistake, completeTarget]);

  // 准备界面按 Enter 直接开始
  useEffect(() => {
    if (status !== 'ready') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      if (isEditableTarget(event.target)) return;
      event.preventDefault();
      startGame();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status, startGame]);

  const activeTarget =
    snapshot.targetId !== null
      ? (snapshot.enemies.find((enemy) => enemy.id === snapshot.targetId) ?? null)
      : null;
  const nextChar =
    snapshot.status === 'playing' && activeTarget
      ? (activeTarget.word[snapshot.typedCount] ?? null)
      : null;
  const hint = nextChar !== null ? getKeyHint(nextChar) : null;

  const blurActive = () => {
    (document.activeElement as HTMLElement | null)?.blur?.();
  };

  const layoutClass = prefs.showKeyboard
    ? 'grid flex-1 grid-cols-1 gap-4 min-[1500px]:grid-cols-[minmax(0,1fr)_725px]'
    : 'flex flex-1 flex-col gap-4';

  return (
    <div className={layoutClass}>
      <section className="surface-card flex min-h-0 min-w-0 flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] p-4 md:p-5">
        <div className="grid shrink-0 grid-cols-2 gap-2.5 sm:grid-cols-5">
          <StatTile
            label={t('typing.stat.score')}
            value={snapshot.score}
            duration={240}
            hint={`${t('typing.game.highScore')} ${best?.score ?? 0}`}
          />
          <StatTile
            label={t('typing.stat.timeLeft')}
            value={snapshot.timeLeftMs / 1000}
            decimals={1}
            suffix="s"
            duration={120}
            animateOnMount={false}
            className={
              snapshot.status === 'playing' && snapshot.timeLeftMs <= 10_000
                ? 'ring-1 ring-red-400/60'
                : undefined
            }
          />
          <StatTile
            label={t('typing.stat.lives')}
            value={
              <span className="inline-flex items-center justify-center gap-1 align-middle">
                {Array.from({ length: GAME_MAX_LIVES }, (_, index) => (
                  <Heart
                    key={index}
                    className={`w-4 h-4 ${
                      index < snapshot.lives ? 'text-red-500' : 'text-text-tertiary opacity-35'
                    }`}
                    fill={index < snapshot.lives ? 'currentColor' : 'none'}
                  />
                ))}
                <span className="ml-0.5">
                  <AnimatedNumber value={snapshot.lives} duration={220} animateOnMount={false} />
                </span>
              </span>
            }
          />
          <StatTile
            label={t('typing.stat.combo')}
            value={
              <span className="inline-flex items-center justify-center gap-1">
                <Flame
                  className={`w-4 h-4 ${snapshot.combo >= 3 ? 'text-orange-500' : 'text-text-tertiary'}`}
                />
                <AnimatedNumber value={snapshot.combo} duration={200} />
              </span>
            }
            hint={`${t('typing.game.maxCombo')} ${Math.max(snapshot.maxCombo, snapshot.combo)}`}
          />
          <StatTile
            label={t('typing.game.wordsCleared')}
            value={snapshot.cleared}
            duration={240}
            hint={`${t('typing.stat.accuracy')} ${
              snapshot.status === 'ready'
                ? '—'
                : `${Math.round(
                    (snapshot.correctChars / Math.max(1, snapshot.correctChars + snapshot.errors)) *
                      100,
                  )}%`
            }`}
          />
        </div>

        <div className="typing-game-field" aria-label={t('typing.mode.game')}>
          {snapshot.enemies.map((enemy) => {
            const isTarget = enemy.id === snapshot.targetId;
            const done = isTarget ? snapshot.typedCount : 0;
            const isDanger = enemy.y > 80;
            const isError = isTarget && snapshot.lastMistake;
            return (
              <div
                key={isTarget ? `${enemy.id}-${snapshot.mistakePulse}` : enemy.id}
                className={`typing-enemy${isTarget ? ' typing-enemy--target' : ''}${
                  isDanger ? ' typing-enemy--danger' : ''
                }${isError ? ' typing-enemy--error' : ''}`}
                style={{ left: `${enemy.x}%`, top: `${enemy.y}%` }}
              >
                {enemy.word.split('').map((char, index) => {
                  if (index < done) {
                    return (
                      <span key={index} className="typing-enemy-char--done">
                        {char}
                      </span>
                    );
                  }
                  if (isTarget && index === done) {
                    return (
                      <span key={index} className="typing-enemy-char--current">
                        {char}
                      </span>
                    );
                  }
                  return <span key={index}>{char}</span>;
                })}
              </div>
            );
          })}
          <div className="typing-game-danger-zone" />

          {snapshot.status === 'ready' ? (
            <div className="typing-game-overlay">
              <div className="max-w-md space-y-3">
                <h2 className="text-xl font-semibold text-white">{t('typing.game.ready')}</h2>
                <p className="text-body text-slate-300">{t('typing.game.description')}</p>
                {best ? (
                  <p className="inline-flex items-center gap-1.5 text-caption text-amber-300">
                    <Trophy className="w-3.5 h-3.5" />
                    {t('typing.game.highScore')} {best.score ?? 0}
                  </p>
                ) : null}
                <div className="flex flex-col items-center gap-2 pt-1">
                  <Button
                    variant="filled"
                    icon={<Play />}
                    onClick={() => {
                      blurActive();
                      startGame();
                    }}
                  >
                    {t('typing.game.start')}
                  </Button>
                  <span className="text-caption text-slate-400">{t('typing.game.startHint')}</span>
                </div>
              </div>
            </div>
          ) : null}

          {snapshot.status === 'over' && result ? (
            <div className="typing-game-overlay">
              <div className="typing-game-result-card w-full max-w-lg space-y-4 rounded-[var(--radius-lg)] p-5 text-center shadow-xl">
                <div className="space-y-1.5">
                  {result.isNew ? (
                    <div className="typing-record-badge inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-caption font-medium text-amber-600">
                      <Trophy className="w-3.5 h-3.5" />
                      {t('typing.newRecord')}
                    </div>
                  ) : null}
                  <h2 className="text-lg font-semibold text-text">
                    {result.reason === 'timeout'
                      ? t('typing.game.overTime')
                      : t('typing.game.overLives')}
                  </h2>
                  <p className="inline-flex items-center gap-1.5 text-caption text-text-tertiary">
                    <Clock className="w-3.5 h-3.5" />
                    {t('typing.game.highScore')} {Math.max(best?.score ?? 0, result.score)}
                    <span>·</span>
                    {t('typing.game.wordsCleared')} {result.cleared}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <StatTile label={t('typing.stat.score')} value={result.score} duration={700} />
                  <StatTile label={t('typing.stat.wpm')} value={result.stats.wpm} duration={700} />
                  <StatTile
                    label={t('typing.stat.accuracy')}
                    value={result.stats.accuracy}
                    decimals={1}
                    suffix="%"
                    duration={700}
                  />
                  <StatTile
                    label={t('typing.game.maxCombo')}
                    value={result.maxCombo}
                    duration={700}
                  />
                </div>

                <Button
                  variant="filled"
                  icon={<RotateCcw />}
                  onClick={() => {
                    blurActive();
                    startGame();
                  }}
                >
                  {t('typing.tryAgain')}
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-caption text-text-tertiary">
          <span className="min-w-0">
            {snapshot.status === 'playing' ? (
              activeTarget ? (
                <span>
                  {t('typing.game.targetHint')}:{' '}
                  <span className="typing-game-input-hint text-text">
                    <span className="text-green-600">
                      {activeTarget.word.slice(0, snapshot.typedCount)}
                    </span>
                    <span>{activeTarget.word.slice(snapshot.typedCount)}</span>
                  </span>
                </span>
              ) : (
                <span>{t('typing.game.waiting')}</span>
              )
            ) : (
              <span>{t('typing.game.shortcuts')}</span>
            )}
          </span>
        </div>
      </section>

      {prefs.showKeyboard ? (
        <KeyboardCard
          theme={kbTheme}
          themePreference={prefs.keyboardTheme}
          onThemePreferenceChange={(preference) => {
            onKeyboardThemeChange(preference);
            blurActive();
          }}
          hint={hint}
          hintChar={nextChar}
        />
      ) : null}
    </div>
  );
}
