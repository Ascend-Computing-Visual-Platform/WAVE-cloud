import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  createCommunityThread,
  createMarketplaceAsset,
  listCommunityThreads,
  listMarketplaceAssets,
  listMyMarketplaceAssets,
  publishMarketplaceAsset,
  saveMarketplaceAsset,
  unsaveMarketplaceAsset,
  type CommunityThread,
  type MarketplaceAsset,
  type MarketplaceKind,
} from "@/api/marketplace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

const KIND_META: Record<
  MarketplaceKind,
  { label: string; icon: string; empty: string; sourceType: string }
> = {
  model: {
    label: "开源模型",
    icon: "fa-cubes",
    empty: "暂无模型资源",
    sourceType: "model",
  },
  compute: {
    label: "算力市场",
    icon: "fa-server",
    empty: "暂无算力资源",
    sourceType: "compute_pool",
  },
  dataset: {
    label: "开源数据集",
    icon: "fa-images",
    empty: "暂无数据集资源",
    sourceType: "dataset",
  },
  config: {
    label: "配置市场",
    icon: "fa-sliders",
    empty: "暂无配置资源",
    sourceType: "recipe",
  },
};

const KINDS: MarketplaceKind[] = ["model", "compute", "dataset", "config"];

function splitTags(value: string) {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function AssetCard({
  asset,
  onToggleSave,
  onPublish,
}: {
  asset: MarketplaceAsset;
  onToggleSave: (asset: MarketplaceAsset) => void;
  onPublish?: (asset: MarketplaceAsset) => void;
}) {
  const meta = KIND_META[asset.kind];
  return (
    <article className="rounded-md border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
            <i className={`far ${meta.icon}`} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-foreground">{asset.title}</h3>
              <span className="rounded-sm bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                {meta.label}
              </span>
              {asset.status !== "published" ? (
                <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-[11px] text-amber-700">
                  草稿
                </span>
              ) : null}
            </div>
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {asset.summary || asset.description || "暂无简介"}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          title={asset.saved ? "取消保存" : "保存"}
          onClick={() => onToggleSave(asset)}
        >
          <i className={`${asset.saved ? "fas" : "far"} fa-bookmark`} aria-hidden />
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {(asset.tags || []).slice(0, 5).map((tag) => (
          <span key={tag} className="rounded-sm border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
            {tag}
          </span>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="truncate">{asset.publisher}</span>
        <span>{asset.downloads} saves</span>
      </div>

      {onPublish && asset.status !== "published" ? (
        <Button type="button" className="mt-4 w-full" size="sm" onClick={() => onPublish(asset)}>
          <i className="far fa-paper-plane" aria-hidden />
          发布到市场
        </Button>
      ) : null}
    </article>
  );
}

export function MarketplacePage() {
  const [activeKind, setActiveKind] = useState<MarketplaceKind>("model");
  const [query, setQuery] = useState("");
  const [assets, setAssets] = useState<MarketplaceAsset[]>([]);
  const [mine, setMine] = useState<MarketplaceAsset[]>([]);
  const [threads, setThreads] = useState<CommunityThread[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    title: "",
    summary: "",
    license: "MIT",
    tags: "",
    config: "{\n  \"batch_size\": 16,\n  \"epochs\": 50\n}",
  });
  const [threadForm, setThreadForm] = useState({
    title: "",
    body: "",
  });

  const filteredMine = useMemo(() => mine.filter((item) => item.kind === activeKind), [activeKind, mine]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [marketRows, myRows, threadRows] = await Promise.all([
        listMarketplaceAssets({ kind: activeKind, q: query || undefined, include_mine: true }),
        listMyMarketplaceAssets(),
        listCommunityThreads(),
      ]);
      setAssets(marketRows);
      setMine(myRows);
      setThreads(threadRows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载市场失败");
    } finally {
      setLoading(false);
    }
  }, [activeKind, query]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  async function toggleSave(asset: MarketplaceAsset) {
    try {
      if (asset.saved) {
        await unsaveMarketplaceAsset(asset.id);
      } else {
        await saveMarketplaceAsset(asset.id);
      }
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    }
  }

  async function publish(asset: MarketplaceAsset) {
    try {
      await publishMarketplaceAsset(asset.id);
      toast.success("已发布到市场");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "发布失败");
    }
  }

  async function createAsset() {
    let config: Record<string, unknown> | undefined;
    if (activeKind === "config" && form.config.trim()) {
      try {
        config = JSON.parse(form.config) as Record<string, unknown>;
      } catch {
        toast.error("配置 JSON 格式不正确");
        return;
      }
    }
    try {
      await createMarketplaceAsset({
        kind: activeKind,
        title: form.title,
        summary: form.summary,
        license: form.license,
        tags: splitTags(form.tags),
        source_type: KIND_META[activeKind].sourceType,
        config,
      });
      toast.success("已保存为草稿");
      setForm((prev) => ({ ...prev, title: "", summary: "", tags: "" }));
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    }
  }

  async function createThread() {
    try {
      await createCommunityThread({
        title: threadForm.title,
        body: threadForm.body,
        category: activeKind,
      });
      toast.success("讨论已发布");
      setThreadForm({ title: "", body: "" });
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "发布讨论失败");
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <ScrollAreaFill className="min-h-0 flex-1 bg-muted/20">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 md:px-8">
          <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">资源市场</h1>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                浏览开源模型、算力、数据集和训练配置，也可以保存草稿并发布自己的资源。
              </p>
            </div>
            <div className="flex min-w-0 gap-2">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索资源"
                className="w-56"
              />
              <Button type="button" variant="outline" onClick={() => void refresh()} disabled={loading}>
                <i className="far fa-rotate" aria-hidden />
                刷新
              </Button>
            </div>
          </header>

          <div className="flex flex-wrap gap-2">
            {KINDS.map((kind) => {
              const meta = KIND_META[kind];
              return (
                <Button
                  key={kind}
                  type="button"
                  variant={activeKind === kind ? "default" : "outline"}
                  className="gap-2"
                  onClick={() => setActiveKind(kind)}
                >
                  <i className={`far ${meta.icon}`} aria-hidden />
                  {meta.label}
                </Button>
              );
            })}
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
            <main className="flex min-w-0 flex-col gap-6">
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-foreground">{KIND_META[activeKind].label}</h2>
                  <span className="text-xs text-muted-foreground">{assets.length} items</span>
                </div>
                {assets.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                    {KIND_META[activeKind].empty}
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {assets.map((asset) => (
                      <AssetCard
                        key={asset.id}
                        asset={asset}
                        onToggleSave={(item) => {
                          void toggleSave(item);
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-foreground">我的资源</h2>
                  <span className="text-xs text-muted-foreground">{filteredMine.length} drafts/public</span>
                </div>
                {filteredMine.length === 0 ? (
                  <div className="rounded-md border border-border bg-card p-4 text-sm text-muted-foreground">
                    当前分区还没有你的资源草稿。
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {filteredMine.map((asset) => (
                      <AssetCard
                        key={asset.id}
                        asset={asset}
                        onToggleSave={(item) => {
                          void toggleSave(item);
                        }}
                        onPublish={(item) => {
                          void publish(item);
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-foreground">用户讨论社区</h2>
                  <span className="text-xs text-muted-foreground">{threads.length} threads</span>
                </div>
                <div className="grid gap-3">
                  {threads.slice(0, 8).map((thread) => (
                    <article key={thread.id} className="rounded-md border border-border bg-card p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "rounded-sm px-2 py-0.5 text-[11px]",
                            thread.category === activeKind
                              ? "bg-primary/10 text-primary"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {thread.category}
                        </span>
                        <h3 className="text-sm font-semibold text-foreground">{thread.title}</h3>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{thread.body}</p>
                      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{thread.author}</span>
                        <span>{thread.reply_count} replies</span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </main>

            <aside className="flex min-w-0 flex-col gap-4">
              <section className="rounded-md border border-border bg-card p-4">
                <h2 className="text-sm font-semibold text-foreground">上传 / 保存资源</h2>
                <div className="mt-4 grid gap-3">
                  <Input
                    value={form.title}
                    onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                    placeholder={`${KIND_META[activeKind].label}名称`}
                  />
                  <Textarea
                    value={form.summary}
                    onChange={(event) => setForm((prev) => ({ ...prev, summary: event.target.value }))}
                    placeholder="简介"
                  />
                  <Input
                    value={form.license}
                    onChange={(event) => setForm((prev) => ({ ...prev, license: event.target.value }))}
                    placeholder="许可证"
                  />
                  <Input
                    value={form.tags}
                    onChange={(event) => setForm((prev) => ({ ...prev, tags: event.target.value }))}
                    placeholder="标签，用英文逗号分隔"
                  />
                  {activeKind === "config" ? (
                    <Textarea
                      value={form.config}
                      className="min-h-32 font-mono text-xs"
                      onChange={(event) => setForm((prev) => ({ ...prev, config: event.target.value }))}
                    />
                  ) : null}
                  <Button type="button" onClick={() => void createAsset()} disabled={!form.title.trim()}>
                    <i className="far fa-save" aria-hidden />
                    保存为草稿
                  </Button>
                </div>
              </section>

              <section className="rounded-md border border-border bg-card p-4">
                <h2 className="text-sm font-semibold text-foreground">发布讨论</h2>
                <div className="mt-4 grid gap-3">
                  <Input
                    value={threadForm.title}
                    onChange={(event) => setThreadForm((prev) => ({ ...prev, title: event.target.value }))}
                    placeholder="讨论标题"
                  />
                  <Textarea
                    value={threadForm.body}
                    onChange={(event) => setThreadForm((prev) => ({ ...prev, body: event.target.value }))}
                    placeholder="描述问题、经验或资源使用反馈"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void createThread()}
                    disabled={!threadForm.title.trim() || !threadForm.body.trim()}
                  >
                    <i className="far fa-comment" aria-hidden />
                    发布到社区
                  </Button>
                </div>
              </section>
            </aside>
          </div>
        </div>
      </ScrollAreaFill>
    </div>
  );
}
