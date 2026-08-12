import { useEffect, useState } from "react";
import { listResourceFiles, type ResourceFile } from "@/api/resourceFiles";
import { DataTable } from "@/components/ui/table";
import { statusBadgeClass } from "@/lib/m3Classes";
import { settingsPageClass } from "./planBillingConstants";

const RESOURCE_TYPE_LABELS: Record<string, string> = {
  dataset: "数据集",
  model: "模型",
  training_artifact: "训练产物",
};

function formatBytes(bytes?: number): string {
  if (bytes == null) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function TypeBadge({ type }: { type?: string | null }) {
  const label = (type && RESOURCE_TYPE_LABELS[type]) || type || "未知";
  return <span className={statusBadgeClass("primary")}>{label}</span>;
}

export function WorkspaceStorageTab() {
  const [files, setFiles] = useState<ResourceFile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void listResourceFiles()
      .then((rows) => { if (!cancelled) setFiles(rows); })
      .catch(() => { if (!cancelled) setFiles([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const totalBytes = files.reduce((sum, f) => sum + (f.size_bytes ?? 0), 0);

  return (
    <div className={settingsPageClass}>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none">
          <p className="text-xs font-medium text-muted-foreground">文件总数</p>
          <p className="mt-1 text-2xl font-semibold text-foreground">{files.length}</p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none">
          <p className="text-xs font-medium text-muted-foreground">总占用空间</p>
          <p className="mt-1 text-2xl font-semibold text-foreground">{formatBytes(totalBytes)}</p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none">
          <p className="text-xs font-medium text-muted-foreground">存储后端</p>
          <p className="mt-1 text-2xl font-semibold text-foreground">
            {files.some((f) => f.storage_backend === "obs") ? "OBS + 本地" : "本地"}
          </p>
        </div>
      </div>

      <DataTable
        rows={files}
        columns={[
          {
            key: "filename",
            header: "文件名",
            render: (f) => (
              <span className="flex items-center gap-2">
                <i className="far fa-file text-muted-foreground" aria-hidden />
                <span className="truncate">{f.filename}</span>
              </span>
            ),
          },
          { key: "resource_type", header: "类型", render: (f) => <TypeBadge type={f.resource_type} /> },
          {
            key: "size_bytes",
            header: "大小",
            render: (f) => <span className="font-mono text-muted-foreground">{formatBytes(f.size_bytes)}</span>,
          },
          {
            key: "storage_backend",
            header: "存储",
            render: (f) => <span className="text-muted-foreground">{f.storage_backend ?? "-"}</span>,
          },
          {
            key: "created_at",
            header: "上传时间",
            render: (f) => <span className="text-muted-foreground">{formatDate(f.created_at)}</span>,
          },
        ]}
        getRowId={(f) => f.id}
        loading={loading}
        emptyTitle="暂无文件记录"
      />
    </div>
  );
}
