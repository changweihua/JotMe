// src/renderer/src/workers/hf-pipeline.worker.ts
// WebWorker 承载 HuggingFace transformers.js 推理，避免阻塞渲染线程。
// 渲染进程（useHuggingFaceModel）通过 postMessage 下发「加载 / 生成 / 识别」指令，
// 本 worker 回传「进度 / 流式 token / 结果」消息。
import {
  pipeline,
  env,
  TextStreamer,
  RawImage,
  AutoProcessor,
  AutoModelForImageTextToText,
} from '@huggingface/transformers';
import type { PipelineType, DataType, DeviceType } from '@huggingface/transformers';
import type { DType } from '../hooks/useHuggingFaceModel';
import { getExternalDataFormat } from '../lib/model-manifests';

// ---------- 环境配置（与渲染进程保持一致） ----------
// 禁止尝试本地模型路径，避免先请求 localhost 失败浪费时间
env.allowLocalModels = false;

// 固定使用国内镜像（huggingface.co 部分网络不可达）
const REMOTE_HOST = 'https://hf-mirror.com/';
// 本地文件夹缓存协议：主进程下载到 userData/models 后经此回放
const LOCAL_HOST = 'appmodel://models/';

type VlmFamily = 'glm-ocr' | 'lighton-ocr';

// ---------- 模块级模型缓存（worker 内跨调用复用） ----------
// 普通文本/传统 OCR 使用 pipeline；GLM-OCR / LightOnOCR 等 VLM 使用 processor + model 直接推理
type CachedEntry =
  | { kind: 'pipeline'; pipe: any }
  | { kind: 'vlm'; processor: any; model: any; family: VlmFamily };

// 使用 LRU 策略，最多保留 2 个模型，避免切换模型时旧模型常驻导致内存泄漏
const MAX_CACHED_MODELS = 2;
const modelCache = new Map<string, CachedEntry>();
const cacheKey = (task: string, modelId: string, dtype: string, device: string) =>
  `${task}|${modelId}|${dtype}|${device}`;

function disposeEntry(entry: CachedEntry): void {
  if (entry.kind === 'pipeline') {
    if (typeof entry.pipe?.dispose === 'function') entry.pipe.dispose();
    return;
  }
  if (typeof entry.model?.dispose === 'function') entry.model.dispose();
  if (typeof entry.processor?.dispose === 'function') entry.processor.dispose();
}

// 取缓存并把命中项移到末尾（最近使用）
function getFromCache(key: string): CachedEntry | undefined {
  if (!modelCache.has(key)) return undefined;
  const value = modelCache.get(key)!;
  modelCache.delete(key);
  modelCache.set(key, value);
  return value;
}

// 写入缓存，容量满时淘汰最旧（Map 首部）的模型并 dispose 释放显存/内存
function putInCache(key: string, value: CachedEntry): void {
  if (modelCache.has(key)) modelCache.delete(key);
  if (modelCache.size >= MAX_CACHED_MODELS) {
    const oldest = modelCache.keys().next().value;
    if (oldest) {
      const oldEntry = modelCache.get(oldest);
      if (oldEntry) disposeEntry(oldEntry);
      modelCache.delete(oldest);
      console.log(`[HF Worker] Evicted cached model: ${oldest}`);
    }
  }
  modelCache.set(key, value);
}

// ---------- 取消/版本控制状态 ----------
// 单一活动任务的版本追踪（同一时刻只有一个 generate/recognize 运行）
let currentTaskId: string = '';
let currentVersion: number = 0;

// ---------- Worker 作用域类型兼容（避免引入 webworker lib 与 DOM lib 冲突） ----------
const ctx = self as unknown as Worker;

// ---------- 消息类型 ----------
interface LoadMsg {
  type: 'load';
  rid: number;
  task: string;
  modelId: string;
  dtype: string;
  device: string;
  host: string; // REMOTE_HOST 或 LOCAL_HOST
  vlmFamily?: VlmFamily;
}
interface GenerateMsg {
  type: 'generate';
  rid: number;
  taskId: string;
  version: number;
  task: string;
  modelId: string;
  dtype: string;
  device: string;
  prompt: string;
  options: Record<string, any>;
}
interface RecognizeMsg {
  type: 'recognize';
  rid: number;
  taskId: string;
  version: number;
  task: string;
  modelId: string;
  dtype: string;
  device: string;
  imageData: string; // data URL 或远程 URL（可序列化）
  options: Record<string, any>;
}
interface CancelMsg {
  type: 'cancel';
  taskId: string;
}
type InboundMsg = LoadMsg | GenerateMsg | RecognizeMsg | CancelMsg;

// ---------- 加载模型 ----------
async function handleLoad(msg: LoadMsg) {
  const { rid, task, modelId, dtype, device, host, vlmFamily } = msg;
  const key = cacheKey(task, modelId, dtype, device);

  // 缓存命中：直接复用已加载的模型，不重复拉取
  if (getFromCache(key)) {
    ctx.postMessage({ type: 'loaded', rid });
    return;
  }

  env.remoteHost = host || REMOTE_HOST;

  const progress_callback = (info: any) => {
    if (info.status === 'progress_total') {
      ctx.postMessage({
        type: 'progress',
        rid,
        status: 'progress_total',
        progress: Math.round(info.progress || 0),
      });
    } else if (info.status === 'progress' && info.file) {
      ctx.postMessage({
        type: 'progress',
        rid,
        status: 'progress',
        file: info.file,
        progress: Math.round(info.progress || 0),
      });
    }
  };

  try {
    const externalDataFormat = getExternalDataFormat(modelId, dtype as DType);
    const externalDataOptions = externalDataFormat
      ? { use_external_data_format: externalDataFormat }
      : {};

    if (vlmFamily) {
      // 拆分 VLM（GLM-OCR / LightOnOCR）：image-to-text pipeline 不支持图文 prompt，
      // 必须使用 AutoProcessor + AutoModelForImageTextToText 直接构造多模态输入
      const processor = await AutoProcessor.from_pretrained(modelId, {
        progress_callback,
      } as any);
      const model = await AutoModelForImageTextToText.from_pretrained(modelId, {
        dtype: dtype as DataType,
        device: device as DeviceType,
        progress_callback,
        ...externalDataOptions,
      } as any);
      putInCache(key, { kind: 'vlm', processor, model, family: vlmFamily });
    } else {
      // task/dtype/device 由渲染层消息以 string 下发，收窄成 transformers.js 导出的
      // 联合类型（PipelineType / DataType / DeviceType）后再调用，避免 any 断言
      const pipe = await pipeline(task as PipelineType, modelId, {
        dtype: dtype as DataType,
        device: device as DeviceType,
        progress_callback,
        ...externalDataOptions,
      });
      putInCache(key, { kind: 'pipeline', pipe });
    }
    ctx.postMessage({ type: 'loaded', rid });
  } catch (err) {
    ctx.postMessage({ type: 'error', rid, message: (err as Error)?.message || String(err) });
  }
}

// ---------- 文本生成（流式 token） ----------
async function handleGenerate(msg: GenerateMsg) {
  const { rid, taskId, task, modelId, dtype, device, prompt, options } = msg;
  const entry = getFromCache(cacheKey(task, modelId, dtype, device));
  if (!entry || entry.kind !== 'pipeline') {
    ctx.postMessage({ type: 'error', rid, message: 'hf.err.notLoaded' });
    return;
  }
  const pipe = entry.pipe;

  // 更新活动任务状态
  currentVersion++;
  currentTaskId = taskId;
  const myVersion = currentVersion;

  // 版本检查：如果启动前就已过期，直接丢弃
  if (myVersion !== currentVersion) {
    ctx.postMessage({ type: 'cancelled', rid });
    return;
  }

  // 走模型 chat template，并显式关闭 thinking（Qwen3.5 默认可能开启思考，
  // 会挤占 max_new_tokens 预算导致正文为空或过短）
  let renderedPrompt = prompt;
  const tokenizer = pipe?.tokenizer;
  if (tokenizer?.chat_template && typeof tokenizer.apply_chat_template === 'function') {
    try {
      renderedPrompt = tokenizer.apply_chat_template([{ role: 'user', content: prompt }], {
        tokenize: false,
        add_generation_prompt: true,
        enable_thinking: false,
      });
    } catch (err) {
      console.warn('[HF Worker] chat template 渲染失败，回退原始提示词', err);
    }
  }

  let fullText = '';
  const streamer = new TextStreamer(pipe.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (text: string) => {
      // 在每个 token 回调中检查版本
      if (myVersion !== currentVersion) {
        throw new Error('__CANCELLED__');
      }
      fullText += text;
      ctx.postMessage({ type: 'token', rid, text });
    },
  });

  try {
    await pipe(renderedPrompt, {
      ...options,
      streamer,
    });
    // 最终版本检查
    if (myVersion !== currentVersion) {
      ctx.postMessage({ type: 'cancelled', rid });
      return;
    }
    ctx.postMessage({ type: 'done', rid, fullText });
  } catch (err) {
    // 如果是取消导致的异常，发送 cancelled 而不是 error
    if ((err as Error)?.message === '__CANCELLED__') {
      ctx.postMessage({ type: 'cancelled', rid });
      return;
    }
    ctx.postMessage({ type: 'error', rid, message: (err as Error)?.message || String(err) });
  }
}

// ---------- VLM OCR 推理（GLM-OCR / LightOnOCR） ----------
async function recognizeWithVlm(
  entry: Extract<CachedEntry, { kind: 'vlm' }>,
  msg: RecognizeMsg,
  myVersion: number,
  onToken: (text: string) => void,
): Promise<string> {
  const { imageData, options } = msg;
  const { processor, model, family } = entry;

  const image = await RawImage.read(imageData);
  const messages =
    family === 'glm-ocr'
      ? [
          {
            role: 'user',
            content: [
              { type: 'image' },
              { type: 'text', text: options.prompt || 'Text Recognition:' },
            ],
          },
        ]
      : [{ role: 'user', content: [{ type: 'image' }] }];

  const rendered: string = processor.apply_chat_template(messages, {
    tokenize: false,
    add_generation_prompt: true,
    enable_thinking: false,
  });

  // GLM 的 processor(text, images) 与 LightOnOCR/Pixtral 的 processor(images, text) 入参顺序不同
  const inputs =
    family === 'glm-ocr' ? await processor(rendered, [image]) : await processor([image], rendered);

  let fullText = '';
  const streamer = new TextStreamer(processor.tokenizer, {
    skip_prompt: true,
    skip_special_tokens: true,
    callback_function: (text: string) => {
      if (myVersion !== currentVersion) {
        throw new Error('__CANCELLED__');
      }
      fullText += text;
      onToken(text);
    },
  });

  const output = await model.generate({
    ...inputs,
    ...options,
    streamer,
  });

  if (!fullText && output) {
    try {
      fullText = processor.batch_decode(output, { skip_special_tokens: true })?.[0] || '';
    } catch {
      /* 流式回调已产出时输出张量格式可能不同，忽略解码失败 */
    }
  }
  return fullText;
}

// ---------- 图像识别（OCR，支持流式 token） ----------
async function handleRecognize(msg: RecognizeMsg) {
  const { rid, taskId, task, modelId, dtype, device, imageData, options } = msg;
  const entry = getFromCache(cacheKey(task, modelId, dtype, device));
  if (!entry) {
    ctx.postMessage({ type: 'error', rid, message: 'hf.err.notLoaded' });
    return;
  }

  // 更新活动任务状态
  currentVersion++;
  currentTaskId = taskId;
  const myVersion = currentVersion;

  // 版本检查
  if (myVersion !== currentVersion) {
    ctx.postMessage({ type: 'cancelled', rid });
    return;
  }

  try {
    let fullText = '';
    if (entry.kind === 'vlm') {
      fullText = await recognizeWithVlm(entry, msg, myVersion, (text) => {
        ctx.postMessage({ type: 'token', rid, text });
      });
    } else {
      const pipe = entry.pipe;
      let usedStreamer = false;
      const generateOptions: Record<string, any> = { ...options };

      // 传统 image-to-text 模型（如 MGP-STR）：若带 tokenizer 则流式回传
      if (pipe.tokenizer) {
        try {
          const streamer = new TextStreamer(pipe.tokenizer, {
            skip_special_tokens: true,
            callback_function: (text: string) => {
              // 在每个 token 回调中检查版本
              if (myVersion !== currentVersion) {
                throw new Error('__CANCELLED__');
              }
              fullText += text;
              ctx.postMessage({ type: 'token', rid, text });
            },
          });
          generateOptions.streamer = streamer;
          usedStreamer = true;
        } catch {
          usedStreamer = false;
        }
      }

      const output = await pipe(imageData, generateOptions);
      if (!usedStreamer || !fullText) {
        fullText = output?.[0]?.generated_text ?? '';
      }
    }

    // 最终版本检查
    if (myVersion !== currentVersion) {
      ctx.postMessage({ type: 'cancelled', rid });
      return;
    }
    ctx.postMessage({ type: 'result', rid, data: fullText });
  } catch (err) {
    // 如果是取消导致的异常，发送 cancelled 而不是 error
    if ((err as Error)?.message === '__CANCELLED__') {
      ctx.postMessage({ type: 'cancelled', rid });
      return;
    }
    ctx.postMessage({ type: 'error', rid, message: (err as Error)?.message || String(err) });
  }
}

// ---------- 消息入口 ----------
ctx.onmessage = (e: MessageEvent) => {
  const msg = e.data as InboundMsg;
  switch (msg.type) {
    case 'load':
      void handleLoad(msg);
      break;
    case 'generate':
      void handleGenerate(msg);
      break;
    case 'recognize':
      void handleRecognize(msg);
      break;
    case 'cancel':
      // 取消：递增版本号，使正在运行的任务过期
      if (msg.taskId === currentTaskId) {
        console.log(`[HF Worker] 取消任务 taskId=${msg.taskId}`);
        currentVersion++;
      }
      break;
  }
};

export {};
