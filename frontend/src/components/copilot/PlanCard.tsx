type Props = {
  pipelineConfig: Record<string, unknown>;
};

export function PlanCard({ pipelineConfig }: Props) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card">
      <div className="flex items-center gap-2 border-b border-[var(--outline-variant)] px-4 py-3">
        <i className="far fa-diagram-project text-sm text-primary" aria-hidden />
        <h3 className="text-sm font-medium text-foreground">流水线配置</h3>
      </div>
      <div className="max-h-[40vh] overflow-y-auto rounded-b-[var(--radius-lg)]">
        <pre className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          {JSON.stringify(pipelineConfig, null, 2)}
        </pre>
      </div>
    </div>
  );
}
