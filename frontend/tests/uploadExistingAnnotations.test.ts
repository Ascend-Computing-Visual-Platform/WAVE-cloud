import { beforeEach, describe, expect, it, vi } from "vitest";

const datasetApi = vi.hoisted(() => ({
  ensureDatasetForProject: vi.fn(),
  listDatasetImages: vi.fn(),
  presignDatasetImage: vi.fn(),
  saveAnnotations: vi.fn(),
  uploadDatasetImage: vi.fn(),
}));

vi.mock("@/api/datasets", () => datasetApi);

import { importAnnotationsForExistingImages } from "@/pages/Projects/upload/uploadBackend";

beforeEach(() => {
  vi.clearAllMocks();
  datasetApi.ensureDatasetForProject.mockResolvedValue({ id: "dataset-1" });
  datasetApi.listDatasetImages.mockResolvedValue([
    { id: "image-1", filename: "frames/example.jpg" },
  ]);
  datasetApi.saveAnnotations.mockResolvedValue(undefined);
});

describe("importAnnotationsForExistingImages", () => {
  it("matches a later YOLO label upload to an existing image basename", async () => {
    const label = {
      name: "example.txt",
      text: () => Promise.resolve("0 0.5 0.5 0.25 0.25\n"),
    } as File;

    const result = await importAnnotationsForExistingImages(
      "3",
      "Cloud YOLO E2E",
      [label],
    );

    expect(result).toEqual({ matched: 1, saved: 1, failed: 0 });
    expect(datasetApi.ensureDatasetForProject).toHaveBeenCalledWith(
      "3",
      "Cloud YOLO E2E",
    );
    expect(datasetApi.saveAnnotations).toHaveBeenCalledWith(
      "dataset-1",
      expect.objectContaining({
        image_id: "image-1",
        boxes: [expect.objectContaining({ label: "class_0" })],
      }),
    );
  });

  it("does not write annotations when no existing image basename matches", async () => {
    const label = {
      name: "other.txt",
      text: () => Promise.resolve("0 0.5 0.5 0.25 0.25\n"),
    } as File;

    const result = await importAnnotationsForExistingImages("3", "Cloud YOLO E2E", [
      label,
    ]);

    expect(result).toEqual({ matched: 0, saved: 0, failed: 0 });
    expect(datasetApi.saveAnnotations).not.toHaveBeenCalled();
  });
});
