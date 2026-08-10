import { useEffect, useState } from "react";
import { listResourceFiles, type ResourceFile } from "@/api/resourceFiles";
import { Skeleton } from "@/components/ui/skeleton";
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
  return <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">{label}</span>;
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

      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--divider)] bg-[var(--surface-container-high)]">
              <th className="px-4 py-2.5 text-left font-medium text-foreground">文件名</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">类型</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">大小</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">存储</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">上传时间</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-[var(--divider)] last:border-0">
                  <td colSpan={5} className="px-4 py-2"><Skeleton className="h-4 w-full" /></td>
                </tr>
              ))
            ) : files.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  暂无文件记录
                </td>
              </tr>
            ) : (
              files.map((f) => (
                <tr key={f.id} className="border-b border-[var(--divider)] last:border-0">
                  <td className="max-w-[280px] truncate px-4 py-2 font-medium text-foreground">
                    <i className="far fa-file mr-2 text-muted-foreground" aria-hidden />
                    {f.filename}
                  </td>
                  <td className="px-4 py-2"><TypeBadge type={f.resource_type} /></td>
                  <td className="px-4 py-2 font-mono text-muted-foreground">{formatBytes(f.size_bytes)}</td>
                  <td className="px-4 py-2 text-muted-foreground">{f.storage_backend ?? "-"}</td>
                  <td className="px-4 py-2 text-muted-foreground">{formatDate(f.created_at)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
