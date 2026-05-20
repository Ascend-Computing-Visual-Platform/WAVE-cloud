<<<<<<< Updated upstream
import { Btn } from "@/components/ui/Btn";
import { Chip } from "@/components/ui/Chip";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

export function DeployPage() {
  return (
    <PageContainer>
      <PageHeader title="部署" description="测试并发布模型端点" />
      <div
        className="mx-auto max-w-lg rounded-2xl border border-white/70 p-8 text-center shadow-lg ring-1 ring-violet-950/5"
        style={{
          background:
            "radial-gradient(rgb(167, 139, 250) 0%, rgb(238, 235, 255) 40%, rgb(255, 255, 255) 70%)",
        }}
      >
        <Chip color="purple">Playground</Chip>
        <h2 className="mt-4 text-xl font-semibold text-gray-900">测试部署</h2>
        <p className="mt-2 text-sm text-gray-600">上传样本图像进行推理</p>
        <div className="mt-6 rounded-xl border-2 border-dashed border-gray-300 bg-white/90 px-6 py-10">
          <i className="fas fa-upload text-2xl text-gray-400" />
          <p className="mt-2 text-sm text-gray-600">拖放或选择文件</p>
        </div>
        <Btn className="mt-6 w-full" disabled>
          运行推理
        </Btn>
      </div>
    </PageContainer>
=======
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createDeployKey, listDeployKeys, runInference } from "@/api/deploy";

const SDK_PYTHON = `from wave import Client
client = Client(api_key="YOUR_KEY")
result = client.infer("model_id", image="path.jpg")`;

const SDK_JS = `import { WaveClient } from '@wave/sdk';
const client = new WaveClient({ apiKey: 'YOUR_KEY' });
const result = await client.infer({ modelId: 'model_id', image: file });`;

export function DeployPage() {
  const [keys, setKeys] = useState<Array<{ id: string; key: string; label: string }>>([]);
  const [tab, setTab] = useState<"playground" | "api" | "docker" | "sdk">("playground");
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    listDeployKeys()
      .then((data) => {
        if (!cancelled) setKeys(data);
      })
      .catch(() => {
        if (!cancelled) setKeys([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    try {
      const data = await runInference(file);
      setResult(JSON.stringify(data.predictions, null, 2));
      toast.success("推理完成");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "推理失败");
    }
  }

  async function onNewKey() {
    try {
      const k = await createDeployKey();
      toast.success("API Key 已生成");
      setKeys(await listDeployKeys());
      void navigator.clipboard.writeText(k.key);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "生成失败");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold">部署</h1>
      <div className="mt-4 flex gap-2">
        {(["playground", "api", "docker", "sdk"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`rounded-[var(--radius-sm)] px-3 py-2 text-sm ${
              tab === t ? "bg-[var(--color-brand)] text-white" : "bg-[var(--color-bg-muted)]"
            }`}
            onClick={() => setTab(t)}
          >
            {t === "playground" ? "推理测试台" : t.toUpperCase()}
          </button>
        ))}
      </div>
      {tab === "playground" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onUpload(e)} />
            <button
              type="button"
              className="rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 py-2 text-sm text-white"
              onClick={() => fileRef.current?.click()}
            >
              上传图片测试
            </button>
            {preview && (
              <img src={preview} alt="preview" className="mt-4 max-h-80 rounded-[var(--radius-md)] border" />
            )}
          </div>
          <pre className="rounded-[var(--radius-md)] bg-[var(--color-bg-muted)] p-4 text-xs">{result || "等待推理…"}</pre>
        </div>
      )}
      {tab === "api" && (
        <div className="mt-6">
          <button
            type="button"
            className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm"
            onClick={() => void onNewKey()}
          >
            生成 API Key
          </button>
          <ul className="mt-4 space-y-2 text-sm font-mono">
            {keys.map((k) => (
              <li key={k.id} className="rounded border px-3 py-2">
                {k.key}
              </li>
            ))}
          </ul>
        </div>
      )}
      {tab === "docker" && (
        <pre className="mt-6 rounded-[var(--radius-md)] bg-[var(--color-bg-muted)] p-4 text-xs">
          docker run -p 9000:9000 -e WAVE_API_KEY=YOUR_KEY wave/inference:latest
        </pre>
      )}
      {tab === "sdk" && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <pre className="rounded-[var(--radius-md)] bg-[var(--color-bg-muted)] p-4 text-xs">{SDK_PYTHON}</pre>
          <pre className="rounded-[var(--radius-md)] bg-[var(--color-bg-muted)] p-4 text-xs">{SDK_JS}</pre>
        </div>
      )}
    </div>
>>>>>>> Stashed changes
  );
}
