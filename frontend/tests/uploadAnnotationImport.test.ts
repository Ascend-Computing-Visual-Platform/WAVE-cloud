import { describe, expect, it } from "vitest";
import { parseCocoAnnotationFile, findCocoPayload, parseYoloAnnotationText } from "@/pages/Projects/upload/uploadAnnotationImport";

describe("parseCocoAnnotationFile", () => {
  it("parses COCO polygons and matches image basenames", async () => {
    const file = {
      name: "instances_default.json",
      text: () => Promise.resolve(JSON.stringify({
        images: [{ id: 7, file_name: "images/default/pipe.jpg", width: 100, height: 80 }],
        categories: [{ id: 1, name: "corrosion" }],
        annotations: [{ image_id: 7, category_id: 1, bbox: [10, 20, 30, 25], segmentation: [[10, 20, 40, 20, 40, 45, 10, 45]] }],
      })),
    } as unknown as File;
    const index = await parseCocoAnnotationFile(file);
    const payload = findCocoPayload(index, "pipe.jpg");
    expect(payload?.width).toBe(100);
    expect(payload?.height).toBe(80);
    expect(payload?.result).toHaveLength(2);
    expect(payload?.result[0]?.type).toBe("rectanglelabels");
    expect(payload?.result[1]?.type).toBe("polygonlabels");
  });

  it("decodes uncompressed COCO RLE into a polygon", async () => {
    const file = {
      name: "instances_default.json",
      text: () => Promise.resolve(JSON.stringify({
        images: [{ id: 1, file_name: "final_frames/pipe.jpg", width: 4, height: 3 }],
        categories: [{ id: 1, name: "corrosion" }],
        annotations: [{ image_id: 1, category_id: 1, bbox: [1, 1, 2, 2], segmentation: { size: [3, 4], counts: [4, 1, 1, 1, 1, 1, 1, 1, 1] } }],
      })),
    } as unknown as File;
    const index = await parseCocoAnnotationFile(file);
    const payload = findCocoPayload(index, "images/default/final_frames/pipe.jpg");
    expect(payload?.result.some((entry) => entry.type === "polygonlabels")).toBe(true);
  });

  it("decodes compressed COCO RLE into a polygon", async () => {
    const file = {
      name: "instances_default.json",
      text: () => Promise.resolve(JSON.stringify({
        images: [{ id: 2, file_name: "final_frames/compressed.jpg", width: 4, height: 3 }],
        categories: [{ id: 1, name: "corrosion" }],
        annotations: [{ image_id: 2, category_id: 1, bbox: [1, 1, 2, 2], segmentation: { size: [3, 4], counts: "41M000000" } }],
      })),
    } as unknown as File;
    const index = await parseCocoAnnotationFile(file);
    const payload = findCocoPayload(index, "compressed.jpg");
    expect(payload?.result.some((entry) => entry.type === "polygonlabels")).toBe(true);
  });

  it("rejects non-COCO JSON", async () => {
    const file = { name: "annotations.json", text: () => Promise.resolve(JSON.stringify({ images: [] })) } as unknown as File;
    await expect(parseCocoAnnotationFile(file)).rejects.toThrow("Invalid COCO");
  });
});

describe("parseYoloAnnotationText", () => {
  it("parses YOLO txt into pixel boxes when image size is known", () => {
    const payload = parseYoloAnnotationText("0 0.5 0.5 0.4 0.2", ["drone"], {
      width: 1000,
      height: 800,
    });
    expect(payload?.width).toBe(1000);
    expect(payload?.height).toBe(800);
    expect(payload?.result).toHaveLength(1);
    const entry = payload?.result[0];
    expect(entry?.type).toBe("rectanglelabels");
    if (entry?.type !== "rectanglelabels") throw new Error("expected box");
    expect(entry.value.label).toBe("drone");
    expect(entry.value.x1).toBeCloseTo(300);
    expect(entry.value.y1).toBeCloseTo(320);
    expect(entry.value.x2).toBeCloseTo(700);
    expect(entry.value.y2).toBeCloseTo(480);
  });

  it("falls back to percent payload without image size", () => {
    const payload = parseYoloAnnotationText("0 0.5 0.5 0.4 0.2", ["drone"]);
    const entry = payload?.result[0];
    if (entry?.type !== "rectanglelabels") throw new Error("expected box");
    expect(entry.value.x).toBeCloseTo(30);
    expect(entry.value.width).toBeCloseTo(40);
  });

  it("parses YOLO-seg polygon lines into polygon labels", () => {
    const payload = parseYoloAnnotationText(
      "0 0.25 0.25 0.75 0.25 0.75 0.75 0.25 0.75",
      ["polyp"],
      { width: 100, height: 100 },
    );
    expect(payload?.result).toHaveLength(1);
    const entry = payload?.result[0];
    expect(entry?.type).toBe("polygonlabels");
    if (entry?.type !== "polygonlabels") throw new Error("expected polygon");
    expect(entry.value.label).toBe("polyp");
    expect(entry.value.points).toHaveLength(4);
    expect(entry.value.points[0]).toEqual([25, 25]);
  });
});
