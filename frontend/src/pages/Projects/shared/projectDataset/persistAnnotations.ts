/**
 * 手动标注的落库入口。
 *
 * 导出（JSON/COCO/XML）只读服务端的 ``AnnotationTask.annotation_json``，而标注板上的
 * 手动保存此前只写浏览器内存 store，从不落库，于是手动画的框在导出里是空的。
 * 这里把 Label Studio 多边形结果映射成 ``POST /datasets/{id}/annotations`` 的
 * payload（与上传、自动标注共用同一条落库链路），供标注板保存时调用。
 */

import { saveAnnotations } from "@/api/datasets";
import type { AnnotationPayload } from "@/types/api";
import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import { withRateLimitRetry } from "../../upload/uploadBackend";

/**
 * 把标注板的手动多边形结果映射成服务端标注 payload。
 *
 * 坐标保持 Label Studio 的百分比语义（0-100），后端 ``_points_to_pixels`` 按百分比还原。
 * 没有有效多边形、或缺少原图尺寸时返回 null —— 空结果不落库，避免把「没有标注」的图
 * 写成已标注（会污染 annotated 查询），也避免抹掉该图已有的服务端标注。
 */
export function polygonResultsToAnnotationPayload(
  imageId: string,
  results: LabelStudioPolygonResult[],
): AnnotationPayload | null {
  const shapes = results.filter(
    (r) => r.type === "polygonlabels" && r.value.points.length >= 3,
  );
  const first = shapes[0];
  if (!first) return null;

  const width = first.original_width;
  const height = first.original_height;
  if (!width || !height) return null;

  return {
    image_id: imageId,
    width,
    height,
    boxes: [],
    polygons: shapes.map((r) => ({
      id: r.id,
      polygonlabels: r.value.polygonlabels,
      closed: r.value.closed,
      points: r.value.points,
    })),
  };
}

/**
 * 把某张图的手动标注写回服务端，使其可被导出。
 *
 * 无标注时是 no-op（返回 false）。429 限流按 ``withRateLimitRetry`` 退避重试。
 */
export async function persistImageAnnotations(
  datasetId: string,
  imageId: string,
  results: LabelStudioPolygonResult[],
): Promise<boolean> {
  const payload = polygonResultsToAnnotationPayload(imageId, results);
  if (!payload) return false;
  await withRateLimitRetry(() => saveAnnotations(datasetId, payload));
  return true;
}
