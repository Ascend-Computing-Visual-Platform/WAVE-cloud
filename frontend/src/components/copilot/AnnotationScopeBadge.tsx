import type { CopilotAnnotationScope } from "@/types/api";

export function AnnotationScopeBadge({ scope }: { scope: CopilotAnnotationScope }) {
  const values = [scope.workspace_slug, scope.project_slug, scope.dataset_id, scope.batch_id, scope.image_id]
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  if (!values.length) return null;
  return (
    <section data-testid="annotation-scope" className="rounded-[var(--radius-lg)] border border-border bg-[var(--surface-container)] px-3 py-2 text-xs">
      <span className="font-medium text-foreground">范围</span>
      <span className="ml-2 break-all text-muted-foreground">{values.join(" / ")}</span>
    </section>
  );
}
