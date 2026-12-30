// src/main/model-files.ts
// 模型本地文件夹缓存：多源下载到 <modelsDir>/<modelId>/resolve/main/<file>
// 通过 appmodel:// 自定义协议回放给渲染进程（见 src/main/index.ts 的 protocol.handle）
import { app, net } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import log from 'electron-log/main';

const DEFAULT_MIRROR_HOST = 'https://hf-mirror.com';
const MODELSCOPE_HOST = 'https://modelscope.cn/models';
const HUGGINGFACE_HOST = 'https://huggingface.co';

// ---------- 网络优化配置 ----------
const MAX_CONCURRENT = 3; // 元数据等小文件最大并行下载数
const FETCH_TIMEOUT_MS = 30_000; // 建立连接/等待响应头超时
const STREAM_IDLE_TIMEOUT_MS = 90_000; // 下载过程中持续无数据超时（镜像限速时 30s 容易误判断流）
const MAX_ATTEMPTS_PER_SOURCE = 3; // 每个源最多尝试次数（失败后保留分片续传）
const RETRY_DELAY_MS = 1000; // 重试基础延迟

let cachedDir = '';
export function getModelsDir(): string {
  // 支持通过环境变量把模型缓存迁移到非系统盘（例如 D:\models），避免占用 C 盘
  const override = (process.env.JOTME_MODELS_DIR || '').trim();
  if (override) return path.resolve(override);
  if (!cachedDir) cachedDir = path.join(app.getPath('userData'), 'models');
  return cachedDir;
}

/** 本地路径与 HF URL 布局一致：<dir>/<modelId>/resolve/main/<file> */
export function localModelPath(modelId: string, file: string): string {
  return path.join(getModelsDir(), modelId, 'resolve', 'main', ...file.split('/'));
}

export interface ModelDownloadProgress {
  modelId: string;
  file: string;
  loaded: number;
  total: number;
  percent: number; // -1 = 总大小未知
}

type ProgressSender = ((p: ModelDownloadProgress) => void) | null;
let progressSender: ProgressSender = null;
export function setModelProgressSender(fn: NonNullable<ProgressSender>): void {
  progressSender = fn;
}

export interface ModelFileSpec {
  path: string;
  /** 期望字节数（来自模型仓库文件清单）；提供后会严格校验文件大小 */
  size?: number;
}

export type ModelFileInput = string | ModelFileSpec;

function normalizeFileSpec(input: ModelFileInput): ModelFileSpec {
  return typeof input === 'string' ? { path: input } : input;
}

async function fileExistsNonEmpty(p: string, expectedSize?: number): Promise<boolean> {
  try {
    const st = await fs.promises.stat(p);
    if (!st.isFile() || st.size <= 0) return false;
    if (typeof expectedSize === 'number' && expectedSize > 0 && st.size !== expectedSize) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function removeFileIfExists(p: string): Promise<void> {
  try {
    await fs.promises.unlink(p);
  } catch {
    /* 文件不存在或已被清理，忽略 */
  }
}

/** 延迟指定毫秒 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// 库类型缺口：electron 的 net.fetch 选项类型（RequestInit）与 Node 全局 AbortSignal 的类型定义不一致，
// 无法直接精确断言；此处用 Parameters 推导真实参数类型做两段断言，待 Electron/Node 类型对齐后可移除
type NetFetchInit = NonNullable<Parameters<typeof net.fetch>[1]>;

export interface ModelSource {
  name: string;
  url: string;
}

/** 规范化镜像地址：去掉尾部斜杠；未配置 HF_ENDPOINT 时默认使用 hf-mirror.com */
function getMirrorHost(): string {
  const host = (process.env.HF_ENDPOINT || DEFAULT_MIRROR_HOST).trim();
  return host.replace(/\/+$/, '');
}

/** 对路径逐段编码，保留模型 ID 与仓库内路径中的 `/` */
function encodePathSegments(value: string): string {
  return value.split('/').map(encodeURIComponent).join('/');
}

/**
 * 生成按优先级排列的下载源：
 * 1. HF 镜像（HF_ENDPOINT 可配置，默认 hf-mirror.com）
 * 2. ModelScope（国内源，ModelScope 镜像仓库默认分支为 master）
 * 3. HuggingFace 官方（兜底）
 */
export function buildModelSources(
  modelId: string,
  file: string,
  mirrorHost = getMirrorHost(),
): ModelSource[] {
  const normalizedMirror = mirrorHost.replace(/\/+$/, '');
  const modelPath = encodePathSegments(modelId);
  const filePath = encodePathSegments(file);
  const sources: ModelSource[] = [
    { name: 'mirror', url: `${normalizedMirror}/${modelPath}/resolve/main/${filePath}` },
    { name: 'modelscope', url: `${MODELSCOPE_HOST}/${modelPath}/resolve/master/${filePath}` },
    { name: 'huggingface', url: `${HUGGINGFACE_HOST}/${modelPath}/resolve/main/${filePath}` },
  ];

  // HF_ENDPOINT 指向官方或其他源时去重，避免重复请求同一地址
  const seen = new Set<string>();
  return sources.filter((source) => {
    if (seen.has(source.url)) return false;
    seen.add(source.url);
    return true;
  });
}

/** 解析 Content-Range：`bytes 3-10/100` → { start: 3, end: 10, total: 100 } */
export function parseContentRange(
  value: string | null,
): { start: number; end: number; total: number } | null {
  if (!value) return null;
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(value.trim());
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = match[3] === '*' ? 0 : Number(match[3]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start) return null;
  if (match[3] !== '*' && (!Number.isSafeInteger(total) || total <= end)) return null;
  return { start, end, total };
}

class DownloadError extends Error {
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = 'DownloadError';
    this.retryable = retryable;
  }
}

async function cancelBody(resp: Response): Promise<void> {
  try {
    await resp.body?.cancel();
  } catch {
    /* 取消失败不影响后续切换下载源 */
  }
}

/**
 * 单次下载尝试：
 * - 若存在 `.download` 分片，使用 HTTP Range 续传（仅当服务端返回 206 且起点匹配）
 * - 服务端忽略 Range（200）时自动覆盖重下
 * - 同时校验 Content-Range / Content-Length 对应的期望大小，提前断流时保留分片供下次续传
 */
async function downloadAttempt(
  modelId: string,
  file: string,
  source: ModelSource,
  target: string,
  expectedSize?: number,
): Promise<void> {
  const tmp = `${target}.download`;
  let existingSize = 0;
  try {
    const st = await fs.promises.stat(tmp);
    if (st.isFile() && st.size > 0) existingSize = st.size;
  } catch {
    existingSize = 0;
  }
  // 断点分片超出清单大小说明是旧版本残留：直接丢弃后重下
  if (expectedSize && expectedSize > 0 && existingSize > expectedSize) {
    await removeFileIfExists(tmp);
    existingSize = 0;
  }

  const headers: Record<string, string> = {};
  if (existingSize > 0) headers.Range = `bytes=${existingSize}-`;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = setTimeout(
    () => controller.abort(),
    FETCH_TIMEOUT_MS,
  );
  const clearTimer = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  const resetIdleTimer = (): void => {
    clearTimer();
    timer = setTimeout(() => controller.abort(), STREAM_IDLE_TIMEOUT_MS);
  };

  let resp: Response;
  try {
    resp = await net.fetch(source.url, {
      headers,
      signal: controller.signal,
    } as unknown as NetFetchInit);
  } catch (error) {
    clearTimer();
    const reason = controller.signal.aborted
      ? `请求超时（${FETCH_TIMEOUT_MS}ms）`
      : toErrorMessage(error);
    throw new DownloadError(`[${source.name}] ${reason}`, true);
  }

  if (resp.status === 416) {
    clearTimer();
    await cancelBody(resp);
    // 本地分片已失效或超出服务端文件大小：丢弃分片后由下一次尝试从头下载
    await removeFileIfExists(tmp);
    throw new DownloadError(`[${source.name}] HTTP 416（分片失效，将重新下载）`, true);
  }

  if (!resp.ok) {
    clearTimer();
    await cancelBody(resp);
    const retryable = resp.status === 408 || resp.status === 429 || resp.status >= 500;
    const statusText = resp.statusText ? ` ${resp.statusText}` : '';
    throw new DownloadError(`[${source.name}] HTTP ${resp.status}${statusText}`, retryable);
  }

  const body = resp.body;
  if (!body) {
    clearTimer();
    throw new DownloadError(`[${source.name}] 响应体为空`, false);
  }

  const contentEncoding = (resp.headers.get('content-encoding') || '').trim().toLowerCase();
  const isIdentityEncoding = contentEncoding === '' || contentEncoding === 'identity';
  const rangeInfo = parseContentRange(resp.headers.get('content-range'));

  let append = false;
  let loaded = 0;
  let expectedTotal = 0;

  if (resp.status === 206) {
    if (!rangeInfo || rangeInfo.start !== existingSize) {
      clearTimer();
      await cancelBody(resp);
      await removeFileIfExists(tmp);
      throw new DownloadError(
        `[${source.name}] Content-Range 与本地分片不匹配（${resp.headers.get('content-range') || '无'}）`,
        true,
      );
    }
    if (
      expectedSize &&
      expectedSize > 0 &&
      rangeInfo.total > 0 &&
      rangeInfo.total !== expectedSize
    ) {
      clearTimer();
      await cancelBody(resp);
      await removeFileIfExists(tmp);
      throw new DownloadError(
        `[${source.name}] 远端文件大小与清单不一致（${rangeInfo.total}/${expectedSize}）`,
        false,
      );
    }
    append = existingSize > 0;
    loaded = existingSize;
    expectedTotal = expectedSize || rangeInfo.total;
  } else {
    // 服务端忽略 Range 或首次下载：覆盖写入；只有未压缩响应才可用 content-length 校验大小
    const contentLength = Number(resp.headers.get('content-length') || 0);
    const headerTotal =
      isIdentityEncoding && Number.isFinite(contentLength) && contentLength > 0 ? contentLength : 0;
    if (expectedSize && expectedSize > 0 && headerTotal > 0 && headerTotal !== expectedSize) {
      clearTimer();
      await cancelBody(resp);
      await removeFileIfExists(tmp);
      throw new DownloadError(
        `[${source.name}] 远端文件大小与清单不一致（${headerTotal}/${expectedSize}）`,
        false,
      );
    }
    expectedTotal = expectedSize || headerTotal;
    loaded = 0;
    append = false;
  }

  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  const handle = await fs.promises.open(tmp, append ? 'a' : 'w');
  const reader = body.getReader();
  let handleClosed = false;
  let lastEmit = 0;

  const emitProgress = (force = false): void => {
    const now = Date.now();
    if (!force && now - lastEmit < 150) return;
    lastEmit = now;
    const percent =
      expectedTotal > 0 ? Math.min(100, Math.round((loaded / expectedTotal) * 100)) : -1;
    progressSender?.({
      modelId,
      file,
      loaded,
      total: expectedTotal,
      percent,
    });
  };

  try {
    // 续传时立即上报已有分片对应的进度
    if (loaded > 0) emitProgress(true);

    resetIdleTimer();
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        const reason = controller.signal.aborted
          ? `下载中断：${STREAM_IDLE_TIMEOUT_MS}ms 无数据`
          : toErrorMessage(error);
        throw new DownloadError(`[${source.name}] ${reason}`, true);
      }
      if (chunk.done) break;
      const value = chunk.value;
      if (!value || value.byteLength === 0) continue;
      resetIdleTimer();
      await handle.write(value);
      loaded += value.byteLength;
      emitProgress();
    }

    await handle.close();
    handleClosed = true;

    if (expectedTotal > 0 && loaded !== expectedTotal) {
      if (loaded > expectedTotal) {
        // 分片长度异常：清理后重下，避免把损坏文件重命名成正式缓存
        await removeFileIfExists(tmp);
        throw new DownloadError(
          `[${source.name}] 文件大小超出预期（${loaded}/${expectedTotal}），已清理重试`,
          true,
        );
      }
      // 提前断流：保留 .download 分片，下一次尝试从断点续传
      throw new DownloadError(
        `[${source.name}] 下载不完整（${loaded}/${expectedTotal}），将断点续传`,
        true,
      );
    }

    if (loaded <= 0) {
      await removeFileIfExists(tmp);
      throw new DownloadError(`[${source.name}] 下载结果为空`, false);
    }

    // 以落盘文件大小做最后一道完整性校验
    const st = await fs.promises.stat(tmp);
    if (st.size !== loaded) {
      throw new DownloadError(`[${source.name}] 落盘大小不一致（${st.size}/${loaded}）`, true);
    }

    progressSender?.({
      modelId,
      file,
      loaded,
      total: expectedTotal > 0 ? expectedTotal : loaded,
      percent: 100,
    });
    await fs.promises.rename(tmp, target);
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      /* 忽略 */
    }
    if (!handleClosed) {
      try {
        await handle.close();
      } catch {
        /* 忽略 */
      }
    }
    throw error instanceof DownloadError
      ? error
      : new DownloadError(`[${source.name}] ${toErrorMessage(error)}`, true);
  } finally {
    clearTimer();
  }
}

/**
 * 下载单个文件：已存在则跳过；按镜像源优先级依次尝试。
 * 同一源网络错误/断流会重试并从 `.download` 断点续传，404/403 等直接切换下一个源。
 */
async function downloadOne(modelId: string, file: string, expectedSize?: number): Promise<boolean> {
  const target = localModelPath(modelId, file);
  if (await fileExistsNonEmpty(target, expectedSize)) return true;
  // 已存在但大小不符的旧文件/半截文件必须删除后重下
  await removeFileIfExists(target);

  const sources = buildModelSources(modelId, file);
  let lastError = '未知错误';

  for (const source of sources) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_SOURCE; attempt++) {
      if (await fileExistsNonEmpty(target, expectedSize)) return true;
      try {
        await downloadAttempt(modelId, file, source, target, expectedSize);
        return true;
      } catch (error) {
        const failure =
          error instanceof DownloadError ? error : new DownloadError(toErrorMessage(error), true);
        lastError = failure.message;
        if (!failure.retryable) break;
        if (attempt + 1 < MAX_ATTEMPTS_PER_SOURCE) {
          log.info(`[ModelFiles] ${modelId}/${file} 下载失败，准备重试：${failure.message}`);
          await sleep(RETRY_DELAY_MS * Math.pow(2, attempt));
        }
      }
    }
    log.info(`[ModelFiles] ${modelId}/${file} 源 ${source.name} 不可用：${lastError}`);
  }

  log.warn(`[ModelFiles] ${modelId}/${file} 全部下载源均失败：${lastError}`);
  return false;
}

/** 并行下载多个小文件，限制并发数 */
async function downloadParallel(
  modelId: string,
  files: ModelFileSpec[],
  maxConcurrent = MAX_CONCURRENT,
): Promise<void> {
  if (files.length === 0) return;
  let nextIndex = 0;
  const workerCount = Math.min(maxConcurrent, files.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIndex < files.length) {
      const spec = files[nextIndex++];
      await downloadOne(modelId, spec.path, spec.size);
    }
  });
  await Promise.all(workers);
}

/** 大权重文件：单连接顺序下载更稳定，避免多连接抢占带宽或触发源站限流 */
function isWeightFile(file: string): boolean {
  return /\.(onnx|onnx_data|bin|safetensors|gguf|pt|pth|msgpack|h5)$/i.test(file);
}

const inflight = new Map<string, Promise<{ ok: boolean; missing: string[] }>>();
// 同一模型的不同 dtype / 文件清单串行执行，避免并发写同一文件的 .download 分片互相覆盖
const modelQueues = new Map<string, Promise<unknown>>();

function withModelLock<T>(modelId: string, task: () => Promise<T>): Promise<T> {
  const previous = modelQueues.get(modelId) ?? Promise.resolve();
  const run = previous.catch(() => {}).then(task);
  // 队列只跟踪完成状态，不向外传播异常，避免无人等待的队列条目产生未处理拒绝
  const settled = run.then(
    () => undefined,
    () => undefined,
  );
  const tracked = settled.finally(() => {
    if (modelQueues.get(modelId) === tracked) modelQueues.delete(modelId);
  });
  modelQueues.set(modelId, tracked);
  return run;
}

/**
 * 确保模型文件就绪：required 全部成功才算 ok；optional 失败静默忽略。
 * 同一模型 + 同一文件清单并发调用会去重复用同一个下载任务；
 * 同一模型的不同清单串行执行，避免共享文件并发写冲突。
 * 元数据等小文件并行下载（最多 3 个），权重文件单连接顺序下载；
 * 下载源按 hf-mirror（HF_ENDPOINT 可配置）→ ModelScope → HuggingFace 自动回退，
 * 失败文件通过 `.download` 分片断点续传并带指数退避重试。
 */
export function ensureModelFiles(
  modelId: string,
  required: ModelFileInput[],
  optional: ModelFileInput[],
): Promise<{ ok: boolean; missing: string[] }> {
  const requiredSpecs = required.map(normalizeFileSpec);
  const optionalSpecs = optional.map(normalizeFileSpec);
  // 同一文件只下载一次；required 优先，附带其大小校验信息
  const merged = new Map<string, { spec: ModelFileSpec; required: boolean }>();
  for (const spec of requiredSpecs) merged.set(spec.path, { spec, required: true });
  for (const spec of optionalSpecs) {
    if (!merged.has(spec.path)) merged.set(spec.path, { spec, required: false });
  }
  const inflightKey = `${modelId}|${JSON.stringify([...merged.values()])}`;
  const existing = inflight.get(inflightKey);
  if (existing) return existing;

  const task = withModelLock(modelId, async () => {
    // 先检查哪些文件已缓存，只下载缺失或大小不符的文件；大小不符的旧文件在锁内删除，
    // 避免多个并发调用同时删改同一个文件
    const toDownload: ModelFileSpec[] = [];
    const preMissing: string[] = [];

    for (const { spec } of merged.values()) {
      const target = localModelPath(modelId, spec.path);
      if (await fileExistsNonEmpty(target, spec.size)) continue;
      // 旧版本下载的半截文件 / 旧权重：大小不符直接清掉，避免被误判为已就绪
      await removeFileIfExists(target);
      toDownload.push(spec);
    }

    if (toDownload.length > 0) {
      // 小文件先并行下载，随后权重文件逐个顺序下载
      const smallFiles = toDownload.filter((spec) => !isWeightFile(spec.path));
      const weightFiles = toDownload.filter((spec) => isWeightFile(spec.path));
      await downloadParallel(modelId, smallFiles);
      for (const spec of weightFiles) {
        await downloadOne(modelId, spec.path, spec.size);
      }
    }

    // 检查 required 文件是否都成功且大小一致
    for (const spec of requiredSpecs) {
      if (!(await fileExistsNonEmpty(localModelPath(modelId, spec.path), spec.size))) {
        preMissing.push(spec.path);
      }
    }

    return { ok: preMissing.length === 0, missing: preMissing };
  });

  inflight.set(inflightKey, task);
  void task.then(
    () => {
      if (inflight.get(inflightKey) === task) inflight.delete(inflightKey);
    },
    () => {
      if (inflight.get(inflightKey) === task) inflight.delete(inflightKey);
    },
  );
  return task;
}
