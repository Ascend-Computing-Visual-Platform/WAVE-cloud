import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function MyModelsEmptyState({
  onUpload,
  uploading,
}: {
  onUpload: () => void;
  uploading: boolean;
}) {
  return (
    <div className="models-empty-gradient relative flex flex-col items-center gap-6 overflow-hidden rounded-[var(--radius-md)] border border-primary/20 px-8 py-12 text-center md:py-20">
      <div className="flex size-20 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-primary/40 bg-background/50">
        <i className="far fa-cubes text-3xl text-primary" aria-hidden />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-xl font-semibold text-foreground md:text-2xl">尚无训练模型</h3>
        <p className="mx-auto max-w-sm text-xs text-muted-foreground md:text-sm">
          创建项目并训练模型后，将在此显示。你也可以上传自定义模型权重。
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <Button size="sm" className="gap-2" asChild>
          <Link to="/projects">
            <i className="far fa-plus text-xs" aria-hidden />
            创建项目
          </Link>
        </Button>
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
    </div>
  );
}
