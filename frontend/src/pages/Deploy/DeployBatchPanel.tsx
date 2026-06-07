import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";

type BatchJobRow = { id: string; name: string; status: string; notify: string; workflow: string };

const EMPTY_ROWS: BatchJobRow[] = [];

export function DeployBatchPanel() {
  const { t } = useTranslation("deploy");

  const columns: GridColDef<BatchJobRow>[] = useMemo(() => [
  { field: "name", headerName: t("columns.name"), flex: 1, minWidth: 120 },
  { field: "status", headerName: t("columns.status"), width: 100 },
  { field: "notify", headerName: t("columns.notify"), width: 120 },
  { field: "workflow", headerName: t("columns.workflow"), flex: 1, minWidth: 140 },
  {
    field: "id",
    headerName: t("columns.actions"),
    type: "actions",
    width: 80,
    align: "center",
    headerAlign: "center",
    sortable: false,
    renderCell: () => <span className="text-muted-foreground">—</span>,
  },
], [t]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
            <i className="far fa-layer-group text-muted-foreground" aria-hidden />
            {t("batch.title")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("batch.description")}
          </p>
        </div>
        <Button size="sm" className="gap-2" onClick={() => toast.info(t("batch.createComingSoon"))}>
          <i className="far fa-plus text-xs" aria-hidden />
          {t("batch.newJob")}
        </Button>
      </div>

      <DataGrid
        rows={EMPTY_ROWS}
        columns={columns}
        pagination
        pageSizeOptions={[25, 50, 100]}
        initialState={{ pagination: { paginationModel: { pageSize: 25, page: 0 } } }}
        localeText={{ noRowsLabel: t("batch.noJobs") }}
        autoHeight
      />
    </div>
  );
}
