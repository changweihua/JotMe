// src/renderer/src/hooks/useHuggingFaceModel.ts
import { useState, useEffect, useRef, useCallback } from 'react';
import { PipelineType } from '@huggingface/transformers';
import { useI18n } from '../stores/languageStore';
import type { TranslationKey } from '../lib/i18n';
import { createAbortError } from '../lib/abortError';
import { getModelManifest } from '../lib/model-manifests';

// ---------- 类型定义 ----------
export type ModelStatus = 'idle' | 'loading' | 'ready' | 'generating' | 'error';

export interface ProgressInfo {
  file: string;
  progress: number; // 0-100
}

export interface ModelOption {
  id: string;
  label: string;
  groupId: string;
}

// 定义 pipeline 允许的 dtype 类型（从 @huggingface/transformers 类型中提取）
export type DType =
  | 'auto'
  | 'fp32'
  | 'fp16'
  | 'q8'
  | 'int8'
  | 'uint8'
  | 'q4'
  | 'bnb4'
  | 'q2'
  | 'q2f16'
  | 'q1'
  | 'q1f16'
  | 'q4f16';

export type DeviceType = 'webgpu' | 'wasm' | 'cpu';

export interface UseModelOptions<T extends PipelineType> {
  task: T;
  modelList: ModelOption[];
  defaultModelId?: string;
  pipelineOptions?: {
    dtype?: DType;
    device?: DeviceType;
    max_new_tokens?: number;
    temperature?: number;
    do_sample?: boolean;
  };
}

// ---------- 固定使用国内镜像（huggingface.co 部分网络不可达） ----------
// 注意：remoteHost 必须以 / 结尾，否则拼接出 https://hf-mirror.comorg/... 全部 404
const REMOTE_HOST = 'https://hf-mirror.com/';
// 本地文件夹缓存协议：主进程下载到 userData/models 后经此回放（见 src/main/index.ts）
const LOCAL_HOST = 'appmodel://models/';

// ---------- 文件清单 ----------
const BASE_FILES = ['config.json', 'tokenizer_config.json', 'tokenizer.json'];
const OPTIONAL_FILES = [
  'generation_config.json',
  'preprocessor_config.json',
  'added_tokens.json',
  'special_tokens_map.json',
  'vocab.txt',
  'merges.txt',
  'vocab.json',
];
const weightFileFor = (dtype: DType): string => {
  switch (dtype) {
    case 'q4f16':
      return 'onnx/model_q4f16.onnx';
    case 'q8':
    case 'int8':
    case 'uint8':
      return 'onnx/model_quantized.onnx';
    case 'fp32':
    case 'auto':
      return 'onnx/model.onnx';
    default:
      return `onnx/model_${dtype}.onnx`;
  }
};

// ---------- WebWorker 单例（跨页面、跨挂载复用，模型保留在 worker 内供秒开） ----------
let worker: Worker | null = null;
const messageHandlers = new Map<number, (msg: any) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/hf-pipeline.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      // cancelled 消息通过 rid 路由
      if (msg.type === 'cancelled') {
        const handler = messageHandlers.get(msg.rid);
        if (handler) handler(msg);
        return;
      }
      const handler = messageHandlers.get(msg.rid);
      if (handler) handler(msg);
    };
  }
  return worker;
}

// 将 HTMLImageElement 转为可序列化（跨 worker 边界）的 data URL
async function toSerializableImage(src: HTMLImageElement | string): Promise<string> {
  if (typeof src === 'string') return src;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = src.naturalWidth || src.width;
    canvas.height = src.naturalHeight || src.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src.src;
    ctx.drawImage(src, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return src.src;
  }
}

// 生成唯一 taskId
let taskIdCounter = 0;
function generateTaskId(): string {
  return `hf-${Date.now()}-${++taskIdCounter}`;
}

export function useHuggingFaceModel<T extends PipelineType>({
  task,
  modelList,
  defaultModelId,
  pipelineOptions = {},
}: UseModelOptions<T>) {
  const { t } = useI18n();
  // Worker 只上报 hf.* 键名，由这里按当前语言翻译；其他文本原样透传
  const localize = useCallback(
    (message: string) => (message.startsWith('hf.') ? t(message as TranslationKey) : message),
    [t],
  );
  const defaultId = defaultModelId || modelList[0]?.id || '';

  // ---------- 状态 ----------
  const [status, setStatus] = useState<ModelStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [progressItems, setProgressItems] = useState<ProgressInfo[]>([]);
  const [overallProgress, setOverallProgress] = useState(0);
  const [currentModel, setCurrentModel] = useState<string>(defaultId);
  const [pendingModel, setPendingModel] = useState<string | null>(null);

  // ---------- Refs（引用）----------
  const loadIdRef = useRef<number>(0); // 每次 loadModel 自增，用于丢弃过期加载
  const reqIdRef = useRef<number>(0); // worker 请求自增 id
  const pendingModelRef = useRef<string | null>(null);
  const loadedComboRef = useRef<{ dtype: DType; device: DeviceType } | null>(null);
  const mountedRef = useRef<boolean>(true);
  const myRidsRef = useRef<Set<number>>(new Set()); // 本 hook 实例发起的请求，卸载时清理
  const activeTaskIdRef = useRef<string | null>(null); // 当前活动任务的 taskId，用于取消
  const activeRidRef = useRef<number | null>(null); // 当前活动请求的 rid，用于取消
  // 当前活动推理 Promise 的 reject：取消/卸载时显式 settle，避免调用方 await 永久挂起（审查问题 #15）。
  // 仅在 activeTaskIdRef 非空（任务未结束）时才会被 cancel() 调用，与 activeRidRef 同步清空
  const activeRejectRef = useRef<((e: Error) => void) | null>(null);

  useEffect(() => {
    pendingModelRef.current = pendingModel;
  }, [pendingModel]);

  // ---------- 取消函数 ----------
  const cancel = useCallback(() => {
    const taskId = activeTaskIdRef.current;
    if (!taskId) return;
    console.log(`[useHuggingFaceModel] 取消任务 taskId=${taskId}`);
    // 通知 worker 取消
    getWorker().postMessage({ type: 'cancel', taskId });
    // 清理本地状态
    const rid = activeRidRef.current;
    if (rid !== null) {
      messageHandlers.delete(rid);
      myRidsRef.current.delete(rid);
    }
    activeTaskIdRef.current = null;
    activeRidRef.current = null;
    // 显式 reject 挂起中的推理 Promise，避免调用方 await 永久挂起（审查问题 #15）。
    // worker 随后上报的 'cancelled' 因 handler 已删除而被忽略，不会二次 settle
    const reject = activeRejectRef.current;
    activeRejectRef.current = null;
    reject?.(createAbortError('模型任务已取消'));
    if (mountedRef.current) {
      setStatus('ready');
    }
  }, []);

  // ---------- 挂载/卸载清理 ----------
  useEffect(() => {
    mountedRef.current = true;
    // 把 ref 引用拷贝到 effect 局部变量，cleanup 不再直接读 ref.current
    const myRids = myRidsRef.current;
    return () => {
      mountedRef.current = false;
      // 卸载时取消任何正在运行的任务
      cancel();
      // 卸载时清理本实例注册的 worker 回调，避免对已卸载组件 setState
      myRids.forEach((rid) => messageHandlers.delete(rid));
      myRids.clear();
    };
  }, [cancel]);

  // ---------- 主进程下载进度合并（本地文件夹缓存） ----------
  useEffect(() => {
    if (status !== 'loading') return;
    const off = window.api.models.onProgress((p) => {
      if (p.modelId !== (pendingModelRef.current ?? currentModel)) return;
      const pct = p.percent >= 0 ? p.percent : 0;
      setProgressItems((prev) => {
        const existing = prev.find((item) => item.file === p.file);
        if (existing) {
          return prev.map((item) => (item.file === p.file ? { ...item, progress: pct } : item));
        }
        return [...prev, { file: p.file, progress: pct }];
      });
    });
    return off;
  }, [status, currentModel]);

  // ---------- 加载模型（带回退链 + worker 内缓存复用） ----------
  const loadModel = useCallback(
    async (modelId: string) => {
      const myLoadId = ++loadIdRef.current;
      if (!mountedRef.current) return;
      setStatus('loading');
      setError(null);
      setProgressItems([]);
      setOverallProgress(0);
      loadedComboRef.current = null;

      const requestedDtype = pipelineOptions.dtype || 'q4f16';
      const requestedDevice = pipelineOptions.device || 'webgpu';
      const manifest = getModelManifest(modelId);

      // 回退链：优先使用模型清单声明的回退组合；旧模型沿用 webgpu+q8 → wasm+q8
      const seen = new Set<string>();
      const attempts: { device: DeviceType; dtype: DType }[] = [];
      const addAttempt = (device: DeviceType, dtype: DType) => {
        // 清单里没有该 dtype 的权重文件时跳过，避免请求必 404 的组合
        if (manifest && !manifest.dtypes[dtype]) return;
        const key = `${device}/${dtype}`;
        if (seen.has(key)) return;
        seen.add(key);
        attempts.push({ device, dtype });
      };
      let firstDtype: DType = requestedDtype;
      if (manifest) {
        // 模型只提供固定精度（如 LightOnOCR-3 只有 q4）时使用其第一种可用精度
        if (!manifest.dtypes[requestedDtype]) {
          firstDtype = (Object.keys(manifest.dtypes)[0] as DType) || requestedDtype;
        }
        addAttempt(requestedDevice, firstDtype);
        for (const fb of manifest.fallbacks || []) addAttempt(fb.device, fb.dtype);
      } else {
        addAttempt(requestedDevice, requestedDtype);
        addAttempt('webgpu', 'q8');
        addAttempt('wasm', 'q8');
      }

      let lastError: Error | null = null;

      for (let i = 0; i < attempts.length; i++) {
        if (myLoadId !== loadIdRef.current) return;
        const { device, dtype } = attempts[i];

        // 先经主进程把文件下载到本地文件夹（已存在则秒过），
        // 成功则走 appmodel:// 协议本地回放；失败则回退直连镜像
        let host = REMOTE_HOST;
        try {
          const required = manifest
            ? manifest.dtypes[dtype] || []
            : [...BASE_FILES, weightFileFor(dtype)];
          const res = await window.api.models.ensure(
            modelId,
            required,
            manifest ? [] : OPTIONAL_FILES,
          );
          if (res?.ok) host = LOCAL_HOST;
        } catch {
          /* 主进程不可用时直连镜像 */
        }

        const ok = await new Promise<boolean>((resolve) => {
          const rid = ++reqIdRef.current;
          myRidsRef.current.add(rid);
          messageHandlers.set(rid, (msg: any) => {
            if (msg.type === 'progress') {
              if (myLoadId !== loadIdRef.current || !mountedRef.current) return;
              if (msg.status === 'progress_total') {
                setOverallProgress(Math.round(msg.progress || 0));
              } else if (msg.status === 'progress' && msg.file) {
                setProgressItems((prev) => {
                  const existing = prev.find((item) => item.file === msg.file);
                  if (existing) {
                    return prev.map((item) =>
                      item.file === msg.file
                        ? { ...item, progress: Math.round(msg.progress || 0) }
                        : item,
                    );
                  }
                  return [...prev, { file: msg.file, progress: Math.round(msg.progress || 0) }];
                });
              }
            } else if (msg.type === 'loaded') {
              messageHandlers.delete(rid);
              myRidsRef.current.delete(rid);
              if (myLoadId !== loadIdRef.current || !mountedRef.current) {
                resolve(false);
                return;
              }
              loadedComboRef.current = { dtype, device };
              setCurrentModel(modelId);
              setPendingModel(null);
              setStatus('ready');
              resolve(true);
            } else if (msg.type === 'error') {
              messageHandlers.delete(rid);
              myRidsRef.current.delete(rid);
              lastError = new Error(localize(msg.message || t('hf.err.unknown')));
              resolve(false);
            }
          });
          getWorker().postMessage({
            type: 'load',
            rid,
            task,
            modelId,
            dtype,
            device,
            host,
            vlmFamily: manifest?.vlmFamily,
          });
        });

        if (ok) return;
        if (myLoadId !== loadIdRef.current) return;
      }

      if (myLoadId !== loadIdRef.current || !mountedRef.current) return;
      setStatus('error');
      const msg = (lastError as Error | null)?.message || t('hf.err.unknown');
      setError(
        msg.includes('404') || msg.toLowerCase().includes('could not locate')
          ? t('hf.err.missingWeights', {
              attempts: attempts.map((a) => `${a.device}/${a.dtype}`).join(' / '),
            })
          : t('hf.err.network', { msg }),
      );
      setPendingModel(null);
    },
    [task, pipelineOptions.dtype, pipelineOptions.device, t, localize],
  );

  // ---------- 推理（文本生成，流式 token） ----------
  // onToken 每产生一个 token 即被调用，用于实现打字机效果
  const generateStream = useCallback(
    async (prompt: string, onToken?: (text: string) => void): Promise<string> => {
      if (!loadedComboRef.current) throw new Error(t('hf.err.notLoaded'));
      if (!mountedRef.current) throw new Error(t('hf.err.unmounted'));
      setStatus('generating');
      setError(null);
      const { dtype, device } = loadedComboRef.current;
      const rid = ++reqIdRef.current;
      const taskId = generateTaskId();
      myRidsRef.current.add(rid);
      activeTaskIdRef.current = taskId;
      activeRidRef.current = rid;
      return new Promise<string>((resolve, reject) => {
        // 登记 reject，供 cancel()（含卸载清理）显式结束本 Promise
        activeRejectRef.current = reject;
        messageHandlers.set(rid, (msg: any) => {
          if (msg.type === 'token') {
            onToken?.(msg.text);
          } else if (msg.type === 'cancelled') {
            messageHandlers.delete(rid);
            myRidsRef.current.delete(rid);
            activeTaskIdRef.current = null;
            activeRidRef.current = null;
            activeRejectRef.current = null;
            if (!mountedRef.current) return;
            setStatus('ready');
            resolve('');
          } else if (msg.type === 'done') {
            messageHandlers.delete(rid);
            myRidsRef.current.delete(rid);
            activeTaskIdRef.current = null;
            activeRidRef.current = null;
            activeRejectRef.current = null;
            if (!mountedRef.current) return;
            setStatus('ready');
            resolve(msg.fullText || '');
          } else if (msg.type === 'error') {
            messageHandlers.delete(rid);
            myRidsRef.current.delete(rid);
            activeTaskIdRef.current = null;
            activeRidRef.current = null;
            activeRejectRef.current = null;
            if (!mountedRef.current) return;
            setStatus('error');
            const message = localize(msg.message);
            setError(message);
            reject(new Error(message));
          }
        });
        getWorker().postMessage({
          type: 'generate',
          rid,
          taskId,
          version: 0, // 版本号由 worker 内部管理，此处占位
          task,
          modelId: currentModel,
          dtype,
          device,
          prompt,
          options: {
            max_new_tokens: pipelineOptions.max_new_tokens || 256,
            temperature: pipelineOptions.temperature || 0.7,
            do_sample: pipelineOptions.do_sample ?? true,
          },
        });
      });
    },
    [
      task,
      currentModel,
      pipelineOptions.max_new_tokens,
      pipelineOptions.temperature,
      pipelineOptions.do_sample,
      t,
      localize,
    ],
  );

  // 兼容旧调用：一次性返回完整文本
  const generate = useCallback(
    async (prompt: string): Promise<string> => generateStream(prompt),
    [generateStream],
  );

  // ---------- 推理（OCR 图像识别，worker 内执行，支持流式 token） ----------
  const recognize = useCallback(
    async (
      imageSource: HTMLImageElement | string,
      onToken?: (text: string) => void,
    ): Promise<string> => {
      if (!loadedComboRef.current) throw new Error(t('hf.err.notLoaded'));
      if (!mountedRef.current) throw new Error(t('hf.err.unmounted'));
      setStatus('generating');
      setError(null);
      const { dtype, device } = loadedComboRef.current;
      const imageData = await toSerializableImage(imageSource);
      const rid = ++reqIdRef.current;
      const taskId = generateTaskId();
      myRidsRef.current.add(rid);
      activeTaskIdRef.current = taskId;
      activeRidRef.current = rid;
      return new Promise<string>((resolve, reject) => {
        // 登记 reject，供 cancel()（含卸载清理）显式结束本 Promise
        activeRejectRef.current = reject;
        messageHandlers.set(rid, (msg: any) => {
          if (msg.type === 'token') {
            onToken?.(msg.text);
          } else if (msg.type === 'cancelled') {
            messageHandlers.delete(rid);
            myRidsRef.current.delete(rid);
            activeTaskIdRef.current = null;
            activeRidRef.current = null;
            activeRejectRef.current = null;
            if (!mountedRef.current) return;
            setStatus('ready');
            resolve('');
          } else if (msg.type === 'result') {
            messageHandlers.delete(rid);
            myRidsRef.current.delete(rid);
            activeTaskIdRef.current = null;
            activeRidRef.current = null;
            activeRejectRef.current = null;
            if (!mountedRef.current) return;
            setStatus('ready');
            resolve(msg.data || '');
          } else if (msg.type === 'error') {
            messageHandlers.delete(rid);
            myRidsRef.current.delete(rid);
            activeTaskIdRef.current = null;
            activeRidRef.current = null;
            activeRejectRef.current = null;
            if (!mountedRef.current) return;
            setStatus('error');
            const message = localize(msg.message);
            setError(message);
            reject(new Error(message));
          }
        });
        getWorker().postMessage({
          type: 'recognize',
          rid,
          taskId,
          version: 0, // 版本号由 worker 内部管理，此处占位
          task,
          modelId: currentModel,
          dtype,
          device,
          imageData,
          options: {
            max_new_tokens: pipelineOptions.max_new_tokens || 128,
          },
        });
      });
    },
    [task, currentModel, pipelineOptions.max_new_tokens, t, localize],
  );

  // ---------- 切换模型 ----------
  const switchModel = useCallback(
    async (modelId: string) => {
      if (modelId === currentModel) return;
      setPendingModel(modelId);
      await loadModel(modelId);
    },
    [currentModel, loadModel],
  );

  // ---------- 重试当前模型 ----------
  const retry = useCallback(() => {
    return loadModel(currentModel);
  }, [currentModel, loadModel]);

  // ---------- 首次加载（卸载时不销毁 worker，模型保留在 worker 内供下次复用） ----------
  // 通过一次性 ref 守卫，即使补全了 loadModel/currentModel 依赖，也只在挂载时执行一次，
  // 避免 currentModel 变化（switchModel 成功后 setCurrentModel）触发重复加载或循环渲染
  const initialLoadedRef = useRef(false);
  useEffect(() => {
    if (initialLoadedRef.current) return;
    initialLoadedRef.current = true;
    loadModel(currentModel);
  }, [loadModel, currentModel]);

  // ---------- 派生状态 ----------
  const loadingMessage = (() => {
    switch (status) {
      case 'loading':
        return t('hf.loading.model', { model: pendingModel || currentModel });
      case 'generating':
        return task === 'image-to-text' ? t('hf.loading.recognizing') : t('hf.loading.generating');
      case 'error':
        return t('hf.loading.failed');
      default:
        return '';
    }
  })();

  return {
    status,
    error,
    progressItems,
    overallProgress,
    loadingMessage,
    currentModel,
    pendingModel,
    generate,
    generateStream,
    recognize,
    cancel,
    switchModel,
    retry,
    modelList,
    isLoading: status === 'loading',
    isReady: status === 'ready',
    isGenerating: status === 'generating',
    isError: status === 'error',
  };
}
