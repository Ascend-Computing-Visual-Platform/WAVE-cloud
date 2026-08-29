import { isMockEnabled } from "@/api/client";
import { createClientId } from "@/lib/id";

const IMAGE_EXT = /\.(jpe?g|png|bmp|webp|avif|gif|tiff?|webp)$/i;

/** 标注文件扩展名 */
const ANNOTATION_EXT = /\.(txt|xml|json|jsonl|csv)$/i;

export const DATASET_UPLOAD_ACCEPT =
  "image/*,.jpg,.jpeg,.png,.bmp,.webp,.avif,.gif,.tif,.tiff,.txt,.xml,.json,.jsonl,.csv";

/** 应排除的非标注文件名 */
const EXCLUDE_FILE_NAMES = new Set([
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  ".eslintrc.json",
  "readme.txt",
  "license.txt",
  "changelog.txt",
  "requirements.csv",
]);

export type UploadFilterTab = "all" | "annotated" | "unannotated";

export type UploadFileStatus =
  | "processing"
  | "ready"
  | "uploading"
  | "throttled"
  | "complete"
  | "failed";

export type UploadPhase = "idle" | "uploading" | "done";

/** 单张图片本地处理（预览生成）耗时（毫秒） */
export const UPLOAD_PROCESS_MS = 900;

type UploadSimulationMode = "instant" | "simulated" | "auto";

let uploadSimulationMode: UploadSimulationMode = "auto";

/** 仅供单元测试覆盖模拟/即时两种上传行为 */
export function setUploadSimulationModeForTests(mode: UploadSimulationMode): void {
  uploadSimulationMode = mode;
}

/** 本地开发 / Mock 演示：跳过导入与上传进度模拟 */
export function isInstantUploadSimulation(): boolean {
  if (uploadSimulationMode === "instant") return true;
  if (uploadSimulationMode === "simulated") return false;
  return import.meta.env.DEV || isMockEnabled();
}

export function getUploadProcessMs(): number {
  return isInstantUploadSimulation() ? 0 : UPLOAD_PROCESS_MS;
}

export function getUploadBatchGapMs(): number {
  return isInstantUploadSimulation() ? 0 : UPLOAD_BATCH_GAP_MS;
}

export function getUploadTransferBatchSize(): number {
  return isInstantUploadSimulation() ? Number.MAX_SAFE_INTEGER : UPLOAD_TRANSFER_BATCH_SIZE;
}

export function getUploadTickMs(): number {
  return isInstantUploadSimulation() ? 0 : UPLOAD_TICK_MS;
}

/** 本地处理（预览/解析）每批数量 */
export const UPLOAD_PROCESS_BATCH_SIZE = 10;

/** 标注解析并发上限（避免大批量并行解码图片） */
export const UPLOAD_ENRICH_CONCURRENCY = 8;

/** 上传列表每页缩略图数量 */
export const UPLOAD_THUMB_PAGE_SIZE = 60;

/** 保存上传时每批并发数量 */
export const UPLOAD_TRANSFER_BATCH_SIZE = 8;

/** 批次之间的间隔（毫秒） */
export const UPLOAD_BATCH_GAP_MS = 120;

/** 后端真实上传：每批（UPLOAD_TRANSFER_BATCH_SIZE 张并发）平均耗时 */
export const UPLOAD_BACKEND_BATCH_MS = 400;

export type UploadFileItem = {
  id: string;
  file: File;
  previewUrl: string;
  annotated: boolean;
  status: UploadFileStatus;
  progress: number;
  /** 从配对标注文件解析的浏览叠加数据 */
  annotationPayload?: import("./uploadAnnotationImport").ImportedBrowseAnnotationPayload;
};

// 模块级缓存，用于存储最近一次标注检测结果
let _lastAnnotatedImageStems: Set<string> | null = null;

export function isUploadableImage(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  return IMAGE_EXT.test(file.name);
}

/** 判断文件是否是标注文件 */
function isAnnotationFile(file: File): boolean {
  if (!ANNOTATION_EXT.test(file.name)) return false;
  const lower = file.name.toLowerCase();
  if (EXCLUDE_FILE_NAMES.has(lower)) return false;
  return true;
}

/** 获取文件名的 stem（不含扩展名），用于匹配 */
function getFileStem(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const lastDot = base.lastIndexOf(".");
  return lastDot > 0 ? base.substring(0, lastDot) : base;
}

/** 标准化 stem 用于匹配（小写，去除 UUID/Rofoflow 前缀） */
export function normalizeStem(filename: string): string {
  let stem = getFileStem(filename).toLowerCase();

  // 去除 Rofoflow 前缀: rf_{hash}_
  if (stem.startsWith("rf_") && stem.length > 3) {
    const parts = stem.substring(3).split("_", 1);
    if (parts.length === 2 && parts[0]!.length >= 6) {
      stem = parts[1]!;
    }
  }

  // 去除 UUID 前缀: {12hex}_
  if (stem.length > 13 && stem[12] === "_") {
    const hex = stem.substring(0, 12);
    if (/^[0-9a-f]{12}$/.test(hex)) {
      stem = stem.substring(13);
    }
  }

  return stem;
}

export function filesFromInput(list: FileList | File[] | null | undefined): File[] {
  if (!list?.length) return [];
  return Array.from(list).filter(isUploadableImage);
}

/**
 * 从 FileList 中分离图片和标注文件，并根据标注文件匹配设置 annotated 标记。
 *
 * @param list 用户选择的文件列表（包含图片和标注文件）
 * @returns 仅图片文件数组（已设置正确的 annotated 状态）
 */
export function processFilesWithAnnotations(list: FileList | File[] | null | undefined): File[] {
  if (!list?.length) return [];

  const allFiles = Array.from(list);
  const images: File[] = [];
  const annotationFiles: File[] = [];

  // 分离图片和标注文件
  for (const file of allFiles) {
    if (isUploadableImage(file)) {
      images.push(file);
    } else if (isAnnotationFile(file)) {
      annotationFiles.push(file);
    }
  }

  // 如果没有标注文件，清空缓存并返回图片
  if (annotationFiles.length === 0) {
    _lastAnnotatedImageStems = null;
    return images;
  }

  // 构建标注文件 stem 集合
  const annotationStems = new Set<string>();
  for (const annFile of annotationFiles) {
    annotationStems.add(normalizeStem(annFile.name));
  }

  // 标记有对应标注文件的图片
  const annotatedImageStems = new Set<string>();
  for (const img of images) {
    const stem = normalizeStem(img.name);
    if (annotationStems.has(stem)) {
      annotatedImageStems.add(stem);
    }
  }

  // 缓存结果供后续使用
  _lastAnnotatedImageStems = annotatedImageStems;

  return images;
}

/** 检查图片文件是否有对应的标注文件 */
export function hasMatchingAnnotation(file: File): boolean {
  if (!_lastAnnotatedImageStems) return false;
  return _lastAnnotatedImageStems.has(normalizeStem(file.name));
}

/** 清除标注检测缓存 */
export function clearAnnotationCache(): void {
  _lastAnnotatedImageStems = null;
}

export function createUploadFileItem(file: File, annotated: boolean = false): UploadFileItem {
  return {
    id: createClientId(),
    file,
    previewUrl: "",
    annotated,
    status: "processing",
    progress: 0,
  };
}

export function isBlobPreviewUrl(url: string): boolean {
  return url.startsWith("blob:");
}

/** 完成上传或持久化前确保存在预览 blob URL */
export function ensureUploadPreviewUrl(item: UploadFileItem): string {
  if (isBlobPreviewUrl(item.previewUrl)) return item.previewUrl;
  item.previewUrl = URL.createObjectURL(item.file);
  return item.previewUrl;
}

export function filterUploadFiles(
  files: UploadFileItem[],
  tab: UploadFilterTab,
): UploadFileItem[] {
  if (tab === "annotated") return files.filter((f) => f.annotated);
  if (tab === "unannotated") return files.filter((f) => !f.annotated);
  return files;
}

export function uploadFileCounts(files: UploadFileItem[]) {
  const annotated = files.filter((f) => f.annotated).length;
  return {
    all: files.length,
    annotated,
    unannotated: files.length - annotated,
  };
}

export function canStartUpload(files: UploadFileItem[]): boolean {
  return files.length > 0 && files.every((f) => f.status === "ready" || f.status === "complete");
}

/** 上传进度模拟 tick 间隔 */
const UPLOAD_TICK_MS = 120;

/** 预测文件导入/本地处理剩余时间（毫秒） */
export function estimateImportRemainingMs(
  importingCount: number,
  processingCount: number,
): number {
  if (importingCount <= 0 && processingCount <= 0) return 0;

  if (isInstantUploadSimulation()) {
    const importBatches = Math.ceil(importingCount / UPLOAD_PROCESS_BATCH_SIZE);
    let total = importBatches * 32;
    if (processingCount > 0) {
      total = Math.max(total, processingCount * 120);
    }
    return total;
  }

  const batchCycleMs = UPLOAD_PROCESS_MS + UPLOAD_BATCH_GAP_MS;
  const pendingBatches = Math.ceil(importingCount / UPLOAD_PROCESS_BATCH_SIZE);
  let total = 0;

  if (pendingBatches > 0) {
    total = (pendingBatches - 1) * batchCycleMs + UPLOAD_PROCESS_MS;
  }

  if (processingCount > 0) {
    total = Math.max(total, Math.ceil(UPLOAD_PROCESS_MS * 0.55));
  }

  return total;
}

/** 预测后端上传剩余时间（毫秒） */
export function estimateUploadRemainingMs(files: UploadFileItem[]): number {
  const pending = files.filter((f) => f.status !== "complete" && f.status !== "failed");
  if (pending.length === 0) return 0;

  const inFlight = pending.filter(
    (f) => f.status === "uploading" || f.status === "throttled",
  );
  const batchesRemaining = Math.ceil(pending.length / UPLOAD_TRANSFER_BATCH_SIZE);
  let total = batchesRemaining * UPLOAD_BACKEND_BATCH_MS;

  if (inFlight.length > 0) {
    const avgProgress =
      inFlight.reduce((sum, file) => sum + Math.min(100, Math.max(0, file.progress)), 0) /
      inFlight.length;
    total -= (avgProgress / 100) * UPLOAD_BACKEND_BATCH_MS;
  }

  return Math.max(800, Math.round(total));
}

/** 将剩余毫秒格式化为可读文案 */
export function formatRemainingDuration(ms: number): string {
  if (ms <= 500) return "即将完成";
  const seconds = Math.max(1, Math.ceil(ms / 1000));
  if (seconds < 60) return `约 ${seconds} 秒`;
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 60) return `约 ${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes > 0 ? `约 ${hours} 小时 ${restMinutes} 分钟` : `约 ${hours} 小时`;
}

export function uploadOverallProgress(files: UploadFileItem[]): number {
  if (!files.length) return 0;
  const total = files.reduce((sum, f) => {
    if (f.status === "complete") return sum + 100;
    if (f.status === "uploading" || f.status === "throttled") return sum + f.progress;
    return sum;
  }, 0);
  return total / files.length;
}

/** 将数组按固定大小切分为多个批次 */
export function chunkUploadItems<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0 || items.length === 0) return items.length ? [items.slice()] : [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/** 当前无上传中文件时，从 ready 队列启动下一批上传 */
export function startNextUploadBatch(
  files: UploadFileItem[],
  batchSize: number = UPLOAD_TRANSFER_BATCH_SIZE,
): UploadFileItem[] {
  if (files.some((f) => f.status === "uploading")) return files;

  let started = 0;
  return files.map((f) => {
    if (f.status === "ready" && started < batchSize) {
      started += 1;
      return { ...f, status: "uploading" as const, progress: 0 };
    }
    return f;
  });
}

/** 将 uploading 状态的文件进度向前推进 */
export function advanceUploadProgress(files: UploadFileItem[]): UploadFileItem[] {
  return files.map((f) => {
    if (f.status !== "uploading") return f;
    const progress = Math.min(100, f.progress + 4 + Math.random() * 12);
    return {
      ...f,
      progress,
      status: progress >= 100 ? ("complete" as const) : ("uploading" as const),
    };
  });
}

/** 将全部待上传文件标记为完成（本地演示快速路径） */
export function markAllUploadComplete(files: UploadFileItem[]): UploadFileItem[] {
  return files.map((f) => ({ ...f, status: "complete" as const, progress: 100 }));
}

/** 标记首批待上传文件为 uploading */
export function markInitialUploadBatch(
  files: UploadFileItem[],
  batchSize: number = UPLOAD_TRANSFER_BATCH_SIZE,
): UploadFileItem[] {
  let started = 0;
  return files.map((f) => {
    if ((f.status === "ready" || f.status === "complete") && started < batchSize) {
      started += 1;
      return { ...f, status: "uploading" as const, progress: 0 };
    }
    return f;
  });
}

export function revokeUploadFiles(files: UploadFileItem[]) {
  for (const f of files) {
    if (isBlobPreviewUrl(f.previewUrl)) URL.revokeObjectURL(f.previewUrl);
  }
}

/** 从 File 重新生成预览 URL（blob 被误撤销时恢复显示） */
export function recreateUploadPreviewUrl(item: UploadFileItem): string {
  const previous = item.previewUrl;
  const next = URL.createObjectURL(item.file);
  item.previewUrl = next;
  if (isBlobPreviewUrl(previous)) {
    URL.revokeObjectURL(previous);
  }
  return next;
}

/** 用于与数据集中已有图像比对（不区分大小写，取文件名） */
export function normalizeUploadFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? name;
  return base.trim().toLowerCase();
}

/** 上传队列内去重：优先使用文件夹相对路径，避免不同子目录同名文件被误判 */
export function getUploadFileIdentity(file: File): string {
  const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath?.trim();
  const raw = relative || file.name;
  return raw.replace(/\\/g, "/").trim().toLowerCase();
}

export function buildExistingImageNameSet(existingNames: Iterable<string>): Set<string> {
  const set = new Set<string>();
  for (const name of existingNames) {
    set.add(normalizeUploadFileName(name));
  }
  return set;
}

export function buildUploadDuplicateCheckSet(
  projectImageNames: Iterable<string>,
  pendingFileNames: Iterable<string>,
): Set<string> {
  return buildExistingImageNameSet([...projectImageNames, ...pendingFileNames]);
}

export function partitionUploadFilesByDuplicate(
  files: File[],
  existingBasenames: Set<string>,
  pendingIdentities: Iterable<string> = [],
): { unique: File[]; duplicates: File[]; skippedExistingCount: number } {
  const seenIdentity = new Set(pendingIdentities);
  const unique: File[] = [];
  const duplicates: File[] = [];
  let skippedExistingCount = 0;

  for (const file of files) {
    const identity = getUploadFileIdentity(file);
    if (seenIdentity.has(identity)) {
      duplicates.push(file);
      continue;
    }

    const basename = normalizeUploadFileName(file.name);
    if (existingBasenames.has(basename)) {
      duplicates.push(file);
      skippedExistingCount += 1;
      continue;
    }

    unique.push(file);
    seenIdentity.add(identity);
  }

  return { unique, duplicates, skippedExistingCount };
}
