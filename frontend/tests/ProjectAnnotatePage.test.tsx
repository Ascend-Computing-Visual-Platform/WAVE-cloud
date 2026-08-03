import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("@/pages/Projects/shared/useResolveProject", () => ({
  useResolveProject: () => ({
    project: { id: 1, slug: "demo", name: "Demo" },
    loading: false,
    routeQuery: { workspace: "acme", group: "vision" },
    workspaceSlug: "acme",
  }),
}));
vi.mock("@/pages/Projects/annotate/ProjectAnnotateBoard", () => ({
  ProjectAnnotateBoard: ({ onLabelMyself }: { onLabelMyself: (batchId: string) => void }) => (
    <button type="button" onClick={() => onLabelMyself("batch-new")}>open batch</button>
  ),
}));
vi.mock("@/pages/Projects/shared/ProjectPageHeader", () => ({
  ProjectPageHeader: ({ onBack }: { onBack?: () => void }) => (
    <button type="button" onClick={onBack}>close builder</button>
  ),
}));
vi.mock("@/pages/Projects/annotate/template/ProjectTemplateBuilder", () => ({
  ProjectTemplateBuilder: ({ batchId }: { batchId?: string }) => <div data-testid="builder">{batchId}</div>,
  ProjectTemplateTopControls: () => <div />,
}));
vi.mock("@/pages/Projects/annotate/AnnotationAssistant", () => ({
  AnnotationAssistant: ({ sessionId, batchId, onSessionReady }: { sessionId?: string | null; batchId?: string; onSessionReady?: (id: string) => void }) => (
    <>
      <div data-testid="annotation-assistant">{sessionId}:{batchId}</div>
      <button type="button" onClick={() => onSessionReady?.("session-new")}>commit shared session</button>
    </>
  ),
}));

import { ProjectAnnotatePage } from "@/pages/Projects/annotate/ProjectAnnotatePage";

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}

function renderPage(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/projects/:projectSlug/annotate" element={<><ProjectAnnotatePage /><LocationProbe /></>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProjectAnnotatePage annotation route state", () => {
  afterEach(() => cleanup());

  it("derives the builder and shared session from query while preserving every other key on close", () => {
    renderPage("/projects/demo/annotate?workspace=acme&group=vision&session=session-7&batch=batch-1&filter=mine");

    expect(screen.getByTestId("builder")).toHaveTextContent("batch-1");
    expect(screen.getByTestId("annotation-assistant")).toHaveTextContent("session-7:batch-1");

    fireEvent.click(screen.getByRole("button", { name: "close builder" }));

    const params = new URLSearchParams(screen.getByTestId("location").textContent?.split("?")[1]);
    expect(params.get("batch")).toBeNull();
    expect(params.get("session")).toBe("session-7");
    expect(params.get("workspace")).toBe("acme");
    expect(params.get("group")).toBe("vision");
    expect(params.get("filter")).toBe("mine");
  });

  it("merges a selected batch into the existing query without dropping session, workspace, group, or filters", () => {
    renderPage("/projects/demo/annotate?workspace=acme&group=vision&session=session-7&filter=mine");

    fireEvent.click(screen.getByRole("button", { name: "open batch" }));

    expect(screen.getByTestId("builder")).toHaveTextContent("batch-new");
    const params = new URLSearchParams(screen.getByTestId("location").textContent?.split("?")[1]);
    expect(params.get("batch")).toBe("batch-new");
    expect(params.get("session")).toBe("session-7");
    expect(params.get("workspace")).toBe("acme");
    expect(params.get("group")).toBe("vision");
    expect(params.get("filter")).toBe("mine");
  });

  it("writes a newly-ready session into the route without dropping batch, workspace, group, filters, or duplicate keys", () => {
    renderPage("/projects/demo/annotate?workspace=acme&group=vision&batch=batch-1&filter=mine&tag=one&tag=two");

    fireEvent.click(screen.getByRole("button", { name: "commit shared session" }));

    const params = new URLSearchParams(screen.getByTestId("location").textContent?.split("?")[1]);
    expect(params.get("session")).toBe("session-new");
    expect(params.get("batch")).toBe("batch-1");
    expect(params.get("workspace")).toBe("acme");
    expect(params.get("group")).toBe("vision");
    expect(params.get("filter")).toBe("mine");
    expect(params.getAll("tag")).toEqual(["one", "two"]);
  });
});
