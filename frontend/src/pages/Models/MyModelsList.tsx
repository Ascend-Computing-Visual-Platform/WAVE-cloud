import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { ModelFileItem } from "@/types/api";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/table";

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

  const columns: DataTableColumn<ModelFileItem>[] = useMemo(() => [
    { key: "filename", header: t("columns.filename") },
    {
      key: "size_bytes",
      header: t("columns.size"),
      render: (row) => `${(Number(row.size_bytes) / (1024 * 1024)).toFixed(2)} MB`,
    },
    {
      key: "created_at",
      header: t("columns.createdAt"),
      render: (row) =>
        row.created_at ? new Date(row.created_at).toLocaleString() : "—",
    },
    {
      key: "id",
      header: t("columns.actions"),
      align: "right",
      render: (row) => (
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
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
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
      <DataTable
        rows={items}
        columns={columns}
        loading={loading}
        getRowId={(row) => row.id}
        emptyTitle={loading ? tc("loading") : t("noWeights")}
      />
    </div>
  );
}
