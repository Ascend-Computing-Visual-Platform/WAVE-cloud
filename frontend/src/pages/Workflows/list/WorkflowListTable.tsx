import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import { truncateChars } from "@/lib/utils";
import type { WorkflowSummary } from "@/api/workflows";
import { DataTable, type DataTableColumn } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const WORKFLOW_NAME_MAX = 64;

export function WorkflowListTable({ workflows }: { workflows: WorkflowSummary[] }) {
  const navigate = useNavigate();

  const columns = useMemo((): DataTableColumn<WorkflowSummary>[] => {
    return [
      {
        key: "name",
        header: "工作流名称",
        render: (row) => {
          const label = truncateChars(row.name, WORKFLOW_NAME_MAX);
          return (
            <span
              className={cn(
                "group/link flex h-full w-full max-w-full flex-row items-center gap-1.5 font-normal",
                "text-foreground hover:text-primary",
              )}
            >
              <span className="min-w-0 truncate group-hover/link:underline">{label}</span>
              <i
                className="far fa-arrow-right flex-none text-[10px] text-primary opacity-0 transition-opacity group-hover/link:opacity-100"
                aria-hidden
              />
            </span>
          );
        },
      },
      {
        key: "updated_at",
        header: "最近更新",
        render: (row) =>
          typeof row.updated_at === "string" ? formatRelativeTime(row.updated_at) : "—",
      },
    ];
  }, []);

  return (
    <div id="workflowsContainer" className="w-full pb-4">
      <DataTable
        rows={workflows}
        columns={columns}
        getRowId={(row) => row.id}
        onRowClick={(row) => {
          void navigate(`/workflows/${encodeURIComponent(row.url_slug)}`);
        }}
      />
    </div>
  );
}

export function WorkflowListTableSkeleton() {
  return (
    <div className="w-full pb-4">
      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
        <div className="h-11 border-b border-[var(--divider)] bg-[var(--surface-container-high)]" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-10 border-b border-[var(--divider)] last:border-0" />
        ))}
      </div>
    </div>
  );
}
