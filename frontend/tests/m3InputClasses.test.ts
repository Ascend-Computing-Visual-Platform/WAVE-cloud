import { describe, expect, it } from "vitest";
import {
  m3InputClassName,
  m3OutlinedInputClassName,
  m3ToolbarInputClassName,
} from "@/lib/m3InputClasses";

describe("m3InputClasses", () => {
  it("m3InputClassName is a non-empty string", () => {
    expect(typeof m3InputClassName).toBe("string");
    expect(m3InputClassName.length).toBeGreaterThan(0);
  });

  it("m3OutlinedInputClassName equals m3InputClassName", () => {
    expect(m3OutlinedInputClassName).toBe(m3InputClassName);
  });

  it("m3ToolbarInputClassName contains h-9 and focus styles", () => {
    expect(m3ToolbarInputClassName).toContain("h-9");
    expect(m3ToolbarInputClassName).toContain("border");
    expect(m3ToolbarInputClassName).toContain("focus-visible:border-primary");
  });
});
