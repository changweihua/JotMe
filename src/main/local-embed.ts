/**
 * dev 专用本地 embedding（transformers.js + onnxruntime-node）
 *
 * 仅在开发模式（!app.isPackaged）下启用：模型 onnx-community/embeddinggemma-2-ONNX
 * （q4 量化，文本模型约 174MB，输出 768 维向量）在本机 CPU 上推理，不调用远程
 * Embedding API、不需要 API Key、不计额度不记账单。打包版行为完全不变（仍走远程 API）。
 *
 * 实现要点：
 * - Electron 主进程 process.release.name === 'node'，transformers.js 会走
 *   onnxruntime-node（N-API v6，Electron 44 可直接加载，无需 rebuild）。
 * - 该包位于 devDependencies，必须在 electron.vite.config.ts 中 externalize，
 *   否则内联打包会在 sharp / createRequire(import.meta.url) 处崩溃。
 * - transformers.js 不读 HF_ENDPOINT 环境变量，必须手动设置 env.remoteHost 桥接镜像源；
 *   env.cacheDir 默认路径随 bundle 位置漂移，必须显式固定到 userData 下。
 * - 按模型卡要求，检索时 query 与 document 需加不同任务前缀，且必须
 *   pooling: 'mean' + normalize: true 才能用余弦相似度。
 */
import path from 'node:path';
import { app } from 'electron';
import log from 'electron-log/main';
// 仅类型导入：类型在编译期擦除，运行时不会加载该库（加载只发生在 dev 的动态 import 处）
import type { FeatureExtractionPipeline } from '@huggingface/transformers';

/** 本地 embedding 模型 ID（q4 量化，768 维，100+ 语言） */
export const LOCAL_EMBED_MODEL_ID = 'onnx-community/embeddinggemma-2-ONNX';

/** 本地 embedding 向量维度（EmbeddingGemma-2 原生 768 维；查询与文档向量维度必须一致） */
export const LOCAL_EMBED_DIMENSION = 768;

/** 文本角色：检索 query 与入库 document 使用不同任务前缀 */
export type LocalEmbedKind = 'query' | 'document';

/** 惰性单例：缓存 pipeline 创建中的 Promise，首次调用后复用 */
let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

/** env 是否已配置（pipeline 创建前只设一次） */
let envConfigured = false;

/**
 * 是否启用本地 embedding：仅 dev 模式（未打包）。
 * 打包版恒为 false，走原有远程 Embedding API，行为不变。
 */
export function isLocalEmbeddingEnabled(): boolean {
  return !app.isPackaged;
}

/**
 * 配置 transformers.js 运行环境（幂等，只执行一次，需在 pipeline 创建前调用）。
 */
function configureEnv(mod: typeof import('@huggingface/transformers')): void {
  if (envConfigured) return;
  // transformers.js 不读 HF_ENDPOINT 环境变量，必须手动桥接镜像源（hf-mirror.com 兼容 API 与 Range 请求）
  mod.env.remoteHost = `${(process.env.HF_ENDPOINT || 'https://hf-mirror.com').replace(/\/+$/, '')}/`;
  // 缓存目录固定到 userData 下，避免随 bundle 位置漂移
  mod.env.cacheDir = `${path.join(app.getPath('userData'), 'hf-models')}${path.sep}`;
  // 禁止从本地 ./models 目录查找，统一走远程镜像下载 + 本地缓存
  mod.env.allowLocalModels = false;
  envConfigured = true;
}

/**
 * 创建（或复用）feature-extraction pipeline 单例。
 * 失败时丢弃缓存的 Promise（下次调用重试），错误由调用方记录。
 */
async function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const start = Date.now();
      // 动态 import：打包版入口已守卫，永远不会执行到这里
      const mod = await import('@huggingface/transformers');
      configureEnv(mod);
      log.info(`[LocalEmbed] 正在加载本地 embedding 模型 ${LOCAL_EMBED_MODEL_ID}（q4, cpu）...`);
      // 仅文本向量化：显式移除视觉/音频编码器配置，否则 transformers.js 会额外下载并加载
      // vision_encoder / audio_encoder 权重（约 300MB），首次加载耗时也会明显增加
      const config = await mod.AutoConfig.from_pretrained(LOCAL_EMBED_MODEL_ID);
      const textOnlyConfig = config as typeof config & {
        vision_config?: unknown;
        audio_config?: unknown;
      };
      textOnlyConfig.vision_config = null;
      textOnlyConfig.audio_config = null;
      const extractor = await mod.pipeline('feature-extraction', LOCAL_EMBED_MODEL_ID, {
        dtype: 'q4',
        device: 'cpu',
        config: textOnlyConfig,
      });
      log.info(`[LocalEmbed] 模型加载完成，耗时 ${Date.now() - start}ms`);
      return extractor;
    })().catch((err) => {
      // 失败时丢弃缓存的 Promise，下次调用可重试
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
}

/**
 * 为 EmbeddingGemma-2 拼接任务前缀（模型卡推荐格式）：
 * - query:    `task: search result | query: ...`
 * - document: `title: none | text: ...`
 */
function withTaskPrompt(text: string, kind: LocalEmbedKind): string {
  return kind === 'query' ? `task: search result | query: ${text}` : `title: none | text: ${text}`;
}

/**
 * 批量生成本地 embedding（dev 专用）。
 *
 * @param texts 待向量化文本数组
 * @param kind 文本角色：检索查询用 query，入库 worklog 用 document
 * @returns 与 texts 一一对应的 768 维 L2 归一化向量数组（mean pooling + normalize）
 */
export async function localEmbed(
  texts: string[],
  kind: LocalEmbedKind = 'document',
): Promise<number[][]> {
  // 打包版守卫：打包产物不含该依赖（externalize + devDependencies），直接抛错，永不加载
  if (app.isPackaged) {
    throw new Error('本地 embedding 仅在开发模式可用，打包版请配置远程 Embedding API');
  }
  if (texts.length === 0) return [];

  const extractor = await getExtractor();
  const start = Date.now();
  // 必须 mean pooling + normalize，归一化后向量才能直接用余弦相似度
  const inputs = texts.map((text) => withTaskPrompt(text, kind));
  const output = await extractor(inputs, { pooling: 'mean', normalize: true });
  const vectors = output.tolist() as number[][];
  log.info(`[LocalEmbed] 本地向量化完成: 文本数 ${texts.length}, 耗时 ${Date.now() - start}ms`);
  return vectors;
}
