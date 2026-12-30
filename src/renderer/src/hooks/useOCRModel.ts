// src/renderer/src/hooks/useOCRModel.ts
import type { TranslationKey } from '../lib/i18n';
import { useHuggingFaceModel, ModelOption } from './useHuggingFaceModel';

// ---------- OCR 模型分组 ----------
export const OCR_MODEL_GROUPS = [
  { id: 'document', label: '文档级 OCR (SOTA)', labelKey: 'ocr.group.document' },
] as const satisfies readonly {
  id: string;
  label: string;
  labelKey: TranslationKey;
}[];
export type OCRModelGroupId = (typeof OCR_MODEL_GROUPS)[number]['id'];

// ---------- 可用 OCR 模型 ----------
export const AVAILABLE_OCR_MODELS: (ModelOption & {
  groupId: OCRModelGroupId;
  labelKey: TranslationKey;
})[] = [
  // 文档级 OCR（拆分 VLM，由 worker 通过 AutoProcessor + AutoModelForImageTextToText 加载）
  {
    id: 'onnx-community/GLM-OCR-ONNX',
    label: 'GLM-OCR (文档/表格/公式)',
    labelKey: 'ocr.model.glm',
    groupId: 'document',
  },
  {
    id: 'tpendragon/LightOnOCR-3-1B-ONNX',
    label: 'LightOnOCR-3 (11 languages)',
    labelKey: 'ocr.model.lighton',
    groupId: 'document',
  },
];

export const getOCRModelsByGroup = (groupId: OCRModelGroupId) =>
  AVAILABLE_OCR_MODELS.filter((m) => m.groupId === groupId);

// ---------- Hook（钩子）----------
export function useOCRModel(initialModelId?: string) {
  return useHuggingFaceModel({
    task: 'image-to-text',
    modelList: AVAILABLE_OCR_MODELS,
    defaultModelId: initialModelId || AVAILABLE_OCR_MODELS[0]?.id,
    pipelineOptions: {
      dtype: 'q4f16',
      device: 'webgpu',
      max_new_tokens: 1024,
    },
  });
}
