import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  approveCopilotAction,
  getCopilotLlmStatus,
  testCopilotLlmConnection,
  type WaveAgentLlmStatus,
  type WaveAgentSessionCreate,
} from "@/api/copilot";
import { listProjects } from "@/api/projects";
import { listWorkspaces } from "@/api/workspaces";
import { AgentChatLayout } from "@/components/agent/AgentChatLayout";
import { M3Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { statusBadgeClass } from "@/lib/m3Classes";
import {
  getActiveWorkspaceId,
  setActiveWorkspaceId,
} from "@/components/shell/workspaceActiveStorage";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import type { ProjectSummary, WorkspaceSummary } from "@/types/workspace";

type LlmProvider = "deepseek" | "pangu" | "openai_compatible";

const PROVIDER_LABELS: Record<LlmProvider, string> = {
  deepseek: "DeepSeek",
  pangu: "华为盘古 MaaS",
  openai_compatible: "OpenAI-compatible",
};

function isLlmProvider(
  value: string | null | undefined,
): value is LlmProvider {
  return (
    value === "deepseek" ||
    value === "pangu" ||
    value === "openai_compatible"
  );
}

export function CopilotPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const sessionIdFromUrl = search.get("session");
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [workspaceSlug, setWorkspaceSlug] = useState(
    () => getActiveWorkspaceId() ?? "",
  );
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectSlug, setProjectSlug] = useState("");
  const [provider, setProvider] = useState<LlmProvider>("deepseek");
  const [model, setModel] = useState<string>("deepseek-v4-flash");
  const [llmStatus, setLlmStatus] = useState<WaveAgentLlmStatus | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [oneTimeSecret, setOneTimeSecret] = useState<string | null>(null);
  const [llmTestMessage, setLlmTestMessage] = useState<string | null>(null);
  const [llmTestBusy, setLlmTestBusy] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);

  const sessionOptions = useMemo<WaveAgentSessionCreate>(
    () => ({
      workspace: workspaceSlug || undefined,
      project: projectSlug || undefined,
      provider,
      model,
    }),
    [model, projectSlug, provider, workspaceSlug],
  );
  const {
    session,
    setSession,
    busy,
    error,
    setError,
    streamLog,
    streamEvents,
    streamText,
    loadingSession,
    send,
    cancel,
  } = useCopilotSend(sessionIdFromUrl, sessionOptions);
  const displayedWorkspaceSlug =
    (session?.workspace_id
      ? workspaces.find((item) => Number(item.id) === session.workspace_id)?.slug
      : undefined) ?? workspaceSlug;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([listWorkspaces(), getCopilotLlmStatus()])
      .then(([workspaceRows, status]) => {
        if (cancelled) return;
        setWorkspaces(workspaceRows);
        setLlmStatus(status);
        if (isLlmProvider(status.provider)) {
          setProvider(status.provider);
          setModel(
            status.model ||
              status.models[status.provider]?.[0]?.id ||
              "",
          );
        }
        const active =
          workspaceRows.find((item) => item.slug === getActiveWorkspaceId()) ??
          workspaceRows[0];
        if (active) {
          setWorkspaceSlug((current) => current || active.slug);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "加载 Agent 上下文失败");
        }
      })
      .finally(() => {
        if (!cancelled) setContextLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [setError]);

  useEffect(() => {
    if (!displayedWorkspaceSlug) return;
    let cancelled = false;
    void listProjects(displayedWorkspaceSlug)
      .then((rows) => {
        if (cancelled) return;
        setProjects(rows);
        setProjectSlug((current) =>
          rows.some((row) => row.slug === current)
            ? current
            : (rows[0]?.slug ?? ""),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setProjects([]);
          setProjectSlug("");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [displayedWorkspaceSlug]);

  const displayedProjectSlug =
    (session?.project_id
      ? projects.find((item) => Number(item.id) === session.project_id)?.slug
      : undefined) ?? projectSlug;
  const displayedProvider = isLlmProvider(session?.llm_provider)
    ? session.llm_provider
    : provider;
  const displayedModel = session?.llm_model ?? model;
  const modelOptions = llmStatus?.models[displayedProvider] ?? [];
  const displayedProviderStatus = llmStatus?.providers.find(
    (item) => item.id === displayedProvider,
  );

  async function onSend(input: string) {
    const text = input.trim();
    if (!text) return;
    const id = await send(text);
    if (id && id !== sessionIdFromUrl) {
      setSearch({ session: id });
    }
  }

  function onNewChat() {
    cancel();
    setSession(null);
    setOneTimeSecret(null);
    void navigate("/agent", { replace: true });
  }

  function onSelectSession(id: string) {
    setOneTimeSecret(null);
    void navigate(`/agent?session=${encodeURIComponent(id)}`);
  }

  async function onApprove(approved: boolean, comment?: string) {
    if (!session?.pending_action) return;
    try {
      const result =
        comment === undefined
          ? await approveCopilotAction(
              session.id,
              session.pending_action.id,
              approved,
            )
          : await approveCopilotAction(
              session.id,
              session.pending_action.id,
              approved,
              comment,
            );
      setSession(result.session);
      setOneTimeSecret(result.one_time_api_key ?? null);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "审批操作失败");
    }
  }

  const [input, setInput] = useState("");
  const [approveBusy, setApproveBusy] = useState(false);

  async function submitMessage() {
    const text = input.trim();
    if (!text) return;
    setInput("");
    await onSend(text);
  }

  async function resolveApproval(approved: boolean, comment?: string) {
    setApproveBusy(true);
    try {
      await onApprove(approved, comment);
    } finally {
      setApproveBusy(false);
    }
  }

  function onAnswer(answer: string) {
    if (session?.pending_action?.tool_name === "ask_human") {
      void resolveApproval(true, answer);
      return;
    }
    void onSend(answer);
  }

  function changeWorkspace(next: string) {
    setWorkspaceSlug(next);
    setActiveWorkspaceId(next);
  }

  function changeProvider(next: LlmProvider) {
    setProvider(next);
    setModel(llmStatus?.models[next]?.[0]?.id ?? "");
    setLlmTestMessage(null);
  }

  async function testConnection() {
    setLlmTestBusy(true);
    setLlmTestMessage(null);
    try {
      await testCopilotLlmConnection(displayedProvider, displayedModel);
      setLlmTestMessage("真实连通测试成功");
    } catch (caught: unknown) {
      setLlmTestMessage(
        caught instanceof Error ? `连通测试失败：${caught.message}` : "连通测试失败",
      );
    } finally {
      setLlmTestBusy(false);
    }
  }

  const contextLocked = Boolean(session);
  const header = (
    <div className="z-10 flex shrink-0 flex-col gap-3 border-b border-[var(--divider)] bg-background/95 px-4 py-3 backdrop-blur md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-base font-semibold text-foreground">WAVE Agent</h1>
          {session?.selected_skill ? (
            <span className={statusBadgeClass("primary")}>{session.selected_skill}</span>
          ) : (
            <span className={statusBadgeClass("neutral")}>共享 Skills · Tool Gateway · 服务端审批</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" asChild>
            <Link to="/workspace-settings/api#mcp-connect">
              <i className="far fa-plug text-xs" aria-hidden />
              MCP 接入
            </Link>
          </Button>
          {llmStatus && !displayedProviderStatus?.configured && (
            <span className={statusBadgeClass("amber")}>
              降级模式 ·{" "}
              {displayedProviderStatus?.reason ??
                llmStatus.reason ??
                "系统 LLM 未配置"}
            </span>
          )}
          {displayedProviderStatus?.configured && (
            <div className="flex items-center gap-2">
              <span className={statusBadgeClass("blue")}>已配置 · 连通性未测试</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={contextLocked || llmTestBusy || !displayedModel}
                onClick={() => void testConnection()}
              >
                {llmTestBusy ? "测试中…" : "测试真实连通"}
              </Button>
              {llmTestMessage && (
                <span className="text-xs text-muted-foreground">{llmTestMessage}</span>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => setContextOpen(true)}
        >
          <i className="far fa-sliders text-xs" aria-hidden />
          上下文
          {contextLocked ? (
            <span className="text-xs text-muted-foreground">已锁定</span>
          ) : (
            displayedWorkspaceSlug ? (
              <span className="text-muted-foreground">
                {workspaces.find((w) => w.slug === displayedWorkspaceSlug)?.name ?? displayedWorkspaceSlug}
              </span>
            ) : null
          )}
        </Button>
      </div>
    </div>
  );

  const contextSheet = (
    <Sheet open={contextOpen} onOpenChange={setContextOpen}>
      <SheetContent side="right" className="w-full max-w-sm">
        <SheetHeader>
          <SheetTitle>Agent 上下文</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">工作区</span>
            <M3Select
              aria-label="WAVE Agent 工作区"
              className="w-full"
              value={displayedWorkspaceSlug}
              disabled={contextLocked || contextLoading}
              onValueChange={changeWorkspace}
              placeholder={workspaces.length ? undefined : "暂无工作区"}
              options={workspaces.map((w) => ({ value: w.slug, label: w.name }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">项目</span>
            <M3Select
              aria-label="WAVE Agent 项目"
              className="w-full"
              value={displayedProjectSlug}
              disabled={contextLocked || !displayedWorkspaceSlug}
              onValueChange={setProjectSlug}
              placeholder={projects.length ? undefined : "请先创建项目"}
              options={projects.map((p) => ({ value: p.slug, label: p.name }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">系统模型</span>
            <M3Select
              aria-label="WAVE Agent 模型厂商"
              className="w-full"
              value={displayedProvider}
              disabled={contextLocked}
              onValueChange={(v) => changeProvider(v as LlmProvider)}
              options={(llmStatus?.providers ?? Object.entries(PROVIDER_LABELS).map(
                ([id, label]) => ({
                  id,
                  label,
                  models: [],
                  configured: false,
                  configuration_state: "incomplete" as const,
                  connectivity: "not_tested" as const,
                  reason: "系统 LLM 未配置",
                }),
              )).map((item) => ({ value: item.id, label: item.label }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">模型版本</span>
            <M3Select
              aria-label="WAVE Agent 模型版本"
              className="w-full"
              value={displayedModel}
              disabled={contextLocked}
              onValueChange={setModel}
              placeholder={modelOptions.length ? undefined : (displayedModel || "未配置模型或部署 ID")}
              options={modelOptions.map((option) => ({ value: option.id, label: option.label }))}
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );

  return (
    <>
      <AgentChatLayout
        session={session}
        streamLog={streamLog}
        streamEvents={streamEvents}
        streamText={streamText}
        busy={busy}
        error={error}
        loading={loadingSession}
        input={input}
        onInputChange={setInput}
        onSend={() => void submitMessage()}
        onStop={cancel}
        onNewChat={onNewChat}
        onSelectSession={onSelectSession}
        onApprove={() => void resolveApproval(true)}
        onReject={() => void resolveApproval(false)}
        onAnswer={onAnswer}
        approveBusy={approveBusy}
        header={header}
        oneTimeSecret={oneTimeSecret}
        onDismissSecret={() => setOneTimeSecret(null)}
      />
      {contextSheet}
    </>
  );
}
