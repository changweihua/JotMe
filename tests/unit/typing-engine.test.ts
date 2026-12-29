/**
 * 打字游戏核心引擎单元测试
 * 运行：npx vitest run tests/unit/typing-engine.test.ts
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeTypingStats,
  DEFAULT_TYPING_PREFS,
  formatSeconds,
  generateDrillText,
  generateWordText,
  getKeyHint,
  isBetterRecord,
  loadTypingPrefs,
  loadTypingRecords,
  saveTypingPrefs,
  saveTypingRecords,
} from '@/features/typing/engine';

describe('getKeyHint 指法提示', () => {
  it('小写字母不需要 Shift', () => {
    const hint = getKeyHint('a');
    expect(hint).not.toBeNull();
    expect(hint?.mainKey).toBe('a');
    expect(hint?.shift).toBe(false);
    expect(hint?.finger).toBe('lp');
  });

  it('大写字母需要另一侧 Shift', () => {
    const hint = getKeyHint('A');
    expect(hint?.shift).toBe(true);
    expect(hint?.shiftKey).toBe('shift-right');
    expect(hint?.mainKey).toBe('a');
  });

  it('空格映射到拇指', () => {
    const hint = getKeyHint(' ');
    expect(hint?.mainKey).toBe('space');
    expect(hint?.finger).toBe('th');
  });

  it('无法识别的字符返回 null', () => {
    expect(getKeyHint('中')).toBeNull();
  });
});

describe('computeTypingStats 统计计算', () => {
  it('按 5 字符一个单词计算 WPM 与准确率', () => {
    const stats = computeTypingStats({
      typedChars: 50,
      correctKeys: 45,
      errors: 5,
      elapsedMs: 60000,
    });
    expect(stats.wpm).toBe(10);
    expect(stats.cpm).toBe(50);
    expect(stats.accuracy).toBe(90);
  });

  it('未输入时准确率按 100 计', () => {
    const stats = computeTypingStats({
      typedChars: 0,
      correctKeys: 0,
      errors: 0,
      elapsedMs: 1000,
    });
    expect(stats.accuracy).toBe(100);
    expect(stats.wpm).toBe(0);
  });
});

describe('题目生成', () => {
  it('指法练习按组数生成并包含分隔空格', () => {
    const text = generateDrillText({ pool: 'asdfjkl;', groupCount: 4, groupSize: 5 });
    const groups = text.split(' ');
    expect(groups).toHaveLength(4);
    for (const group of groups) {
      expect(group).toHaveLength(5);
      for (const ch of group) expect('asdfjkl;').toContain(ch);
    }
  });

  it('单词练习不连续重复同一单词', () => {
    const words = ['alpha', 'beta', 'gamma'];
    const text = generateWordText(words, 10);
    const list = text.split(' ');
    expect(list).toHaveLength(10);
    for (let i = 1; i < list.length; i += 1) {
      expect(list[i]).not.toBe(list[i - 1]);
    }
  });

  it('空词库返回空字符串', () => {
    expect(generateWordText([], 5)).toBe('');
  });
});

describe('成绩与偏好持久化', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('isBetterRecord 优先比较得分再比较 WPM', () => {
    const base = { wpm: 40, cpm: 200, accuracy: 90, at: 1 };
    expect(isBetterRecord(undefined, base)).toBe(true);
    expect(isBetterRecord(base, { ...base, wpm: 50 })).toBe(true);
    expect(isBetterRecord(base, { ...base, wpm: 30 })).toBe(false);
    expect(isBetterRecord({ ...base, score: 100, at: 1 }, { ...base, score: 200, at: 2 })).toBe(
      true,
    );
  });

  it('偏好与成绩可读写，损坏的 JSON 回退默认值', () => {
    saveTypingPrefs({ sound: false, showKeyboard: false, keyboardTheme: 'dark' });
    expect(loadTypingPrefs()).toEqual({ sound: false, showKeyboard: false, keyboardTheme: 'dark' });

    saveTypingRecords({ 'lesson:home': { wpm: 35, cpm: 175, accuracy: 98, at: 10 } });
    expect(loadTypingRecords()['lesson:home']?.wpm).toBe(35);

    localStorage.setItem('jotme-typing-prefs', '{broken');
    expect(loadTypingPrefs()).toEqual(DEFAULT_TYPING_PREFS);
    localStorage.setItem('jotme-typing-records', '{broken');
    expect(loadTypingRecords()).toEqual({});
  });

  it('formatSeconds 保留指定小数位', () => {
    expect(formatSeconds(1234, 1)).toBe('1.2');
    expect(formatSeconds(-5, 0)).toBe('0');
  });
});
