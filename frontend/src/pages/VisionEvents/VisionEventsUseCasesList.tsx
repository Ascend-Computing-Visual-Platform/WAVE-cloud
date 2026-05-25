import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  archiveVisionUseCase,
  deleteVisionUseCase,
  eventTypesLabel,
  unarchiveVisionUseCase,
  type VisionUseCase,
} from "./visionEventsStorage";
import { VisionEventsUseCaseRowMenu } from "./VisionEventsUseCaseRowMenu";
import { VisionEventsListTitle, VisionEventsTableWrap } from "./VisionEventsM3";
import { ve } from "./visionEventsM3Classes";

type ListView = "active" | "archived";

function formatLastEvent(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function ColumnLabel({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <i
        className="far fa-circle-info text-[10px] text-muted-foreground/50"
        aria-hidden
      />
    </span>
  );
}

function VisionEventsArchivedEmpty() {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <div className="relative mb-8 flex items-center justify-center">
        <div
          className="absolute size-60 rounded-full bg-primary/10"
          aria-hidden
        />
        <div className="relative z-10 flex size-48 items-center justify-center rounded-full bg-card ring-1 ring-[var(--outline-variant)]">
          <i className="far fa-chart-column text-5xl text-primary/70" aria-hidden />
        </div>
      </div>
      <div className="flex max-w-md flex-col items-center gap-2 text-center">
        <h3 className={ve.titleSm}>暂无已归档用例</h3>
        <p className={ve.body}>
          已归档的用例会显示在这里。你可以随时取消归档以重新启用。
        </p>
      </div>
    </div>
  );
}

function UseCasesTable({
  rows,
  archivedView,
  onOpenUseCase,
  onArchive,
  onUnarchive,
  onDelete,
}: {
  rows: VisionUseCase[];
  archivedView: boolean;
  onOpenUseCase: (row: VisionUseCase) => void;
  onArchive: (row: VisionUseCase) => void;
  onUnarchive: (row: VisionUseCase) => void;
  onDelete: (row: VisionUseCase) => void;
}) {
  if (rows.length === 0) {
    return archivedView ? <VisionEventsArchivedEmpty /> : null;
  }

  return (
    <VisionEventsTableWrap>
      <Table>
        <TableHeader className="bg-[var(--surface-container-high)]">
          <TableRow className="border-[var(--outline-variant)] hover:bg-transparent">
            <TableHead>
              <ColumnLabel>用例</ColumnLabel>
            </TableHead>
            <TableHead className="text-right">
              <ColumnLabel>事件</ColumnLabel>
            </TableHead>
            <TableHead className="text-right">
              <ColumnLabel>设备</ColumnLabel>
            </TableHead>
            <TableHead>
              <ColumnLabel>最后事件</ColumnLabel>
            </TableHead>
            <TableHead>
              <ColumnLabel>事件类型</ColumnLabel>
            </TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.id}
              className="cursor-pointer hover:bg-[var(--state-hover)]"
              onClick={() => onOpenUseCase(row)}
            >
              <TableCell className="font-medium text-foreground">{row.name}</TableCell>
              <TableCell className="text-right text-foreground">{row.eventCount}</TableCell>
              <TableCell className="text-right text-muted-foreground">
                {row.deviceCount > 0 ? row.deviceCount : "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatLastEvent(row.lastEventAt)}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {eventTypesLabel(row)}
              </TableCell>
              <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                <VisionEventsUseCaseRowMenu
                  useCase={row}
                  archived={archivedView}
                  onArchive={() => onArchive(row)}
                  onUnarchive={() => onUnarchive(row)}
                  onDelete={() => onDelete(row)}
                  onConfigure={() => onOpenUseCase(row)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </VisionEventsTableWrap>
  );
}

export function VisionEventsUseCasesList({
  useCases,
  onRefresh,
  onCreateClick,
  onOpenUseCase,
}: {
  useCases: VisionUseCase[];
  onRefresh: () => void;
  onCreateClick: () => void;
  onOpenUseCase: (useCase: VisionUseCase) => void;
}) {
  const [view, setView] = useState<ListView>("active");

  const activeRows = useMemo(() => useCases.filter((u) => !u.archived), [useCases]);
  const archivedRows = useMemo(() => useCases.filter((u) => u.archived), [useCases]);

  function onArchive(row: VisionUseCase) {
    archiveVisionUseCase(row.id);
    toast.success(`已归档「${row.name}」`);
    onRefresh();
  }

  function onUnarchive(row: VisionUseCase) {
    unarchiveVisionUseCase(row.id);
    toast.success(`已取消归档「${row.name}」`);
    onRefresh();
  }

  function onDelete(row: VisionUseCase) {
    if (!window.confirm(`确定删除用例「${row.name}」？`)) return;
    deleteVisionUseCase(row.id);
    toast.success("已删除");
    onRefresh();
  }

  const tableProps = {
    onOpenUseCase,
    onArchive,
    onUnarchive,
    onDelete,
  };

  if (view === "archived") {
    return (
      <div className={ve.page}>
        <div className={ve.scroll}>
          <div className={ve.inner}>
            <div className={ve.column}>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="tonal"
                  size="icon-sm"
                  className="shrink-0 rounded-full"
                  aria-label="返回活动用例"
                  onClick={() => setView("active")}
                >
                  <i className="far fa-arrow-left text-sm" aria-hidden />
                </Button>
                <h2 className={ve.titleMd}>已归档用例</h2>
              </div>

              <UseCasesTable
                rows={archivedRows}
                archivedView
                {...tableProps}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={ve.page}>
      <div className={ve.scroll}>
        <div className={ve.inner}>
          <div className={ve.column}>
            <VisionEventsListTitle
              action={
                <Button type="button" className="gap-2" onClick={onCreateClick}>
                  <i className="far fa-plus text-xs" aria-hidden />
                  创建用例
                </Button>
              }
            />

            <p className={ve.body}>
              汇总并理解各计算机视觉部署中的运行情况。
              <a
                href="https://docs.roboflow.com/deploy/vision-events"
                target="_blank"
                rel="noopener noreferrer"
                className={cn("ml-1", ve.link)}
              >
                了解更多
              </a>
            </p>

            <UseCasesTable rows={activeRows} archivedView={false} {...tableProps} />

            {activeRows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">暂无用例</p>
            ) : null}

            <Button
              type="button"
              variant="ghost"
              className="w-full gap-2 text-muted-foreground hover:text-foreground"
              onClick={() => setView("archived")}
            >
              <i className="far fa-archive text-xs" aria-hidden />
              查看已归档用例
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
