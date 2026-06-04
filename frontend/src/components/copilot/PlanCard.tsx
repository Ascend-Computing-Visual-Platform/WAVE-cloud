import { ScrollAreaFill } from "@/components/ui/scroll-area";

type Props = {
  pipelineConfig: Record<string, unknown>;
};

export function PlanCard({ pipelineConfig }: Props) {
  return (
    <div>
      <h3 className="text-sm font-medium text-foreground">流水线配置</h3>
      <ScrollAreaFill className="mt-2 max-h-[40vh] rounded border border-border bg-background">
        <pre className="p-2 text-xs text-muted-foreground">
          {JSON.stringify(pipelineConfig, null, 2)}
        </pre>
      </ScrollAreaFill>
    </div>
  );
}
