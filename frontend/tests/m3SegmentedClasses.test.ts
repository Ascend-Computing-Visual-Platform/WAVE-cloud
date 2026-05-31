import { describe, expect, it } from "vitest";
import {
  m3SegmentedItemActiveClassName,
  m3SegmentedItemClassName,
  m3SegmentedTrackClassName,
} from "@/lib/m3SegmentedClasses";

describe("m3SegmentedClasses", () => {
  it("m3SegmentedTrackClassName contains inline-flex and rounded track", () => {
    expect(m3SegmentedTrackClassName).toContain("inline-flex");
    expect(m3SegmentedTrackClassName).toContain("rounded-");
  });

  it("m3SegmentedItemClassName contains text-xs", () => {
    expect(m3SegmentedItemClassName).toContain("text-xs");
  });

  it("m3SegmentedItemActiveClassName contains bg-secondary", () => {
    expect(m3SegmentedItemActiveClassName).toContain("bg-secondary");
    expect(m3SegmentedItemActiveClassName).toContain("text-secondary-foreground");
  });
});
