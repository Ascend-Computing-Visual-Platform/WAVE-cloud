import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  createCommunityReply,
  createCommunityThread,
  createMarketplaceAsset,
  deleteCommunityReply,
  deleteCommunityThread,
  deleteMarketplaceAsset,
  getCommunityThread,
  importMarketplaceWorkflow,
  listCommunityThreads,
  listMarketplaceAssets,
  listMyMarketplaceAssets,
  publishMarketplaceAsset,
  saveMarketplaceAsset,
  unsaveMarketplaceAsset,
  updateCommunityReply,
  updateCommunityThread,
  type CommunityReply,
  type CommunityThread,
  type MarketplaceAsset,
  type MarketplaceKind,
} from "@/api/marketplace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PageContainer, PageHeader } from "@/components/ui/layout";
import { type LineTabItem } from "@/components/ui/line-tabs";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const KIND_META: Record<MarketplaceKind, { label: string; icon: string; empty: string; emptyHint: string }> = {
  workflow: { label: "工作流案例", icon: "fa-diagram-project", empty: "暂无工作流案例", emptyHint: "可从工作流编辑器发布案例" },
  model:   { label: "开源模型",   icon: "fa-cubes",    empty: "暂无模型资源",   emptyHint: "分享你的第一个模型到市场" },
  compute: { label: "算力市场",   icon: "fa-server",   empty: "暂无算力资源",   emptyHint: "分享可用的算力资源" },
  dataset: { label: "开源数据集", icon: "fa-images",   empty: "暂无数据集资源", emptyHint: "上传你的第一个开源数据集" },
  config:  { label: "配置市场",   icon: "fa-sliders",  empty: "暂无配置资源",   emptyHint: "分享训练配置或配方" },
};

const KINDS: MarketplaceKind[] = ["workflow", "model", "compute", "dataset", "config"];

function splitTags(value: string) {
  return value.split(",").map((t) => t.trim()).filter(Boolean);
}

/* ── Asset Card ── */
function AssetCard({ asset, onToggleSave, onPublish, onImport, onDelete, importing = false }: {
  asset: MarketplaceAsset;
  onToggleSave: (a: MarketplaceAsset) => void;
  onPublish?: (a: MarketplaceAsset) => void;
  onImport?: (a: MarketplaceAsset) => void;
  onDelete?: (a: MarketplaceAsset) => void;
  importing?: boolean;
}) {
  const meta = KIND_META[asset.kind];
  return (
    <article className="group flex flex-col rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none transition-colors hover:border-white/[0.12]">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <i className={`far ${meta.icon} text-base`} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-foreground">{asset.title}</h3>
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">{meta.label}</span>
            {asset.status !== "published" && (
              <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-400">草稿</span>
            )}
          </div>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {asset.summary || asset.description || "暂无简介"}
          </p>
        </div>
        <button
          type="button"
          title={asset.saved ? "取消保存" : "保存"}
          className="shrink-0 rounded-lg p-1 text-muted-foreground opacity-0 transition-all hover:bg-[var(--state-hover)] hover:text-foreground group-hover:opacity-100"
          onClick={() => onToggleSave(asset)}
        >
          <i className={`${asset.saved ? "fas" : "far"} fa-bookmark text-sm`} aria-hidden />
        </button>
      </div>

      {(asset.tags || []).length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {asset.tags.slice(0, 5).map((tag) => (
            <span key={tag} className="rounded-full bg-primary/8 px-2.5 py-0.5 text-[11px] font-medium text-primary/80">
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-xs text-muted-foreground">
        <span className="truncate">{asset.publisher}</span>
        <span className="shrink-0">
          {asset.downloads} {asset.kind === "workflow" ? "次导入" : "次使用"}
        </span>
      </div>

      {onImport && (
        <Button type="button" className="mt-3 w-full" size="sm" onClick={() => onImport(asset)} disabled={importing}>
          <i className={`far ${importing ? "fa-spinner fa-spin" : "fa-file-import"} mr-1.5 text-xs`} aria-hidden />
          {importing ? "正在导入" : "导入到我的工作流"}
        </Button>
      )}

      {onPublish && asset.status !== "published" && (
        <Button type="button" className="mt-3 w-full" size="sm" onClick={() => onPublish(asset)}>
          <i className="far fa-paper-plane mr-1.5 text-xs" aria-hidden />发布到市场
        </Button>
      )}

      {onDelete && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-2 w-full gap-1.5 text-destructive hover:bg-destructive/10"
          onClick={() => onDelete(asset)}
        >
          <i className="far fa-trash mr-1.5 text-xs" aria-hidden />删除
        </Button>
      )}
    </article>
  );
}

/* ── Empty State ── */
function EmptyState({ icon, title, hint, action }: { icon: string; title: string; hint: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10">
        <i className={`far ${icon} text-xl text-primary/60`} aria-hidden />
      </span>
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </div>
      {action && (
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

/* ── Create Resource Sheet ── */
function CreateResourceSheet({ open, onOpenChange, kind, onSubmit }: {
  open: boolean; onOpenChange: (v: boolean) => void; kind: MarketplaceKind; onSubmit: (data: { title: string; summary: string; license: string; tags: string; config: string }) => void;
}) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [license, setLicense] = useState("MIT");
  const [tags, setTags] = useState("");
  const [config, setConfig] = useState("{\n  \"batch_size\": 16,\n  \"epochs\": 50\n}");

  function handleSubmit() {
    onSubmit({ title, summary, license, tags, config });
    setTitle(""); setSummary(""); setTags("");
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>上传 / 保存资源</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="res-title" className="text-xs font-medium text-muted-foreground">{KIND_META[kind].label}名称</label>
            <Input id="res-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`${KIND_META[kind].label}名称`} className="h-10 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="res-summary" className="text-xs font-medium text-muted-foreground">简介</label>
            <Textarea id="res-summary" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="简介" className="bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="res-license" className="text-xs font-medium text-muted-foreground">许可证</label>
            <Input id="res-license" value={license} onChange={(e) => setLicense(e.target.value)} placeholder="许可证" className="h-10 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="res-tags" className="text-xs font-medium text-muted-foreground">标签</label>
            <Input id="res-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="标签，用英文逗号分隔" className="h-10 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary" />
          </div>
          {kind === "config" && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="res-config" className="text-xs font-medium text-muted-foreground">配置 JSON</label>
              <Textarea id="res-config" value={config} onChange={(e) => setConfig(e.target.value)} className="min-h-32 font-mono text-xs bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary" />
            </div>
          )}
          <Button type="button" onClick={handleSubmit} disabled={!title.trim()} className="mt-2">
            <i className="far fa-save mr-1.5 text-xs" aria-hidden />保存为草稿
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ── Create Thread Sheet ── */
function CreateThreadSheet({ open, onOpenChange, onSubmit }: {
  open: boolean; onOpenChange: (v: boolean) => void; onSubmit: (data: { title: string; body: string }) => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  function handleSubmit() {
    onSubmit({ title, body });
    setTitle(""); setBody("");
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>发布讨论</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="thread-title" className="text-xs font-medium text-muted-foreground">讨论标题</label>
            <Input id="thread-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="讨论标题" className="h-10 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="thread-body" className="text-xs font-medium text-muted-foreground">内容</label>
            <Textarea id="thread-body" value={body} onChange={(e) => setBody(e.target.value)} placeholder="描述问题、经验或资源使用反馈" className="min-h-32 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary" />
          </div>
          <Button type="button" onClick={handleSubmit} disabled={!title.trim() || !body.trim()} className="mt-2">
            <i className="far fa-comment mr-1.5 text-xs" aria-hidden />发布到社区
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ── Main Page ── */
export function MarketplacePage() {
  const navigate = useNavigate();
  const [activeKind, setActiveKind] = useState<MarketplaceKind>("workflow");
  const [query, setQuery] = useState("");
  const [assets, setAssets] = useState<MarketplaceAsset[]>([]);
  const [mine, setMine] = useState<MarketplaceAsset[]>([]);
  const [threads, setThreads] = useState<CommunityThread[]>([]);
  const [detailThread, setDetailThread] = useState<CommunityThread | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailReplies, setDetailReplies] = useState<CommunityReply[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [editingThreadBody, setEditingThreadBody] = useState<string | null>(null);
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [editingReplyBody, setEditingReplyBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [resourceSheetOpen, setResourceSheetOpen] = useState(false);
  const [threadSheetOpen, setThreadSheetOpen] = useState(false);
  const [importingAssetId, setImportingAssetId] = useState<string | null>(null);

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
    } finally { setLoading(false); }
  }, [activeKind, query]);

  useEffect(() => { startTransition(() => { void refresh(); }); }, [refresh]);

  async function toggleSave(asset: MarketplaceAsset) {
    try {
      if (asset.saved) { await unsaveMarketplaceAsset(asset.id); }
      else { await saveMarketplaceAsset(asset.id); }
      await refresh();
    } catch (err) { toast.error(err instanceof Error ? err.message : "保存失败"); }
  }

  async function publishAsset(asset: MarketplaceAsset) {
    try { await publishMarketplaceAsset(asset.id); toast.success("已发布到市场"); await refresh(); }
    catch (err) { toast.error(err instanceof Error ? err.message : "发布失败"); }
  }

  async function deleteAsset(asset: MarketplaceAsset) {
    if (!window.confirm(`确定删除资源「${asset.title}」吗？`)) return;
    try {
      await deleteMarketplaceAsset(asset.id);
      toast.success("资源已删除");
      await refresh();
    } catch (err) { toast.error(err instanceof Error ? err.message : "删除失败"); }
  }

  async function importWorkflow(asset: MarketplaceAsset) {
    setImportingAssetId(asset.id);
    try {
      const imported = await importMarketplaceWorkflow(asset.id);
      toast.success(`已导入「${imported.name}」`);
      void navigate(`/workflows/${encodeURIComponent(imported.url_slug)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "导入失败");
    } finally {
      setImportingAssetId(null);
    }
  }

  async function handleCreateResource(data: { title: string; summary: string; license: string; tags: string; config: string }) {
    let config: Record<string, unknown> | undefined;
    if (activeKind === "config" && data.config.trim()) {
      try { config = JSON.parse(data.config) as Record<string, unknown>; }
      catch { toast.error("配置 JSON 格式不正确"); return; }
    }
    try {
      await createMarketplaceAsset({ kind: activeKind, title: data.title, summary: data.summary, license: data.license, tags: splitTags(data.tags), source_type: activeKind, config });
      toast.success("已保存为草稿");
      setResourceSheetOpen(false);
      await refresh();
    } catch (err) { toast.error(err instanceof Error ? err.message : "保存失败"); }
  }

  async function handleCreateThread(data: { title: string; body: string }) {
    try {
      await createCommunityThread({ title: data.title, body: data.body, category: activeKind });
      toast.success("讨论已发布");
      setThreadSheetOpen(false);
      await refresh();
    } catch (err) { toast.error(err instanceof Error ? err.message : "发布讨论失败"); }
  }

  async function handleOpenThread(threadId: string) {
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      const detail = await getCommunityThread(threadId);
      setDetailThread(detail);
      setDetailReplies(detail.replies ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载讨论详情失败");
      setDetailThread(null);
      setDetailReplies([]);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDeleteThread(threadId: string) {
    try {
      await deleteCommunityThread(threadId);
      toast.success("讨论已删除");
      setDetailOpen(false);
      setDetailThread(null);
      await refresh();
    } catch (err) { toast.error(err instanceof Error ? err.message : "删除讨论失败"); }
  }

  async function handleDeleteReply(replyId: string) {
    try {
      await deleteCommunityReply(replyId);
      toast.success("回复已删除");
      setDetailReplies((rs) => rs.filter((r) => r.id !== replyId));
    } catch (err) { toast.error(err instanceof Error ? err.message : "删除回复失败"); }
  }

  async function handleUpdateThread(body: string) {
    if (!detailThread) return;
    try {
      const updated = await updateCommunityThread(detailThread.id, { body });
      setDetailThread(updated);
      setEditingThreadBody(null);
      toast.success("讨论已更新");
      await refresh();
    } catch (err) { toast.error(err instanceof Error ? err.message : "更新讨论失败"); }
  }

  async function handleUpdateReply(replyId: string, body: string) {
    try {
      const updated = await updateCommunityReply(replyId, body);
      setDetailReplies((rs) => rs.map((r) => (r.id === replyId ? updated : r)));
      setEditingReplyId(null);
      setEditingReplyBody("");
      toast.success("回复已更新");
    } catch (err) { toast.error(err instanceof Error ? err.message : "更新回复失败"); }
  }

  async function handleReply(threadId: string, body: string) {
    try {
      await createCommunityReply(threadId, body);
      toast.success("回复已发布");
      await handleOpenThread(threadId);
    } catch (err) { toast.error(err instanceof Error ? err.message : "回复失败"); }
  }

  const meta = KIND_META[activeKind];

  const kindTabs: ReadonlyArray<LineTabItem<MarketplaceKind>> = useMemo(
    () => KINDS.map(kind => ({ id: kind, label: KIND_META[kind].label, icon: KIND_META[kind].icon })),
    [],
  );

  return (
    <>
      <PageContainer>
        <PageHeader
          title="资源市场"
          description="浏览并直接导入工作流案例，也可以发现开源模型、算力、数据集和训练配置。"
          actions={
            <>
              <div className="relative">
                <i className="far fa-search absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none" aria-hidden />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索资源"
                  className="h-9 w-44 pl-9 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary"
                />
              </div>
              {activeKind !== "workflow" && (
                <Button type="button" size="toolbar" onClick={() => setResourceSheetOpen(true)}>
                  <i className="far fa-cloud-upload mr-1.5 text-xs" aria-hidden />上传资源
                </Button>
              )}
              <Button type="button" variant="outline" size="toolbar" onClick={() => setThreadSheetOpen(true)}>
                <i className="far fa-comments mr-1.5 text-xs" aria-hidden />发起讨论
              </Button>
            </>
          }
          tabs={kindTabs}
          activeTab={activeKind}
          onTabChange={(id) => setActiveKind(id as MarketplaceKind)}
        />

          {/* ── Market Assets Grid ── */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">{meta.label}</h2>
              <span className="text-xs text-muted-foreground">{assets.length} items</span>
            </div>
            {loading && assets.length === 0 ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-44 animate-pulse rounded-xl bg-[var(--surface-container)]" />
                ))}
              </div>
            ) : assets.length === 0 ? (
              <EmptyState icon={meta.icon} title={meta.empty} hint={meta.emptyHint}
                action={{ label: "上传资源", onClick: () => setResourceSheetOpen(true) }} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {assets.map((asset) => (
                  <AssetCard
                    key={asset.id}
                    asset={asset}
                    onToggleSave={(a) => { void toggleSave(a); }}
                    onImport={asset.kind === "workflow" && asset.status === "published" ? (a) => { void importWorkflow(a); } : undefined}
                    importing={importingAssetId === asset.id}
                  />
                ))}
              </div>
            )}
          </section>

          {/* ── My Resources ── */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">我的资源</h2>
              <span className="text-xs text-muted-foreground">{filteredMine.length} drafts/public</span>
            </div>
            {filteredMine.length === 0 ? (
              <EmptyState
                icon="fa-box-archive"
                title="暂无你的资源"
                hint={activeKind === "workflow" ? "可从工作流编辑器发布案例" : "上传第一个资源到市场吧"}
                action={activeKind === "workflow" ? undefined : { label: "上传资源", onClick: () => setResourceSheetOpen(true) }}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredMine.map((asset) => (
                  <AssetCard key={asset.id} asset={asset} onToggleSave={(a) => { void toggleSave(a); }} onPublish={(a) => { void publishAsset(a); }} onDelete={(a) => { void deleteAsset(a); }} />
                ))}
              </div>
            )}
          </section>

          {/* ── Community Threads ── */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">用户讨论社区</h2>
              <span className="text-xs text-muted-foreground">{threads.length} threads</span>
            </div>
            {threads.length === 0 ? (
              <EmptyState icon="fa-comments" title="暂无讨论" hint="发起第一个社区讨论吧"
                action={{ label: "发起讨论", onClick: () => setThreadSheetOpen(true) }} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {threads.slice(0, 8).map((thread) => (
                  <article key={thread.id} className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none transition-colors hover:border-white/[0.12]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                        thread.category === activeKind ? "bg-primary/15 text-primary" : "bg-[var(--surface-container-high)] text-muted-foreground",
                      )}>{thread.category}</span>
                      <h3 className="text-sm font-semibold text-foreground">{thread.title}</h3>
                    </div>
                    <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">{thread.body}</p>
                    <div className="mt-auto flex items-center justify-between text-xs text-muted-foreground pt-3 border-t border-white/[0.06]">
                      <span>{thread.author}</span>
                      <span className="flex items-center gap-2">
                        <span><i className="far fa-comment mr-1 text-[10px]" aria-hidden />{thread.reply_count} replies</span>
                        <Button type="button" variant="outline" size="xs" onClick={() => void handleOpenThread(thread.id)}>
                          查看
                        </Button>
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
      </PageContainer>
      <CreateResourceSheet open={resourceSheetOpen} onOpenChange={setResourceSheetOpen} kind={activeKind} onSubmit={(d) => { void handleCreateResource(d); }} />
      <CreateThreadSheet open={threadSheetOpen} onOpenChange={setThreadSheetOpen} onSubmit={(d) => { void handleCreateThread(d); }} />

      {/* ── 帖子详情 ── */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle className="text-base font-semibold text-foreground">
              {detailThread?.title ?? "讨论详情"}
            </SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            {detailLoading ? (
              <p className="text-sm text-muted-foreground">加载中…</p>
            ) : detailThread ? (
              <>
                {editingThreadBody !== null ? (
                  <>
                    <Textarea
                      value={editingThreadBody}
                      onChange={(e) => setEditingThreadBody(e.target.value)}
                      rows={6}
                      className="bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary"
                    />
                    <div className="flex items-center gap-2">
                      <Button type="button" variant="outline" size="xs" onClick={() => setEditingThreadBody(null)}>
                        取消
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        disabled={!editingThreadBody.trim()}
                        onClick={() => void handleUpdateThread(editingThreadBody)}
                      >
                        保存
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm leading-relaxed text-muted-foreground">{detailThread.body}</p>
                )}
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{detailThread.author}</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setEditingThreadBody(detailThread.body)}
                    >
                      编辑
                    </Button>
                    <Button type="button" variant="outline" size="xs" onClick={() => void handleDeleteThread(detailThread.id)}>
                      删除讨论
                    </Button>
                    <SheetClose />
                  </div>
                </div>

                <div className="border-t border-[var(--divider)] pt-3">
                  <p className="mb-2 text-sm font-medium text-foreground">回复（{detailReplies.length}）</p>
                  {detailReplies.length === 0 ? (
                    <p className="text-sm text-muted-foreground">暂无回复，来抢沙发吧。</p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {detailReplies.map((r) => (
                        <li key={r.id} className="rounded-lg bg-[var(--surface-container-high)] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-foreground">{r.author}</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                                onClick={() => {
                                  setEditingReplyId(r.id);
                                  setEditingReplyBody(r.body);
                                }}
                              >
                                编辑
                              </button>
                              <button
                                type="button"
                                className="text-xs text-destructive hover:underline"
                                onClick={() => void handleDeleteReply(r.id)}
                              >
                                删除
                              </button>
                            </div>
                          </div>
                          {editingReplyId === r.id ? (
                            <>
                              <Textarea
                                value={editingReplyBody}
                                onChange={(e) => setEditingReplyBody(e.target.value)}
                                rows={3}
                                className="mt-2 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary"
                              />
                              <div className="mt-2 flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  onClick={() => { setEditingReplyId(null); setEditingReplyBody(""); }}
                                >
                                  取消
                                </Button>
                                <Button
                                  type="button"
                                  size="xs"
                                  disabled={!editingReplyBody.trim()}
                                  onClick={() => void handleUpdateReply(r.id, editingReplyBody)}
                                >
                                  保存
                                </Button>
                              </div>
                            </>
                          ) : (
                            <p className="mt-1 text-sm text-muted-foreground">{r.body}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-t border-[var(--divider)] pt-3">
                  <Textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="写下你的回复…"
                    className="min-h-20 bg-[var(--surface-container)] border-[var(--outline-variant)] focus:border-primary"
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="mt-2"
                    disabled={!replyText.trim()}
                    onClick={() => { const b = replyText; setReplyText(""); void handleReply(detailThread.id, b); }}
                  >
                    回复
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
