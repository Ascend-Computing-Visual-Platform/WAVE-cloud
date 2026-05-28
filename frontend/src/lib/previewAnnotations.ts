export interface PreviewPolygon {
  id: string;
  points: Array<{ x: number; y: number }>;
  labelName: string;
}

export interface LabelStudioPolygonResult {
  original_width: number;
  original_height: number;
  image_rotation: number;
  value: {
    points: Array<[number, number]>;
    closed: boolean;
    polygonlabels: string[];
  };
  id: string;
  from_name: string;
  to_name: string;
  type: "polygonlabels";
  origin: "manual";
}

export function toLabelStudioPolygonResults(
  polygons: PreviewPolygon[],
  imageSize: { w: number; h: number },
  fromName: string,
  toName: string,
): LabelStudioPolygonResult[] {
  if (!imageSize.w || !imageSize.h) return [];

  return polygons.map((poly) => ({
    original_width: imageSize.w,
    original_height: imageSize.h,
    image_rotation: 0,
    value: {
      points: poly.points.map(
        (p) => [(p.x / imageSize.w) * 100, (p.y / imageSize.h) * 100] as [number, number],
      ),
      closed: true,
      polygonlabels: [poly.labelName],
    },
    id: poly.id,
    from_name: fromName,
    to_name: toName,
    type: "polygonlabels",
    origin: "manual",
  }));
}

export function parseTaskDataImageUrl(jsonText: string): string | null {
  try {
    const data = JSON.parse(jsonText) as Record<string, unknown>;
    const image = data.image;
    if (typeof image === "string" && image.trim()) return image.trim();
    return null;
  } catch {
    return null;
  }
}

export function getTaskDataParseError(jsonText: string): string | null {
  try {
    JSON.parse(jsonText);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "JSON 解析失败";
  }
}

function isPolygonLabelResult(item: unknown): item is LabelStudioPolygonResult {
  if (!item || typeof item !== "object") return false;
  const r = item as LabelStudioPolygonResult;
  return (
    r.type === "polygonlabels" &&
    Boolean(r.value) &&
    Array.isArray(r.value.points) &&
    r.value.points.every(
      (pt) =>
        Array.isArray(pt) &&
        pt.length === 2 &&
        typeof pt[0] === "number" &&
        typeof pt[1] === "number",
    )
  );
}

/** 校验 Data Output JSON（Label Studio polygon 结果数组） */
export function getAnnotationResultsParseError(jsonText: string): string | null {
  const syntaxError = getTaskDataParseError(jsonText);
  if (syntaxError) return syntaxError;

  try {
    const parsed: unknown = JSON.parse(jsonText);
    if (!Array.isArray(parsed)) return "Data Output 应为 JSON 数组";

    for (let i = 0; i < parsed.length; i++) {
      if (!isPolygonLabelResult(parsed[i])) {
        return `第 ${i + 1} 项不是有效的 polygonlabels 结果（需含 type、value.points）`;
      }
    }
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "JSON 解析失败";
  }
}

export function parseAnnotationResultsJson(jsonText: string): LabelStudioPolygonResult[] | null {
  if (getAnnotationResultsParseError(jsonText)) return null;
  return JSON.parse(jsonText) as LabelStudioPolygonResult[];
}

export interface PreviewPolygonWithColor extends PreviewPolygon {
  labelColor: string;
}

/** Label Studio 百分比坐标 → 预览像素多边形 */
export function fromLabelStudioPolygonResults(
  results: LabelStudioPolygonResult[],
  imageSize: { w: number; h: number },
  resolveLabelColor: (labelName: string) => string,
): PreviewPolygonWithColor[] {
  if (!imageSize.w || !imageSize.h) return [];

  return results
    .filter((r) => r.type === "polygonlabels")
    .map((r, index) => {
      const labelName = r.value.polygonlabels?.[0] ?? "unknown";
      return {
        id: r.id || `poly-import-${index}`,
        points: r.value.points.map(([px, py]) => ({
          x: (px / 100) * imageSize.w,
          y: (py / 100) * imageSize.h,
        })),
        labelName,
        labelColor: resolveLabelColor(labelName),
      };
    });
}

export const DEFAULT_TASK_DATA_JSON = JSON.stringify(
  {
    image:
      "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=996&h=668&q=80",
    text: "Sample: Your text will go here.",
  },
  null,
  2,
);

/** 最小合法 Data Input（任务数据 JSON） */
export const MIN_TASK_DATA_JSON = JSON.stringify({ image: "$image" }, null, 2);

/** 最小合法 Data Output（空标注结果数组） */
export const MIN_ANNOTATION_OUTPUT_JSON = "[]";

export function buildTaskDataJsonFromImage(imageUrl: string, fileName?: string): string {
  return JSON.stringify(
    {
      image: imageUrl,
      ...(fileName ? { file_name: fileName } : {}),
    },
    null,
    2,
  );
}
