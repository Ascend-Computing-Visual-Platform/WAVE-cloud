import { describe, expect, it } from "vitest";
import {
  formatLabelClasses,
  parseLabelClasses,
} from "@/pages/Workflows/blocks/annotation/labelClasses";

describe("label classes", () => {
  it("parses common separators and removes empty duplicate labels", () => {
    expect(parseLabelClasses(" person,car， dog;\nCAR ")).toEqual([
      "person",
      "car",
      "dog",
    ]);
  });

  it("formats labels as the backend-compatible comma-separated value", () => {
    expect(formatLabelClasses("person， car; dog")).toBe("person, car, dog");
  });
});
