// src/renderer/src/lib/model-manifests.ts
// 本地 AI 模型的完整文件清单：逐文件声明路径与精确字节数，
// 支持 external data（.onnx_data）与拆分 VLM（vision/embed/decoder）多权重文件。
import type { DType, DeviceType } from '../hooks/useHuggingFaceModel';

export type VlmFamily = 'glm-ocr' | 'lighton-ocr';

export interface ModelFileSpec {
  path: string;
  size: number;
}

export interface ModelFallback {
  device: DeviceType;
  dtype: DType;
}

export interface ModelManifest {
  kind: 'text' | 'vlm';
  /** VLM OCR 模型族，决定 processor 调用顺序与默认提示词 */
  vlmFamily?: VlmFamily;
  dtypes: Partial<Record<DType, ModelFileSpec[]>>;
  /** 首选组合失败后的回退组合（按顺序尝试） */
  fallbacks?: ModelFallback[];
}

/** 简写文件清单项 */
const f = (path: string, size: number): ModelFileSpec => ({ path, size });

// ---------- 公用文件片段 ----------
const QWEN35_08B_BASE = [
  f('chat_template.jinja', 7755),
  f('config.json', 1989),
  f('generation_config.json', 120),
  f('tokenizer.json', 19226111),
  f('tokenizer_config.json', 10027),
];

const QWEN35_2B_BASE = [
  f('chat_template.jinja', 7755),
  f('config.json', 2993),
  f('generation_config.json', 248),
  f('preprocessor_config.json', 336),
  f('processor_config.json', 1300),
  f('tokenizer.json', 19226111),
  f('tokenizer_config.json', 10069),
];

const GLM_OCR_BASE = [
  f('chat_template.jinja', 4606),
  f('config.json', 2022),
  f('generation_config.json', 166),
  f('preprocessor_config.json', 366),
  f('processor_config.json', 1495),
  f('tokenizer.json', 5420559),
  f('tokenizer_config.json', 5855),
];

const LIGHTON_OCR_3_BASE = [
  f('chat_template.jinja', 720),
  f('config.json', 3130),
  f('generation_config.json', 246),
  f('preprocessor_config.json', 675),
  f('processor_config.json', 748),
  f('tokenizer.json', 9117180),
  f('tokenizer_config.json', 1540),
];

const LFM_350M_BASE = [
  f('chat_template.jinja', 2553),
  f('config.json', 1443),
  f('generation_config.json', 136),
  f('tokenizer.json', 3297793),
  f('tokenizer_config.json', 3825),
];

const LFM_12B_BASE = [
  f('chat_template.jinja', 1783),
  f('config.json', 1599),
  f('generation_config.json', 131),
  f('tokenizer.json', 3297799),
  f('tokenizer_config.json', 2391),
];

const SMOLLM2_BASE = [
  f('config.json', 936),
  f('generation_config.json', 132),
  f('tokenizer.json', 2053526),
  f('tokenizer_config.json', 3794),
];

/** 模型 ID → 完整文件清单 */
export const MODEL_MANIFESTS: Record<string, ModelManifest> = {
  // ===================== 文本生成 =====================
  'onnx-community/Qwen3.5-0.8B-Text-ONNX': {
    kind: 'text',
    dtypes: {
      q4f16: [
        ...QWEN35_08B_BASE,
        f('onnx/model_q4f16.onnx', 597442),
        f('onnx/model_q4f16.onnx_data', 469331968),
      ],
      q8: [
        ...QWEN35_08B_BASE,
        f('onnx/model_quantized.onnx', 496549),
        f('onnx/model_quantized.onnx_data', 938450944),
      ],
    },
    fallbacks: [
      { device: 'webgpu', dtype: 'q8' },
      { device: 'wasm', dtype: 'q8' },
    ],
  },
  'onnx-community/SmolLM2-135M-Instruct-ONNX-GQA': {
    kind: 'text',
    dtypes: {
      q4f16: [...SMOLLM2_BASE, f('onnx/model_q4f16.onnx', 117690076)],
      q8: [...SMOLLM2_BASE, f('onnx/model_quantized.onnx', 137146931)],
    },
    fallbacks: [
      { device: 'webgpu', dtype: 'q8' },
      { device: 'wasm', dtype: 'q8' },
    ],
  },
  'onnx-community/LFM2.5-350M-ONNX': {
    kind: 'text',
    dtypes: {
      q4f16: [
        ...LFM_350M_BASE,
        f('onnx/model_q4f16.onnx', 182827),
        f('onnx/model_q4f16.onnx_data', 254965760),
      ],
      q8: [
        ...LFM_350M_BASE,
        f('onnx/model_quantized.onnx', 185941),
        f('onnx/model_quantized.onnx_data', 509931520),
      ],
    },
    fallbacks: [
      { device: 'webgpu', dtype: 'q8' },
      { device: 'wasm', dtype: 'q8' },
    ],
  },
  'onnx-community/Qwen3.5-2B-ONNX-OPT': {
    kind: 'text',
    dtypes: {
      // 文本生成流水线只加载 decoder_model_merged + embed_tokens，视觉编码器不会用到，不下载
      q4f16: [
        ...QWEN35_2B_BASE,
        f('onnx/decoder_model_merged_q4f16.onnx', 707377),
        f('onnx/decoder_model_merged_q4f16.onnx_data', 1088892928),
        f('onnx/embed_tokens_q4f16.onnx', 1064),
        f('onnx/embed_tokens_q4f16.onnx_data', 294010880),
      ],
      q8: [
        ...QWEN35_2B_BASE,
        f('onnx/decoder_model_merged_quantized.onnx', 575700),
        f('onnx/decoder_model_merged_quantized.onnx_data', 1589387264),
        f('onnx/decoder_model_merged_quantized.onnx_data_1', 588021760),
        f('onnx/embed_tokens_quantized.onnx', 880),
        f('onnx/embed_tokens_quantized.onnx_data', 588021760),
      ],
    },
    fallbacks: [
      { device: 'webgpu', dtype: 'q8' },
      { device: 'wasm', dtype: 'q8' },
    ],
  },
  'LiquidAI/LFM2.5-1.2B-Instruct-ONNX': {
    kind: 'text',
    dtypes: {
      q4f16: [
        ...LFM_12B_BASE,
        f('onnx/model_q4f16.onnx', 182795),
        f('onnx/model_q4f16.onnx_data', 760279040),
      ],
      q8: [
        ...LFM_12B_BASE,
        f('onnx/model_quantized.onnx', 185703),
        f('onnx/model_quantized.onnx_data', 1520558080),
      ],
    },
    // 官方不建议 WebGPU 使用 q8，回退时直接走 wasm q8
    fallbacks: [{ device: 'wasm', dtype: 'q8' }],
  },

  // ===================== OCR（VLM 自回归） =====================
  'onnx-community/GLM-OCR-ONNX': {
    kind: 'vlm',
    vlmFamily: 'glm-ocr',
    dtypes: {
      q4f16: [
        ...GLM_OCR_BASE,
        f('onnx/embed_tokens_q4f16.onnx', 1060),
        f('onnx/embed_tokens_q4f16.onnx_data', 52740096),
        f('onnx/decoder_model_merged_q4f16.onnx', 377830),
        f('onnx/decoder_model_merged_q4f16.onnx_data', 336844800),
        f('onnx/vision_encoder_q4f16.onnx', 474559),
        f('onnx/vision_encoder_q4f16.onnx_data', 262272000),
      ],
      q8: [
        ...GLM_OCR_BASE,
        f('onnx/embed_tokens_quantized.onnx', 877),
        f('onnx/embed_tokens_quantized.onnx_data', 105480192),
        f('onnx/decoder_model_merged_quantized.onnx', 316772),
        f('onnx/decoder_model_merged_quantized.onnx_data', 673290240),
        f('onnx/vision_encoder_quantized.onnx', 428813),
        f('onnx/vision_encoder_quantized.onnx_data', 524331008),
      ],
    },
    fallbacks: [
      { device: 'webgpu', dtype: 'q8' },
      { device: 'wasm', dtype: 'q8' },
    ],
  },
  'tpendragon/LightOnOCR-3-1B-ONNX': {
    kind: 'vlm',
    vlmFamily: 'lighton-ocr',
    dtypes: {
      // 该仓库只提供 q4 权重，没有 q4f16/q8
      q4: [
        ...LIGHTON_OCR_3_BASE,
        f('onnx/embed_tokens_q4.onnx', 850),
        f('onnx/embed_tokens_q4.onnx_data', 99670016),
        f('onnx/decoder_model_merged_q4.onnx', 381524),
        f('onnx/decoder_model_merged_q4.onnx_data', 390424576),
        f('onnx/vision_encoder_q4.onnx', 333215),
        f('onnx/vision_encoder_q4.onnx_data', 264593408),
      ],
    },
    // 无 q8 权重可用，最后尝试 wasm q4
    fallbacks: [{ device: 'wasm', dtype: 'q4' }],
  },
};

export function getModelManifest(modelId: string): ModelManifest | undefined {
  return MODEL_MANIFESTS[modelId];
}

/**
 * 根据模型清单推导当前 dtype 的 external data 映射（onnx 文件名 → 分片数）。
 * 部分上游仓库（如 GLM-OCR-ONNX）的 config.json 缺少 q4f16/quantized 的
 * use_external_data_format 声明；浏览器端模型以字节流传入 ONNX Runtime 时
 * 无法按路径自动寻找 .onnx_data，需要显式告知分片数量，否则加载失败。
 */
export function getExternalDataFormat(
  modelId: string,
  dtype: DType,
): Record<string, number> | undefined {
  const files = MODEL_MANIFESTS[modelId]?.dtypes[dtype];
  if (!files?.length) return undefined;

  const chunks = new Map<string, number>();
  for (const file of files) {
    const match = /^onnx\/(.+\.onnx)_data(?:_(\d+))?$/.exec(file.path);
    if (!match) continue;
    const onnxName = match[1];
    const index = match[2] ? Number(match[2]) : 0;
    chunks.set(onnxName, Math.max(chunks.get(onnxName) ?? 0, index + 1));
  }
  return chunks.size > 0 ? Object.fromEntries(chunks) : undefined;
}
