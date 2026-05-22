type Props = {
  pipelineConfig: Record<string, unknown>;
};

export function PlanCard({ pipelineConfig }: Props) {
  return (
    <div>
      <h3 className="text-sm font-medium text-gray-900">流水线配置</h3>
      <pre className="mt-2 max-h-[40vh] overflow-auto rounded border border-gray-200 bg-white p-2 text-xs text-gray-600">
        {JSON.stringify(pipelineConfig, null, 2)}
      </pre>
    </div>
  );
}
