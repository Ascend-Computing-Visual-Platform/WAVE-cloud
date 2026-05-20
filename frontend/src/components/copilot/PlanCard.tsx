type Props = {
  pipelineConfig: Record<string, unknown>;
};

export function PlanCard({ pipelineConfig }: Props) {
  return (
    <div className="rounded-lg border border-white/10 bg-zinc-900/80 p-4">
      <h3 className="text-sm font-medium text-zinc-200">流水线配置</h3>
      <pre className="mt-2 max-h-[50vh] overflow-auto text-xs text-zinc-400">
        {JSON.stringify(pipelineConfig, null, 2)}
      </pre>
    </div>
  );
}
