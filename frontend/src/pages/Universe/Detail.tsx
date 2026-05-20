<<<<<<< Updated upstream
import { useParams } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

export function UniverseDetailPage() {
  const { id } = useParams();
  return (
    <PageContainer>
      <PageHeader title={`Universe #${id}`} description="数据集详情与统计" />
      <Card>
        <p className="text-sm text-gray-600">图表与分析占位（G2Plot 可后续接入）</p>
      </Card>
    </PageContainer>
=======
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { UNIVERSE_ITEMS } from "@/mocks/universe";

type Tab = "overview" | "data" | "model" | "analytics";

export function UniverseDetailPage() {
  const { id = "" } = useParams();
  const item = UNIVERSE_ITEMS.find((x) => x.id === id);
  const [tab, setTab] = useState<Tab>("overview");

  const sampleImages = useMemo(
    () => Array.from({ length: 12 }, (_, i) => `https://picsum.photos/seed/${id}-${i}/200/200`),
    [id],
  );

  if (!item) {
    return (
      <div>
        <p>未找到项目</p>
        <Link to="/universe" className="text-[var(--color-brand)]">
          返回 Universe
        </Link>
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "概览" },
    { id: "data", label: "数据浏览器" },
    { id: "model", label: "模型浏览器" },
    { id: "analytics", label: "分析" },
  ];

  return (
    <div>
      <Link to="/universe" className="text-sm text-[var(--color-brand)] hover:underline">
        ← Universe
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">{item.name}</h1>
      <div className="mt-4 flex gap-2 border-b border-[var(--color-border)]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`border-b-2 px-4 py-2 text-sm ${
              tab === t.id
                ? "border-[var(--color-brand)] text-[var(--color-brand)]"
                : "border-transparent text-[var(--color-text-muted)]"
            }`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === "overview" && (
          <div className="prose max-w-none text-sm">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.readme}</ReactMarkdown>
          </div>
        )}
        {tab === "data" && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {sampleImages.map((src, i) => (
              <img
                key={src}
                src={src}
                alt={`sample ${i}`}
                className="aspect-square rounded-[var(--radius-sm)] object-cover"
              />
            ))}
          </div>
        )}
        {tab === "model" && (
          <pre className="overflow-auto rounded-[var(--radius-md)] bg-[var(--color-bg-muted)] p-4 text-xs">
            {`curl -X POST https://api.wave.example/infer \\
  -H "Authorization: Bearer YOUR_KEY" \\
  -F "image=@sample.jpg"`}
          </pre>
        )}
        {tab === "analytics" && (
          <div className="grid gap-4 sm:grid-cols-3">
            {["训练集", "验证集", "测试集"].map((label, i) => (
              <div
                key={label}
                className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-4"
              >
                <p className="text-sm text-[var(--color-text-muted)]">{label}</p>
                <p className="mt-2 text-2xl font-semibold text-[var(--color-brand)]">
                  {Math.round((item.downloads / (i + 1)) % 5000)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
>>>>>>> Stashed changes
  );
}
