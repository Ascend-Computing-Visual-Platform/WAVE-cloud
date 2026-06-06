import { describe, expect, it } from "vitest";
import { parseAnnotationPayload } from "@/pages/Projects/dataset/datasetAnnotationShapes";

describe("parseAnnotationPayload", () => {
  it("uses image natural size when stored dimensions are 1x1 placeholders", () => {
    const view = parseAnnotationPayload(
      {
        width: 1,
        height: 1,
        result: [
          {
            type: "rectanglelabels",
            id: "box-1",
            value: { label: "cat", x1: 0.1, y1: 0.2, x2: 0.4, y2: 0.5 },
          },
        ],
      },
      { width: 1000, height: 800 },
    );

    expect(view).not.toBeNull();
    expect(view?.width).toBe(1000);
    expect(view?.height).toBe(800);
    expect(view?.shapes[0]).toMatchObject({
      type: "box",
      x1: 100,
      y1: 160,
      x2: 400,
      y2: 400,
    });
  });

  it("keeps pixel boxes when stored dimensions match the image", () => {
    const view = parseAnnotationPayload(
      {
        width: 640,
        height: 480,
        result: [
          {
            type: "rectanglelabels",
            id: "box-1",
            value: { label: "cat", x1: 10, y1: 20, x2: 110, y2: 120 },
          },
        ],
      },
      { width: 640, height: 480 },
    );

    expect(view?.shapes[0]).toMatchObject({
      x1: 10,
      y1: 20,
      x2: 110,
      y2: 120,
    });
  });

  it("parses percent boxes with zero stored dimensions using fallback size", () => {
    const view = parseAnnotationPayload(
      {
        width: 0,
        height: 0,
        result: [
          {
            type: "rectanglelabels",
            id: "box-1",
            value: { label: "cat", x: 10, y: 20, width: 30, height: 30 },
          },
        ],
      },
      { width: 1000, height: 800 },
    );

    expect(view?.shapes[0]).toMatchObject({
      x1: 100,
      y1: 160,
      x2: 400,
      y2: 400,
    });
  });

  it("scales pixel boxes when stored dimensions differ from image natural size", () => {
    const view = parseAnnotationPayload(
      {
        width: 640,
        height: 480,
        result: [
          {
            type: "rectanglelabels",
            id: "box-1",
            value: { label: "cat", x1: 64, y1: 48, x2: 320, y2: 240 },
          },
        ],
      },
      { width: 1920, height: 1440 },
    );

    expect(view).not.toBeNull();
    expect(view?.width).toBe(1920);
    expect(view?.height).toBe(1440);
    expect(view?.shapes[0]).toMatchObject({
      type: "box",
      x1: 192,
      y1: 144,
      x2: 960,
      y2: 720,
    });
  });
});
