// src/renderer/src/hooks/useOCRModel.ts
import type { TranslationKey } from '../lib/i18n';
import { useHuggingFaceModel, ModelOption } from './useHuggingFaceModel';

// ---------- OCR 模型分组 ----------
export const OCR_MODEL_GROUPS = [
  { id: 'document', label: '文档级 OCR (SOTA)', labelKey: 'ocr.group.document' },
  { id: 'line', label: '单行/场景文字', labelKey: 'ocr.group.line' },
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
  // 文档级 OCR
  {
    id: 'onnx-community/GLM-OCR-ONNX',
    label: 'GLM-OCR (文档/表格/公式)',
    labelKey: 'ocr.model.glm',
    groupId: 'document',
  },
  {
    id: 'onnx-community/LightOnOCR-2-1B-ONNX',
    label: 'LightOnOCR-2 (11语言)',
    labelKey: 'ocr.model.lighton',
    groupId: 'document',
  },
  // 单行/场景文字
  {
    id: 'Xenova/trocr-small-printed',
    label: 'TrOCR 印刷体 (Small)',
    labelKey: 'ocr.model.trocrSmallPrinted',
    groupId: 'line',
  },
  {
    id: 'Xenova/trocr-base-printed',
    label: 'TrOCR 印刷体 (Base)',
    labelKey: 'ocr.model.trocrBasePrinted',
    groupId: 'line',
  },
  {
    id: 'Xenova/trocr-small-handwritten',
    label: 'TrOCR 手写体 (Small)',
    labelKey: 'ocr.model.trocrSmallHandwritten',
    groupId: 'line',
  },
  {
    id: 'Xenova/trocr-base-handwritten',
    label: 'TrOCR 手写体 (Base)',
    labelKey: 'ocr.model.trocrBaseHandwritten',
    groupId: 'line',
  },
  {
    id: 'onnx-community/mgp-str-base',
    label: 'MGP-STR 场景文本',
    labelKey: 'ocr.model.mgpStr',
    groupId: 'line',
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
      max_new_tokens: 128,
    },
  });
}
