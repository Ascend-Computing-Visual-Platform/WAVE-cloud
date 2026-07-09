import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { ModelFileItem } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataGrid, type GridColDef } from "@/components/ui/datagrid";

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
  const { t } = useTranslation("models");
  const { t: tc } = useTranslation("common");

  const columns: GridColDef<ModelFileItem>[] = useMemo(() => [
    { field: "filename", headerName: t("columns.filename"), flex: 1, minWidth: 160 },
    {
      field: "size_bytes",
      headerName: t("columns.size"),
      width: 120,
      valueFormatter: (v) => `${(Number(v) / (1024 * 1024)).toFixed(2)} MB`,
    },
    {
      field: "created_at",
      headerName: t("columns.createdAt"),
      width: 180,
      valueFormatter: (v) =>
        typeof v === "string" || typeof v === "number"
          ? new Date(v).toLocaleString()
          : "—",
    },
    {
      field: "id",
      headerName: t("columns.actions"),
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
          {t("download")}
        </Button>
      ),
    },
  ], [t, onDownload]);

  return (
    <Card padding={false} className="overflow-hidden bg-muted/30">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="text-sm font-medium text-foreground">{t("uploadedWeights")}</p>
        <Button
          type="button"
          variant="default"
          size="sm"
          className="gap-2"
          disabled={uploading}
          onClick={onUpload}
        >
          <i className="far fa-upload text-xs" aria-hidden />
          {uploading ? t("uploading") : t("uploadWeights")}
        </Button>
      </div>
      <DataGrid
        rows={items}
        columns={columns}
        loading={loading}
        getRowId={(row) => row.id}
        autoHeight
        hideFooter
        localeText={{ noRowsLabel: loading ? tc("loading") : t("noWeights") }}
      />
    </Card>
  );
}
