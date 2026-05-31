import { Link } from "react-router-dom";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import { truncateChars } from "@/lib/utils";
import type { WorkflowSummary } from "@/api/workflows";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { cn } from "@/lib/utils";

const WORKFLOW_NAME_MAX = 64;

const columns: GridColDef<WorkflowSummary>[] = [
  {
    field: "name",
    headerName: "工作流名称",
    flex: 1,
    minWidth: 200,
    renderCell: ({ row }) => {
      const href = `/workflows/${encodeURIComponent(row.url_slug)}`;
      const label = truncateChars(row.name, WORKFLOW_NAME_MAX);
      return (
        <Link
          to={href}
          className={cn(
            "group/link flex h-full w-full max-w-full flex-row items-center gap-1.5 font-normal no-underline",
            "hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          )}
          role="link"
          aria-label={label}
        >
          <span className="min-w-0 truncate group-hover/link:text-primary group-hover/link:underline">
            {label}
          </span>
          <i
            className="far fa-arrow-right flex-none text-[10px] text-primary opacity-0 transition-opacity group-hover/link:opacity-100"
            aria-hidden
          />
        </Link>
      );
    },
  },
  {
    field: "updated_at",
    headerName: "最近更新",
    width: 160,
    valueFormatter: (value) =>
      value != null ? formatRelativeTime(value as string) : "—",
  },
];

export function WorkflowListTable({ workflows }: { workflows: WorkflowSummary[] }) {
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
