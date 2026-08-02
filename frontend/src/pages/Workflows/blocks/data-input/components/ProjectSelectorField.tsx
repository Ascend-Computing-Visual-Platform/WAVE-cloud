import { useEffect, useMemo, useState, type DragEvent } from "react";
import { useStore } from "@xyflow/react";
import { listAllProjects } from "@/api/projects";
import { Button } from "@/components/ui/button";
import { M3Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/types/workspace";
import type { StepFieldComponentProps } from "../../../registry/types";
import { readWorkflowInputRefFromDragEvent } from "../../../canvas/workflowInputRefDrag";

function isReference(value: string): boolean {
  return value.startsWith("$inputs.") || value.startsWith("$steps.");
}

export function ProjectSelectorField({ field, value, onChange, onClear }: StepFieldComponentProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const canvasZoom = useStore((state) => state.transform[2]);

  useEffect(() => {
    let active = true;
    const workspace = new URLSearchParams(window.location.search).get("workspace") ?? undefined;
    void listAllProjects(workspace)
      .then((items) => {
        if (active) setProjects(items);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "项目加载失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const options = useMemo(
    () => projects.map((project) => ({
      value: project.id,
      label: `${project.name} (#${project.id})`,
    })),
    [projects],
  );

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const ref = readWorkflowInputRefFromDragEvent(event.nativeEvent);
    if (ref) onChange(ref);
  };

  if (isReference(value)) {
    return (
      <div className="flex h-9 items-center gap-2 rounded-lg border border-border bg-muted px-2 text-xs">
        <i className="far fa-plug text-primary" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{value.replace(/^\$inputs\./, "")}</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="清除项目引用" onClick={onClear}>
          <i className="far fa-xmark" aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <div
      className={cn("rounded-lg", dragOver && "ring-2 ring-primary")}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <M3Select
        value={value}
        onValueChange={onChange}
        options={options}
        aria-label={field.label}
        placeholder={loading ? "正在读取项目..." : "选择项目"}
        disabled={loading || Boolean(error) || options.length === 0}
        triggerClassName="nodrag nopan nowheel h-9 w-full text-xs"
        contentClassName="max-h-64"
        itemClassName="py-1.5 text-xs"
        contentScale={canvasZoom}
      />
      <p className={cn("mt-1 text-[10px]", error ? "text-destructive" : "text-muted-foreground")}>
        {error ?? (loading ? "正在检测当前工作区" : `检测到 ${projects.length} 个项目，也可从右侧拖入动态字段`)}
      </p>
    </div>
  );
}
