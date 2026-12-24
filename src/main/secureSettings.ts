import { safeStorage } from 'electron';
import log from 'electron-log/main';
// oxlint-disable-next-line import/no-cycle -- 有意保留的静态环：db 仅在函数体内被读取
import { deleteSetting, getSetting, setSetting } from './db';
// 静态引入 modelConfig 的缓存失效钩子。
// 此前用运行时 require('./modelConfig') 规避 modelConfig ↔ secureSettings 循环依赖，
// 但打包产物是单文件 bundle，裸 require 不会被 rolldown 改写，运行时必然
// Cannot find module './modelConfig'。
// 静态环在打包后是安全的：本模块只在 save/deleteLLMToken 函数体内调用失效钩子，
// 不在模块初始化阶段访问 modelConfig；而 invalidateGlobalConfigCache 是 function
// 声明，会被提升，即便两个模块初始化顺序互换也拿得到。
// 失效钩子语义保持不变：任何 token 写入都必须让 modelConfig 的全局配置缓存失效——
// token 是 GlobalModelConfig 的组成部分（loadToken 参与 config 构建），且
// settings.ipc.ts 的 llm-tokens:save/delete IPC 绕过 modelConfig.saveToken 直连本模块，
// 所以钩子必须留在本模块的 save/delete 内部，不能只挂在 saveToken 上。
// oxlint-disable-next-line import/no-cycle -- 有意保留的静态环：钩子仅在 save/delete 函数体内调用
import { invalidateGlobalConfigCache } from './modelConfig';

const ENCRYPTED_PREFIX = 'enc:v1:';
const PLAIN_FALLBACK_PREFIX = 'plain:v1:';

/** 旧版无前缀密文的外形判断：纯 Base64、长度达到 SHA/DPAPI 密文量级 */
function looksLikeLegacyCiphertext(value: string): boolean {
  if (value.length < 40 || value.length % 4 !== 0) return false;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}

function decryptPayload(payload: string, modelId: string): string | null {
  if (!safeStorage.isEncryptionAvailable()) {
    log.warn(`[secureSettings] ⚠️ 系统安全存储暂不可用，无法解密 ${modelId} 的 API Key`);
    return null;
  }
  try {
    const decrypted = safeStorage.decryptString(Buffer.from(payload, 'base64'));
    return decrypted || null;
  } catch (error) {
    // 解密失败是可预期的状态（系统钥匙串/DPAPI 变更、配置文件被复制到另一台机器），
    // 绝不能把密文当明文返回；降级为未配置，让用户重新填写即可，不影响其它功能。
    const message = error instanceof Error ? error.message : String(error);
    log.warn(
      `[secureSettings] ⚠️ 无法解密 ${modelId} 的 API Key，已忽略失效密文，请重新保存：${message}`,
    );
    return null;
  }
}

export function saveLLMToken(modelId: string, token: string): void {
  const key = `llm_token_${modelId}`;
  if (!token) {
    deleteSetting(key);
  } else if (safeStorage.isEncryptionAvailable()) {
    try {
      const payload = safeStorage.encryptString(token).toString('base64');
      setSetting(key, `${ENCRYPTED_PREFIX}${payload}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.warn(`[secureSettings] ⚠️ 加密 ${modelId} 的 API Key 失败，改用回退格式保存：${message}`);
      setSetting(key, `${PLAIN_FALLBACK_PREFIX}${token}`);
    }
  } else {
    // 回退：加密不可用时以带标记的明文格式存储（例如无 keyring 的 Linux）
    log.warn(`[secureSettings] ⚠️ 系统安全存储不可用，${modelId} 的 API Key 以回退格式保存`);
    setSetting(key, `${PLAIN_FALLBACK_PREFIX}${token}`);
  }
  // 先写 DB、后失效缓存（所有分支均覆盖）
  invalidateGlobalConfigCache();
}

export function getLLMToken(modelId: string): string | null {
  const stored = getSetting(`llm_token_${modelId}`);
  if (!stored) return null;

  if (stored.startsWith(ENCRYPTED_PREFIX)) {
    return decryptPayload(stored.slice(ENCRYPTED_PREFIX.length), modelId);
  }
  if (stored.startsWith(PLAIN_FALLBACK_PREFIX)) {
    return stored.slice(PLAIN_FALLBACK_PREFIX.length) || null;
  }

  // 旧版数据兼容：
  // 1) 优先按加密载荷尝试解密（旧版加密保存没有前缀）
  if (safeStorage.isEncryptionAvailable()) {
    try {
      const decrypted = safeStorage.decryptString(Buffer.from(stored, 'base64'));
      if (decrypted) return decrypted;
    } catch {
      // 解密失败可能来自旧版明文回退，需进一步区分
    }
  }
  // 2) 外形像密文却解不开：按失效密文处理，绝不原样当 token 返回
  if (looksLikeLegacyCiphertext(stored)) {
    log.warn(`[secureSettings] ⚠️ ${modelId} 的旧版 API Key 密文无法解密，已忽略，请重新保存`);
    return null;
  }
  // 3) 旧版无前缀明文回退（如 sk- 开头含连字符的 key）
  return stored;
}

export function deleteLLMToken(modelId: string): void {
  deleteSetting(`llm_token_${modelId}`);
  // 先删 DB、后失效缓存
  invalidateGlobalConfigCache();
}
