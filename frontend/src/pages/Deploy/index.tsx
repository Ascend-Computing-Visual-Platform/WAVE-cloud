import { useRef, useState } from "react";
import { toast } from "sonner";
import { createDeployKey, listDeployKeys, runInference } from "@/api/deploy";
import { Btn } from "@/components/ui/Btn";
import { Chip } from "@/components/ui/Chip";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

export function DeployPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Array<Record<string, unknown>> | null>(null);
  const [keys, setKeys] = useState<Array<{ id: string; key: string; label: string }>>([]);

  function onPickFile(f: File | undefined) {
    if (!f) return;
    setFile(f);
    setResult(null);
    if (f.type.startsWith("image/")) {
      setPreview(URL.createObjectURL(f));
    } else {
      setPreview(null);
      toast.error("请上传图片文件");
    }
  }

  async function onRunInference() {
    if (!file) {
      toast.error("请先选择图片");
      inputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      const res = await runInference(file);
      setResult(res.predictions);
      toast.success(`推理完成（模型 ${res.model_id}）`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "推理失败");
    } finally {
      setBusy(false);
    }
  }

  async function onCreateKey() {
    try {
      const k = await createDeployKey();
      setKeys((prev) => [...prev, k]);
      await navigator.clipboard.writeText(k.key);
      toast.success("API Key 已创建并复制到剪贴板");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建 Key 失败");
    }
  }

  async function onLoadKeys() {
    try {
      setKeys(await listDeployKeys());
    } catch {
      /* 首次可能为空 */
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="部署"
        description="测试并发布模型端点"
        actions={
          <Btn variant="secondary" onClick={() => void onLoadKeys()}>
            刷新 API Key
          </Btn>
        }
      />
      <div
        className="mx-auto max-w-lg rounded-[var(--radius-lg)] border border-border bg-card p-8 text-center shadow-none"
        style={{
          background:
            "radial-gradient(rgb(167, 139, 250) 0%, rgb(238, 235, 255) 40%, rgb(255, 255, 255) 70%)",
        }}
      >
        <Chip color="purple">Playground</Chip>
        <h2 className="mt-4 text-xl font-semibold text-foreground">测试部署</h2>
        <p className="mt-2 text-sm text-muted-foreground">上传样本图像进行推理</p>
        <button
          type="button"
          className="mt-6 w-full rounded-[var(--radius-md)] border-2 border-dashed border-border bg-background/90 px-6 py-10 transition-colors hover:border-primary/40 hover:bg-[var(--state-hover)]"
          onClick={() => inputRef.current?.click()}
        >
          {preview ? (
            <img src={preview} alt="预览" className="mx-auto max-h-48 rounded-lg object-contain" />
          ) : (
            <>
              <i className="fas fa-upload text-2xl text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">点击选择图片</p>
            </>
          )}
          {file && <p className="mt-2 text-xs text-muted-foreground">{file.name}</p>}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onPickFile(e.target.files?.[0])}
        />
        <Btn className="mt-6 w-full" disabled={busy || !file} onClick={() => void onRunInference()}>
          {busy ? "推理中…" : "运行推理"}
        </Btn>
        {result && (
          <pre className="mt-4 max-h-40 overflow-auto rounded-lg bg-muted/90 p-3 text-left text-xs text-foreground">
            {JSON.stringify(result, null, 2)}
          </pre>
        )}
        <div className="mt-6 border-t border-border/80 pt-4 text-left">
          <p className="text-xs font-medium text-foreground">Serverless API Key</p>
          <Btn variant="secondary" className="mt-2" onClick={() => void onCreateKey()}>
            生成 API Key
          </Btn>
          {keys.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {keys.map((k) => (
                <li key={k.id} className="truncate font-mono">
                  {k.label}: {k.key.slice(0, 12)}…
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
