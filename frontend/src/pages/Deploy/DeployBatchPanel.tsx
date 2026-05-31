import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";

type BatchJobRow = { id: string; name: string; status: string; notify: string; workflow: string };

const EMPTY_ROWS: BatchJobRow[] = [];

const columns: GridColDef<BatchJobRow>[] = [
  { field: "name", headerName: "名称", flex: 1, minWidth: 120 },
  { field: "status", headerName: "状态", width: 100 },
  { field: "notify", headerName: "通知", width: 120 },
  { field: "workflow", headerName: "工作流", flex: 1, minWidth: 140 },
  {
    field: "id",
    headerName: "操作",
    type: "actions",
    width: 80,
    align: "center",
    headerAlign: "center",
    sortable: false,
    renderCell: () => <span className="text-muted-foreground">—</span>,
  },
];

export function DeployBatchPanel() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
            <i className="far fa-layer-group text-muted-foreground" aria-hidden />
            批处理
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            通过工作流对大批量图像或视频进行高性价比批量推理。
          </p>
        </div>
        <Button size="sm" className="gap-2" onClick={() => toast.info("批处理任务创建即将上线")}>
          <i className="far fa-plus text-xs" aria-hidden />
          新建批处理任务
        </Button>
      </div>

      <DataGrid
        rows={EMPTY_ROWS}
        columns={columns}
        pagination
        pageSizeOptions={[25, 50, 100]}
        initialState={{ pagination: { paginationModel: { pageSize: 25, page: 0 } } }}
        localeText={{ noRowsLabel: "暂无批处理任务" }}
        autoHeight
      />
    </div>
  );
}
