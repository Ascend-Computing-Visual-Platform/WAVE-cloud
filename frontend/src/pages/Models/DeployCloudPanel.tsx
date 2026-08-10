import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  createDeployKey,
  createFunctionGraphTriggerContract,
  deleteDeploymentKey,
  getCloudStatus,
  getSwrImageMetadata,
  listDeployKeys,
  verifySwrImageTag,
  type DeployKey,
} from "@/api/deploy";
import { apiErrorMessage } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type CloudStatus = {
  obs?: { configured?: boolean; bucket?: string | null; storage?: string; required?: string[] };
  sts?: { configured?: boolean; adapter?: string; ttl_seconds?: number; required?: string[] };
  modelarts?: { configured?: boolean; adapter?: string; supported_actions?: string[]; required?: string[] };
  swr?: { configured?: boolean; adapter?: string; endpoint_set?: boolean; namespace_set?: boolean; required?: string[] };
  functiongraph?: { configured?: boolean; adapter?: string; supported_actions?: string[]; required?: string[] };
};

const MODULE_META: Array<{
  key: keyof CloudStatus;
  label: string;
  icon: string;
  desc: string;
}> = [
  { key: "obs", label: "OBS 对象存储", icon: "fa-box-archive", desc: "数据集与模型文件存储" },
  { key: "sts", label: "STS 临时凭证", icon: "fa-key", desc: "训练产物上传授权" },
  { key: "modelarts", label: "ModelArts", icon: "fa-brain", desc: "华为云训练作业" },
  { key: "swr", label: "SWR 镜像仓库", icon: "fa-box", desc: "训练运行时镜像" },
  { key: "functiongraph", label: "FunctionGraph", icon: "fa-bolt", desc: "触发器函数" },
];

function StatusPill({ configured }: { configured?: boolean }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
        configured ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400",
      )}
    >
      {configured ? "已配置" : "未配置"}
    </span>
  );
}

export function DeployCloudPanel() {
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const [keys, setKeys] = useState<DeployKey[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);

  const [swrRepository, setSwrRepository] = useState("");
  const [swrTag, setSwrTag] = useState("latest");
  const [swrInfo, setSwrInfo] = useState<Record<string, unknown> | null>(null);
  const [swrLoading, setSwrLoading] = useState(false);

  const [functionBusy, setFunctionBusy] = useState(false);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      setStatus((await getCloudStatus()) as CloudStatus);
    } catch {
      setStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const refreshKeys = useCallback(async () => {
    setKeysLoading(true);
    try {
      setKeys(await listDeployKeys());
    } catch {
      setKeys([]);
    } finally {
      setKeysLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getCloudStatus()
      .then((s) => { if (!cancelled) setStatus(s as CloudStatus); })
      .catch(() => { if (!cancelled) setStatus(null); })
      .finally(() => { if (!cancelled) setStatusLoading(false); });
    void listDeployKeys()
      .then((k) => { if (!cancelled) setKeys(k); })
      .catch(() => { if (!cancelled) setKeys([]); })
      .finally(() => { if (!cancelled) setKeysLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleCreateKey() {
    setCreatingKey(true);
    try {
      const created = await createDeployKey();
      toast.success(`已创建部署密钥 ${created.key_prefix}`);
      await refreshKeys();
    } catch (err) {
      toast.error(apiErrorMessage(err, "创建密钥失败"));
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleDeleteKey(keyId: string) {
    if (!window.confirm("确定删除此部署密钥？")) return;
    try {
      await deleteDeploymentKey(keyId);
      toast.success("密钥已删除");
      await refreshKeys();
    } catch (err) {
      toast.error(apiErrorMessage(err, "删除密钥失败"));
    }
  }

  async function handleQuerySwr() {
    if (!swrRepository.trim()) {
      toast.error("请输入镜像仓库名");
      return;
    }
    setSwrLoading(true);
    try {
      const info = await getSwrImageMetadata({ repository: swrRepository.trim(), tag: swrTag || undefined });
      setSwrInfo(info as Record<string, unknown>);
    } catch (err) {
      setSwrInfo(null);
      toast.error(apiErrorMessage(err, "查询镜像失败"));
    } finally {
      setSwrLoading(false);
    }
  }

  async function handleVerifySwr() {
    if (!swrRepository.trim()) {
      toast.error("请输入镜像仓库名");
      return;
    }
    setSwrLoading(true);
    try {
      const info = await verifySwrImageTag({ repository: swrRepository.trim(), tag: swrTag || undefined });
      setSwrInfo(info as Record<string, unknown>);
      toast.success("镜像 tag 校验完成");
    } catch (err) {
      setSwrInfo(null);
      toast.error(apiErrorMessage(err, "校验镜像失败"));
    } finally {
      setSwrLoading(false);
    }
  }

  async function handleCreateFunctionGraph() {
    setFunctionBusy(true);
    try {
      await createFunctionGraphTriggerContract({ event_type: "api" });
      toast.success("FunctionGraph 触发器合约已创建");
    } catch (err) {
      toast.error(apiErrorMessage(err, "创建触发器失败"));
    } finally {
      setFunctionBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* ── 华为云集成状态 ── */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium">华为云集成</h2>
          <p className="text-sm text-muted-foreground">检查各云服务的配置就绪状态。</p>
        </div>
        <Button variant="outline" onClick={() => void refreshStatus()} disabled={statusLoading}>
          <i className={cn("far fa-rotate", statusLoading && "animate-spin")} aria-hidden />
          刷新
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {MODULE_META.map((meta) => {
          const mod = status?.[meta.key];
          return (
            <div
              key={meta.key}
              className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none"
            >
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
                  <i className={cn("fa-solid", meta.icon, "text-xs")} aria-hidden />
                </span>
                <span className="text-sm font-medium text-foreground">{meta.label}</span>
              </div>
              <div className="flex items-center justify-between">
                <StatusPill configured={mod?.configured} />
                <span className="truncate text-[11px] text-muted-foreground">
                  {(mod as { adapter?: string } | undefined)?.adapter ?? "-"}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">{meta.desc}</p>
            </div>
          );
        })}
      </div>

      {/* ── SWR 镜像查询 ── */}
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        <p className="mb-3 text-sm font-medium text-foreground">SWR 镜像查询 / 校验</p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">仓库名</span>
            <Input
              value={swrRepository}
              onChange={(e) => setSwrRepository(e.target.value)}
              placeholder="organization/repository"
              className="h-9"
            />
          </div>
          <div className="flex w-32 flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Tag</span>
            <Input value={swrTag} onChange={(e) => setSwrTag(e.target.value)} placeholder="latest" className="h-9" />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" disabled={swrLoading} onClick={() => void handleQuerySwr()}>
              <i className="far fa-magnifying-glass text-xs" aria-hidden />
              查询
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={swrLoading} onClick={() => void handleVerifySwr()}>
              <i className="far fa-shield-check text-xs" aria-hidden />
              校验 tag
            </Button>
          </div>
        </div>
        {swrInfo ? (
          <div className="mt-3 rounded-lg bg-[var(--surface-container-high)] p-3 text-xs">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-muted-foreground sm:grid-cols-2">
              {Object.entries(swrInfo).map(([k, v]) => (
                <div key={k} className="flex gap-1.5">
                  <dt className="font-medium text-foreground/70">{k}：</dt>
                  <dd className="min-w-0 break-all">
                    {typeof v === "boolean" ? (v ? "是" : "否")
                      : Array.isArray(v) ? v.join(", ")
                      : v == null ? "-"
                      : typeof v === "object" ? JSON.stringify(v)
                      : String(v as string | number)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>

      {/* ── FunctionGraph 触发器 ── */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">FunctionGraph 触发器</p>
          <p className="mt-0.5 text-sm text-muted-foreground">为训练任务创建 API 触发器合约。</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={functionBusy}
          onClick={() => void handleCreateFunctionGraph()}
        >
          <i className="far fa-bolt text-xs" aria-hidden />
          创建触发器
        </Button>
      </div>

      {/* ── 部署密钥 ── */}
      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">部署密钥</p>
            <p className="mt-0.5 text-sm text-muted-foreground">用于通过 API 调用在线服务的密钥。</p>
          </div>
          <Button type="button" size="sm" disabled={creatingKey} onClick={() => void handleCreateKey()}>
            <i className="far fa-plus text-xs" aria-hidden />
            新建密钥
          </Button>
        </div>
        {keysLoading ? (
          <div className="flex flex-col gap-2">
            <div className="h-10 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
            <div className="h-10 animate-pulse rounded-lg bg-[var(--surface-container-high)]" />
          </div>
        ) : keys.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">暂无部署密钥</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {keys.map((key) => (
              <div
                key={key.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-container-high)] px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-medium text-foreground">{key.label}</span>
                  <span className="ml-2 font-mono text-xs text-muted-foreground">{key.key_prefix}••••</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {key.api_key || key.key ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      title="复制密钥"
                      aria-label="复制密钥"
                      onClick={() => void navigator.clipboard.writeText((key.api_key ?? key.key) ?? "").then(() => toast.success("已复制"))}
                    >
                      <i className="far fa-copy text-xs" aria-hidden />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="text-destructive hover:bg-destructive/10"
                    title="删除密钥"
                    aria-label="删除密钥"
                    onClick={() => void handleDeleteKey(key.id)}
                  >
                    <i className="far fa-trash text-xs" aria-hidden />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
