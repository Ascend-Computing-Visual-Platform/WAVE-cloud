type Props = {
  pipelineConfig: Record<string, unknown>;
};

export function PlanCard({ pipelineConfig }: Props) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
      <div className="flex items-center gap-2 border-b border-[var(--divider)] px-4 py-3">
        <i className="far fa-diagram-project text-sm text-primary" aria-hidden />
        <h3 className="text-sm font-medium text-foreground">流水线配置</h3>
      </div>
      <div className="max-h-[40vh] overflow-y-auto">
        <pre className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
          {JSON.stringify(pipelineConfig, null, 2)}
        </pre>
      </div>
    </div>
  );
}
