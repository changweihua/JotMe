/**
 * vkeyboardhand 类型声明（第三方包未提供 types 字段，这里按实际源码补齐）
 */
declare module 'vkeyboardhand' {
  export interface VKeyboardHandOptions {
    /** 键盘 SVG：地址、原始 SVG 字符串或 SVG 元素 */
    keyboard?: string | SVGElement;
    /** 手势 SVG：地址、原始 SVG 字符串或 SVG 元素 */
    hand?: string | SVGElement;
    /** 主题：colorful | bone | dark | robot | kingfish | milk */
    theme?: string;
    /** 是否监听系统键盘事件（由外部驱动时设为 false） */
    listenKeyboard?: boolean;
    /** 是否允许点击虚拟按键 */
    enableClick?: boolean;
    preventScroll?: boolean;
    showFingerLabel?: boolean;
    showFingerColors?: boolean;
    showBanner?: boolean;
    showHandBoth?: boolean;
    holdDelay?: number;
    keyboardClass?: string;
    onKeyDown?: (info: { key: string; code: string; finger: string; codeLabel?: string }) => void;
    onKeyUp?: (info: { key: string; code: string; finger: string }) => void;
    onKeyClick?: (info: { key: string; finger: string }, instance: VKeyboardHand) => void;
    onReady?: (instance: VKeyboardHand) => void;
    onError?: (error: unknown) => void;
    fingerMap?: Record<string, string>;
    keyMap?: Record<string, string>;
  }

  export default class VKeyboardHand {
    constructor(container: HTMLElement | string, options?: VKeyboardHandOptions);
    static create(container: HTMLElement | string, options?: VKeyboardHandOptions): VKeyboardHand;
    static KEY_MAP: Record<string, string>;
    static FINGER_MAP: Record<string, string>;
    static version: string;
    press(key: string, meta?: Record<string, unknown>): this;
    release(key: string, meta?: Record<string, unknown>): this;
    reset(): void;
    setTheme(theme: string): void;
    setClickEnabled(enabled: boolean): void;
    setShowHandBoth(both: boolean): void;
    getState(): Record<string, unknown>;
    destroy(): void;
  }
}

declare module 'vkeyboardhand/vkeyboardhand.css';

declare module 'vkeyboardhand/svg/keyboard.svg?raw' {
  const content: string;
  export default content;
}

declare module 'vkeyboardhand/svg/hand.svg?raw' {
  const content: string;
  export default content;
}
