// src/renderer/src/lib/abortError.ts

/**
 * 创建标准 AbortError 风格的取消错误。
 *
 * 用于「取消 / 卸载 / Worker 重建」时显式 reject 挂起中的 Promise，
 * 避免调用方的 await 永久挂起（审查问题 #15）。
 * 命名与主进程惯例一致（src/main/ipc/ai.ipc.ts:225 按 error.name === 'AbortError' 识别取消）。
 */
export function createAbortError(message = '操作已取消'): Error {
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

/**
 * 判断错误是否为取消错误。
 * 调用方据此跳过失败提示与失败埋点——取消不是失败。
 */
export function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}
