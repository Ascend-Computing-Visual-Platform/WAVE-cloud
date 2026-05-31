import { describe, expect, it } from "vitest";
import { m3 } from "@/lib/m3SurfaceClasses";

describe("m3SurfaceClasses", () => {
  it("exports m3 object with expected keys", () => {
    expect(m3).toHaveProperty("outline");
    expect(m3).toHaveProperty("card");
    expect(m3).toHaveProperty("panel");
    expect(m3).toHaveProperty("surfaceHigh");
    expect(m3).toHaveProperty("surfaceHighest");
    expect(m3).toHaveProperty("titleLg");
    expect(m3).toHaveProperty("titleMd");
    expect(m3).toHaveProperty("titleSm");
    expect(m3).toHaveProperty("fieldLabel");
    expect(m3).toHaveProperty("label");
    expect(m3).toHaveProperty("body");
    expect(m3).toHaveProperty("bodyEmphasis");
    expect(m3).toHaveProperty("link");
  });

  it("m3 values are non-empty strings", () => {
    Object.values(m3).forEach((value) => {
      expect(typeof value).toBe("string");
      expect(value.length).toBeGreaterThan(0);
    });
  });
});
