import { Link } from "react-router-dom";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import { truncateChars } from "@/lib/utils";
import type { WorkflowSummary } from "@/api/workflows";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const WORKFLOW_NAME_MAX = 64;

export function WorkflowListTable({ workflows }: { workflows: WorkflowSummary[] }) {
  return (
    <div id="workflowsContainer" className="w-full pb-4">
      <div className="flow-root">
        <div className="-my-2 overflow-x-auto rounded-t-xl border border-border bg-card shadow-[var(--elevation-1)]">
          <div className="inline-block min-w-full align-middle">
            <Table className="mm-table w-full min-w-max border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur-sm [&_tr]:border-b [&_tr]:border-border">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead
                    scope="col"
                    className="h-11 px-[18px] py-3.5 text-left text-[11px] font-medium tracking-wide text-foreground"
                  >
                    工作流名称
                  </TableHead>
                  <TableHead
                    scope="col"
                    className="h-11 px-[18px] py-3.5 text-left text-[11px] font-medium tracking-wide text-foreground"
                  >
                    最近更新
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workflows.map((w) => {
                  const href = `/workflows/${encodeURIComponent(w.url_slug)}`;
                  const label = truncateChars(w.name, WORKFLOW_NAME_MAX);
                  const updatedLabel = w.updated_at
                    ? formatRelativeTime(w.updated_at)
                    : "—";

                  return (
                    <TableRow
                      key={w.id}
                      className="group cursor-pointer border-border hover:bg-[var(--state-hover)]"
                    >
                      <TableCell className="h-10 p-0 text-xs text-foreground">
                        <Link
                          to={href}
                          className={cn(
                            "group/link flex h-full w-full max-w-full flex-row items-center gap-1.5 rounded-none bg-transparent px-[18px] py-3 font-normal transition duration-200",
                            "hover:bg-[var(--state-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                          )}
                        >
                          <span className="min-w-0 truncate no-underline group-hover/link:text-primary group-hover/link:underline">
                            {label}
                          </span>
                          <i
                            className="far fa-arrow-right flex-none text-[10px] text-primary opacity-0 transition-opacity group-hover/link:opacity-100"
                            aria-hidden
                          />
                        </Link>
                      </TableCell>
                      <TableCell className="h-10 p-0 text-xs text-muted-foreground">
                        <div className="flex h-full w-full items-center px-[18px] py-3">
                          {updatedLabel}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function WorkflowListTableSkeleton() {
  return (
    <div className="w-full pb-4">
      <div className="overflow-hidden rounded-t-xl border border-border bg-card">
        <div className="h-11 border-b border-border bg-muted/80" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-10 border-b border-border last:border-0" />
        ))}
      </div>
    </div>
  );
}
