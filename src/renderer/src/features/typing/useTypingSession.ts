import { useEffect, useMemo, useReducer, useRef } from 'react';
import { computeTypingStats, isEditableTarget, type TypingStats } from './engine';
import { playTypingSound } from './sound';

export type SessionStatus = 'idle' | 'running' | 'finished';
export type FinishReason = 'completed' | 'timeout';

export interface SessionState {
  status: SessionStatus;
  /** 已确认输入的目标字符数（当前光标位置） */
  cursor: number;
  /** 累计正确按键次数（含退格后重打） */
  correctKeys: number;
  /** 累计错误按键次数 */
  errors: number;
  startedAt: number | null;
  elapsedMs: number;
  finishReason: FinishReason | null;
  /** 每次按错递增，用于重启错误动画 */
  errorPulse: number;
  /** 最近一次按键是否正确（null 表示尚未按键） */
  lastInputCorrect: boolean | null;
}

type SessionAction =
  | { type: 'reset' }
  | {
      type: 'char';
      key: string;
      expected: string;
      targetLength: number;
      now: number;
    }
  | { type: 'backspace' }
  | { type: 'tick'; now: number; timedLimitMs?: number };

function createInitialState(): SessionState {
  return {
    status: 'idle',
    cursor: 0,
    correctKeys: 0,
    errors: 0,
    startedAt: null,
    elapsedMs: 0,
    finishReason: null,
    errorPulse: 0,
    lastInputCorrect: null,
  };
}

function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'reset':
      return createInitialState();
    case 'backspace': {
      if (state.status !== 'running' || state.cursor === 0) return state;
      return { ...state, cursor: state.cursor - 1, lastInputCorrect: null };
    }
    case 'char': {
      if (state.status === 'finished') return state;
      const startedAt = state.startedAt ?? action.now;
      const elapsedMs = Math.max(0, action.now - startedAt);
      if (action.key === action.expected) {
        const cursor = state.cursor + 1;
        const correctKeys = state.correctKeys + 1;
        if (cursor >= action.targetLength) {
          return {
            ...state,
            status: 'finished',
            cursor,
            correctKeys,
            startedAt,
            elapsedMs,
            finishReason: 'completed',
            lastInputCorrect: true,
          };
        }
        return {
          ...state,
          status: 'running',
          cursor,
          correctKeys,
          startedAt,
          elapsedMs,
          lastInputCorrect: true,
        };
      }
      return {
        ...state,
        status: 'running',
        errors: state.errors + 1,
        startedAt,
        elapsedMs,
        errorPulse: state.errorPulse + 1,
        lastInputCorrect: false,
      };
    }
    case 'tick': {
      if (state.status !== 'running' || state.startedAt === null) return state;
      const elapsedMs = Math.max(0, action.now - state.startedAt);
      if (action.timedLimitMs !== undefined && elapsedMs >= action.timedLimitMs) {
        return {
          ...state,
          status: 'finished',
          elapsedMs: action.timedLimitMs,
          finishReason: 'timeout',
        };
      }
      return { ...state, elapsedMs };
    }
    default:
      return state;
  }
}

export interface UseTypingSessionOptions {
  target: string;
  /** 限时模式总时长（秒），不传则为完成整段文本 */
  timedSeconds?: number;
  soundEnabled: boolean;
  onFinish?: (stats: TypingStats, state: SessionState) => void;
}

export interface UseTypingSessionResult {
  state: SessionState;
  stats: TypingStats;
  /** 限时模式剩余毫秒；非限时模式为 null */
  remainingMs: number | null;
  progress: number;
}

/** 打字会话状态机：监听全局键盘事件、计时、统计与音效 */
export function useTypingSession({
  target,
  timedSeconds,
  soundEnabled,
  onFinish,
}: UseTypingSessionOptions): UseTypingSessionResult {
  const [state, dispatch] = useReducer(sessionReducer, undefined, createInitialState);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const finishedRef = useRef(false);
  const timedLimitMs = timedSeconds !== undefined ? timedSeconds * 1000 : undefined;

  // 计时器：运行期间每 100ms 更新已用时间
  useEffect(() => {
    if (state.status !== 'running') return;
    const timer = window.setInterval(() => {
      dispatch({ type: 'tick', now: performance.now(), timedLimitMs });
    }, 100);
    return () => window.clearInterval(timer);
  }, [state.status, timedLimitMs]);

  // 全局键盘监听（跳过输入框等可编辑元素）
  useEffect(() => {
    if (state.status === 'finished') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (event.repeat) return;

      if (event.key === 'Backspace') {
        event.preventDefault();
        dispatch({ type: 'backspace' });
        playTypingSound('click', soundEnabledRef.current);
        return;
      }
      // 修饰键与功能键不参与输入
      if (event.key.length !== 1 && event.key !== 'Enter') return;
      const key = event.key === 'Enter' ? '\n' : event.key;
      const expected = target[state.cursor];
      if (expected === undefined) return;
      event.preventDefault();
      const correct = key === expected;
      dispatch({
        type: 'char',
        key,
        expected,
        targetLength: target.length,
        now: performance.now(),
      });
      playTypingSound(correct ? 'click' : 'error', soundEnabledRef.current);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, state.cursor, state.status]);

  // 结束后触发一次回调（结算成绩、播放完成音效）
  useEffect(() => {
    if (state.status !== 'finished' || finishedRef.current) return;
    finishedRef.current = true;
    const stats = computeTypingStats({
      typedChars: state.cursor,
      correctKeys: state.correctKeys,
      errors: state.errors,
      elapsedMs: state.elapsedMs,
    });
    playTypingSound('finish', soundEnabledRef.current);
    onFinishRef.current?.(stats, state);
  }, [state]);

  const stats = useMemo(
    () =>
      computeTypingStats({
        typedChars: state.cursor,
        correctKeys: state.correctKeys,
        errors: state.errors,
        elapsedMs: state.elapsedMs,
      }),
    [state.cursor, state.correctKeys, state.errors, state.elapsedMs],
  );

  const remainingMs =
    timedLimitMs !== undefined ? Math.max(0, timedLimitMs - state.elapsedMs) : null;
  const progress = target.length > 0 ? Math.min(1, state.cursor / target.length) : 0;

  return { state, stats, remainingMs, progress };
}
