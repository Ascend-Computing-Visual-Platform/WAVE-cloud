import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";
import { cn } from "@/lib/utils";
import type { VisionUseCase } from "./visionEventsStorage";
import { eventTypesLabel } from "./visionEventsStorage";
import { VisionEventsUseCaseRowMenu } from "./VisionEventsUseCaseRowMenu";
import {
  VisionEventsBackButton,
  VisionEventsListTitle,
  VisionEventsPageShell,
} from "./VisionEventsM3";
import { VISION_EVENTS_DOCS } from "./visionEventsConfig";
import { ve } from "./visionEventsUiClasses";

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

function headerWithLabel(name: string) {
  return () => <ColumnLabel>{name}</ColumnLabel>;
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

function buildColumns(
  archivedView: boolean,
  handlers: {
    onArchive: (row: VisionUseCase) => void;
    onUnarchive: (row: VisionUseCase) => void;
    onDelete: (row: VisionUseCase) => void;
    onConfigure: (row: VisionUseCase) => void;
  },
): GridColDef<VisionUseCase>[] {
  return [
    {
      field: "name",
      headerName: "用例",
      flex: 1,
      minWidth: 140,
      renderHeader: headerWithLabel("用例"),
    },
    {
      field: "eventCount",
      headerName: "事件",
      width: 88,
      align: "right",
      headerAlign: "right",
      renderHeader: headerWithLabel("事件"),
    },
    {
      field: "deviceCount",
      headerName: "设备",
      width: 88,
      align: "right",
      headerAlign: "right",
      valueFormatter: (v) => (Number(v) > 0 ? String(v) : "—"),
      renderHeader: headerWithLabel("设备"),
    },
    {
      field: "lastEventAt",
      headerName: "最后事件",
      width: 180,
      valueFormatter: (v) => formatLastEvent(v as string | null),
      renderHeader: headerWithLabel("最后事件"),
    },
    {
      field: "eventTypes",
      headerName: "事件类型",
      flex: 1,
      minWidth: 120,
      renderCell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{eventTypesLabel(row)}</span>
      ),
      renderHeader: headerWithLabel("事件类型"),
    },
    {
      field: "id",
      headerName: "",
      type: "actions",
      width: 48,
      sortable: false,
      renderCell: ({ row }) => (
        <VisionEventsUseCaseRowMenu
          useCase={row}
          archived={archivedView}
          onArchive={() => handlers.onArchive(row)}
          onUnarchive={() => handlers.onUnarchive(row)}
          onDelete={() => handlers.onDelete(row)}
          onConfigure={() => handlers.onConfigure(row)}
        />
      ),
    },
  ];
}

function UseCasesGrid({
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
  const columns = useMemo(
    () =>
      buildColumns(archivedView, {
        onArchive,
        onUnarchive,
        onDelete,
        onConfigure: onOpenUseCase,
      }),
    [archivedView, onArchive, onUnarchive, onDelete, onOpenUseCase],
  );

  if (rows.length === 0) {
    return archivedView ? <VisionEventsArchivedEmpty /> : null;
  }

  return (
    <DataGrid
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      onRowClick={({ row }) => onOpenUseCase(row)}
      autoHeight
      hideFooter
    />
  );
}

export function VisionEventsUseCasesList({
  useCases,
  onCreateClick,
  onOpenUseCase,
  onArchive,
  onUnarchive,
  onDelete,
}: {
  useCases: VisionUseCase[];
  onCreateClick: () => void;
  onOpenUseCase: (row: VisionUseCase) => void;
  onArchive: (row: VisionUseCase) => void;
  onUnarchive: (row: VisionUseCase) => void;
  onDelete: (row: VisionUseCase) => void;
}) {
  const [view, setView] = useState<ListView>("active");

  const activeRows = useMemo(() => useCases.filter((u) => !u.archived), [useCases]);
  const archivedRows = useMemo(() => useCases.filter((u) => u.archived), [useCases]);

  const tableHandlers = {
    onOpenUseCase,
    onArchive,
    onUnarchive,
    onDelete,
  };

  if (view === "archived") {
    return (
      <VisionEventsPageShell
        header={
          <div className="flex items-center gap-3">
            <VisionEventsBackButton
              ariaLabel="返回活动用例"
              onClick={() => setView("active")}
            />
            <h2 className={ve.titleMd}>已归档用例</h2>
          </div>
        }
      >
        <UseCasesGrid rows={archivedRows} archivedView {...tableHandlers} />
      </VisionEventsPageShell>
    );
  }

  return (
    <VisionEventsPageShell
      header={
        <>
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
              href={VISION_EVENTS_DOCS.overview}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("ml-1", ve.link)}
            >
              了解更多
            </a>
          </p>
        </>
      }
    >
      <UseCasesGrid rows={activeRows} archivedView={false} {...tableHandlers} />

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
    </VisionEventsPageShell>
  );
}
