import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import { truncateChars } from "@/lib/utils";
import type { WorkflowSummary } from "@/api/workflows";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { cn } from "@/lib/utils";

const WORKFLOW_NAME_MAX = 64;

export function WorkflowListTable({ workflows }: { workflows: WorkflowSummary[] }) {
  const navigate = useNavigate();

  const columns = useMemo((): GridColDef<WorkflowSummary>[] => {
    return [
      {
        field: "name",
        headerName: "工作流名称",
        flex: 1,
        minWidth: 200,
        renderCell: ({ row }) => {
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
        field: "updated_at",
        headerName: "最近更新",
        width: 160,
        valueFormatter: (value) =>
          typeof value === "string" ? formatRelativeTime(value) : "—",
      },
    ];
  }, []);

  return (
    <div id="workflowsContainer" className="w-full pb-4">
      <DataGrid
        rows={workflows}
        columns={columns}
        getRowId={(row) => row.id}
        autoHeight
        hideFooter
        rowHeight={40}
        columnHeaderHeight={44}
        className="mm-table"
        onRowClick={({ row }) => {
          void navigate(`/workflows/${encodeURIComponent(row.url_slug)}`);
        }}
      />
    </div>
  );
}

export function WorkflowListTableSkeleton() {
  return (
    <div className="w-full pb-4">
      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card">
        <div className="h-11 border-b border-[var(--outline-variant)] bg-[var(--surface-container-high)]" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-10 border-b border-[var(--outline-variant)] last:border-0" />
        ))}
      </div>
    </div>
  );
}
