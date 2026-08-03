import { useEffect, useState, type ReactNode } from "react";
import {
  CircleAlert,
  CircleCheck,
  Copy,
  ImageUp,
  Info,
  KeyRound,
  Play,
  RefreshCw,
  RotateCw,
  Square,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import {
  deleteDeploymentService,
  deploymentEndpointUrl,
  getDeploymentService,
  getDeploymentServiceHealth,
  restartDeploymentService,
  rotateDeploymentKey,
  startDeploymentService,
  stopDeploymentService,
  type DeploymentCredential,
  type DeploymentHealth,
  type DeploymentService,
} from "@/api/deploy";
import { apiErrorMessage } from "@/api/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DeploymentTestDialog } from "./DeploymentDialogs";

function ActionButton({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Button variant="outline" size="icon" title={title} aria-label={title} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}

export function DeploymentServicesPanel({
  services,
  loading,
  onRefresh,
  onCredential,
}: {
  services: DeploymentService[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onCredential: (credential: DeploymentCredential) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testService, setTestService] = useState<DeploymentService | null>(null);
  const [deleteService, setDeleteService] = useState<DeploymentService | null>(null);
  const [detailService, setDetailService] = useState<DeploymentService | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [healthById, setHealthById] = useState<Record<string, DeploymentHealth | null>>({});

  useEffect(() => {
    let cancelled = false;
    const runningServices = services.filter((service) => service.status === "running");
    void Promise.all(
      runningServices.map(async (service) => {
        try {
          return [service.id, await getDeploymentServiceHealth(service.id)] as const;
        } catch {
          return [
            service.id,
            {
              service_id: service.id,
              model_id: service.model_id,
              status: service.status,
              ready: false,
              detail: "健康检查请求失败",
            } satisfies DeploymentHealth,
          ] as const;
        }
      }),
    ).then((entries) => {
      if (!cancelled) setHealthById(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [services]);

  async function openDetail(service: DeploymentService) {
    setDetailService(service);
    setDetailLoading(true);
    try {
      const full = await getDeploymentService(service.id);
      setDetailService(full);
    } catch {
      toast.error("加载服务详情失败");
    } finally {
      setDetailLoading(false);
    }
  }

  async function action(service: DeploymentService, operation: "stop" | "start" | "restart" | "rotate") {
    setBusyId(service.id);
    try {
      if (operation === "stop") await stopDeploymentService(service.id);
      if (operation === "start") await startDeploymentService(service.id);
      if (operation === "restart") await restartDeploymentService(service.id);
      if (operation === "rotate") {
        const key = await rotateDeploymentKey(service.id);
        onCredential({ ...service, api_key: key.api_key });
      }
      await onRefresh();
      toast.success(operation === "stop" ? "服务已停止" : operation === "rotate" ? "密钥已轮换" : "服务已启动");
    } catch (error) {
      toast.error(apiErrorMessage(error, "操作失败"));
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteService) return;
    setBusyId(deleteService.id);
    try {
      await deleteDeploymentService(deleteService.id);
      setDeleteService(null);
      await onRefresh();
      toast.success("服务已删除");
    } catch (error) {
      toast.error(apiErrorMessage(error, "删除失败"));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <p className="py-16 text-center text-sm text-muted-foreground">加载在线服务...</p>;

  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-medium">在线服务</h2>
            <p className="text-sm text-muted-foreground">管理发布状态、调用地址和识别测试。</p>
          </div>
          <Button variant="outline" onClick={() => void onRefresh()}><RefreshCw className="size-4" />刷新</Button>
        </div>
        {services.length === 0 ? (
          <div className="border-y border-[var(--divider)] py-16 text-center text-sm text-muted-foreground">
            尚未发布服务。请在“我的模型”中点击发布按钮。
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-[var(--outline-variant)]">
            <Table>
              <TableHeader><TableRow>
                <TableHead>服务</TableHead><TableHead>状态</TableHead><TableHead>健康</TableHead><TableHead>调用地址</TableHead>
                <TableHead>调用次数</TableHead><TableHead className="text-right">操作</TableHead>
              </TableRow></TableHeader>
              <TableBody>{services.map((service) => {
                const endpoint = deploymentEndpointUrl(service);
                const busy = busyId === service.id;
                const health = healthById[service.id];
                return <TableRow key={service.id}>
                  <TableCell><p className="font-medium">{service.name}</p><p className="text-xs text-muted-foreground">{service.model_filename}</p></TableCell>
                  <TableCell><Badge variant={service.status === "running" ? "default" : "secondary"}>{service.status === "running" ? "运行中" : "已停止"}</Badge></TableCell>
                  <TableCell>
                    {service.status !== "running" ? (
                      <Badge variant="secondary">未运行</Badge>
                    ) : health === null || health === undefined ? (
                      <Badge variant="outline">检测中</Badge>
                    ) : (
                      <div className="flex min-w-20 flex-col items-start gap-1">
                        <Badge variant={health.ready ? "default" : "destructive"}>
                          {health.ready ? <CircleCheck className="size-3" /> : <CircleAlert className="size-3" />}
                          {health.ready ? "正常" : "异常"}
                        </Badge>
                        {health.latency_ms !== undefined ? <span className="text-xs text-muted-foreground">{health.latency_ms.toFixed(1)} ms</span> : null}
                      </div>
                    )}
                  </TableCell>
                  <TableCell><div className="flex max-w-[300px] items-center gap-2"><code className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-xs">{endpoint}</code><ActionButton title="复制调用地址" onClick={() => void navigator.clipboard.writeText(endpoint).then(() => toast.success("已复制"))}><Copy className="size-4" /></ActionButton></div></TableCell>
                  <TableCell>{service.request_count}</TableCell>
                  <TableCell><div className="flex justify-end gap-1">
                    <ActionButton title="服务详情" disabled={busy} onClick={() => void openDetail(service)}><Info className="size-4" /></ActionButton>
                    <ActionButton title="上传图片测试" disabled={busy || service.status !== "running"} onClick={() => setTestService(service)}><ImageUp className="size-4" /></ActionButton>
                    {service.status === "running" ? <ActionButton title="停止服务" disabled={busy} onClick={() => void action(service, "stop")}><Square className="size-4" /></ActionButton> : <ActionButton title="启动服务" disabled={busy} onClick={() => void action(service, "start")}><Play className="size-4" /></ActionButton>}
                    <ActionButton title="重启服务" disabled={busy} onClick={() => void action(service, "restart")}><RotateCw className="size-4" /></ActionButton>
                    <ActionButton title="轮换 API Key" disabled={busy} onClick={() => void action(service, "rotate")}><KeyRound className="size-4" /></ActionButton>
                    <ActionButton title="删除服务" disabled={busy} onClick={() => setDeleteService(service)}><Trash2 className="size-4 text-destructive" /></ActionButton>
                  </div></TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          </div>
        )}
      </div>

      <DeploymentTestDialog
        key={testService?.id ?? "closed"}
        service={testService}
        onOpenChange={(open) => { if (!open) setTestService(null); }}
        onCompleted={() => void onRefresh()}
      />
      <AlertDialog open={Boolean(deleteService)} onOpenChange={(open) => { if (!open) setDeleteService(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>删除在线服务？</AlertDialogTitle><AlertDialogDescription>服务调用地址和所属 API Key 将立即失效。模型文件不会被删除。</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => void confirmDelete()}>删除</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(detailService)} onOpenChange={(open) => { if (!open) setDetailService(null); }}>
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>{detailService?.name ?? "服务详情"}</AlertDialogTitle>
            <AlertDialogDescription className="text-left">
              {detailLoading ? (
                <span className="text-sm">加载中…</span>
              ) : detailService ? (
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">模型</dt><dd className="text-foreground">{detailService.model_filename}</dd>
                  <dt className="text-muted-foreground">状态</dt><dd className="text-foreground">{detailService.status}</dd>
                  <dt className="text-muted-foreground">运行时</dt><dd className="text-foreground">{detailService.runtime}</dd>
                  <dt className="text-muted-foreground">置信度阈值</dt><dd className="text-foreground">{detailService.confidence_threshold}</dd>
                  <dt className="text-muted-foreground">调用次数</dt><dd className="text-foreground">{detailService.request_count}</dd>
                  <dt className="text-muted-foreground">调用地址</dt><dd className="break-all text-foreground">{detailService.endpoint_path}</dd>
                  <dt className="text-muted-foreground">创建时间</dt><dd className="text-foreground">{detailService.created_at ? new Date(detailService.created_at).toLocaleString("zh-CN") : "-"}</dd>
                  {detailService.last_error ? (
                    <>
                      <dt className="text-muted-foreground">最近错误</dt><dd className="break-all text-destructive">{detailService.last_error}</dd>
                    </>
                  ) : null}
                </dl>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>关闭</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
