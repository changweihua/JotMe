/**
 * 为 Window.ai 补充 cancel 方法（流式健壮性改进中新增）。
 * 该声明补充 preload/index.d.ts，供渲染进程 tsconfig 使用。
 */
export {};

declare global {
  interface Window {
    ai: {
      invoke: (channel: string, ...args: any[]) => Promise<any>;
      on: (channel: string, listener: (...args: any[]) => void) => () => void;
      removeAllListeners: (channel: string) => void;
      cancel: (requestId: string) => Promise<void>;
      saveLLMToken: (modelId: string, token: string) => Promise<boolean>;
      getLLMToken: (modelId: string) => Promise<string | null>;
      deleteLLMToken: (modelId: string) => Promise<boolean>;
    };
  }
}
