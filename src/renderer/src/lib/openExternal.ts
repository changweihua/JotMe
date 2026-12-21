/**
 * 打开外部链接的安全封装。
 * RSS 源等外部数据可能携带 javascript:、data: 等危险 URL，
 * 统一在此校验 scheme，仅放行 http/https。
 */

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

/** 判断 URL 是否为可安全打开的 http/https 链接 */
export function isSafeExternalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    // URL 构造会把 scheme 归一化为小写（如 JAVASCRIPT: → javascript:）
    return ALLOWED_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

/**
 * 校验 scheme 后在新窗口打开外部链接。
 * @returns 是否成功打开（非法 scheme 静默拒绝并输出警告）
 */
export function openExternalUrl(url: string | null | undefined): boolean {
  if (!url || !isSafeExternalUrl(url)) {
    console.warn(`[openExternal] 已拒绝打开非 http/https 链接: ${url}`);
    return false;
  }
  window.open(url, '_blank');
  return true;
}
