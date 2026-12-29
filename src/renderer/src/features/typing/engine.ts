/**
 * 打字练习核心逻辑（纯函数，便于单元测试）
 *
 * 包含：字符 → 键位 / 手指映射、速度与准确率计算、各模式文本生成、
 * 最佳成绩比较与本地存储读写。
 */

export type FingerId = 'lp' | 'lr' | 'lm' | 'li' | 'ri' | 'rm' | 'rr' | 'rp' | 'th';

export type TypingMode = 'lesson' | 'words' | 'article' | 'test' | 'game';

/** 下一键提示：keys 为 vkeyboardhand 的按键名（Shift 在前），mainKey 为主键 */
export interface KeyHint {
  keys: string[];
  mainKey: string;
  shift: boolean;
  shiftKey?: 'shift-left' | 'shift-right';
  finger: FingerId;
}

/** 手指颜色（与 vkeyboardhand 内置配色保持一致） */
export const FINGER_COLORS: Record<FingerId, string> = {
  lp: '#ff9f43',
  lr: '#f368e0',
  lm: '#17c0eb',
  li: '#1dd1a1',
  ri: '#0abde3',
  rm: '#a29bfe',
  rr: '#fd79a8',
  rp: '#fdcb6e',
  th: '#6c5ce7',
};

/** 按键名 → 手指（与 vkeyboardhand.FINGER_MAP 保持一致） */
const KEY_FINGER: Record<string, FingerId> = {
  tilda: 'lp',
  '1': 'lp',
  q: 'lp',
  a: 'lp',
  z: 'lp',
  tab: 'lp',
  capslock: 'lp',
  'shift-left': 'lp',
  control: 'lp',
  '2': 'lr',
  w: 'lr',
  s: 'lr',
  x: 'lr',
  '3': 'lm',
  e: 'lm',
  d: 'lm',
  c: 'lm',
  '4': 'li',
  '5': 'li',
  r: 'li',
  t: 'li',
  f: 'li',
  g: 'li',
  v: 'li',
  b: 'li',
  '6': 'ri',
  '7': 'ri',
  y: 'ri',
  u: 'ri',
  h: 'ri',
  j: 'ri',
  n: 'ri',
  m: 'ri',
  '8': 'rm',
  i: 'rm',
  k: 'rm',
  comma: 'rm',
  '9': 'rr',
  o: 'rr',
  l: 'rr',
  dot: 'rr',
  '0': 'rp',
  minus: 'rp',
  equal: 'rp',
  p: 'rp',
  'left-center-bracket': 'rp',
  'right-center-bracket': 'rp',
  backslash: 'rp',
  semicolon: 'rp',
  quote: 'rp',
  slash: 'rp',
  enter: 'rp',
  'shift-right': 'rp',
  backspace: 'rp',
  'alt-right': 'rp',
  space: 'th',
};

/** 不需要 Shift 的标点 / 控制字符 → 键名 */
const UNSHIFTED_KEY: Record<string, string> = {
  '`': 'tilda',
  '-': 'minus',
  '=': 'equal',
  '[': 'left-center-bracket',
  ']': 'right-center-bracket',
  '\\': 'backslash',
  ';': 'semicolon',
  "'": 'quote',
  ',': 'comma',
  '.': 'dot',
  '/': 'slash',
  ' ': 'space',
  '\n': 'enter',
  '\t': 'tab',
};

/** 需要 Shift 的符号 → 键名 */
const SHIFTED_KEY: Record<string, string> = {
  '~': 'tilda',
  '!': '1',
  '@': '2',
  '#': '3',
  $: '4',
  '%': '5',
  '^': '6',
  '&': '7',
  '*': '8',
  '(': '9',
  ')': '0',
  _: 'minus',
  '+': 'equal',
  '{': 'left-center-bracket',
  '}': 'right-center-bracket',
  '|': 'backslash',
  ':': 'semicolon',
  '"': 'quote',
  '<': 'comma',
  '>': 'dot',
  '?': 'slash',
};

/** 把目标字符映射为键名与是否需要 Shift */
export function charToKey(char: string): { key: string; shift: boolean } | null {
  if (char.length !== 1) return null;
  if (char >= 'a' && char <= 'z') return { key: char, shift: false };
  if (char >= 'A' && char <= 'Z') return { key: char.toLowerCase(), shift: true };
  if (char >= '0' && char <= '9') return { key: char, shift: false };
  const unshifted = UNSHIFTED_KEY[char];
  if (unshifted) return { key: unshifted, shift: false };
  const shifted = SHIFTED_KEY[char];
  if (shifted) return { key: shifted, shift: true };
  return null;
}

/**
 * 获取目标字符的按键提示。
 * Shift 使用与主键相反的一侧（左手键按右 Shift，右手键按左 Shift），
 * 与 vkeyboardhand 的手势切换规则一致。
 */
export function getKeyHint(char: string): KeyHint | null {
  const mapped = charToKey(char);
  if (!mapped) return null;
  const finger = KEY_FINGER[mapped.key];
  if (!finger) return null;
  if (!mapped.shift) {
    return { keys: [mapped.key], mainKey: mapped.key, shift: false, finger };
  }
  const shiftKey: 'shift-left' | 'shift-right' = finger.startsWith('l')
    ? 'shift-right'
    : 'shift-left';
  return {
    keys: [shiftKey, mapped.key],
    mainKey: mapped.key,
    shift: true,
    shiftKey,
    finger,
  };
}

/** 从物理键盘事件 code 反查键名（同 vkeyboardhand.KEY_MAP） */
export const CODE_TO_KEY: Record<string, string> = {
  Backquote: 'tilda',
  Digit1: '1',
  Digit2: '2',
  Digit3: '3',
  Digit4: '4',
  Digit5: '5',
  Digit6: '6',
  Digit7: '7',
  Digit8: '8',
  Digit9: '9',
  Digit0: '0',
  Minus: 'minus',
  Equal: 'equal',
  KeyQ: 'q',
  KeyW: 'w',
  KeyE: 'e',
  KeyR: 'r',
  KeyT: 't',
  KeyY: 'y',
  KeyU: 'u',
  KeyI: 'i',
  KeyO: 'o',
  KeyP: 'p',
  BracketLeft: 'left-center-bracket',
  BracketRight: 'right-center-bracket',
  Backslash: 'backslash',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
  KeyF: 'f',
  KeyG: 'g',
  KeyH: 'h',
  KeyJ: 'j',
  KeyK: 'k',
  KeyL: 'l',
  Semicolon: 'semicolon',
  Quote: 'quote',
  KeyZ: 'z',
  KeyX: 'x',
  KeyC: 'c',
  KeyV: 'v',
  KeyB: 'b',
  KeyN: 'n',
  KeyM: 'm',
  Comma: 'comma',
  Period: 'dot',
  Slash: 'slash',
  Space: 'space',
  ShiftLeft: 'shift-left',
  ShiftRight: 'shift-right',
  Enter: 'enter',
  Backspace: 'backspace',
  Tab: 'tab',
  CapsLock: 'capslock',
  ControlLeft: 'control',
  AltLeft: 'alt-left',
  AltRight: 'alt-right',
};

/** 输入事件是否来自可编辑控件（需跳过，避免干扰正常输入） */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export interface StatsInput {
  /** 已确认输入的目标字符数（光标位置，退格后会减少） */
  typedChars: number;
  /** 累计正确按键次数（含退格后重新输入） */
  correctKeys: number;
  /** 累计错误按键次数 */
  errors: number;
  elapsedMs: number;
}

export interface TypingStats {
  wpm: number;
  cpm: number;
  accuracy: number;
  elapsedMs: number;
}

/** 计算速度与准确率：WPM = 字符数 / 5 / 分钟，CPM = 字符数 / 分钟 */
export function computeTypingStats({
  typedChars,
  correctKeys,
  errors,
  elapsedMs,
}: StatsInput): TypingStats {
  const safeElapsed = Math.max(0, elapsedMs);
  const minutes = safeElapsed / 60000;
  const wpm = minutes > 0 ? Math.round(typedChars / 5 / minutes) : 0;
  const cpm = minutes > 0 ? Math.round(typedChars / minutes) : 0;
  const totalKeys = correctKeys + errors;
  const accuracy = totalKeys > 0 ? Math.round((correctKeys / totalKeys) * 1000) / 10 : 100;
  return { wpm, cpm, accuracy, elapsedMs: safeElapsed };
}

/** 秒数格式化（默认保留一位小数） */
export function formatSeconds(ms: number, decimals = 1): string {
  return (Math.max(0, ms) / 1000).toFixed(decimals);
}

export interface DrillOptions {
  /** 可选字符池 */
  pool: string;
  /** 组数 */
  groupCount: number;
  /** 每组字符数 */
  groupSize: number;
  /** 字母大写概率（0~1，仅对字母生效） */
  uppercaseRatio?: number;
}

/** 生成指法练习文本：按组随机取字符，组间用空格分隔，避免连续重复字符 */
export function generateDrillText(
  { pool, groupCount, groupSize, uppercaseRatio = 0 }: DrillOptions,
  rng: () => number = Math.random,
): string {
  const source = [...pool];
  if (source.length === 0 || groupCount <= 0 || groupSize <= 0) return '';

  const pick = (): string => {
    let ch = source[Math.floor(rng() * source.length) % source.length];
    if (uppercaseRatio > 0 && ch >= 'a' && ch <= 'z' && rng() < uppercaseRatio) {
      ch = ch.toUpperCase();
    }
    return ch;
  };

  const groups: string[] = [];
  for (let g = 0; g < groupCount; g += 1) {
    let group = '';
    let prev = '';
    for (let i = 0; i < groupSize; i += 1) {
      let ch = pick();
      let guard = 0;
      while (ch === prev && guard < 6) {
        ch = pick();
        guard += 1;
      }
      group += ch;
      prev = ch;
    }
    groups.push(group);
  }
  return groups.join(' ');
}

/** 生成单词练习文本：随机抽取单词并避免相邻重复 */
export function generateWordText(
  words: readonly string[],
  count: number,
  rng: () => number = Math.random,
): string {
  if (words.length === 0 || count <= 0) return '';
  const result: string[] = [];
  let prev = '';
  for (let i = 0; i < count; i += 1) {
    let word = words[Math.floor(rng() * words.length) % words.length];
    let guard = 0;
    while (word === prev && words.length > 1 && guard < 8) {
      word = words[Math.floor(rng() * words.length) % words.length];
      guard += 1;
    }
    result.push(word);
    prev = word;
  }
  return result.join(' ');
}

/** 键盘主题偏好 */
export type KeyboardThemePreference = 'auto' | 'colorful' | 'dark';

export interface TypingPrefs {
  /** 按键音效 */
  sound: boolean;
  /** 是否显示虚拟键盘 */
  showKeyboard: boolean;
  /** 虚拟键盘主题 */
  keyboardTheme: KeyboardThemePreference;
}

export const DEFAULT_TYPING_PREFS: TypingPrefs = {
  sound: true,
  showKeyboard: true,
  keyboardTheme: 'auto',
};

export const TYPING_PREFS_KEY = 'jotme-typing-prefs';
export const TYPING_RECORDS_KEY = 'jotme-typing-records';

export interface TypingRecord {
  wpm: number;
  cpm: number;
  accuracy: number;
  /** 仅游戏模式使用 */
  score?: number;
  /** 记录时间戳 */
  at: number;
}

export type TypingRecordMap = Record<string, TypingRecord>;

function readStorageItem(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    // 存储不可用时静默忽略（隐私模式 / 配额不足）
  }
}

/** 读取用户偏好（缺省或格式错误时回退默认值） */
export function loadTypingPrefs(): TypingPrefs {
  const raw = readStorageItem(TYPING_PREFS_KEY);
  if (!raw) return { ...DEFAULT_TYPING_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<TypingPrefs> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_TYPING_PREFS };
    return {
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : DEFAULT_TYPING_PREFS.sound,
      showKeyboard:
        typeof parsed.showKeyboard === 'boolean'
          ? parsed.showKeyboard
          : DEFAULT_TYPING_PREFS.showKeyboard,
      keyboardTheme:
        parsed.keyboardTheme === 'colorful' ||
        parsed.keyboardTheme === 'dark' ||
        parsed.keyboardTheme === 'auto'
          ? parsed.keyboardTheme
          : DEFAULT_TYPING_PREFS.keyboardTheme,
    };
  } catch {
    return { ...DEFAULT_TYPING_PREFS };
  }
}

export function saveTypingPrefs(prefs: TypingPrefs): void {
  writeStorageItem(TYPING_PREFS_KEY, JSON.stringify(prefs));
}

/** 读取最佳成绩表 */
export function loadTypingRecords(): TypingRecordMap {
  const raw = readStorageItem(TYPING_RECORDS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: TypingRecordMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const rec = value as Partial<TypingRecord>;
      if (typeof rec.wpm !== 'number' || typeof rec.accuracy !== 'number') continue;
      result[key] = {
        wpm: rec.wpm,
        cpm: typeof rec.cpm === 'number' ? rec.cpm : 0,
        accuracy: rec.accuracy,
        score: typeof rec.score === 'number' ? rec.score : undefined,
        at: typeof rec.at === 'number' ? rec.at : 0,
      };
    }
    return result;
  } catch {
    return {};
  }
}

export function saveTypingRecords(records: TypingRecordMap): void {
  writeStorageItem(TYPING_RECORDS_KEY, JSON.stringify(records));
}

/** 判断新成绩是否优于旧成绩（游戏比分优先比分，练习模式优先 WPM、其次准确率） */
export function isBetterRecord(prev: TypingRecord | undefined, next: TypingRecord): boolean {
  if (!prev) return true;
  if (prev.score !== undefined || next.score !== undefined) {
    return (next.score ?? 0) > (prev.score ?? 0);
  }
  if (next.wpm !== prev.wpm) return next.wpm > prev.wpm;
  return next.accuracy > prev.accuracy;
}
