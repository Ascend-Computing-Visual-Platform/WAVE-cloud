import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AGENT_TOKEN_SCOPES,
  createAgentToken,
  listAgentTokens,
  revokeAgentToken,
  rotateAgentToken,
  type AgentTokenItem,
  type AgentTokenScope,
} from "@/api/agentTokens";
import { getWorkspace } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { settingsPageClass } from "./planBillingConstants";

const DEFAULT_SCOPES: AgentTokenScope[] = [
  "agent:read",
  "training:read",
  "deployment:read",
];

const SCOPE_LABELS: Record<AgentTokenScope, string> = {
  "agent:read": "读取 Agent 项目上下文",
  "agent:write": "创建受控操作提案",
  "training:read": "读取训练状态和日志",
  "training:create": "创建训练提案",
  "deployment:read": "读取部署状态",
  "deployment:create": "创建部署提案",
};

function formatDate(value?: string | null, empty = "永久"): string {
  if (!value) return empty;
  return new Date(value).toLocaleString("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function copy(text: string, success: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast.success(success),
    () => toast.error("复制失败"),
  );
}

export function WorkspaceApiKeysTab() {
  const workspaceSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState("");
  const [tokens, setTokens] = useState<AgentTokenItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState("Codex / Claude / Cursor");
  const [expiresInDays, setExpiresInDays] = useState<number | null>(90);
  const [scopes, setScopes] =
    useState<AgentTokenScope[]>(DEFAULT_SCOPES);
  const [oneTimeToken, setOneTimeToken] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!workspaceSlug) return;
    setLoading(true);
    try {
      const [workspace, rows] = await Promise.all([
        getWorkspace(workspaceSlug),
        listAgentTokens(workspaceSlug),
      ]);
      setWorkspaceName(workspace.name);
      setTokens(rows);
    } catch (caught: unknown) {
      toast.error(caught instanceof Error ? caught.message : "加载 Token 失败");
    } finally {
      setLoading(false);
    }
  }, [workspaceSlug]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const mcpUrl = useMemo(() => {
    if (typeof window === "undefined") return "/api/v1/mcp/";
    return `${window.location.origin}/api/v1/mcp/`;
  }, []);

  function toggleScope(scope: AgentTokenScope) {
    setScopes((current) => {
      const next = new Set(current);
      if (next.has(scope)) {
        next.delete(scope);
        if (scope === "agent:write") {
          next.delete("training:create");
          next.delete("deployment:create");
        }
      } else {
        next.add(scope);
        if (scope.endsWith(":create")) next.add("agent:write");
      }
      return AGENT_TOKEN_SCOPES.filter((item) => next.has(item));
    });
  }

  async function createToken() {
    if (!workspaceSlug || !label.trim() || !scopes.length) return;
    setBusy(true);
    try {
      const created = await createAgentToken(workspaceSlug, {
        label: label.trim(),
        scopes,
        expires_in_days: expiresInDays,
      });
      if (created.token) setOneTimeToken(created.token);
      await refresh();
      toast.success("WAVE Agent Token 已创建");
    } catch (caught: unknown) {
      toast.error(caught instanceof Error ? caught.message : "创建失败");
    } finally {
      setBusy(false);
    }
  }

  async function rotateToken(item: AgentTokenItem) {
    if (!workspaceSlug) return;
    if (
      !confirm(
        `轮换“${item.label}”会立即撤销旧 Token。确定继续吗？`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const created = await rotateAgentToken(
        workspaceSlug,
        item.id,
        expiresInDays,
      );
      if (created.token) setOneTimeToken(created.token);
      await refresh();
      toast.success("Token 已轮换，旧 Token 已撤销");
    } catch (caught: unknown) {
      toast.error(caught instanceof Error ? caught.message : "轮换失败");
    } finally {
      setBusy(false);
    }
  }

  async function revokeToken(item: AgentTokenItem) {
    if (!workspaceSlug) return;
    if (
      !confirm(
        `撤销“${item.label}”后，使用该 Token 的外部 Agent 将立即失去访问权限。确定撤销吗？`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await revokeAgentToken(workspaceSlug, item.id);
      await refresh();
      toast.success("Token 已撤销");
    } catch (caught: unknown) {
      toast.error(caught instanceof Error ? caught.message : "撤销失败");
    } finally {
      setBusy(false);
    }
  }

  if (!workspaceSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState
          title="未选择工作区"
          description="请先在左侧选择一个工作区，再管理 WAVE Agent Token。"
        />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <div>
        <h2 className="text-base font-semibold text-foreground">
          WAVE Agent Token
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          为 {workspaceName || workspaceSlug} 创建可吊销、可过期、带作用域的
          PAT。完整 Token 只显示一次，WAVE 仅保存不可逆摘要。
        </p>
      </div>

      {oneTimeToken && (
        <section
          className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
          aria-label="一次性 WAVE Agent Token"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">请立即保存此 Token</h3>
              <p className="mt-1 text-xs">
                关闭后无法再次查看。不要写入 Git、聊天、日志或浏览器调试输出。
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => copy(oneTimeToken, "Token 已复制")}
            >
              复制 Token
            </Button>
          </div>
          <code className="mt-3 block break-all rounded bg-background px-3 py-2 text-xs text-foreground">
            {oneTimeToken}
          </code>
          <button
            type="button"
            className="mt-3 text-xs underline"
            onClick={() => setOneTimeToken(null)}
          >
            我已安全保存，隐藏 Token
          </button>
        </section>
      )}

      <section className="mt-6 rounded-xl border border-border bg-[var(--surface-container)] p-5">
        <h3 className="text-sm font-semibold text-foreground">创建新 Token</h3>
        <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_180px]">
          <label
            htmlFor="wave-agent-token-label"
            className="text-xs text-muted-foreground"
          >
            名称
            <Input
              id="wave-agent-token-label"
              className="mt-1"
              aria-label="Token 名称"
              value={label}
              maxLength={128}
              onChange={(event) => setLabel(event.target.value)}
            />
          </label>
          <label className="text-xs text-muted-foreground">
            有效期
            <select
              aria-label="Token 有效期"
              className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              value={expiresInDays ?? 0}
              onChange={(event) => {
                const value = Number(event.target.value);
                setExpiresInDays(value === 0 ? null : value);
              }}
            >
              <option value={7}>7 天</option>
              <option value={30}>30 天</option>
              <option value={90}>90 天</option>
              <option value={365}>365 天</option>
              <option value={0}>不过期</option>
            </select>
          </label>
        </div>
        <fieldset className="mt-4">
          <legend className="text-xs font-medium text-muted-foreground">
            最小权限作用域
          </legend>
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {AGENT_TOKEN_SCOPES.map((scope) => (
              <label
                key={scope}
                htmlFor={`wave-agent-scope-${scope}`}
                className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-background p-3"
              >
                <input
                  id={`wave-agent-scope-${scope}`}
                  type="checkbox"
                  aria-label={`${scope}：${SCOPE_LABELS[scope]}`}
                  className="mt-0.5"
                  checked={scopes.includes(scope)}
                  onChange={() => toggleScope(scope)}
                />
                <span>
                  <span className="block font-mono text-xs text-foreground">
                    {scope}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {SCOPE_LABELS[scope]}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button
          type="button"
          className="mt-4"
          disabled={busy || !label.trim() || !scopes.length}
          onClick={() => void createToken()}
        >
          创建 Token
        </Button>
      </section>

      <section className="mt-6">
        <h3 className="text-sm font-semibold text-foreground">现有 Token</h3>
        <div className="mt-3 overflow-hidden rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称与前缀</TableHead>
                <TableHead>作用域</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4}>
                    <Skeleton className="h-16 w-full" />
                  </TableCell>
                </TableRow>
              ) : tokens.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4}>
                    <EmptyState
                      title="暂无 WAVE Agent Token"
                      description="创建一个只读 Token，即可连接本地 Codex、Claude Code 或 Cursor。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                tokens.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <p className="text-sm font-medium text-foreground">
                        {item.label}
                      </p>
                      <code className="mt-1 block text-xs text-muted-foreground">
                        {item.prefix}••••••••
                      </code>
                    </TableCell>
                    <TableCell>
                      <div className="flex max-w-md flex-wrap gap-1">
                        {item.scopes.map((scope) => (
                          <Chip
                            key={scope}
                            color="muted"
                            className="rounded-md px-2 py-0.5 font-mono text-[10px]"
                          >
                            {scope}
                          </Chip>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Chip
                        color={item.active ? "accent" : "muted"}
                        className={
                          item.active
                            ? "rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                            : "rounded-md px-2 py-0.5 text-[11px]"
                        }
                      >
                        {item.active ? "有效" : "已撤销或过期"}
                      </Chip>
                      <p className="mt-1 text-xs text-muted-foreground">
                        到期：{formatDate(item.expires_at)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        最近使用：{formatDate(item.last_used_at, "从未使用")}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy || !item.active}
                          onClick={() => void rotateToken(item)}
                        >
                          轮换
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy || !item.active}
                          onClick={() => void revokeToken(item)}
                        >
                          撤销
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-border bg-[var(--surface-container)] p-5">
        <h3 className="text-sm font-semibold text-foreground">外部 Agent 安装</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          本地 Marketplace 清单位于{" "}
          <code>.agents/plugins/marketplace.json</code>，插件目录为{" "}
          <code>plugins/wave-agent</code>。安装后 MCP 与内置 Agent 使用同一套
          Skills、权限和 Tool Gateway。
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-background p-3 text-xs text-foreground">
{`codex plugin marketplace add <WAVE-cloud 仓库路径>
codex /plugins

WAVE_MCP_URL=${mcpUrl}
WAVE_AGENT_TOKEN=<仅粘贴刚创建的一次性 Token>`}
        </pre>
        <p className="mt-3 text-xs text-muted-foreground">
          MCP 地址：<code>{mcpUrl}</code>。外部 Agent 只能创建 Tier 2
          proposal，批准和拒绝必须回到 WAVE 页面完成。
        </p>
      </section>
    </div>
  );
}
