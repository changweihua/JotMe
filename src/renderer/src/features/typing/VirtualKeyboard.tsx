import { useEffect, useMemo, useRef, useState } from 'react';
import VKeyboardHand from 'vkeyboardhand';
import 'vkeyboardhand/vkeyboardhand.css';
import keyboardSvg from 'vkeyboardhand/svg/keyboard.svg?raw';
import handSvg from 'vkeyboardhand/svg/hand.svg?raw';
import { CODE_TO_KEY, isEditableTarget } from './engine';
import './typing.css';

export type KbTheme = 'colorful' | 'bone' | 'dark' | 'robot' | 'kingfish' | 'milk';

export interface VirtualKeyboardProps {
  /** 期望按键（vkeyboardhand 键名，Shift 在前）；无实体按键按下时显示 */
  hintKeys: string[] | null;
  /** 键盘主题 */
  theme: KbTheme;
  className?: string;
}

/**
 * vkeyboardhand 的 React 封装。
 *
 * - 关闭组件内置键盘监听，由本组件统一监听物理按键（避免与页面输入逻辑冲突）
 * - 空闲时展示下一键提示（高亮键位 + 手势 + 指法标签）
 * - 按下实体键时切到真实按键反馈，松开后恢复提示
 */
export function VirtualKeyboard({ hintKeys, theme, className }: VirtualKeyboardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<VKeyboardHand | null>(null);
  const initialThemeRef = useRef(theme);
  const heldRef = useRef<string[]>([]);
  const [ready, setReady] = useState(false);
  const [heldKeys, setHeldKeys] = useState<string[]>([]);

  // 用字符串签名稳定数组依赖，避免父组件每帧产生新数组导致重复协调
  const hintSignature = hintKeys ? hintKeys.join(',') : '';

  // 创建实例（仅挂载时一次；主题变化由下方单独同步）
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let instance: VKeyboardHand | null = null;
    try {
      instance = new VKeyboardHand(container, {
        keyboard: keyboardSvg,
        hand: handSvg,
        theme: initialThemeRef.current,
        listenKeyboard: false,
        enableClick: false,
        preventScroll: false,
        showFingerLabel: true,
        showHandBoth: true,
        showBanner: false,
        onReady: () => {
          if (instanceRef.current === instance) setReady(true);
        },
        onError: (error) => {
          console.error('[typing] 虚拟键盘初始化失败', error);
        },
      });
      instanceRef.current = instance;
    } catch (error) {
      console.error('[typing] 虚拟键盘创建失败', error);
    }
    return () => {
      if (instance) instance.destroy();
      instanceRef.current = null;
      heldRef.current = [];
      setReady(false);
    };
  }, []);

  // 主题同步
  useEffect(() => {
    if (!ready) return;
    try {
      instanceRef.current?.setTheme(theme);
    } catch {
      // 主题切换失败不影响使用
    }
  }, [theme, ready]);

  // 监听物理按键，记录当前按住的键
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      const key = CODE_TO_KEY[event.code];
      if (!key) return;
      setHeldKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      const key = CODE_TO_KEY[event.code];
      if (!key) return;
      setHeldKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : prev));
    };
    const handleBlur = () => setHeldKeys([]);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // 协调按键高亮：有实体按键时显示实体按键，否则显示下一键提示
  useEffect(() => {
    if (!ready) return;
    const kb = instanceRef.current;
    if (!kb) return;
    const hintList = hintSignature ? hintSignature.split(',') : [];
    const desired = [...new Set(heldKeys.length > 0 ? heldKeys : hintList)];
    const desiredSet = new Set(desired);
    const prev = heldRef.current;
    const prevSet = new Set(prev);

    const isShift = (key: string) => key.startsWith('shift');
    // 先松开不再需要的键：普通键先于 Shift
    const toRelease = prev
      .filter((key) => !desiredSet.has(key))
      .sort((a, b) => Number(isShift(a)) - Number(isShift(b)));
    for (const key of toRelease) kb.release(key);
    // 再按下新键：Shift 先于普通键
    const toPress = desired
      .filter((key) => !prevSet.has(key))
      .sort((a, b) => Number(isShift(b)) - Number(isShift(a)));
    for (const key of toPress) kb.press(key);

    heldRef.current = desired;
  }, [ready, heldKeys, hintSignature]);

  const mergedClassName = useMemo(
    () => (className ? `typing-kb ${className}` : 'typing-kb'),
    [className],
  );

  return <div ref={containerRef} className={mergedClassName} />;
}
