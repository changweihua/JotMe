// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  store: new Map<string, string>(),
  encryptionAvailable: true,
  encrypt: vi.fn(),
  decrypt: vi.fn(),
  invalidate: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => mocks.encryptionAvailable,
    encryptString: mocks.encrypt,
    decryptString: mocks.decrypt,
  },
}));
vi.mock('../../src/main/db', () => ({
  getSetting: (key: string) => mocks.store.get(key) ?? null,
  setSetting: (key: string, value: string) => mocks.store.set(key, value),
  deleteSetting: (key: string) => mocks.store.delete(key),
}));
vi.mock('../../src/main/modelConfig', () => ({
  invalidateGlobalConfigCache: mocks.invalidate,
}));
vi.mock('electron-log/main', () => ({
  default: { warn: mocks.warn, error: vi.fn(), info: vi.fn() },
}));

import { deleteLLMToken, getLLMToken, saveLLMToken } from '../../src/main/secureSettings';

const KEY = 'llm_token_model-1';

describe('API Key 安全存储', () => {
  beforeEach(() => {
    mocks.store.clear();
    mocks.encryptionAvailable = true;
    mocks.encrypt.mockImplementation((token: string) => Buffer.from(`ENC:${token}`));
    mocks.decrypt.mockImplementation((buffer: Buffer) => {
      const text = buffer.toString();
      if (!text.startsWith('ENC:')) throw new Error('无法解密');
      return text.slice(4);
    });
  });

  it('加密可用时带格式前缀保存，读取时解密并失效配置缓存', () => {
    saveLLMToken('model-1', 'sk-secret-token');
    const stored = mocks.store.get(KEY) ?? '';
    expect(stored.startsWith('enc:v1:')).toBe(true);
    expect(stored).not.toContain('sk-secret-token');
    expect(getLLMToken('model-1')).toBe('sk-secret-token');
    expect(mocks.invalidate).toHaveBeenCalledTimes(1);
  });

  it('加密不可用时以回退格式保存并可读取', () => {
    mocks.encryptionAvailable = false;
    saveLLMToken('model-1', 'sk-plain');
    expect(mocks.store.get(KEY)).toBe('plain:v1:sk-plain');
    expect(getLLMToken('model-1')).toBe('sk-plain');
  });

  it('密文解密失败时返回 null，绝不把密文当明文返回', () => {
    mocks.store.set(KEY, `enc:v1:${Buffer.from('damaged').toString('base64')}`);
    expect(getLLMToken('model-1')).toBeNull();
    expect(mocks.warn).toHaveBeenCalled();
  });

  it('加密数据在安全存储不可用时返回 null 并记录告警', () => {
    mocks.store.set(KEY, `enc:v1:${Buffer.from('ENC:sk-value').toString('base64')}`);
    mocks.encryptionAvailable = false;
    expect(getLLMToken('model-1')).toBeNull();
    expect(mocks.warn).toHaveBeenCalled();
  });

  it('旧版无前缀密文可正常解密', () => {
    mocks.store.set(KEY, Buffer.from('ENC:sk-legacy').toString('base64'));
    expect(getLLMToken('model-1')).toBe('sk-legacy');
  });

  it('旧版明文回退（含连字符的密钥）可继续读取', () => {
    mocks.store.set(KEY, 'sk-legacy_plain-text_key');
    expect(getLLMToken('model-1')).toBe('sk-legacy_plain-text_key');
  });

  it('旧版外形像密文但解密失败的存储不会泄露为 token', () => {
    const damaged = Buffer.from('damaged-ciphertext-payload-1234567890').toString('base64');
    mocks.store.set(KEY, damaged);
    expect(getLLMToken('model-1')).toBeNull();
    expect(mocks.warn).toHaveBeenCalled();
  });

  it('加密过程抛错时回退保存并告警，不丢失新 token', () => {
    mocks.encrypt.mockImplementation(() => {
      throw new Error('加密失败');
    });
    saveLLMToken('model-1', 'sk-new');
    expect(mocks.store.get(KEY)).toBe('plain:v1:sk-new');
    expect(mocks.warn).toHaveBeenCalled();
    expect(mocks.invalidate).toHaveBeenCalled();
  });

  it('保存空 token 与删除都会清理存储并失效缓存', () => {
    saveLLMToken('model-1', 'sk-value');
    saveLLMToken('model-1', '');
    expect(mocks.store.has(KEY)).toBe(false);

    saveLLMToken('model-1', 'sk-value');
    deleteLLMToken('model-1');
    expect(mocks.store.has(KEY)).toBe(false);
    expect(mocks.invalidate).toHaveBeenCalledTimes(4);
  });
});
