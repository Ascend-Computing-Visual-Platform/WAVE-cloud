import { describe, expect, it } from "vitest";
import { parseYoloAnnotationText } from "@/pages/Projects/upload/uploadAnnotationImport";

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
