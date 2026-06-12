import { describe, expect, it } from "vitest";
import { countDatasetClasses } from "@/pages/Projects/versions/versionUtils";
import {
  initialSplitCounts,
  pctFromCount,
  snapCountFromPointer,
} from "@/pages/Projects/versions/versionSplitUtils";
import type { ProjectDataset } from "@/pages/Projects/shared/projectDatasetStore";
import { EMPTY_PROJECT_DATASET } from "@/pages/Projects/shared/projectDatasetStore";

describe("countDatasetClasses", () => {
  it("counts labels from imported bbox payload", () => {
    const dataset: ProjectDataset = {
      ...EMPTY_PROJECT_DATASET,
      annotationsByImageId: {
        img1: {
          width: 640,
          height: 480,
          result: [
            {
              type: "rectanglelabels",
              id: "box-1",
              value: { label: "drone", x1: 1, y1: 2, x2: 3, y2: 4 },
            },
          ],
        },
      },
    };
    expect(countDatasetClasses(dataset)).toBe(1);
  });
});

describe("versionSplitUtils", () => {
  it("computes percentage from count", () => {
    expect(pctFromCount(2, 10)).toBe(20);
    expect(pctFromCount(0, 0)).toBe(0);
  });

  it("snaps pointer position to image count", () => {
    expect(snapCountFromPointer(50, 10)).toBe(5);
  });

  it("derives initial train/valid counts from percentages", () => {
    const { trainCount, validCount } = initialSplitCounts(100, 80, 10);
    expect(trainCount).toBe(80);
    expect(validCount).toBe(10);
  });
});
