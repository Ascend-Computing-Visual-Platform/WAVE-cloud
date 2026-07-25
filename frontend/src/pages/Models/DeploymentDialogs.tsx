import { useEffect, useMemo, useState } from "react";
import { Copy, ImageUp, KeyRound, Rocket, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import {
  createDeploymentService,
  deploymentEndpointUrl,
  testDeploymentService,
  type DeploymentCredential,
  type DeploymentInferenceResult,
  type DeploymentService,
} from "@/api/deploy";
import { apiErrorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ModelFileItem } from "@/types/api";

async function copyText(value: string) {
  await navigator.clipboard.writeText(value);
  toast.success("已复制");
}

export function PublishDeploymentDialog({
  model,
  onOpenChange,
  onCreated,
}: {
  model: ModelFileItem | null;
  onOpenChange: (open: boolean) => void;
  onCreated: (credential: DeploymentCredential) => void;
}) {
  const [name, setName] = useState(() =>
    model ? `${model.filename.replace(/\.onnx$/i, "")} 在线服务` : "",
  );
  const [confidence, setConfidence] = useState("0.25");
  const [submitting, setSubmitting] = useState(false);
  const supported = model?.filename.toLowerCase().endsWith(".onnx") ?? false;

  async function submit() {
    if (!model || !supported) return;
    setSubmitting(true);
    try {
      const credential = await createDeploymentService({
        model_id: model.id,
        name: name.trim(),
        confidence_threshold: Number(confidence),
      });
      onCreated(credential);
      onOpenChange(false);
      toast.success("模型已发布");
    } catch (error) {
      toast.error(apiErrorMessage(error, "发布失败"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={Boolean(model)} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Rocket className="size-4" /> 发布在线服务
          </DialogTitle>
          <DialogDescription>{model?.filename}</DialogDescription>
        </DialogHeader>
        {supported ? (
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="deployment-name">服务名称</Label>
              <Input id="deployment-name" value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="deployment-confidence">置信度阈值</Label>
              <Input
                id="deployment-confidence"
                type="number"
                min="0"
                max="1"
                step="0.05"
                value={confidence}
                onChange={(event) => setConfidence(event.target.value)}
              />
            </div>
          </div>
        ) : (
          <div className="flex gap-3 border-l-2 border-amber-500 bg-amber-500/10 p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p>在线推理当前只支持 ONNX。请先将训练权重导出为 `.onnx` 并上传。</p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button disabled={!supported || !name.trim() || submitting} onClick={() => void submit()}>
            <Rocket className="size-4" /> {submitting ? "发布中" : "发布"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeploymentCredentialsDialog({
  credential,
  onOpenChange,
}: {
  credential: DeploymentCredential | null;
  onOpenChange: (open: boolean) => void;
}) {
  const endpoint = credential ? deploymentEndpointUrl(credential) : "";
  return (
    <Dialog open={Boolean(credential)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><KeyRound className="size-4" /> 调用凭据</DialogTitle>
          <DialogDescription>API Key 只显示这一次。关闭前请妥善保存。</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <CredentialRow label="调用地址" value={endpoint} />
          <CredentialRow label="API Key" value={credential?.api_key ?? ""} secret />
          <div className="grid gap-2">
            <Label>调用方式</Label>
            <pre className="max-h-32 overflow-auto rounded-md bg-black/80 p-3 text-xs text-white">
              {`curl -X POST "${endpoint}" -H "X-API-Key: ${credential?.api_key ?? ""}" -F "file=@photo.jpg"`}
            </pre>
          </div>
        </div>
        <DialogFooter><Button onClick={() => onOpenChange(false)}>我已保存</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CredentialRow({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <div className="flex min-w-0 items-center gap-2">
        <code className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap rounded-md border border-[var(--outline-variant)] bg-muted/40 px-3 py-2 text-xs">
          {secret ? value : value}
        </code>
        <Button variant="outline" size="icon" title={`复制${label}`} onClick={() => void copyText(value)}>
          <Copy className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export function DeploymentTestDialog({
  service,
  onOpenChange,
  onCompleted,
}: {
  service: DeploymentService | null;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<DeploymentInferenceResult | null>(null);
  const [running, setRunning] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function run() {
    if (!service || !file) return;
    setRunning(true);
    try {
      setResult(await testDeploymentService(service.id, file));
      onCompleted();
      toast.success("识别完成");
    } catch (error) {
      toast.error(apiErrorMessage(error, "识别失败"));
    } finally {
      setRunning(false);
    }
  }

  return (
    <Dialog open={Boolean(service)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ImageUp className="size-4" /> 图片识别测试</DialogTitle>
          <DialogDescription>{service?.name}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(220px,0.6fr)]">
          <div className="grid gap-3">
            <Input type="file" accept="image/jpeg,image/png,image/webp,image/bmp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-md border border-[var(--outline-variant)] bg-black/5">
              {preview ? <img src={preview} alt="测试图片" className="h-full w-full object-contain" /> : <span className="text-sm text-muted-foreground">选择一张图片</span>}
              {result?.predictions.map((prediction, index) => prediction.bbox ? (
                <div
                  key={`${prediction.class_id}-${index}`}
                  className="absolute border-2 border-lime-400"
                  style={{
                    left: `${(prediction.bbox.x / result.image.width) * 100}%`,
                    top: `${(prediction.bbox.y / result.image.height) * 100}%`,
                    width: `${(prediction.bbox.width / result.image.width) * 100}%`,
                    height: `${(prediction.bbox.height / result.image.height) * 100}%`,
                  }}
                ><span className="absolute left-0 top-0 bg-lime-400 px-1 text-[10px] text-black">{prediction.class_name} {(prediction.confidence * 100).toFixed(1)}%</span></div>
              ) : null)}
            </div>
          </div>
          <div className="min-h-40 border-l border-[var(--divider)] pl-4">
            <p className="mb-3 text-sm font-medium">真实识别结果</p>
            {result ? (
              <div className="grid gap-3 text-xs">
                <p className="text-muted-foreground">耗时 {result.latency_ms} ms · {result.runtime}</p>
                {result.predictions.length ? result.predictions.map((prediction, index) => (
                  <div key={`${prediction.class_id}-${index}`} className="flex items-center justify-between border-b border-[var(--divider)] pb-2">
                    <span>{prediction.class_name}</span><strong>{(prediction.confidence * 100).toFixed(2)}%</strong>
                  </div>
                )) : <p className="text-muted-foreground">模型未检测到目标。</p>}
              </div>
            ) : <p className="text-xs text-muted-foreground">运行后显示模型的真实输出。</p>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>关闭</Button>
          <Button disabled={!file || running || service?.status !== "running"} onClick={() => void run()}>
            <ImageUp className="size-4" /> {running ? "识别中" : "开始识别"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
