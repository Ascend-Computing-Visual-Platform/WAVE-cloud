import { useMemo } from "react";
import type { AgentResourceLink } from "@/types/api";
import type { AgentStreamEvent } from "@/hooks/useCopilotSend";
import { cn } from "@/lib/utils";

type ActivityStatus = "running" | "completed" | "waiting" | "failed";

type ActivityItem = {
  key: string;
  title: string;
  detail: string;
  status: ActivityStatus;
};

const SKILL_LABELS: Record<string, string> = {
  "wave-build-workflow": "规划并创建工作流",
  "wave-project-overview": "读取项目概况",
  "wave-dataset-audit": "检查数据集质量",
  "wave-train-yolo": "准备模型训练",
  "wave-monitor-training": "检查训练进度",
  "wave-publish-onnx": "准备模型发布",
};

const TOOL_LABELS: Record<string, string> = {
  workflow_create: "创建工作流草稿",
  project_overview: "读取项目数据",
  dataset_audit: "分析数据集",
  training_prepare: "准备训练任务",
  training_status: "查询训练状态",
  training_logs: "读取训练日志",
  models_get: "读取模型信息",
  deployment_prepare: "准备部署",
  deployment_status: "查询部署状态",
};

function skillLabel(skill: string): string {
  return SKILL_LABELS[skill] ?? "调用专业 Skill";
}

function toolLabel(tool: string): string {
  return TOOL_LABELS[tool] ?? `调用 ${tool}`;
}

function completedToolStatus(status: string): ActivityStatus {
  const normalized = status.toLowerCase();
  if (["failed", "error", "rejected"].includes(normalized)) return "failed";
  if (["pending", "waiting", "approval_required"].includes(normalized)) return "waiting";
  if (["running", "started", "in_progress"].includes(normalized)) return "running";
  return "completed";
}

function liveActivity(events: AgentStreamEvent[], busy: boolean): ActivityItem[] {
  const rows: ActivityItem[] = [];
  const toolIndexes = new Map<string, number>();

  events.forEach((event) => {
    const skill = typeof event.data.skill === "string" ? event.data.skill : "";
    const tool = typeof event.data.tool === "string" ? event.data.tool : "";
    if (event.type === "skill_selected" && skill) {
      rows.push({
        key: `skill-${skill}`,
        title: skillLabel(skill),
        detail: `Skill · ${skill}`,
        status: "completed",
      });
      return;
    }
    if (event.type === "tool_started" && tool) {
      toolIndexes.set(tool, rows.length);
      rows.push({
        key: `tool-${tool}-${rows.length}`,
        title: toolLabel(tool),
        detail: `工具 · ${tool} · running`,
        status: "running",
      });
      return;
    }
    if (["tool_result", "proposal"].includes(event.type) && tool) {
      const index = toolIndexes.get(tool);
      const status: ActivityStatus = event.type === "proposal" ? "waiting" : "completed";
      const next = {
        key: `tool-${tool}-${index ?? rows.length}`,
        title: toolLabel(tool),
        detail: `工具 · ${tool} · ${status === "completed" ? "succeeded" : "pending"}`,
        status,
      } satisfies ActivityItem;
      if (index === undefined) rows.push(next);
      else rows[index] = next;
      return;
    }
    if (event.type === "error") {
      rows.push({
        key: `error-${rows.length}`,
        title: "执行遇到问题",
        detail: typeof event.data.message === "string" ? event.data.message : "请稍后重试",
        status: "failed",
      });
    }
  });

  if (!rows.length && busy) {
    rows.push({
      key: "thinking",
      title: "正在理解需求并规划步骤",
      detail: "WAVE Agent 正在分析",
      status: "running",
    });
  }
  return rows;
}

function StatusIcon({ status }: { status: ActivityStatus }) {
  return (
    <span
      className={cn(
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px]",
        status === "completed" && "bg-primary/10 text-primary",
        status === "running" && "bg-primary/10 text-primary",
        status === "waiting" && "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
        status === "failed" && "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300",
      )}
      aria-hidden
    >
      <i
        className={cn(
          "fas",
          status === "completed" && "fa-check",
          status === "running" && "fa-spinner fa-spin",
          status === "waiting" && "fa-clock",
          status === "failed" && "fa-exclamation",
        )}
      />
    </span>
  );
}

export function AgentActivityTimeline({
  skill,
  tools = [],
  resources = [],
  degradedReason,
  streamEvents = [],
  busy = false,
}: {
  skill?: string | null;
  tools?: Array<{ name: string; status: string }>;
  resources?: AgentResourceLink[];
  degradedReason?: string | null;
  streamEvents?: AgentStreamEvent[];
  busy?: boolean;
}) {
  const items = useMemo(() => {
    if (streamEvents.length || busy) return liveActivity(streamEvents, busy);
    const rows: ActivityItem[] = [];
    if (skill) {
      rows.push({
        key: `skill-${skill}`,
        title: skillLabel(skill),
        detail: `Skill · ${skill}`,
        status: "completed",
      });
    }
    tools.forEach((tool, index) => {
      rows.push({
        key: `tool-${tool.name}-${index}`,
        title: toolLabel(tool.name),
        detail: `工具 · ${tool.name} · ${tool.status}`,
        status: completedToolStatus(tool.status),
      });
    });
    return rows;
  }, [busy, skill, streamEvents, tools]);

  if (!items.length && !resources.length && !degradedReason) return null;

  return (
    <div className="mt-4 max-w-full" aria-label="Agent 执行过程">
      {items.length ? (
        <div className="flex flex-col gap-2" role="list">
          {items.map((item, index) => (
            <div
              key={item.key}
              role="listitem"
              className="relative flex min-w-0 items-start gap-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
            >
              {index < items.length - 1 ? (
                <span className="absolute left-2.5 top-5 h-[calc(100%+0.5rem)] w-px bg-border" aria-hidden />
              ) : null}
              <StatusIcon status={item.status} />
              <div className="min-w-0 flex-1 pb-1">
                <p className="text-sm leading-5 text-foreground">{item.title}</p>
                <p className="truncate text-xs leading-5 text-muted-foreground">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {degradedReason ? (
        <div className="mt-3 rounded-[var(--radius-md)] bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          降级模式：{degradedReason}
        </div>
      ) : null}

      {resources.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {resources.map((resource) => (
            <a
              key={`${resource.kind}-${resource.id}`}
              href={resource.url}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <i className={cn("far", resource.kind === "workflow" ? "fa-diagram-project" : "fa-arrow-up-right-from-square")} aria-hidden />
              {resource.label}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}
