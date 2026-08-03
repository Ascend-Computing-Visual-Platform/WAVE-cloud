export function AnnotationActionCard({ action }: { action: Record<string, unknown> }) {
  const actionType = typeof action.action_type === "string" ? action.action_type : "建议操作";
  const argumentsValue = action.arguments && typeof action.arguments === "object" ? action.arguments : action;
  return (
    <section data-testid="annotation-action" className="rounded-[var(--radius-lg)] border border-border bg-[var(--surface-container)] p-3 text-sm">
      <h3 className="font-medium text-foreground">建议操作</h3>
      <p className="mt-1 text-xs text-muted-foreground">{actionType}</p>
      <pre className="mt-2 max-h-28 overflow-auto rounded bg-[var(--surface-container-high)] p-2 text-xs text-muted-foreground">
        {JSON.stringify(argumentsValue, null, 2)}
      </pre>
    </section>
  );
}
