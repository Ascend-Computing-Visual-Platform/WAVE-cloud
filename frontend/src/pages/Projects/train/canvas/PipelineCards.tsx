import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ReactFlowProvider } from "@xyflow/react";
import { useTrainCanvasStore } from "@/stores/trainCanvasStore";
import { cn } from "@/lib/utils";
import type { PipelineVersion } from "@/types/trainPipeline";
import { getCategoryMeta } from "./trainBlockRegistry";
import { TrainCanvasInner } from "./TrainCanvasInner";

export function PipelineCards() {
  const versions = useTrainCanvasStore((s) => s.versions);
  const loadVersion = useTrainCanvasStore((s) => s.loadVersion);
  const deleteVersion = useTrainCanvasStore((s) => s.deleteVersion);
  const loadSpec = useTrainCanvasStore((s) => s.loadSpec);

  const [editingName, setEditingName] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, PipelineVersion[]>();
    for (const v of versions) {
      const name = v.spec.name || "Untitled";
      const list = map.get(name) || [];
      list.push(v);
      map.set(name, list);
    }
    return [...map.entries()]
      .map(([name, vers]) => ({
        name,
        versions: vers.sort(
          (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime(),
        ),
        latest: vers.reduce((latest, v) =>
          new Date(v.savedAt).getTime() > new Date(latest.savedAt).getTime() ? v : latest,
        ),
      }))
      .sort(
        (a, b) => new Date(b.latest.savedAt).getTime() - new Date(a.latest.savedAt).getTime(),
      );
  }, [versions]);

  function handleNew() {
    const name = `Architecture ${grouped.length + 1}`;
    loadSpec({
      version: "1.0",
      name,
      nodes: [],
      edges: [],
    });
    setEditingName(name);
  }

  function handleEdit(version: PipelineVersion) {
    loadVersion(version.id);
    setEditingName(version.spec.name);
  }

  function handleDelete(versionId: string, e: React.MouseEvent) {
    e.stopPropagation();
    deleteVersion(versionId);
  }

  function handleEditorSave() {
    useTrainCanvasStore.getState().saveVersion();
    setEditingName(null);
  }

  // Full-screen editor overlay
  if (editingName !== null) {
    return createPortal(
      <div className="fixed inset-0 z-[9999] flex flex-col bg-background">
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--outline-variant)] bg-card px-4 py-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded bg-purple-100 dark:bg-purple-900/30">
              <i className="far fa-diagram-project text-sm text-purple-600" aria-hidden />
            </div>
            <span className="text-sm font-semibold text-foreground">
              Editing: {editingName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-full px-4 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              onClick={() => setEditingName(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground hover:bg-[var(--primary-interactive-hover)] transition-colors"
              onClick={handleEditorSave}
            >
              <i className="far fa-floppy-disk text-xs" aria-hidden />
              Save &amp; Close
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0">
          <ReactFlowProvider>
            <TrainCanvasInner onSave={handleEditorSave} hideToolbar />
          </ReactFlowProvider>
        </div>
      </div>,
      document.body,
    );
  }

  return (
    <section className="min-w-0 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
      <div className="flex items-center justify-between mb-4">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <i className="fa-solid fa-diagram-project text-primary" />
          Training Architectures
        </h2>
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground hover:bg-[var(--primary-interactive-hover)] transition-colors"
          onClick={handleNew}
        >
          <i className="far fa-plus text-xs" aria-hidden />
          New Architecture
        </button>
      </div>

      {grouped.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground">
          <i className="far fa-diagram-project text-3xl opacity-30" aria-hidden />
          <p className="text-sm">No saved architectures yet</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {grouped.map(({ name, versions: vers, latest }) => (
            <PipelineCard
              key={name}
              name={name}
              latest={latest}
              versionCount={vers.length}
              onEdit={() => handleEdit(latest)}
              onDelete={(e) => handleDelete(latest.id, e)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function PipelineCard({
  name,
  latest,
  versionCount,
  onEdit,
  onDelete,
}: {
  name: string;
  latest: PipelineVersion;
  versionCount: number;
  onEdit: () => void;
  onDelete: (e: React.MouseEvent) => void;
}) {
  const nodeIcons = useMemo(() => {
    return latest.spec.nodes.slice(0, 8).map((n) => {
      const meta = getCategoryMeta(n.data.category);
      return { icon: meta.icon, color: meta.colorClass, label: n.data.label };
    });
  }, [latest]);

  return (
    <button
      type="button"
      className={cn(
        "group flex flex-col rounded-xl border border-[var(--outline-variant)] bg-background p-4 text-left",
        "hover:border-primary/30 hover:shadow-sm transition-all",
      )}
      onClick={onEdit}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 dark:bg-purple-900/30">
            <i className="far fa-diagram-project text-sm text-purple-600" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm text-foreground truncate">{name}</div>
            <div className="text-[11px] text-muted-foreground">
              {versionCount} version{versionCount !== 1 ? "s" : ""} · {new Date(latest.savedAt).toLocaleDateString()}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
            {latest.spec.nodes.length}b
          </span>
          <div
            role="button"
            tabIndex={0}
            className="flex size-6 items-center justify-center rounded-full text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive transition-all"
            onClick={onDelete}
            onKeyDown={(e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") onDelete(e as unknown as React.MouseEvent);
            }}
            title="Delete architecture"
          >
            <i className="far fa-trash text-[10px]" aria-hidden />
          </div>
        </div>
      </div>

      {nodeIcons.length > 0 ? (
        <div className="flex items-center gap-1 mt-3">
          {nodeIcons.map((n, i) => (
            <div key={i} className="flex items-center gap-1">
              {i > 0 ? <div className="w-2 h-px bg-[var(--divider)]" /> : null}
              <div
                className={cn(
                  "flex size-4 items-center justify-center rounded text-[7px] text-white",
                  n.color === "teal" && "bg-teal-400",
                  n.color === "purple" && "bg-purple-400",
                  n.color === "orange" && "bg-orange-400",
                  n.color === "blue" && "bg-blue-400",
                  n.color === "green" && "bg-green-400",
                )}
                title={n.label}
              >
                <i className={n.icon} aria-hidden />
              </div>
            </div>
          ))}
          {latest.spec.nodes.length > 8 ? (
            <span className="text-[10px] text-muted-foreground ml-1">
              +{latest.spec.nodes.length - 8}
            </span>
          ) : null}
        </div>
      ) : (
        <div className="text-[11px] text-muted-foreground italic mt-3">
          Empty architecture — click to add blocks
        </div>
      )}
    </button>
  );
}
