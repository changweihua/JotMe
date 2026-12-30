// src/renderer/src/hooks/useONNXModel.ts
import type { TranslationKey } from '../lib/i18n';
import { useHuggingFaceModel, ModelOption } from './useHuggingFaceModel';

// ---------- 模型分组 ----------
export const MODEL_GROUPS = [
  { id: 'ultra-light', label: '超轻量级 (< 1B)', labelKey: 'onnx.group.ultraLight' },
  { id: 'light', label: '轻量级 (1B ~ 4B)', labelKey: 'onnx.group.light' },
] as const satisfies readonly {
  id: string;
  label: string;
  labelKey: TranslationKey;
}[];
export type ModelGroupId = (typeof MODEL_GROUPS)[number]['id'];

// ---------- 可用模型列表（label 为模型名/技术名，跨语言通用；labelKey 仅给含中文释义的项） ----------
export const AVAILABLE_MODELS: (ModelOption & {
  groupId: ModelGroupId;
  labelKey?: TranslationKey;
})[] = [
  // 超轻量级
  {
    id: 'onnx-community/Qwen3.5-0.8B-Text-ONNX',
    label: 'Qwen3.5 0.8B (Default)',
    labelKey: 'onnx.model.qwen3_5_0_8b',
    groupId: 'ultra-light',
  },
  {
    id: 'onnx-community/SmolLM2-135M-Instruct-ONNX-GQA',
    label: 'SmolLM2 135M GQA',
    groupId: 'ultra-light',
  },
  { id: 'onnx-community/LFM2.5-350M-ONNX', label: 'LFM2.5 350M', groupId: 'ultra-light' },
  // 轻量级
  {
    id: 'onnx-community/Qwen3.5-2B-ONNX-OPT',
    label: 'Qwen3.5 2B (Balanced)',
    labelKey: 'onnx.model.qwen3_5_2b',
    groupId: 'light',
  },
  {
    id: 'LiquidAI/LFM2.5-1.2B-Instruct-ONNX',
    label: 'LFM2.5 1.2B Instruct',
    groupId: 'light',
  },
];

export const getModelsByGroup = (groupId: ModelGroupId) =>
  AVAILABLE_MODELS.filter((m) => m.groupId === groupId);

// ---------- Hook（钩子）----------
export function useONNXModel(initialModelId?: string) {
  return useHuggingFaceModel({
    task: 'text-generation',
    modelList: AVAILABLE_MODELS,
    defaultModelId: initialModelId || AVAILABLE_MODELS[0]?.id,
    pipelineOptions: {
      dtype: 'q4f16',
      device: 'webgpu',
      max_new_tokens: 256,
      temperature: 0.7,
      do_sample: true,
    },
  });
}
