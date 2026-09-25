import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import {
  persistImageAnnotations,
  polygonResultsToAnnotationPayload,
} from "@/pages/Projects/shared/projectDataset/persistAnnotations";

vi.mock("@/api/datasets", () => ({
  saveAnnotations: vi.fn().mockResolvedValue(undefined),
}));

import { saveAnnotations } from "@/api/datasets";

function polygon(
  overrides: Partial<LabelStudioPolygonResult> = {},
): LabelStudioPolygonResult {
  return {
    original_width: 640,
    original_height: 480,
    image_rotation: 0,
    value: {
      points: [
        [10, 20],
        [30, 20],
        [30, 40],
      ],
      closed: true,
      polygonlabels: ["cat"],
    },
    id: "shape-1",
    from_name: "label",
    to_name: "image",
    type: "polygonlabels",
    origin: "manual",
    ...overrides,
  };
}

describe("polygonResultsToAnnotationPayload", () => {
  it("maps manual polygons to a percent-points payload with image dimensions", () => {
    const payload = polygonResultsToAnnotationPayload("img-1", [polygon()]);

    expect(payload).toEqual({
      image_id: "img-1",
      width: 640,
      height: 480,
      boxes: [],
      polygons: [
        {
          id: "shape-1",
          polygonlabels: ["cat"],
          closed: true,
          points: [
            [10, 20],
            [30, 20],
            [30, 40],
          ],
        },
      ],
    });
  });

  it("returns null when there are no polygons", () => {
    // 空结果不落库：既避免把「没有标注」的图写成已标注，也不抹掉该图服务端已有标注。
    expect(polygonResultsToAnnotationPayload("img-1", [])).toBeNull();
  });

  it("drops self-intersecting slivers with fewer than 3 points", () => {
    const sliver = polygon({
      value: {
        points: [
          [10, 20],
          [30, 40],
        ],
        closed: true,
        polygonlabels: ["cat"],
      },
    });
    expect(polygonResultsToAnnotationPayload("img-1", [sliver])).toBeNull();
  });

  it("returns null when the original image dimensions are unknown", () => {
    // 后端要按 width/height 把百分比还原成像素，缺尺寸就没法落库。
    const noSize = polygon({ original_width: 0, original_height: 0 });
    expect(polygonResultsToAnnotationPayload("img-1", [noSize])).toBeNull();
  });
});

describe("persistImageAnnotations", () => {
  beforeEach(() => {
    vi.mocked(saveAnnotations).mockClear();
  });

  it("posts the payload and reports success", async () => {
    const saved = await persistImageAnnotations("ds-1", "img-1", [polygon()]);

    expect(saved).toBe(true);
    expect(saveAnnotations).toHaveBeenCalledTimes(1);
    expect(saveAnnotations).toHaveBeenCalledWith(
      "ds-1",
      expect.objectContaining({ image_id: "img-1", width: 640, height: 480 }),
    );
  });

  it("does not call the API for empty results", async () => {
    const saved = await persistImageAnnotations("ds-1", "img-1", []);

    expect(saved).toBe(false);
    expect(saveAnnotations).not.toHaveBeenCalled();
  });
});
