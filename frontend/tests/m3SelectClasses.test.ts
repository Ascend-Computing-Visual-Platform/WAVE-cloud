import { describe, expect, it } from "vitest";
import {
  m3SelectChevronClassName,
  m3SelectContentClassName,
  m3SelectItemClassName,
  m3SelectTriggerClassName,
  m3SelectTriggerCompactClassName,
} from "@/lib/m3SelectClasses";

describe("m3SelectClasses", () => {
  it("m3SelectTriggerClassName contains layout and chevron hide", () => {
    expect(m3SelectTriggerClassName).toContain("justify-between");
    expect(m3SelectTriggerClassName).toContain("lucide-chevron-down");
  });

  it("m3SelectContentClassName contains rounded and border", () => {
    expect(m3SelectContentClassName).toContain("rounded-");
    expect(m3SelectContentClassName).toContain("border");
    expect(m3SelectContentClassName).toContain("bg-card");
  });

  it("m3SelectItemClassName contains cursor-pointer", () => {
    expect(m3SelectItemClassName).toContain("cursor-pointer");
  });

  it("m3SelectTriggerCompactClassName is compact", () => {
    expect(m3SelectTriggerCompactClassName).toContain("h-7");
    expect(m3SelectTriggerCompactClassName).toContain("text-xs");
  });

  it("m3SelectChevronClassName is Font Awesome icon class", () => {
    expect(m3SelectChevronClassName).toContain("far");
    expect(m3SelectChevronClassName).toContain("fa-chevron-down");
  });
});
