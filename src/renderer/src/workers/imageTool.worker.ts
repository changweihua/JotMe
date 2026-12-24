// 图片处理 Worker：解码、缩放与编码全部在独立线程中完成，避免阻塞渲染进程。
import jpegEncode, { init as jpegInit } from '@jsquash/jpeg/encode.js';
import webpEncode, { init as webpInit } from '@jsquash/webp/encode.js';
import pngEncode, { init as pngInit } from '@jsquash/png/encode.js';
import oxiInit, { optimise as optimisePng } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';

import jpegWasm from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?inline';
import webpSimdWasm from '@jsquash/webp/codec/enc/webp_enc_simd.wasm?inline';
import pngWasm from '@jsquash/png/codec/pkg/squoosh_png_bg.wasm?inline';
import oxiWasm from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?inline';

import {
  IMAGE_MIME_BY_FORMAT,
  type ImageFormat,
  type ImageProcessOptions,
  type ImageProgressStage,
  type ImageToolErrorCode,
  type ImageWorkerRequest,
  type ImageWorkerResponse,
} from '../lib/imageTool';

const ctx = self as unknown as {
  postMessage: (msg: ImageWorkerResponse, transfer?: Transferable[]) => void;
  onmessage: ((e: MessageEvent<ImageWorkerRequest>) => void) | null;
};

class ImageToolError extends Error {
  code: ImageToolErrorCode;

  constructor(code: ImageToolErrorCode) {
    super(code);
    this.code = code;
  }
}

function post(msg: ImageWorkerResponse, transfer?: Transferable[]): void {
  ctx.postMessage(msg, transfer);
}

function decodeBase64(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function compileWasm(base64: string): Promise<WebAssembly.Module> {
  return WebAssembly.compile(decodeBase64(base64));
}

// ---------- 编码器懒加载（WASM 以 base64 内联，file:// 打包环境也能加载） ----------
let jpegReady: Promise<void> | null = null;
let webpReady: Promise<void> | null = null;
let pngReady: Promise<void> | null = null;
let oxiReady: Promise<void> | null = null;

function withReset(
  get: () => Promise<void> | null,
  set: (p: Promise<void> | null) => void,
  load: () => Promise<void>,
): Promise<void> {
  const existing = get();
  if (existing) return existing;
  const promise = load().catch((err) => {
    set(null);
    throw err;
  });
  set(promise);
  return promise;
}

function ensureJpeg(): Promise<void> {
  return withReset(
    () => jpegReady,
    (p) => (jpegReady = p),
    async () => {
      const mod = await compileWasm(jpegWasm);
      await (jpegInit as unknown as (m: WebAssembly.Module) => Promise<void>)(mod);
    },
  );
}

function ensureWebp(): Promise<void> {
  return withReset(
    () => webpReady,
    (p) => (webpReady = p),
    async () => {
      const mod = await compileWasm(webpSimdWasm);
      await (webpInit as unknown as (m: WebAssembly.Module) => Promise<unknown>)(mod);
    },
  );
}

function ensurePng(): Promise<void> {
  return withReset(
    () => pngReady,
    (p) => (pngReady = p),
    async () => {
      const mod = await compileWasm(pngWasm);
      await pngInit(mod);
    },
  );
}

function ensureOxi(): Promise<void> {
  return withReset(
    () => oxiReady,
    (p) => (oxiReady = p),
    async () => {
      const mod = await compileWasm(oxiWasm);
      await oxiInit(mod);
    },
  );
}

function detectInputFormat(buffer: ArrayBuffer): ImageFormat | null {
  const u = new Uint8Array(buffer);
  if (u.length >= 3 && u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return 'jpeg';
  if (
    u.length >= 8 &&
    u[0] === 0x89 &&
    u[1] === 0x50 &&
    u[2] === 0x4e &&
    u[3] === 0x47 &&
    u[4] === 0x0d &&
    u[5] === 0x0a &&
    u[6] === 0x1a &&
    u[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    u.length >= 12 &&
    u[0] === 0x52 &&
    u[1] === 0x49 &&
    u[2] === 0x46 &&
    u[3] === 0x46 &&
    u[8] === 0x57 &&
    u[9] === 0x45 &&
    u[10] === 0x42 &&
    u[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 82;
  return Math.min(100, Math.max(1, Math.round(quality)));
}

async function encodeLossy(
  format: 'jpeg' | 'webp',
  imageData: ImageData,
  quality: number,
): Promise<ArrayBuffer> {
  if (format === 'jpeg') {
    await ensureJpeg();
    return jpegEncode(imageData, { quality });
  }
  await ensureWebp();
  return webpEncode(imageData, { quality });
}

async function encodePng(imageData: ImageData, optimize: boolean): Promise<ArrayBuffer> {
  await ensurePng();
  const raw = await pngEncode(imageData);
  if (!optimize) return raw;

  await ensureOxi();
  try {
    const optimized = optimisePng(new Uint8Array(raw), 2, false, true);
    if (optimized && optimized.byteLength > 0) {
      const copy = new Uint8Array(optimized.byteLength);
      copy.set(optimized);
      return copy.buffer;
    }
  } catch {
    // 优化失败时退回未优化的 PNG，不阻断整个任务
  }
  return raw;
}

async function processImage(
  request: ImageWorkerRequest,
  report: (stage: ImageProgressStage) => void,
): Promise<{
  buffer: ArrayBuffer;
  format: ImageFormat;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
}> {
  const options: ImageProcessOptions = request.options;
  const inputFormat = detectInputFormat(request.buffer);
  if (!inputFormat) throw new ImageToolError('unsupported');

  const outputFormat: ImageFormat =
    options.format === 'original' ? inputFormat : options.format;

  report('decoding');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([request.buffer]));
  } catch {
    throw new ImageToolError('decode-failed');
  }

  try {
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;

    let targetWidth = originalWidth;
    let targetHeight = originalHeight;
    const maxLongEdge = Math.floor(options.maxLongEdge);
    if (maxLongEdge > 0 && Math.max(originalWidth, originalHeight) > maxLongEdge) {
      report('resizing');
      const scale = maxLongEdge / Math.max(originalWidth, originalHeight);
      targetWidth = Math.max(1, Math.round(originalWidth * scale));
      targetHeight = Math.max(1, Math.round(originalHeight * scale));
    }

    const canvas = new OffscreenCanvas(targetWidth, targetHeight);
    const context = canvas.getContext('2d');
    if (!context) throw new ImageToolError('decode-failed');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    if (outputFormat === 'jpeg') {
      // JPEG 不支持透明通道，先把画布铺白，避免透明区域变黑
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, targetWidth, targetHeight);
    }
    context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    let imageData: ImageData;
    try {
      imageData = context.getImageData(0, 0, targetWidth, targetHeight);
    } catch {
      throw new ImageToolError('decode-failed');
    }

    report(outputFormat === 'png' && options.pngOptimize ? 'optimizing' : 'encoding');

    let buffer: ArrayBuffer;
    if (outputFormat === 'png') {
      buffer = await encodePng(imageData, options.pngOptimize);
    } else {
      const quality = clampQuality(options.quality);
      const targetBytes = options.targetKB > 0 ? options.targetKB * 1024 : 0;

      buffer = await encodeLossy(outputFormat, imageData, quality);
      if (targetBytes > 0 && buffer.byteLength > targetBytes) {
        // 目标体积：在 5–quality 之间二分寻找仍满足体积上限的最高质量
        report('targeting');
        let lo = 5;
        let hi = quality - 1;
        let bestFit: ArrayBuffer | null = null;
        let smallest: ArrayBuffer = buffer;
        let smallestQuality = quality;

        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          const attempt = await encodeLossy(outputFormat, imageData, mid);
          if (attempt.byteLength <= targetBytes) {
            bestFit = attempt;
            lo = mid + 1;
          } else {
            if (attempt.byteLength < smallest.byteLength) {
              smallest = attempt;
              smallestQuality = mid;
            }
            hi = mid - 1;
          }
        }

        if (bestFit) {
          buffer = bestFit;
        } else if (smallestQuality < quality) {
          // 连最低质量都没有达到目标，返回体积最小的结果供用户参考
          buffer = smallest;
        }
      }
    }

    if (!buffer || buffer.byteLength === 0) throw new ImageToolError('encode-failed');
    return {
      buffer,
      format: outputFormat,
      width: targetWidth,
      height: targetHeight,
      originalWidth,
      originalHeight,
    };
  } finally {
    bitmap.close();
  }
}

ctx.onmessage = async (event: MessageEvent<ImageWorkerRequest>) => {
  const request = event.data;
  const { id } = request;
  try {
    const result = await processImage(request, (stage) => {
      post({ type: 'progress', id, stage });
    });
    post(
      {
        type: 'done',
        id,
        buffer: result.buffer,
        format: result.format,
        mime: IMAGE_MIME_BY_FORMAT[result.format],
        width: result.width,
        height: result.height,
        originalWidth: result.originalWidth,
        originalHeight: result.originalHeight,
      },
      [result.buffer],
    );
  } catch (err) {
    const code: ImageToolErrorCode =
      err instanceof ImageToolError
        ? err.code
        : err instanceof Error && err.message.includes('init')
          ? 'init-failed'
          : 'unknown';
    post({ type: 'error', id, error: code });
  }
};
