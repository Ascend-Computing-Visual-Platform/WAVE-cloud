import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LabelStudioPolygonResult } from "@/lib/previewAnnotations";

const { saveAnnotations } = vi.hoisted(() => ({ saveAnnotations: vi.fn() }));
let submitConfig: { onSubmit: () => Promise<void> } | null = null;

vi.mock("@/api/datasets", () => ({ saveAnnotations }));
vi.mock("@/hooks/useTemplateInlineCopilot", () => ({
  useTemplateInlineCopilot: () => ({
    submitPrompt: vi.fn(),
    busy: false,
    error: undefined,
    agentHistoryHref: "/copilot",
  }),
}));
vi.mock("@/pages/Projects/annotate/template/ProjectTemplatePreview", () => ({
  ProjectTemplatePreview: (props: {
    onAnnotationsChange?: (results: LabelStudioPolygonResult[]) => void;
    onImageSizeChange?: (size: { w: number; h: number }) => void;
  }) => (
    <button
      type="button"
      onClick={() => {
        props.onImageSizeChange?.({ w: 640, h: 480 });
        props.onAnnotationsChange?.([polygon("poly-1")]);
      }}
    >
      edit annotation
    </button>
  ),
}));
vi.mock("@/pages/Projects/annotate/template/ProjectTemplateCodeEditor", () => ({
  ProjectTemplateCodeEditor: () => <div />,
}));
vi.mock("@/pages/Projects/annotate/template/ProjectTemplateDataPanel", () => ({
  ProjectTemplateDataPanel: () => <div />,
}));

import { ProjectTemplateBuilder } from "@/pages/Projects/annotate/template/ProjectTemplateBuilder";
import { getImageAnnotations, getProjectDataset } from "@/pages/Projects/shared/projectDataset";
import { store } from "@/pages/Projects/shared/projectDataset/storeCore";

function polygon(id: string): LabelStudioPolygonResult {
  return {
    id,
    original_width: 640,
    original_height: 480,
    image_rotation: 0,
    value: { points: [[10, 20], [30, 40], [50, 60]], closed: true, polygonlabels: ["helmet"] },
    from_name: "label",
    to_name: "image",
    type: "polygonlabels",
    origin: "manual",
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function seedProject() {
  store.set("demo", {
    datasetId: "dataset-1",
    images: [
      { id: "image-1", name: "one.jpg", previewUrl: "/one.jpg", annotated: false },
      { id: "image-2", name: "two.jpg", previewUrl: "/two.jpg", annotated: false },
    ],
    serverImageTotal: 2,
    batches: [{ id: "batch-1", name: "Batch", createdAt: "2026-08-03T00:00:00.000Z", imageIds: ["image-1", "image-2"], status: "annotating" }],
    coverUrl: "/one.jpg",
    annotationsByImageId: {},
    datasetJobs: [],
  });
}

async function renderDirtyBuilder() {
  render(
    <ProjectTemplateBuilder
      projectSlug="demo"
      topTab="builder"
      batchId="batch-1"
      onSubmitConfigChange={(config) => { submitConfig = config; }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "edit annotation" }));
  await waitFor(() => expect(submitConfig).not.toBeNull());
}

describe("ProjectTemplateBuilder backend persistence", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    store.clear();
    submitConfig = null;
    saveAnnotations.mockReset();
    seedProject();
  });

  it("does not commit editor geometry before the backend save resolves", async () => {
    const request = deferred<void>();
    saveAnnotations.mockReturnValueOnce(request.promise);
    await renderDirtyBuilder();

    act(() => { void submitConfig?.onSubmit(); });
    await waitFor(() => expect(saveAnnotations).toHaveBeenCalledTimes(1));
    expect(getImageAnnotations("demo", "image-1")).toEqual([]);

    await act(async () => { request.resolve(); await request.promise; });
    await waitFor(() => expect(getImageAnnotations("demo", "image-1")).toEqual([polygon("poly-1")]));
  });

  it("commits only successful images and records only those changes after a partial backend failure", async () => {
    const first = deferred<void>();
    const second = deferred<void>();
    saveAnnotations.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    await renderDirtyBuilder();

    fireEvent.click(screen.getByRole("button", { name: "下一张" }));
    fireEvent.click(screen.getByRole("button", { name: "edit annotation" }));

    act(() => { void submitConfig?.onSubmit(); });
    await waitFor(() => expect(saveAnnotations).toHaveBeenCalledTimes(2));

    await act(async () => {
      first.resolve();
      second.reject(new Error("offline"));
      await Promise.allSettled([first.promise, second.promise]);
    });

    await waitFor(() => expect(getImageAnnotations("demo", "image-1")).toEqual([polygon("poly-1")]));
    expect(getImageAnnotations("demo", "image-2")).toEqual([]);
    expect(getProjectDataset("demo").datasetJobs[0]?.changes).toEqual([{ imageId: "image-1", polygonCount: 1 }]);
  });

  it("hands the new image and dirty state to the parent before another annotation action", () => {
    const imageIds: Array<string | undefined> = [];
    const configs: Array<{ hasAnyUnsaved: boolean } | null> = [];
    render(
      <ProjectTemplateBuilder
        projectSlug="demo"
        topTab="builder"
        batchId="batch-1"
        onCurrentImageChange={(imageId) => imageIds.push(imageId)}
        onSubmitConfigChange={(config) => configs.push(config ? { hasAnyUnsaved: config.hasAnyUnsaved } : null)}
      />,
    );

    flushSync(() => screen.getByRole("button", { name: "下一张" }).click());
    expect(imageIds.at(-1)).toBe("image-2");

    flushSync(() => screen.getByRole("button", { name: "edit annotation" }).click());
    expect(configs.at(-1)).toEqual({ hasAnyUnsaved: true });
  });
});
