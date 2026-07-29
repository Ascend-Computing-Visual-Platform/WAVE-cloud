import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  approveCopilotAction,
  getCopilotLlmStatus,
  type WaveAgentLlmStatus,
  type WaveAgentSessionCreate,
} from "@/api/copilot";
import { listProjects } from "@/api/projects";
import { listWorkspaces } from "@/api/workspaces";
import { AgentChatLayout } from "@/components/agent/AgentChatLayout";
import {
  getActiveWorkspaceId,
  setActiveWorkspaceId,
} from "@/components/shell/workspaceActiveStorage";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import type { ProjectSummary, WorkspaceSummary } from "@/types/workspace";

const DEFAULT_MODELS = {
  deepseek: "deepseek-v4-flash",
  pangu: "pangu-nlp-n1-32k",
} as const;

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
  const [provider, setProvider] = useState<"deepseek" | "pangu">("deepseek");
  const [model, setModel] = useState<string>(DEFAULT_MODELS.deepseek);
  const [llmStatus, setLlmStatus] = useState<WaveAgentLlmStatus | null>(null);
  const [contextLoading, setContextLoading] = useState(true);
  const [oneTimeSecret, setOneTimeSecret] = useState<string | null>(null);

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
  const displayedProvider =
    session?.llm_provider === "deepseek" || session?.llm_provider === "pangu"
      ? session.llm_provider
      : provider;
  const displayedModel = session?.llm_model ?? model;
  const modelOptions = llmStatus?.models[displayedProvider] ?? [];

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
    void resolveApproval(true, answer);
  }

  function changeWorkspace(next: string) {
    setWorkspaceSlug(next);
    setActiveWorkspaceId(next);
  }

  function changeProvider(next: "deepseek" | "pangu") {
    setProvider(next);
    setModel(DEFAULT_MODELS[next]);
  }

  const contextLocked = Boolean(session);
  const header = (
    <div className="z-10 flex shrink-0 flex-col gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-sm font-semibold text-foreground">WAVE Agent</h1>
          <p className="text-xs text-muted-foreground">
            {session?.selected_skill
              ? `当前 Skill：${session.selected_skill}`
              : "共享 Skills、Tool Gateway 与服务端审批"}
          </p>
        </div>
        {llmStatus && !llmStatus.configured && (
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            降级模式 · {llmStatus.reason ?? "系统 LLM 未配置"}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <label className="text-xs text-muted-foreground">
          工作区
          <select
            aria-label="WAVE Agent 工作区"
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
            value={displayedWorkspaceSlug}
            disabled={contextLocked || contextLoading}
            onChange={(event) => changeWorkspace(event.target.value)}
          >
            {!workspaces.length && <option value="">暂无工作区</option>}
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.slug}>
                {workspace.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          项目
          <select
            aria-label="WAVE Agent 项目"
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
            value={displayedProjectSlug}
            disabled={contextLocked || !displayedWorkspaceSlug}
            onChange={(event) => setProjectSlug(event.target.value)}
          >
            {!projects.length && <option value="">请先创建项目</option>}
            {projects.map((project) => (
              <option key={project.id} value={project.slug}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          系统模型
          <select
            aria-label="WAVE Agent 模型厂商"
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
            value={displayedProvider}
            disabled={contextLocked}
            onChange={(event) =>
              changeProvider(event.target.value as "deepseek" | "pangu")
            }
          >
            <option value="deepseek">DeepSeek V4</option>
            <option value="pangu">华为盘古</option>
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          模型版本
          <select
            aria-label="WAVE Agent 模型版本"
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
            value={displayedModel}
            disabled={contextLocked}
            onChange={(event) => setModel(event.target.value)}
          >
            {(modelOptions.length
              ? modelOptions
              : [
                  {
                    id: DEFAULT_MODELS[displayedProvider],
                    label: DEFAULT_MODELS[displayedProvider],
                  },
                ]
            ).map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );

  return (
    <AgentChatLayout
      session={session}
      streamLog={streamLog}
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
  );
}
