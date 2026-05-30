import { describe, expect, it } from "vitest";
import {
  buildUploadDuplicateCheckSet,
  normalizeUploadFileName,
  partitionUploadFilesByDuplicate,
} from "@/pages/Projects/upload/uploadPageUtils";

describe("normalizeUploadFileName", () => {
  it("uses basename and lowercases", () => {
    expect(normalizeUploadFileName("Folder/Photo.JPG")).toBe("photo.jpg");
    expect(normalizeUploadFileName("  test.png  ")).toBe("test.png");
  });
});

describe("partitionUploadFilesByDuplicate", () => {
  it("splits unique and duplicate files by normalized name", () => {
    const existing = buildUploadDuplicateCheckSet(["existing.jpg"], ["pending.png"]);
    const files = [
      new File(["a"], "existing.jpg", { type: "image/jpeg" }),
      new File(["b"], "NEW.webp", { type: "image/webp" }),
      new File(["c"], "pending.png", { type: "image/png" }),
    ];
    const { unique, duplicates } = partitionUploadFilesByDuplicate(files, existing);
    expect(unique.map((f) => f.name)).toEqual(["NEW.webp"]);
    expect(duplicates.map((f) => f.name)).toEqual(["existing.jpg", "pending.png"]);
  });

  it("treats empty project as having no duplicates", () => {
    const existing = buildUploadDuplicateCheckSet([], []);
    const files = [new File(["a"], "photo.jpg", { type: "image/jpeg" })];
    const { unique, duplicates } = partitionUploadFilesByDuplicate(files, existing);
    expect(unique).toHaveLength(1);
    expect(duplicates).toHaveLength(0);
  });
});
