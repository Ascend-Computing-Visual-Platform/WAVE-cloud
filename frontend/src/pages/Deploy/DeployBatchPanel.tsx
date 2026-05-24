import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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

      <Card padding={false} className="overflow-hidden">
        <table className="w-full border-collapse text-sm">
          <thead className="border-b border-border bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">名称</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">通知</th>
              <th className="px-4 py-3 font-medium">工作流</th>
              <th className="px-4 py-3 text-center font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-4 py-8 text-center text-muted-foreground" colSpan={5}>
                暂无批处理任务
              </td>
            </tr>
          </tbody>
        </table>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
        <span>显示 0 至 0，共 0 个任务</span>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="batch-page-size">每页</label>
            <Select defaultValue="25" disabled>
              <SelectTrigger id="batch-page-size" size="sm" className="h-8 w-20">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Button size="icon-sm" variant="ghost" disabled aria-label="上一页">
              <i className="far fa-arrow-left" aria-hidden />
            </Button>
            <span>第 1 页</span>
            <Button size="icon-sm" variant="ghost" disabled aria-label="下一页">
              <i className="far fa-arrow-right" aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
