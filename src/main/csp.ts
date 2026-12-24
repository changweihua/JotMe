/**
 * Content-Security-Policy 注入工具
 *
 * 通过 onHeadersReceived 给指定 session 的每个响应追加 CSP 响应头（仅生产环境调用）。
 * 主窗口走 defaultSession，径向菜单悬浮窗走独立的 radial-isolated session，
 * 两者必须分别注入，否则悬浮窗页面零 CSP，被注入的脚本可无限制执行。
 */
import type { Session } from 'electron';

/** 与主窗口一致的 CSP 策略 */
export const APP_CSP =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' http://localhost:* https://* ws://localhost:*; worker-src 'self' blob:; frame-src 'none'; object-src 'none'; base-uri 'self'";

/** 为指定 session 注入 CSP 响应头（每个 session 只能注册一次） */
export function applyCsp(ses: Session): void {
  ses.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [APP_CSP],
      },
    });
  });
}
