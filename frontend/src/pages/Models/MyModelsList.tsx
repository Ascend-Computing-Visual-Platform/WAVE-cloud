import type { ModelFileItem } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";

function buildColumns(
  onDownload: (id: string) => void,
): GridColDef<ModelFileItem>[] {
  return [
    { field: "filename", headerName: "文件名", flex: 1, minWidth: 160 },
    {
      field: "size_bytes",
      headerName: "大小",
      width: 120,
      valueFormatter: (v) => `${(Number(v) / (1024 * 1024)).toFixed(2)} MB`,
    },
    {
      field: "created_at",
      headerName: "创建时间",
      width: 180,
      valueFormatter: (v) =>
        typeof v === "string" || typeof v === "number"
          ? new Date(v).toLocaleString()
          : "—",
    },
    {
      field: "id",
      headerName: "操作",
      type: "actions",
      width: 100,
      sortable: false,
      renderCell: ({ row }) => (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto p-0 font-medium"
          onClick={() => onDownload(row.id)}
        >
          下载
        </Button>
      ),
    },
  ];
}

export function MyModelsList({
  items,
  loading,
  onDownload,
  onUpload,
  uploading,
}: {
  items: ModelFileItem[];
  loading: boolean;
  onDownload: (id: string) => void;
  onUpload: () => void;
  uploading: boolean;
}) {
  return (
    <Card padding={false} className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <p className="text-sm font-medium text-foreground">已上传权重</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-2"
          disabled={uploading}
          onClick={onUpload}
        >
          <i className="far fa-upload text-xs" aria-hidden />
          {uploading ? "上传中…" : "上传权重"}
        </Button>
      </div>
      <DataGrid
        rows={items}
        columns={buildColumns(onDownload)}
        loading={loading}
        getRowId={(row) => row.id}
        autoHeight
        hideFooter
        localeText={{ noRowsLabel: loading ? "加载中…" : "暂无权重文件" }}
      />
    </Card>
  );
}
