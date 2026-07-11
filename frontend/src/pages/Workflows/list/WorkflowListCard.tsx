import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { deleteWorkflow, type WorkflowSummary } from "@/api/workflows";
import { Button } from "@/components/ui/button";
import { cn, truncateChars } from "@/lib/utils";
import { WorkflowCardContextMenu } from "./WorkflowCardContextMenu";

const WORKFLOW_NAME_MAX = 48;

function GraphBlock({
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
        "graphBlock flex w-[72%] max-w-[220px] items-center gap-2 rounded-lg bg-[var(--surface-container)] py-1.5 pl-1.5 pr-2 ",
        borderAccent === "primary"
          ? "border-l-[3px] border-l-primary"
          : "border-l-[3px] border-l-muted-foreground/40",
      )}
    >
      <div className="graphBlockIcon flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary text-secondary-foreground">
        <i className={cn("far text-xs", icon)} aria-hidden />
      </div>
      <div className="graphBlockBody min-w-0 flex-1">
        <span className="text-xs font-medium text-foreground">{label}</span>
      </div>
      {tags && tags.length > 0 ? (
        <div className="flex shrink-0 flex-col gap-0.5">
          {tags.map((t, i) => (
            <div
              key={i}
              className="graphBlockTag flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5"
            >
              {t.icon ? (
                <i className={cn("far text-[10px] text-muted-foreground", t.icon)} aria-hidden />
              ) : null}
              <span className="font-sans text-[10px] text-muted-foreground">{t.value}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function WorkflowPreviewThumb({
  inputCount,
  stepCount,
  t,
}: {
  inputCount: number;
  stepCount: number;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return (
    <div className="pointer-events-none relative h-40 w-full overflow-hidden rounded-t-xl bg-muted/40">
      <div className="relative z-[1] flex h-full flex-col items-center justify-center gap-1.5 py-2">
        <GraphBlock
          icon="fa-circle-down"
          label={t("inputs")}
          tags={[
            { icon: "fa-images", value: String(Math.max(inputCount, 1)) },
            { icon: "fa-font", value: "0" },
          ]}
        />
        <div className="h-2 w-px bg-border" aria-hidden />
        {stepCount > 0 ? (
          <GraphBlock
            icon="fa-diagram-project"
            label={t("stepCount", { count: stepCount })}
            borderAccent="muted"
          />
        ) : (
          <div className="flex w-[72%] max-w-[220px] flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--outline-variant)] bg-muted/60 px-4 py-4 text-center shadow-none">
            <span className="text-xs font-medium text-foreground">{t("toGetStarted")}</span>
            <span className="rounded-full bg-[var(--surface-container)] px-3 py-1 text-[10px] text-muted-foreground">
              {t("addModel")}
            </span>
          </div>
        )}
        <div className="h-2 w-px bg-border" aria-hidden />
        <GraphBlock icon="fa-circle-up" label={t("outputs")} tags={[{ value: "0" }]} />
      </div>
      <div
        className="absolute inset-0 z-0 opacity-40"
        style={{
          backgroundImage: "radial-gradient(circle, var(--border) 1px, transparent 1px)",
          backgroundSize: "12px 12px",
        }}
        aria-hidden
      />
    </div>
  );
}

export function WorkflowListCard({
  workflow,
  selected = false,
  onToggleSelect,
  onDeleted,
}: {
  workflow: WorkflowSummary;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onDeleted?: (id: string) => void;
}) {
  const href = `/workflows/${encodeURIComponent(workflow.url_slug)}`;
  const displayName = truncateChars(workflow.name, WORKFLOW_NAME_MAX);
  const { t } = useTranslation("workflows");

  function handleToggleSelect(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    onToggleSelect?.(workflow.id);
  }

  const [isStarred, setIsStarred] = useState(false);

  function handleStar(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsStarred((v) => !v);
    toast.success(isStarred ? "已取消收藏" : `已收藏 "${workflow.name}"`);
  }

  async function handleDelete() {
    if (!window.confirm(`确定删除工作流「${workflow.name}」？`)) return;
    try {
      await deleteWorkflow(workflow.url_slug);
      toast.success("工作流已删除");
      onDeleted?.(workflow.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    }
  }

  return (
    <div
      className={cn(
        "WorkflowListItem hasContextMenu group relative flex h-[217px] flex-col justify-between overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none",
        "hover:border-primary/30 hover:bg-[var(--state-hover)]",
        selected && "border-primary/50 ring-1 ring-primary/30",
      )}
      data-workflow-id={workflow.id}
      data-selected={selected || undefined}
    >
      <Link
        to={href}
        className="absolute inset-0 z-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`打开工作流 ${workflow.name}`}
      />

      {/* 左上角：悬停或已选时显示，用于批量选择 */}
      <div className="absolute left-2 top-2 z-20">
        <button
          type="button"
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-md border border-[var(--color-purboflow-300)] bg-card/90 transition duration-200",
            "invisible opacity-0 group-hover:visible group-hover:opacity-100",
            "hover:border-[var(--color-purboflow-400)] hover:bg-primary/15",
            selected && "visible border-primary bg-primary/20 opacity-100",
          )}
          aria-label={selected ? "取消选择工作流" : "选择工作流"}
          aria-pressed={selected}
          title={selected ? "取消选择" : "选择以批量操作"}
          onClick={handleToggleSelect}
        >
          {selected ? (
            <i className="far fa-check text-[10px] text-primary" aria-hidden />
          ) : null}
        </button>
      </div>

      <div className="relative z-[1] flex min-h-0 flex-1 flex-col pointer-events-none">
        <div className="absolute right-2 top-2 z-20 pointer-events-auto opacity-0 transition-opacity group-hover:opacity-100">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className={cn(
              "size-7 rounded-full bg-card/90 shadow-none",
              isStarred ? "text-yellow-500 dark:text-yellow-400" : "text-muted-foreground",
            )}
            aria-label={isStarred ? "取消收藏" : "收藏"}
            onClick={handleStar}
          >
            <i className={isStarred ? "fas fa-star" : "far fa-star"} aria-hidden />
          </Button>
        </div>

        <WorkflowPreviewThumb
          inputCount={workflow.input_count}
          stepCount={workflow.step_count}
          t={t}
        />
      </div>

      <div className="relative z-20 flex w-full flex-row items-center gap-2 border-t border-[var(--divider)] bg-card px-4 py-3 pointer-events-auto">
        <div className="min-w-0 flex-1 overflow-hidden">
          <div
            className="line-clamp-2 text-sm font-medium text-foreground"
            title={workflow.name}
          >
            {displayName}
          </div>
        </div>
        <WorkflowCardContextMenu
          href={href}
          workflowName={workflow.name}
          onDelete={handleDelete}
        />
      </div>
    </div>
  );
}
