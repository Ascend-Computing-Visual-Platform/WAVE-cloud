import { beforeEach, describe, expect, it } from "vitest";
import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";
import * as annotations from "@/pages/Projects/shared/projectDataset/annotations";
import { store } from "@/pages/Projects/shared/projectDataset/storeCore";
import * as storeCore from "@/pages/Projects/shared/projectDataset/storeCore";
import { getProjectDataset } from "@/pages/Projects/shared/projectDataset/storeSubscription";

type PersistenceAdapters = {
  labelStudioResultsToAnnotationPayload: (
    imageId: string,
    results: LabelStudioPolygonResult[],
    imageSize: { w: number; h: number },
  ) => unknown;
  datasetAnnotationToLabelStudioResults: (raw: unknown) => LabelStudioPolygonResult[];
  syncProjectAnnotationsFromServer: (
    projectSlug: string,
    rawByImageId: Record<string, unknown>,
  ) => void;
};

type DatasetIdStoreMutation = {
  setProjectDatasetId: (projectSlug: string, datasetId: string) => void;
};

const adapter = annotations as typeof annotations & PersistenceAdapters;
const datasetStore = storeCore as typeof storeCore & DatasetIdStoreMutation;

const results: LabelStudioPolygonResult[] = [
  {
    id: "poly-1",
    original_width: 640,
    original_height: 480,
    image_rotation: 0,
    value: {
      points: [[10, 20], [30, 40], [50, 60]],
      closed: true,
      polygonlabels: ["helmet"],
    },
    from_name: "label",
    to_name: "image",
    type: "polygonlabels",
    origin: "manual",
  },
];

describe("project annotation persistence adapters", () => {
  beforeEach(() => {
    store.clear();
  });

  it("converts editor polygons to the exact backend annotation payload", () => {
    expect(adapter.labelStudioResultsToAnnotationPayload("image-1", results, { w: 640, h: 480 })).toEqual({
      image_id: "image-1",
      width: 640,
      height: 480,
      boxes: [],
      polygons: [{
        id: "poly-1",
        label: "helmet",
        points: [[10, 20], [30, 40], [50, 60]],
        from_name: "label",
        to_name: "image",
      }],
    });
  });

  it("stores the resolved backend dataset id separately from browser workflow state", () => {
    datasetStore.setProjectDatasetId("demo", "dataset-1");

    expect(getProjectDataset("demo").datasetId).toBe("dataset-1");
  });

  it("round-trips persisted polygon records into editor geometry", () => {
    const payload = adapter.labelStudioResultsToAnnotationPayload("image-1", results, { w: 640, h: 480 });
    expect(adapter.datasetAnnotationToLabelStudioResults({
      version: 1,
      image_id: "image-1",
      width: 640,
      height: 480,
      result: [{ type: "polygonlabels", value: (payload as { polygons: unknown[] }).polygons[0] }],
    })).toEqual(results);
  });

  it("marks a backend-confirmed empty annotation as completed", () => {
    store.set("demo", {
      datasetId: "dataset-1",
      images: [{ id: "image-1", name: "one.jpg", previewUrl: "/one.jpg", annotated: false }],
      serverImageTotal: 1,
      batches: [],
      coverUrl: "/one.jpg",
      annotationsByImageId: {},
      datasetJobs: [],
    });

    annotations.saveImageAnnotations("demo", "image-1", [], { persisted: true });

    expect(getProjectDataset("demo").images[0]?.annotated).toBe(true);
  });

  it("ignores server annotations for image ids outside the hydrated project", () => {
    store.set("demo", {
      datasetId: "dataset-1",
      images: [{ id: "known", name: "one.jpg", previewUrl: "/one.jpg", annotated: false }],
      serverImageTotal: 1,
      batches: [],
      coverUrl: "/one.jpg",
      annotationsByImageId: {},
      datasetJobs: [],
    });

    adapter.syncProjectAnnotationsFromServer("demo", {
      unknown: {
        version: 1,
        image_id: "unknown",
        width: 640,
        height: 480,
        result: [],
      },
    });

    expect(getProjectDataset("demo").annotationsByImageId).toEqual({});
  });
});
