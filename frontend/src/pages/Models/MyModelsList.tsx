import type { ModelFileItem } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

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
          <i className="far fa-arrow-up-from-line text-xs" aria-hidden />
          {uploading ? "上传中…" : "上传权重"}
        </Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-border bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">文件名</th>
              <th className="px-4 py-3 font-medium">大小</th>
              <th className="px-4 py-3 font-medium">创建时间</th>
              <th className="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-6 text-muted-foreground" colSpan={4}>
                  加载中…
                </td>
              </tr>
            ) : null}
            {!loading &&
              items.map((m) => (
                <tr key={m.id} className="border-t border-border">
                  <td className="px-4 py-3 text-foreground">{m.filename}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {(m.size_bytes / (1024 * 1024)).toFixed(2)} MB
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {m.created_at ? new Date(m.created_at).toLocaleString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="text-sm font-medium text-primary hover:underline"
                      onClick={() => onDownload(m.id)}
                    >
                      下载
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
