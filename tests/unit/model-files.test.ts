// @vitest-environment node
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(async (_url: string, _init?: RequestInit): Promise<Response> => new Response()),
  info: vi.fn(),
  warn: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { getPath: () => process.env.JOTME_MODELS_DIR || '' },
  net: { fetch: mocks.fetch },
}));
vi.mock('electron-log/main', () => ({
  default: { info: mocks.info, warn: mocks.warn, error: vi.fn() },
}));

import {
  buildModelSources,
  ensureModelFiles,
  getModelsDir,
  localModelPath,
  parseContentRange,
  setModelProgressSender,
  type ModelDownloadProgress,
} from '../../src/main/model-files';

let tempDir = '';

beforeEach(async () => {
  tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'jotme-model-files-'));
  process.env.JOTME_MODELS_DIR = tempDir;
  process.env.HF_ENDPOINT = 'https://mirror.test';
  mocks.fetch.mockReset();
  mocks.info.mockReset();
  mocks.warn.mockReset();
  setModelProgressSender(() => {});
});

afterEach(async () => {
  setModelProgressSender(() => {});
  delete process.env.JOTME_MODELS_DIR;
  delete process.env.HF_ENDPOINT;
  await fs.promises.rm(tempDir, { recursive: true, force: true });
});

describe('本地 AI 模型多源下载', () => {
  it('解析 Content-Range 并校验非法范围', () => {
    expect(parseContentRange('bytes 0-15/569789750')).toEqual({
      start: 0,
      end: 15,
      total: 569789750,
    });
    expect(parseContentRange('bytes 3-5/*')).toEqual({ start: 3, end: 5, total: 0 });
    expect(parseContentRange('bytes 5-3/10')).toBeNull();
    expect(parseContentRange('bytes 0-10/10')).toBeNull();
    expect(parseContentRange(null)).toBeNull();
  });

  it('按镜像、ModelScope、HuggingFace 顺序生成下载源并去重', () => {
    const sources = buildModelSources(
      'onnx-community/Qwen3-0.6B-ONNX',
      'onnx/model_q4f16.onnx',
      'https://hf-mirror.com/',
    );
    expect(sources.map((s) => s.url)).toEqual([
      'https://hf-mirror.com/onnx-community/Qwen3-0.6B-ONNX/resolve/main/onnx/model_q4f16.onnx',
      'https://modelscope.cn/models/onnx-community/Qwen3-0.6B-ONNX/resolve/master/onnx/model_q4f16.onnx',
      'https://huggingface.co/onnx-community/Qwen3-0.6B-ONNX/resolve/main/onnx/model_q4f16.onnx',
    ]);

    const deduped = buildModelSources('a/b', 'config.json', 'https://huggingface.co');
    expect(deduped.map((s) => s.url)).toEqual([
      'https://huggingface.co/a/b/resolve/main/config.json',
      'https://modelscope.cn/models/a/b/resolve/master/config.json',
    ]);
  });

  it('支持通过 JOTME_MODELS_DIR 指定模型缓存目录', () => {
    expect(getModelsDir()).toBe(path.resolve(tempDir));
  });

  it('存在 .download 分片时通过 Range 断点续传并报告进度', async () => {
    const modelId = 'test/resume';
    const file = 'onnx/model.onnx';
    const target = localModelPath(modelId, file);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(`${target}.download`, Buffer.from('abc'));

    mocks.fetch.mockImplementation(async (url, init) => {
      expect(url).toBe('https://mirror.test/test/resume/resolve/main/onnx/model.onnx');
      const headers = init?.headers as Record<string, string> | undefined;
      expect(headers?.Range).toBe('bytes=3-');
      return new Response('def', {
        status: 206,
        headers: { 'content-range': 'bytes 3-5/6' },
      });
    });

    const progress: ModelDownloadProgress[] = [];
    setModelProgressSender((p) => progress.push(p));

    const result = await ensureModelFiles(modelId, [file], []);

    expect(result).toEqual({ ok: true, missing: [] });
    expect(await fs.promises.readFile(target, 'utf8')).toBe('abcdef');
    expect(fs.existsSync(`${target}.download`)).toBe(false);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(progress[0]).toMatchObject({ modelId, file, loaded: 3, total: 6 });
    expect(progress.at(-1)).toMatchObject({ loaded: 6, total: 6, percent: 100 });
  });

  it('镜像 404 时立即回退 ModelScope 且不重复重试 404', async () => {
    const modelId = 'test/fallback';
    const file = 'config.json';

    mocks.fetch.mockImplementation(async (url) => {
      if (url.startsWith('https://mirror.test/')) return new Response('not found', { status: 404 });
      if (url.startsWith('https://modelscope.cn/')) {
        return new Response('{"ok":true}', {
          status: 200,
          headers: { 'content-length': '11' },
        });
      }
      throw new Error(`未预期的下载地址: ${url}`);
    });

    const result = await ensureModelFiles(modelId, [file], []);

    expect(result).toEqual({ ok: true, missing: [] });
    expect(await fs.promises.readFile(localModelPath(modelId, file), 'utf8')).toBe('{"ok":true}');
    expect(mocks.fetch.mock.calls.map((call) => call[0])).toEqual([
      'https://mirror.test/test/fallback/resolve/main/config.json',
      'https://modelscope.cn/models/test/fallback/resolve/master/config.json',
    ]);
  });

  it('下载提前断流时保留分片，下次重试从断点续传并校验大小', async () => {
    const modelId = 'test/truncated';
    const file = 'config.json';
    const target = localModelPath(modelId, file);
    let callCount = 0;

    mocks.fetch.mockImplementation(async (_url, init) => {
      callCount += 1;
      const headers = init?.headers as Record<string, string> | undefined;
      if (callCount === 1) {
        expect(headers?.Range).toBeUndefined();
        // 声明响应 5 字节，实际只返回 2 字节，模拟网络提前断开
        return new Response('ab', { status: 200, headers: { 'content-length': '5' } });
      }
      expect(headers?.Range).toBe('bytes=2-');
      return new Response('cde', {
        status: 206,
        headers: { 'content-range': 'bytes 2-4/5' },
      });
    });

    const result = await ensureModelFiles(modelId, [file], []);

    expect(result).toEqual({ ok: true, missing: [] });
    expect(callCount).toBe(2);
    expect(await fs.promises.readFile(target, 'utf8')).toBe('abcde');
    expect(fs.existsSync(`${target}.download`)).toBe(false);
  });

  it('所有源均返回 404 时 required 判定失败并记录缺失文件', async () => {
    const modelId = 'test/missing';
    const file = 'onnx/model.onnx';
    mocks.fetch.mockResolvedValue(new Response('not found', { status: 404 }));

    const result = await ensureModelFiles(modelId, [file], []);

    expect(result).toEqual({ ok: false, missing: [file] });
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    expect(mocks.warn).toHaveBeenCalled();
  });

  it('清单带期望大小时，已存在但大小不符的缓存会被删除并重新下载', async () => {
    const modelId = 'test/size-check';
    const file = 'onnx/model_q4f16.onnx';
    const target = localModelPath(modelId, file);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, 'old');

    mocks.fetch.mockImplementation(async () => new Response('abcdef', { status: 200 }));

    const result = await ensureModelFiles(modelId, [{ path: file, size: 6 }], []);

    expect(result).toEqual({ ok: true, missing: [] });
    expect(await fs.promises.readFile(target, 'utf8')).toBe('abcdef');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('下载内容超过清单大小会被清理并最终判定缺失', async () => {
    const modelId = 'test/oversize';
    const file = 'onnx/model.onnx';
    const target = localModelPath(modelId, file);

    mocks.fetch.mockImplementation(
      async () => new Response('abcdefg', { status: 200, headers: { 'content-length': '7' } }),
    );

    const result = await ensureModelFiles(modelId, [{ path: file, size: 6 }], []);

    expect(result).toEqual({ ok: false, missing: [file] });
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.existsSync(`${target}.download`)).toBe(false);
    // 大小与清单不一致属于不可重试错误，每个源只尝试一次
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  });

  it('同一模型不同 dtype 文件清单并发时不会错误复用 inflight 任务', async () => {
    const modelId = 'test/concurrent-dtype';
    const base = 'config.json';
    const weightA = 'onnx/model_q4f16.onnx';
    const weightB = 'onnx/model_quantized.onnx';

    mocks.fetch.mockImplementation(async (url) => {
      if (url.endsWith(base)) return new Response('cfg', { status: 200 });
      if (url.endsWith(weightA)) return new Response('weight-a', { status: 200 });
      if (url.endsWith(weightB)) return new Response('weight-b', { status: 200 });
      return new Response('not found', { status: 404 });
    });

    const [resA, resB] = await Promise.all([
      ensureModelFiles(modelId, [base, { path: weightA, size: 8 }], []),
      ensureModelFiles(modelId, [base, { path: weightB, size: 8 }], []),
    ]);

    expect(resA).toEqual({ ok: true, missing: [] });
    expect(resB).toEqual({ ok: true, missing: [] });
    expect(await fs.promises.readFile(localModelPath(modelId, weightA), 'utf8')).toBe('weight-a');
    expect(await fs.promises.readFile(localModelPath(modelId, weightB), 'utf8')).toBe('weight-b');
  });
});
