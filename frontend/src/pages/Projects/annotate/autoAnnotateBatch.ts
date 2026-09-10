import { autoAnnotateProjectImages } from "@/api/projects";
import {
  toLabelStudioPolygonResults,
  type LabelStudioPolygonResult,
  type PreviewPolygon,
} from "@/lib/previewAnnotations";
import {
  getBatchImages,
  markBatchAwaitingReview,
  saveImageAnnotations,
} from "../shared/projectDatasetStore";

export type AutoAnnotateBatchResult = {
  /** 实际保存了标注的图像数 */
  labeledImages: number;
  /** 未检测到目标、已标记为未标注的图像数 */
  unannotatedImages: number;
  /** 保存的多边形总数 */
  totalShapes: number;
  /** 批次内图像总数 */
  totalImages: number;
};

/**
 * 对整个批次运行 GPU 自动标注，并把返回的像素框转换为 LabelStudio 多边形结果保存。
 * 结果先进入「待审核」状态，需人工审核确认后才纳入数据集。
 */
export async function autoAnnotateBatch(
  projectSlug: string,
  batchId: string,
): Promise<AutoAnnotateBatchResult> {
  const images = getBatchImages(projectSlug, batchId);
  if (images.length === 0) {
    return { labeledImages: 0, unannotatedImages: 0, totalShapes: 0, totalImages: 0 };
  }

  const result = await autoAnnotateProjectImages(
    projectSlug,
    images.map((img) => img.id),
  );

  const byImageId = new Map(result.images.map((item) => [item.image_id, item]));

  let labeledImages = 0;
  let unannotatedImages = 0;
  let totalShapes = 0;
  const saves: Array<{ imageId: string; results: LabelStudioPolygonResult[] }> = [];
  for (const img of images) {
    const item = byImageId.get(img.id);
    if (!item || !item.width || !item.height || item.annotations.length === 0) {
      // 未检测到目标（或缺少尺寸信息）：显式标记为未标注，便于人工补标。
      saves.push({ imageId: img.id, results: [] });
      unannotatedImages += 1;
      continue;
    }
    const polygons: PreviewPolygon[] = item.annotations.map((box, index) => ({
      id: `auto-${item.image_id}-${index}`,
      labelName: box.class,
      points: [
        { x: box.x, y: box.y },
        { x: box.x + box.w, y: box.y },
        { x: box.x + box.w, y: box.y + box.h },
        { x: box.x, y: box.y + box.h },
      ],
    }));
    const results = toLabelStudioPolygonResults(
      polygons,
      { w: item.width, h: item.height },
      "label",
      "image",
    );
    saves.push({ imageId: img.id, results });
    labeledImages += 1;
    totalShapes += results.length;
  }

  // 仅当确实产生了标注时才进入「待审核」：否则 saveImageAnnotations 会在全部
  // 标注完成后触发自动完成同步，使批次跳过人工审核直接进入数据集。
  // 全部未检测到目标时保持原状态，等待人工标注。
  if (labeledImages > 0) {
    markBatchAwaitingReview(projectSlug, batchId);
  }

  for (const save of saves) {
    saveImageAnnotations(projectSlug, save.imageId, save.results);
  }

  return { labeledImages, unannotatedImages, totalShapes, totalImages: images.length };
}
