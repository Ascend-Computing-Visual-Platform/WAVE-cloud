import { afterEach, describe, expect, it } from "vitest";
import {
  buildUploadDuplicateCheckSet,
  chunkUploadItems,
  DATASET_UPLOAD_ACCEPT,
  estimateImportRemainingMs,
  estimateUploadRemainingMs,
  formatRemainingDuration,
  getUploadFileIdentity,
  markAllUploadComplete,
  markInitialUploadBatch,
  normalizeUploadFileName,
  partitionUploadFilesByDuplicate,
  setUploadSimulationModeForTests,
  startNextUploadBatch,
  type UploadFileItem,
  uploadOverallProgress,
} from "@/pages/Projects/upload/uploadPageUtils";

describe("dataset upload file picker", () => {
  it("accepts images and common detection annotation files", () => {
    expect(DATASET_UPLOAD_ACCEPT).toContain("image/*");
    expect(DATASET_UPLOAD_ACCEPT).toContain(".txt");
    expect(DATASET_UPLOAD_ACCEPT).toContain(".xml");
    expect(DATASET_UPLOAD_ACCEPT).toContain(".json");
  });
});

function mockUploadItem(status: UploadFileItem["status"], progress = 0): UploadFileItem {
  return {
    id: crypto.randomUUID(),
    file: new File(["x"], "a.jpg", { type: "image/jpeg" }),
    previewUrl: "blob:mock",
    annotated: false,
    status,
    progress,
  };
}

describe("normalizeUploadFileName", () => {
  it("uses basename and lowercases", () => {
    expect(normalizeUploadFileName("Folder/Photo.JPG")).toBe("photo.jpg");
    expect(normalizeUploadFileName("  test.png  ")).toBe("test.png");
  });
});

describe("getUploadFileIdentity", () => {
  it("prefers webkitRelativePath for folder uploads", () => {
    const file = new File(["a"], "photo.jpg", { type: "image/jpeg" });
    Object.defineProperty(file, "webkitRelativePath", {
      value: "train/photo.jpg",
    });
    expect(getUploadFileIdentity(file)).toBe("train/photo.jpg");
  });
});

describe("partitionUploadFilesByDuplicate", () => {
  it("splits unique and duplicate files by normalized basename against dataset", () => {
    const existing = buildUploadDuplicateCheckSet(["existing.jpg"], ["pending.png"]);
    const files = [
      new File(["a"], "existing.jpg", { type: "image/jpeg" }),
      new File(["b"], "NEW.webp", { type: "image/webp" }),
      new File(["c"], "pending.png", { type: "image/png" }),
    ];
    const { unique, duplicates, skippedExistingCount } = partitionUploadFilesByDuplicate(files, existing);
    expect(unique.map((f) => f.name)).toEqual(["NEW.webp"]);
    expect(duplicates.map((f) => f.name)).toEqual(["existing.jpg", "pending.png"]);
    expect(skippedExistingCount).toBe(2);
  });

  it("treats empty project as having no duplicates", () => {
    const existing = buildUploadDuplicateCheckSet([], []);
    const files = [new File(["a"], "photo.jpg", { type: "image/jpeg" })];
    const { unique, duplicates, skippedExistingCount } = partitionUploadFilesByDuplicate(files, existing);
    expect(unique).toHaveLength(1);
    expect(duplicates).toHaveLength(0);
    expect(skippedExistingCount).toBe(0);
  });

  it("allows same basename in different folder paths", () => {
    const existing = buildUploadDuplicateCheckSet([], []);
    const train = new File(["a"], "photo.jpg", { type: "image/jpeg" });
    const test = new File(["b"], "photo.jpg", { type: "image/jpeg" });
    Object.defineProperty(train, "webkitRelativePath", { value: "train/photo.jpg" });
    Object.defineProperty(test, "webkitRelativePath", { value: "test/photo.jpg" });

    const { unique, skippedExistingCount } = partitionUploadFilesByDuplicate(
      [train, test],
      existing,
    );
    expect(unique).toHaveLength(2);
    expect(skippedExistingCount).toBe(0);
  });
});

describe("chunkUploadItems", () => {
  it("splits items into fixed-size batches", () => {
    expect(chunkUploadItems([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkUploadItems([], 3)).toEqual([]);
  });
});

describe("remaining time estimates", () => {
  afterEach(() => {
    setUploadSimulationModeForTests("auto");
  });

  it("estimates import queue in instant simulation mode", () => {
    setUploadSimulationModeForTests("instant");
    expect(estimateImportRemainingMs(0, 0)).toBe(0);
    expect(estimateImportRemainingMs(25, 3)).toBeGreaterThan(0);
  });

  it("estimates backend upload from pending file count", () => {
    setUploadSimulationModeForTests("instant");
    const pending = Array.from({ length: 100 }, () => mockUploadItem("ready"));
    expect(estimateUploadRemainingMs(pending)).toBeGreaterThan(4_000);
    expect(estimateUploadRemainingMs([mockUploadItem("complete")])).toBe(0);
  });

  it("estimates import queue from batch size and process duration", () => {
    setUploadSimulationModeForTests("simulated");
    expect(estimateImportRemainingMs(0, 0)).toBe(0);
    expect(estimateImportRemainingMs(10, 0)).toBeGreaterThan(0);
    expect(estimateImportRemainingMs(25, 3)).toBeGreaterThan(estimateImportRemainingMs(10, 0));
  });

  it("estimates upload queue from in-flight and waiting files", () => {
    setUploadSimulationModeForTests("simulated");
    const uploading = [
      mockUploadItem("uploading", 40),
      mockUploadItem("uploading", 60),
    ];
    const waiting = [mockUploadItem("ready"), mockUploadItem("ready"), mockUploadItem("ready")];
    const estimate = estimateUploadRemainingMs([...uploading, ...waiting]);
    expect(estimate).toBeGreaterThanOrEqual(800);
    expect(estimateUploadRemainingMs([mockUploadItem("complete")])).toBe(0);
  });

  it("treats rate-limited (throttled) files as in-flight", () => {
    setUploadSimulationModeForTests("simulated");
    const throttled = [mockUploadItem("throttled", 5)];
    const waiting = [mockUploadItem("ready"), mockUploadItem("ready"), mockUploadItem("ready")];
    const estimate = estimateUploadRemainingMs([...throttled, ...waiting]);
    expect(estimate).toBeGreaterThanOrEqual(800);
    expect(estimateUploadRemainingMs([mockUploadItem("throttled", 5)])).toBeGreaterThan(0);
  });

  it("counts throttled progress in the overall upload progress", () => {
    const files = [mockUploadItem("complete"), mockUploadItem("throttled", 30)];
    expect(uploadOverallProgress(files)).toBe(65);
  });

  it("formats remaining duration for display", () => {
    expect(formatRemainingDuration(400)).toBe("即将完成");
    expect(formatRemainingDuration(5000)).toBe("约 5 秒");
    expect(formatRemainingDuration(125000)).toBe("约 3 分钟");
  });
});

describe("upload batch helpers", () => {
  it("starts only the first batch as uploading", () => {
    const files = [
      mockUploadItem("ready"),
      mockUploadItem("ready"),
      mockUploadItem("ready"),
    ];
    const next = markInitialUploadBatch(files, 2);
    expect(next.filter((f) => f.status === "uploading")).toHaveLength(2);
    expect(next.filter((f) => f.status === "ready")).toHaveLength(1);
  });

  it("starts next batch when current batch finished", () => {
    const files = [
      mockUploadItem("complete"),
      mockUploadItem("complete"),
      mockUploadItem("ready"),
      mockUploadItem("ready"),
    ];
    const next = startNextUploadBatch(files, 2);
    expect(next.filter((f) => f.status === "uploading")).toHaveLength(2);
    expect(next.filter((f) => f.status === "ready")).toHaveLength(0);
  });

  it("marks all files complete for instant upload", () => {
    const files = [mockUploadItem("ready"), mockUploadItem("uploading", 30)];
    const next = markAllUploadComplete(files);
    expect(next.every((f) => f.status === "complete" && f.progress === 100)).toBe(true);
  });
});
