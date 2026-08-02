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
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { settingsCardClass, settingsPageClass } from "./planBillingConstants";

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

/** 只读作用域 */
const READ_SCOPES: AgentTokenScope[] = [
  "agent:read",
  "training:read",
  "deployment:read",
];

/** 创建类作用域：依赖 agent:write（选中时自动勾选 agent:write） */
const CREATE_SCOPES: AgentTokenScope[] = [
  "training:create",
  "deployment:create",
];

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

function ScopeCheckbox({
  scope,
  indent,
  checked,
  onToggle,
}: {
  scope: AgentTokenScope;
  indent?: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <label
      htmlFor={`wave-agent-scope-${scope}`}
      className={`flex cursor-pointer items-start gap-2 rounded-lg p-3 transition-colors hover:bg-[var(--state-hover)]${indent ? " pl-8" : ""}`}
    >
      <Checkbox
        id={`wave-agent-scope-${scope}`}
        aria-label={`${scope}：${SCOPE_LABELS[scope]}`}
        className="mt-0.5"
        checked={checked}
        onCheckedChange={onToggle}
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
    const url = new URL("/api/v1/mcp/", window.location.origin);
    if (
      url.port === "5173" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1")
    ) {
      url.port = "5000";
    }
    return url.toString();
  }, []);
  const codexInstallCommand =
    "codex plugin marketplace add <WAVE-cloud 仓库路径>\ncodex /plugins";
  const tokenEnvTemplate =
    "WAVE_AGENT_TOKEN=<粘贴刚创建的一次性 Token>";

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
      <section
        id="mcp-connect"
        aria-labelledby="mcp-connect-title"
        className="scroll-mt-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3
              id="mcp-connect-title"
              className="text-base font-semibold text-foreground"
            >
              MCP 快速接入
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {`当前工作区：${workspaceName || workspaceSlug}。按顺序完成以下三步，外部 Agent 即可安全访问。`}
            </p>
          </div>
          <Chip
            color="accent"
            className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            Streamable HTTP
          </Chip>
        </div>

        <div className="mt-6 flex flex-col gap-4">
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            ["1", "创建 Token", "下方创建一个最小权限 Token，并立即安全保存。"],
            ["2", "安装客户端", "在 Codex 中添加本地 Marketplace 并选择 WAVE Agent。"],
            [
              "3",
              "配置连接",
              "在客户端设置 MCP 地址，并通过本地环境变量提供 Token。",
            ],
          ].map(([step, title, description]) => (
            <li
              key={step}
              className={settingsCardClass}
            >
              <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {step}
              </span>
              <h4 className="mt-3 text-sm font-medium text-foreground">
                {title}
              </h4>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {description}
              </p>
            </li>
          ))}
        </ol>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className={settingsCardClass}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-muted-foreground">MCP 地址</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copy(mcpUrl, "MCP 地址已复制")}
              >
                复制 MCP 地址
              </Button>
            </div>
            <code className="mt-3 block break-all text-xs text-foreground">
              {mcpUrl}
            </code>
          </div>
          <div className={settingsCardClass}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-muted-foreground">
                Codex 安装
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  copy(codexInstallCommand, "Codex 安装命令已复制")
                }
              >
                复制安装命令
              </Button>
            </div>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs text-foreground">
              {codexInstallCommand}
            </pre>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              本地插件默认连接 localhost:5000；远程部署请在 Codex MCP
              设置中改为左侧地址。
            </p>
          </div>
        </div>

        <div className={settingsCardClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                客户端本地环境变量
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Token 只保存在客户端本地，不要写入 JSON、Git 或聊天记录。
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                copy(tokenEnvTemplate, "Token 变量模板已复制")
              }
            >
              复制 Token 变量
            </Button>
          </div>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs text-foreground">
            {tokenEnvTemplate}
          </pre>
        </div>
        </div>

        <a
          href="#create-agent-token"
          className="mt-6 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          创建接入 Token
        </a>
      </section>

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

      <section
        id="create-agent-token"
        className={`mt-6 scroll-mt-6 ${settingsCardClass}`}
      >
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
          <div className="flex flex-col gap-1 text-xs text-muted-foreground">
            <span>有效期</span>
            <M3Select
              aria-label="Token 有效期"
              className="h-10"
              value={String(expiresInDays ?? 0)}
              onValueChange={(value) => {
                const n = Number(value);
                setExpiresInDays(n === 0 ? null : n);
              }}
              options={[
                { value: "7", label: "7 天" },
                { value: "30", label: "30 天" },
                { value: "90", label: "90 天" },
                { value: "365", label: "365 天" },
                { value: "0", label: "不过期" },
              ]}
            />
          </div>
        </div>
        <fieldset className="mt-4">
          <legend className="text-xs font-medium text-muted-foreground">
            最小权限作用域
          </legend>
          <div className="mt-2 flex flex-col gap-3">
            <div>
              <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                只读
              </p>
              <div className="grid gap-1 md:grid-cols-2">
                {READ_SCOPES.map((scope) => (
                  <ScopeCheckbox
                    key={scope}
                    scope={scope}
                    checked={scopes.includes(scope)}
                    onToggle={() => toggleScope(scope)}
                  />
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                创建操作 · 依赖 agent:write
              </p>
              <div className="flex flex-col gap-1">
                <ScopeCheckbox
                  scope="agent:write"
                  checked={scopes.includes("agent:write")}
                  onToggle={() => toggleScope("agent:write")}
                />
                <div className="grid gap-1 pl-8 md:grid-cols-2">
                  {CREATE_SCOPES.map((scope) => (
                    <ScopeCheckbox
                      key={scope}
                      scope={scope}
                      indent
                      checked={scopes.includes(scope)}
                      onToggle={() => toggleScope(scope)}
                    />
                  ))}
                </div>
              </div>
            </div>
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
        <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
          <Table>
            <TableHeader className="bg-[var(--surface-container-high)]">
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

      <section className={`mt-6 ${settingsCardClass}`}>
        <h3 className="text-sm font-semibold text-foreground">安全边界</h3>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          MCP 与内置 Agent 使用同一套 Skills、权限和 Tool Gateway。外部
          Agent 只能创建 Tier 2 proposal；批准和拒绝必须回到 WAVE 页面完成。
          完整 Token 只显示一次，WAVE 仅保存不可逆摘要。
        </p>
      </section>
    </div>
  );
}
