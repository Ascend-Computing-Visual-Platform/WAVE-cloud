import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadStoredEnum,
  loadStoredNumber,
  loadStoredString,
  saveStoredNumber,
  saveStoredString,
} from "@/lib/persistedState";

describe("persistedState", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("loadStoredString returns fallback when missing", () => {
    expect(loadStoredString("k", "fb")).toBe("fb");
  });

  it("saveStoredString round-trips", () => {
    saveStoredString("k", "v");
    expect(loadStoredString("k", "fb")).toBe("v");
  });

  it("loadStoredEnum rejects invalid values", () => {
    localStorage.setItem("role", "invalid");
    expect(loadStoredEnum("role", ["admin", "member"] as const, "member")).toBe("member");
    localStorage.setItem("role", "admin");
    expect(loadStoredEnum("role", ["admin", "member"] as const, "member")).toBe("admin");
  });

  it("loadStoredNumber clamps to range", () => {
    localStorage.setItem("n", "999");
    expect(loadStoredNumber("n", 5, 1, 10)).toBe(5);
    localStorage.setItem("n", "3");
    expect(loadStoredNumber("n", 5, 1, 10)).toBe(3);
  });

  it("saveStoredNumber persists as string", () => {
    saveStoredNumber("n", 7);
    expect(localStorage.getItem("n")).toBe("7");
  });

  it("falls back when localStorage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadStoredString("k", "fb")).toBe("fb");
    vi.restoreAllMocks();
  });
});
