/**
 * 日志脱敏器 —— 在日志写入 electron-log 输出前屏蔽敏感字段。
 *
 * 两层保护：
 * 1. 模式匹配层：用正则替换日志字符串中内联出现的令牌 / 密钥。
 * 2. 对象层：在结构化日志数据中屏蔽已知的敏感字段名。
 */

// ── 内联敏感数据的模式匹配脱敏 ──────────────────────────────────────────────

const SENSITIVE_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  // Bearer 令牌：Bearer <token>
  { pattern: /(Bearer\s+)([A-Za-z0-9._-]{8,})/gi, replacement: '$1***REDACTED***' },
  // Authorization 请求头的值：Authorization: <value> 或 "authorization": "<value>"
  {
    pattern: /(authorization['"]?\s*[:=]\s*['"]?)([^'"}\s,;]+)/gi,
    replacement: '$1***REDACTED***',
  },
  // 通过 = 或 : 赋值的 API 密钥 / 令牌 / 密码（key=value 或 key:value 形式）
  {
    pattern:
      /(api[_-]?key|apikey|token|password|passwd|secret|access_token|refresh_token|private_key|bark_key)\s*[=:]\s*['"]?([^\s'"',;}\])]+)/gi,
    replacement: '$1=***REDACTED***',
  },
  // JWT 令牌（eyJ.... 开头）
  { pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, replacement: '***JWT_REDACTED***' },
  // 形似长随机串的十六进制 API 密钥（32 位以上十六进制字符）
  { pattern: /\b([a-f0-9]{32,})\b/gi, replacement: '***REDACTED***' },
];

// ── 对象层字段屏蔽 ─────────────────────────────────────────────────────────

const SENSITIVE_FIELDS = new Set([
  'api_key',
  'apikey',
  'apiKey',
  'Api-Key',
  'token',
  'access_token',
  'refresh_token',
  'password',
  'passwd',
  'secret',
  'client_secret',
  'authorization',
  'Authorization',
  'bearer',
  'Bearer',
  'bark_key',
  'barkKey',
  'BARK_KEY',
  'private_key',
  'privateKey',
  'device_key',
  'x-api-key',
]);

// ── 公开 API ───────────────────────────────────────────────────────────────

/**
 * 对日志消息字符串做模式匹配脱敏。
 * 可安全传入任意字符串 —— 未命中任何模式时原样返回。
 */
export function sanitizeLogMessage(message: string): string {
  let sanitized = message;
  for (const { pattern, replacement } of SENSITIVE_PATTERNS) {
    // 重置全局正则的 lastIndex，避免跨调用复用时状态残留
    pattern.lastIndex = 0;
    sanitized = sanitized.replace(pattern, replacement);
  }
  return sanitized;
}

/**
 * 对对象的字符串值做模式匹配脱敏，
 * 并对已知敏感字段名的值做整体屏蔽。
 */
export function sanitizeObject(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_FIELDS.has(key)) {
      // 完全屏蔽已知的敏感字段
      result[key] = typeof value === 'string' ? '***REDACTED***' : '[REDACTED]';
    } else if (typeof value === 'string') {
      result[key] = sanitizeLogMessage(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * 处理一条 electron-log 消息，对文本与变量分别脱敏。
 * 设计为 `log.transports.*.processor` 使用。
 *
 * electron-log v5 processor 签名：(message: LogMessage) => LogMessage
 * LogMessage 结构：{ date, level, variables, text }
 */
export function createSanitizingProcessor(
  originalProcessor?: (msg: any) => any,
): (msg: any) => any {
  return (message: { date: Date; level: string; variables: unknown[]; text: string }) => {
    // 对文本部分做脱敏
    if (typeof message.text === 'string') {
      message.text = sanitizeLogMessage(message.text);
    }

    // 对结构化变量做脱敏（log 调用中作为额外参数传入的对象）
    if (Array.isArray(message.variables)) {
      message.variables = message.variables.map((v) => {
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
          return sanitizeObject(v as Record<string, unknown>);
        }
        if (typeof v === 'string') {
          return sanitizeLogMessage(v);
        }
        return v;
      });
    }

    // 若之前已设置 processor，则串联调用原 processor
    if (typeof originalProcessor === 'function') {
      return originalProcessor(message);
    }

    return message;
  };
}
