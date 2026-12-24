/**
 * IPC 安全守卫 + 声明式 handler 注册器
 *
 * 职责：
 * 1. assertValidSender — 校验调用方是否为合法本地窗口
 * 2. guardedHandle — sender 校验 + schema 校验 + try/catch → IpcResult
 * 3. guardedQuery — 无入参查询的快捷注册（仅 sender + try/catch）
 */
import { app, ipcMain, BrowserWindow } from 'electron';
import type { IpcMainInvokeEvent, IpcMainEvent } from 'electron';
import { join } from 'node:path';
import { z } from 'zod';
import log from 'electron-log/main';
import { ok, fail, type IpcResult } from '../shared/ipc-result';

// ─── Sender 校验 ─────────────────────────────────────────────────────────────

const DANGEROUS_URL_PREFIXES = [
  'about:',
  'data:',
  'javascript:',
  'blob:',
  'filesystem:',
  'devtools:',
  'chrome:',
  'chrome-extension:',
  'view-source:',
];

/** 统一文件路径比较格式：斜杠统一、去首尾斜杠、Windows 下忽略大小写 */
function normalizeFsPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
}

/** 仅放行应用自身的渲染产物目录与启动页，不信任任意外部 file:// 文件 */
function isTrustedAppFile(normalizedPath: string): boolean {
  const appPath = app.getAppPath();
  const rendererDir = normalizeFsPath(join(appPath, 'out', 'renderer'));
  if (normalizedPath === rendererDir || normalizedPath.startsWith(`${rendererDir}/`)) {
    return true;
  }
  const splashPath = app.isPackaged
    ? join(process.resourcesPath, 'splash.html')
    : join(appPath, 'resources', 'splash.html');
  return normalizedPath === normalizeFsPath(splashPath);
}

/**
 * 校验 sender URL 是否来自受信任的应用页面：
 * - 显式拒绝 about:/data:/javascript:/devtools:/扩展协议等危险来源
 * - file: 仅放行应用自身渲染产物目录（appPath/out/renderer/）与启动页
 * - http 仅放行开发模式下 ELECTRON_RENDERER_URL 的同源地址
 */
export function isTrustedSenderUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  const lower = rawUrl.toLowerCase();
  if (DANGEROUS_URL_PREFIXES.some((prefix) => lower.startsWith(prefix))) return false;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:') {
      if (parsed.hostname && parsed.hostname !== 'localhost') return false;
      let pathname = parsed.pathname;
      try {
        pathname = decodeURIComponent(pathname);
      } catch {
        return false;
      }
      return isTrustedAppFile(normalizeFsPath(pathname));
    }

    if (parsed.protocol === 'http:') {
      const devRendererUrl = process.env['ELECTRON_RENDERER_URL'];
      if (!devRendererUrl) return false;
      try {
        return parsed.origin === new URL(devRendererUrl).origin;
      } catch {
        return false;
      }
    }

    return false;
  } catch {
    return false;
  }
}

/** 仅信任主框架：子 iframe / 独立 frame 一律拒绝 */
export function isMainFrameSender(frame: { top?: unknown } | null | undefined): boolean {
  if (!frame) return false;
  return frame.top === frame;
}

/**
 * 校验 IPC 事件发送方是否为合法的本地主窗口主框架。
 * 同时接受 invoke（IpcMainInvokeEvent）与 on（IpcMainEvent）事件。
 * 返回 true 表示通过，false 表示拒绝。
 */
export function assertValidSender(
  event: IpcMainInvokeEvent | IpcMainEvent,
  channel: string,
): boolean {
  try {
    const sender = event.sender;
    if (!sender || sender.isDestroyed()) {
      log.warn(`[IPC Guard] 🚫 ${channel}: sender 已销毁`);
      return false;
    }

    // 子 frame 与被嵌入页面不得借用主窗口 preload 权限
    if (!isMainFrameSender(event.senderFrame)) {
      log.warn(`[IPC Guard] 🚫 ${channel}: 调用方不是主框架`);
      return false;
    }

    const win = BrowserWindow.fromWebContents(sender);
    if (!win || win.isDestroyed()) {
      log.warn(`[IPC Guard] 🚫 ${channel}: sender 不属于任何窗口`);
      return false;
    }

    const url = sender.getURL();
    if (!isTrustedSenderUrl(url)) {
      log.warn(`[IPC Guard] 🚫 ${channel}: sender URL 不受信任: ${url}`);
      return false;
    }

    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.warn(`[IPC Guard] 🚫 ${channel}: sender 校验异常: ${message}`);
    return false;
  }
}

// ─── 声明式 Handler 注册器 ───────────────────────────────────────────────────

/**
 * 将 IPC 多参数扁平调用合并为单对象
 * ipcRenderer.invoke('ch', a, b, c) → handler 收到 { 第一个参数名: a, 第二个: b, ... }
 *
 * 当 schema 是 z.object 时，按属性名拆分传入的参数列表
 * 当 schema 不是 object（如 z.string）时，直接传递第一个参数
 */
function packArgs<T>(schema: z.ZodType<T>, args: unknown[]): unknown {
  // 如果 schema 是 z.object，按属性名拆分传入的参数列表
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape;
    const keys = Object.keys(shape);

    // 多参数：按 key 顺序打包
    if (args.length > 1) {
      const packed: Record<string, unknown> = {};
      for (let i = 0; i < args.length && i < keys.length; i++) {
        packed[keys[i]] = args[i];
      }
      return packed;
    }

    // 单参数且 schema 有明确 key：如果参数不是对象，包装为 { key: value }
    if (args.length === 1 && keys.length >= 1) {
      const first = args[0];
      if (first !== null && typeof first === 'object' && !Array.isArray(first)) {
        // 已经是对象，直接传
        return first;
      }
      // 原始值（string/number/boolean），包装为 { 第一个key: value }
      return { [keys[0]]: first };
    }
  }

  // 非 object schema 或无参数：直接传第一个
  return args[0];
}

/**
 * 声明式 IPC handler 注册器
 *
 * 自动包裹三层防御：
 *   Layer 0: sender 校验
 *   Layer 1: 入参 schema 校验（safeParse）
 *   Layer 2: 业务逻辑 try/catch
 *
 * handler 必须返回 IpcResult，永不 reject。
 *
 * 支持多参数 preload 调用：preload 发送 ipcRenderer.invoke('ch', a, b, c)
 * 时，按 schema 的 object key 自动打包为单对象。
 *
 * @example
 * // preload: ipcRenderer.invoke('worklog:add', content, category)
 * // schema: z.object({ content: z.string(), category: z.string().optional() })
 * guardedHandle('worklog:add', WorklogAddSchema, (data) => {
 *   // data = { content, category }
 *   return ok(addWorkLog(data.content, data.category))
 * })
 */
export function guardedHandle<T>(
  channel: string,
  schema: z.ZodType<T>,
  handler: (data: T, event: IpcMainInvokeEvent) => Promise<IpcResult> | IpcResult,
): void {
  ipcMain.handle(channel, async (event, ...args: unknown[]) => {
    // Layer 0: sender 校验
    if (!assertValidSender(event, channel)) {
      log.warn(`[IPC] 🚫 ${channel}: 非法调用方`);
      return fail('SENDER_INVALID', '非法调用方');
    }

    // 将多参数扁平调用打包为单对象
    const raw = packArgs(schema, args);

    // Layer 1: 入参 schema 校验
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      log.warn(`[IPC] ⚠️ ${channel}: 参数校验失败`, parsed.error.issues);
      return fail('VALIDATION_FAILED', '参数校验失败', parsed.error.issues);
    }

    // Layer 2: 业务逻辑（统一 try/catch，永不 reject）
    try {
      return await handler(parsed.data, event);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      log.error(`[IPC] 💥 ${channel}: ${msg}`);
      return fail('UNKNOWN', msg);
    }
  });
}

/**
 * 无需 schema 的简单查询 handler（read-only getter）
 * 仅做 sender 校验 + try/catch
 *
 * @example
 * guardedQuery('worklog:list', () => {
 *   return ok(getWorkLogs())
 * })
 */
export function guardedQuery<T>(
  channel: string,
  handler: (event: IpcMainInvokeEvent) => Promise<IpcResult<T>> | IpcResult<T>,
): void {
  ipcMain.handle(channel, async (event) => {
    if (!assertValidSender(event, channel)) {
      return fail('SENDER_INVALID', '非法调用方');
    }
    try {
      return await handler(event);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      log.error(`[IPC] 💥 ${channel}: ${msg}`);
      return fail('UNKNOWN', msg);
    }
  });
}
