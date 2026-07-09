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
    expect(payload?.result[0]?.value.label).toBe("drone");
    expect(payload?.result[0]?.value.x1).toBeCloseTo(300);
    expect(payload?.result[0]?.value.y1).toBeCloseTo(320);
    expect(payload?.result[0]?.value.x2).toBeCloseTo(700);
    expect(payload?.result[0]?.value.y2).toBeCloseTo(480);
  });

  it("falls back to percent payload without image size", () => {
    const payload = parseYoloAnnotationText("0 0.5 0.5 0.4 0.2", ["drone"]);
    expect(payload?.result[0]?.value.x).toBeCloseTo(30);
    expect(payload?.result[0]?.value.width).toBeCloseTo(40);
  });
});
