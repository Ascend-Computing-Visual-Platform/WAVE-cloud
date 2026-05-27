import { useTranslation } from "react-i18next";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { cn } from "@/lib/utils";

function PreviewGraphBlock({
  icon,
  label,
  tags,
  borderAccent = "primary",
}: {
  icon: string;
  label: string;
  tags?: { icon?: string; value: string }[];
  borderAccent?: "primary" | "muted";
}) {
  return (
    <div
      className={cn(
        "graphBlock previewMode flex w-60 max-w-[240px] items-center gap-2 rounded-lg border border-border bg-card py-1.5 pl-1.5 pr-2 ",
        borderAccent === "primary"
          ? "border-l-[3px] border-l-primary"
          : "border-l-[3px] border-l-muted-foreground/40",
      )}
    >
      <div className="graphBlockIcon flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <i className={cn("far text-xs", icon)} aria-hidden />
      </div>
      <div className="graphBlockBody min-w-0 flex-1">
        <span className="text-xs font-medium text-foreground">{label}</span>
      </div>
      {tags && tags.length > 0 ? (
        <div className="flex shrink-0 flex-col gap-1">
          {tags.map((tag, i) => (
            <div key={i} className="graphBlockTag flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5">
              {tag.icon ? (
                <i className={cn("far text-xs text-muted-foreground", tag.icon)} aria-hidden />
              ) : null}
              <span className="font-sans text-xs text-muted-foreground">{tag.value}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function PreviewInputNode({ data }: NodeProps<Node<{ imageCount: number; textCount: number }>>) {
  const { t } = useTranslation("workflows");

  return (
    <div className="pointer-events-none">
      <PreviewGraphBlock
        icon="fa-arrow-down-to-line"
        label={t("inputs")}
        tags={[
          { icon: "fa-images", value: String(data.imageCount) },
          { icon: "fa-input-text", value: String(data.textCount) },
        ]}
      />
      <Handle type="source" position={Position.Bottom} className="!invisible !h-0 !w-0 !min-h-0 !min-w-0 !border-0" />
    </div>
  );
}

export function PreviewOutputNode({ data }: NodeProps<Node<{ outputCount: number }>>) {
  const { t } = useTranslation("workflows");

  return (
    <div className="pointer-events-none">
      <Handle type="target" position={Position.Top} className="!invisible !h-0 !w-0 !min-h-0 !min-w-0 !border-0" />
      <PreviewGraphBlock
        icon="fa-arrow-down-from-line"
        label={t("outputs")}
        tags={[{ value: String(data.outputCount) }]}
      />
      <Handle type="source" position={Position.Bottom} className="!invisible !h-0 !w-0 !min-h-0 !min-w-0 !border-0" />
    </div>
  );
}

export function PreviewGetStartedNode() {
  const { t } = useTranslation("workflows");

  return (
    <div className="pointer-events-none">
      <Handle type="target" position={Position.Top} className="!invisible !h-0 !w-0 !min-h-0 !min-w-0 !border-0" />
      <div className="flex w-60 flex-col gap-2 rounded-lg border border-dashed border-border bg-muted/60 p-6 shadow-none">
        <div className="text-center text-sm font-medium text-foreground">{t("toGetStarted")}</div>
        <span className="rounded-full border border-border bg-card px-3 py-1 text-center text-[10px] text-muted-foreground">
          {t("addModel")}
        </span>
      </div>
      <Handle type="source" position={Position.Bottom} className="!invisible !h-0 !w-0 !min-h-0 !min-w-0 !border-0" />
    </div>
  );
}

export function PreviewStepNode({
  data,
}: NodeProps<Node<{ label: string; blockType: string }>>) {
  return (
    <div className="pointer-events-none">
      <Handle type="target" position={Position.Top} className="!invisible !h-0 !w-0 !min-h-0 !min-w-0 !border-0" />
      <PreviewGraphBlock
        icon="fa-diagram-project"
        label={data.label}
        borderAccent="muted"
      />
      <Handle type="source" position={Position.Bottom} className="!invisible !h-0 !w-0 !min-h-0 !min-w-0 !border-0" />
    </div>
  );
}
