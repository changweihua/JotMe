import { URL } from 'url';
import log from 'electron-log/main';

// shell.openExternal 允许打开的域名白名单。
// 子域名自动包含在内（例如 'docs.github.com' 匹配 'github.com'）。
// 新增域名时直接追加到该数组即可。
const ALLOWED_DOMAINS: readonly string[] = [
  'github.com',
  'github.io',
  'githubusercontent.com',
  'juejin.cn',
  'electronjs.org',
  'vitejs.dev',
  'vuejs.org',
  'developer.mozilla.org',
  'npmjs.com',
  'nodejs.org',
  'google.com',
  'google.com.hk',
  'www.google.com',
  'bing.com',
  'baidu.com',
  'stackoverflow.com',
  'stackexchange.com',
];

const ALLOWED_PROTOCOLS: readonly string[] = ['https:', 'http:', 'mailto:'];

/**
 * 判断一个 URL 是否允许被外部打开。
 *
 * 校验规则：
 * 1. 必须是可解析的 URL。
 * 2. 协议必须是 https:、http: 或 mailto:。
 * 3. 主机名必须与 ALLOWED_DOMAINS 中的某项相等（或为其子域名）。
 *
 * @param urlString 待校验的 URL 字符串。
 * @returns 通过全部校验返回 `true`，否则返回 `false`。
 */
export function isUrlAllowed(urlString: string): boolean {
  if (!urlString || typeof urlString !== 'string') {
    return false;
  }

  try {
    const url = new URL(urlString);

    // 协议校验
    if (!ALLOWED_PROTOCOLS.includes(url.protocol)) {
      return false;
    }

    // 域名白名单校验（不区分大小写，支持子域名）
    const hostname = url.hostname.toLowerCase();
    return ALLOWED_DOMAINS.some((domain) => hostname === domain || hostname.endsWith('.' + domain));
  } catch {
    // 格式错误 / 无法解析的 URL
    return false;
  }
}

/**
 * shell.openExternal 的安全封装。
 * 打开前先按白名单校验 URL。
 * 若 URL 被拦截，则记录警告并返回 false。
 */
export async function safeOpenExternal(
  url: string,
  shellModule: typeof import('electron').shell,
): Promise<boolean> {
  if (!isUrlAllowed(url)) {
    log.warn(`[Security] 已拦截非白名单 URL 的 openExternal 调用: ${url}`);
    return false;
  }
  await shellModule.openExternal(url);
  return true;
}
