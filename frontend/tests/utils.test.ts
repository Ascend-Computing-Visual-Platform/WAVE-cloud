import { describe, expect, it } from "vitest";
import { cn, truncateChars } from "@/lib/utils";

describe("utils", () => {
  it("cn merges class names", () => {
    const hidden = false;
    expect(cn("a", hidden && "b", "c")).toBe("a c");
  });

  it("truncateChars leaves short strings unchanged", () => {
    expect(truncateChars("hi", 10)).toBe("hi");
  });

  it("truncateChars adds ellipsis when over limit", () => {
    expect(truncateChars("hello world", 8)).toBe("hello wo…");
  });
});
