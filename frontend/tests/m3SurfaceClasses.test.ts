import { describe, expect, it } from "vitest";
import { m3 } from "@/lib/m3Classes";

describe("m3SurfaceClasses", () => {
  it("exports m3 object with expected keys", () => {
    expect(m3).toHaveProperty("outline");
    expect(m3).toHaveProperty("card");
    expect(m3).toHaveProperty("surfaceHigh");
    expect(m3).toHaveProperty("titleMd");
    expect(m3).toHaveProperty("titleSm");
    expect(m3).toHaveProperty("fieldLabel");
    expect(m3).toHaveProperty("label");
    expect(m3).toHaveProperty("body");
  });

  it("m3 values are non-empty strings", () => {
    Object.values(m3).forEach((value) => {
      expect(typeof value).toBe("string");
      expect(value.length).toBeGreaterThan(0);
    });
  });
});
