import { useSyncExternalStore, type ReactNode } from 'react';

export type AnnouncePoliteness = 'polite' | 'assertive';

interface LiveSnapshot {
  polite: string;
  assertive: string;
}

let snapshot: LiveSnapshot = { polite: '', assertive: '' };
const listeners = new Set<() => void>();
const lastMessages: Record<AnnouncePoliteness, string> = { polite: '', assertive: '' };

/**
 * 让读屏器播报一条一次性消息。
 *
 * 用于没有 Toast 的异步流程节点（识别完成、下载完成、报告生成完毕）。
 * 连续播报同一文案时插入零宽空格，保证 DOM 变化能再次触发播报。
 */
export function announce(message: string, politeness: AnnouncePoliteness = 'polite'): void {
  if (!message) return;
  const next = lastMessages[politeness] === message ? `${message}\u200B` : message;
  lastMessages[politeness] = message;
  snapshot = { ...snapshot, [politeness]: next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): LiveSnapshot {
  return snapshot;
}

/**
 * 全局读屏播报区，挂载一次即可（NavLayout 根部）。
 * 两个区域常驻 DOM，视觉上 sr-only 不可见。
 */
export function LiveRegion(): ReactNode {
  const { polite, assertive } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {assertive}
      </div>
    </>
  );
}
