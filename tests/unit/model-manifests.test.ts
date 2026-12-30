// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  getExternalDataFormat,
  getModelManifest,
  MODEL_MANIFESTS,
} from '../../src/renderer/src/lib/model-manifests';

describe('本地模型文件清单完整性', () => {
  it('所有模型至少有一个 dtype 清单，文件路径唯一且大小为正整数', () => {
    for (const [modelId, manifest] of Object.entries(MODEL_MANIFESTS)) {
      const dtypes = Object.entries(manifest.dtypes);
      expect(dtypes.length, modelId).toBeGreaterThan(0);

      for (const [dtype, files] of dtypes) {
        expect(files.length, `${modelId}/${dtype}`).toBeGreaterThan(0);
        const paths = files.map((file) => file.path);
        expect(new Set(paths).size, `${modelId}/${dtype} 存在重复文件`).toBe(paths.length);
        for (const file of files) {
          expect(Number.isInteger(file.size), `${modelId}/${file.path}`).toBe(true);
          expect(file.size, `${modelId}/${file.path}`).toBeGreaterThan(0);
        }
        expect(paths, `${modelId}/${dtype} 必须包含权重`).toContain('config.json');
      }
    }
  });

  it('fallback 组合必须在 dtypes 中存在；VLM 必须声明 vlmFamily', () => {
    for (const [modelId, manifest] of Object.entries(MODEL_MANIFESTS)) {
      for (const fallback of manifest.fallbacks ?? []) {
        expect(
          manifest.dtypes[fallback.dtype],
          `${modelId} 缺少 fallback dtype ${fallback.dtype}`,
        ).toBeDefined();
      }
      if (manifest.kind === 'vlm') {
        expect(manifest.vlmFamily, `${modelId} 缺少 vlmFamily`).toBeTruthy();
      }
    }
  });

  it('文本模型不包含 OCR 族字段，OCR 模型均为 VLM 且具备完整 processor 配置', () => {
    for (const [modelId, manifest] of Object.entries(MODEL_MANIFESTS)) {
      if (manifest.kind === 'text') {
        expect(manifest.vlmFamily, modelId).toBeUndefined();
      } else {
        const paths = new Set(
          Object.values(manifest.dtypes).flatMap((files) => (files ?? []).map((file) => file.path)),
        );
        expect(paths.has('processor_config.json'), modelId).toBe(true);
        expect(paths.has('preprocessor_config.json'), modelId).toBe(true);
        expect(paths.has('tokenizer.json'), modelId).toBe(true);
      }
    }
  });

  it('getModelManifest 能按模型 ID 查询', () => {
    expect(getModelManifest('onnx-community/Qwen3.5-0.8B-Text-ONNX')?.kind).toBe('text');
    expect(getModelManifest('onnx-community/GLM-OCR-ONNX')?.vlmFamily).toBe('glm-ocr');
    expect(getModelManifest('tpendragon/LightOnOCR-3-1B-ONNX')?.dtypes.q4).toBeDefined();
    expect(getModelManifest('not/exist')).toBeUndefined();
  });

  it('getExternalDataFormat 为缺失声明的拆分 VLM 生成 external data 映射', () => {
    expect(getExternalDataFormat('onnx-community/GLM-OCR-ONNX', 'q4f16')).toEqual({
      'embed_tokens_q4f16.onnx': 1,
      'decoder_model_merged_q4f16.onnx': 1,
      'vision_encoder_q4f16.onnx': 1,
    });
    expect(getExternalDataFormat('onnx-community/GLM-OCR-ONNX', 'q8')).toEqual({
      'embed_tokens_quantized.onnx': 1,
      'decoder_model_merged_quantized.onnx': 1,
      'vision_encoder_quantized.onnx': 1,
    });
    expect(getExternalDataFormat('onnx-community/Qwen3.5-0.8B-Text-ONNX', 'q4f16')).toEqual({
      'model_q4f16.onnx': 1,
    });
    expect(getExternalDataFormat('onnx-community/Qwen3.5-2B-ONNX-OPT', 'q8')).toEqual({
      'decoder_model_merged_quantized.onnx': 2,
      'embed_tokens_quantized.onnx': 1,
    });
    expect(
      getExternalDataFormat('onnx-community/SmolLM2-135M-Instruct-ONNX-GQA', 'q4f16'),
    ).toBeUndefined();
    expect(getExternalDataFormat('not/exist', 'q4f16')).toBeUndefined();
  });
});
