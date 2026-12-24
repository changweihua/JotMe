export type ImageFormat = 'jpeg' | 'png' | 'webp';
export type ImageFormatOption = ImageFormat | 'original';

export interface ImageProcessOptions {
  /** 输出格式；original 表示保持输入图片的原格式 */
  format: ImageFormatOption;
  /** JPEG / WebP 质量，1–100 */
  quality: number;
  /** 最长边上限，0 表示不缩放 */
  maxLongEdge: number;
  /** 目标体积（KB），0 表示不限制；仅 JPEG / WebP 生效 */
  targetKB: number;
  /** PNG 是否使用 OxiPNG 进一步优化 */
  pngOptimize: boolean;
}

export const DEFAULT_IMAGE_OPTIONS: ImageProcessOptions = {
  format: 'original',
  quality: 82,
  maxLongEdge: 0,
  targetKB: 0,
  pngOptimize: true,
};

export const IMAGE_MIME_BY_FORMAT: Record<ImageFormat, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
export const MAX_IMAGE_FILE_BYTES = 80 * 1024 * 1024;

export function isSupportedImageFile(file: File): boolean {
  const type = file.type.toLowerCase();
  if (type === 'image/jpeg' || type === 'image/png' || type === 'image/webp') return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

export function buildOutputName(fileName: string, format: ImageFormat): string {
  const base = fileName.replace(/\.[^.]+$/, '') || 'image';
  const ext = format === 'jpeg' ? 'jpg' : format;
  return `${base}.${ext}`;
}

export type ImageProgressStage = 'decoding' | 'resizing' | 'encoding' | 'optimizing' | 'targeting';

export type ImageToolErrorCode =
  | 'unsupported'
  | 'decode-failed'
  | 'encode-failed'
  | 'init-failed'
  | 'unknown';

export interface ImageWorkerRequest {
  id: string;
  buffer: ArrayBuffer;
  options: ImageProcessOptions;
}

export interface ImageWorkerProgress {
  type: 'progress';
  id: string;
  stage: ImageProgressStage;
}

export interface ImageWorkerDone {
  type: 'done';
  id: string;
  buffer: ArrayBuffer;
  format: ImageFormat;
  mime: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
}

export interface ImageWorkerError {
  type: 'error';
  id: string;
  error: ImageToolErrorCode;
}

export type ImageWorkerResponse = ImageWorkerProgress | ImageWorkerDone | ImageWorkerError;
