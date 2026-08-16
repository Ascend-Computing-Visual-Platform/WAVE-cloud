import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import type { CopilotSessionDetail } from "@/types/api";

const mocks = vi.hoisted(() => ({
  send: vi.fn(() => Promise.resolve("created-session")),
  setSession: vi.fn(),
  cancel: vi.fn(),
  approve: vi.fn(),
  hookSession: null as CopilotSessionDetail | null,
}));

vi.mock("@/socket/socketClient", () => ({
  connectSocket: vi.fn(() => null),
  disconnectSocket: vi.fn(),
}));

vi.mock("@/api/workspaces", () => ({
  listWorkspaces: vi.fn(() =>
    Promise.resolve([
      {
        id: "1",
        slug: "vision-ws",
        name: "Vision Workspace",
        plan: "standard",
        member_count: 1,
      },
    ]),
  ),
}));

vi.mock("@/api/projects", () => ({
  listProjects: vi.fn(() =>
    Promise.resolve([
      {
        id: "11",
        slug: "detector",
        workspace_id: "1",
        name: "Detector",
        type: "object-detection",
        updated_at: "2026-07-29T00:00:00Z",
      },
    ]),
  ),
}));

vi.mock("@/api/copilot", () => ({
  getCopilotLlmStatus: vi.fn(() =>
    Promise.resolve({
      enabled: true,
      configured: false,
      configuration_state: "incomplete",
      connectivity: "not_tested",
      provider: "deepseek",
      model: "deepseek-v4-flash",
      reason: "系统 LLM API Key 未配置",
      degraded_readonly_available: true,
      models: {
        deepseek: [
          {
            id: "deepseek-v4-flash",
            label: "DeepSeek V4 Flash",
            provider: "deepseek",
          },
        ],
        pangu: [
          {
            id: "deployment-pangu-prod-v2",
            label: "deployment-pangu-prod-v2",
            provider: "pangu",
          },
        ],
        openai_compatible: [
          {
            id: "qwen-production",
            label: "qwen-production",
            provider: "openai_compatible",
          },
        ],
      },
      providers: [
        {
          id: "deepseek",
          label: "DeepSeek",
          configured: false,
          configuration_state: "incomplete",
          connectivity: "not_tested",
          reason: "DeepSeek 凭据未配置",
          models: [
            {
              id: "deepseek-v4-flash",
              label: "DeepSeek V4 Flash",
              provider: "deepseek",
            },
          ],
        },
        {
          id: "pangu",
          label: "华为盘古 MaaS",
          configured: false,
          configuration_state: "incomplete",
          connectivity: "not_tested",
          reason: "盘古凭据未配置",
          models: [
            {
              id: "deployment-pangu-prod-v2",
              label: "deployment-pangu-prod-v2",
              provider: "pangu",
            },
          ],
        },
        {
          id: "openai_compatible",
          label: "OpenAI-compatible",
          configured: false,
          configuration_state: "incomplete",
          connectivity: "not_tested",
          reason: "OpenAI-compatible 凭据未配置",
          models: [
            {
              id: "qwen-production",
              label: "qwen-production",
              provider: "openai_compatible",
            },
          ],
        },
      ],
    }),
  ),
  testCopilotLlmConnection: vi.fn(() => Promise.resolve({ ok: true })),
  approveCopilotAction: (...args: unknown[]) =>
    mocks.approve(...args) as Promise<unknown>,
  listCopilotSessions: vi.fn(() =>
    Promise.resolve([
      {
        id: "history-session",
        status: "active",
        goal_text: "历史会话",
        updated_at: "2026-07-29T00:00:00Z",
      },
    ]),
  ),
  renameCopilotSession: vi.fn(),
  deleteCopilotSession: vi.fn(),
}));

vi.mock("@/hooks/useCopilotSend", () => ({
  useCopilotSend: vi.fn(() => ({
    session: mocks.hookSession,
    setSession: mocks.setSession,
    busy: false,
    error: undefined,
    setError: vi.fn(),
    streamLog: [],
    loadingSession: false,
    send: mocks.send,
    cancel: mocks.cancel,
  })),
}));

vi.mock("@/components/agent/AgentWorkflowPanel", () => ({
  AgentWorkflowPanel: ({ artifact }: { artifact: { urlSlug: string } }) => (
    <div data-testid="agent-workflow-panel">workflow:{artifact.urlSlug}</div>
  ),
}));

function richSession(pending = false): CopilotSessionDetail {
  return {
    id: "session-1",
    status: pending ? "waiting_approval" : "active",
    goal_text: "分析项目",
    workspace_id: 1,
    project_id: 11,
    graph_thread_id: "thread-1",
    llm_provider: "deepseek",
    llm_model: "deepseek-v4-flash",
    selected_skill: "wave-project-overview",
    degraded_mode: true,
    pipeline_config: {},
    pending_action: pending
      ? {
          id: "proposal-1",
          tool_name: "training_create",
          arguments: { epochs: 1 },
          risk: "high",
          risk_tier: 2,
          summary: "使用 Fake Provider 创建一轮训练",
          decision: "pending",
          request_source: "builtin",
          approval_required: true,
        }
      : null,
    messages: [
      {
        id: "assistant-1",
        role: "assistant",
        content: {
          text: "项目概览结果",
          skill: "wave-project-overview",
          degraded_mode: true,
          degraded_reason: "系统 LLM API Key 未配置",
          tools: [{ name: "project_overview", status: "succeeded" }],
          resources: [
            {
              kind: "project",
              id: "11",
              label: "打开项目",
              url: "/projects/detector?workspace=vision-ws",
            },
          ],
        },
      },
    ],
  };
}

describe("WAVE Agent page", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("wave.privacy-consent", JSON.stringify({ policyVersion: "2026-08-03-v3", consentedAt: "2026-08-08T00:00:00.000Z" }));
    localStorage.setItem("access_token", "test-jwt");
    mocks.hookSession = null;
    mocks.send.mockClear();
    mocks.setSession.mockClear();
    mocks.cancel.mockClear();
    mocks.approve.mockReset();
    mocks.approve.mockResolvedValue({
      session: richSession(false),
      proposal: {},
      one_time_api_key: "wave_sk_one_time_only",
    });
  });

  afterEach(async () => {
    cleanup();
    await act(async () => {
      await Promise.resolve();
    });
  });

  it("mounts at /agent, shows degraded state, and sends a message", async () => {
    window.history.pushState({}, "", "/agent");
    render(<App />);

    expect(
      await screen.findByRole(
        "heading",
        { name: "WAVE Agent" },
        { timeout: 15_000 },
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText(/降级模式/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "MCP 接入" })).toHaveAttribute(
      "href",
      "/workspace-settings/api#mcp-connect",
    );
    fireEvent.click(screen.getByRole("button", { name: /上下文/ }));
    expect(await screen.findByLabelText("WAVE Agent 工作区")).toHaveTextContent("Vision Workspace");
    expect(screen.queryByText("must-never-reach-browser")).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Escape" });

    fireEvent.change(screen.getByLabelText("聊天消息"), {
      target: { value: "分析当前项目" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => {
      expect(mocks.send).toHaveBeenCalledWith("分析当前项目");
      expect(window.location.pathname).toBe("/agent");
      expect(window.location.search).toBe("?session=created-session");
    });
  }, 20_000);

  it("renders Skill, tool, resource links, and switches history sessions", async () => {
    mocks.hookSession = richSession(false);
    window.history.pushState({}, "", "/agent?session=session-1");
    render(<App />);

    expect(await screen.findByText("Skill · wave-project-overview")).toBeInTheDocument();
    expect(
      screen.getByText("工具 · project_overview · succeeded"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /打开项目/ })).toHaveAttribute(
      "href",
      "/projects/detector?workspace=vision-ws",
    );

    fireEvent.click(screen.getAllByRole("button", { name: "对话历史" })[0]!);
    fireEvent.click(await screen.findByText("历史会话"));
    await waitFor(() => {
      expect(window.location.search).toBe("?session=history-session");
    });
  });

  it("hides raw pipeline config and opens a workflow artifact beside the chat", async () => {
    const session = richSession(false);
    session.pipeline_config = {
      dataset_id: "must-not-render",
      dsl: { nodes: [{ id: "raw-node" }], edges: [] },
    };
    session.messages = [
      {
        id: "assistant-workflow",
        role: "assistant",
        content: {
          text: "安全帽监控工作流已创建。",
          skill: "wave-build-workflow",
          tools: [{ name: "workflow_create", status: "succeeded" }],
          resources: [
            {
              kind: "workflow",
              id: "wf-1",
              label: "打开工作流草稿",
              url: "/workflows/agent-safety-monitoring",
            },
          ],
        },
      },
    ];
    mocks.hookSession = session;
    window.history.pushState({}, "", "/agent?session=session-1");
    render(<App />);

    expect(await screen.findByText("安全帽监控工作流已创建。")).toBeInTheDocument();
    expect(screen.getByTestId("agent-workflow-panel")).toHaveTextContent(
      "workflow:agent-safety-monitoring",
    );
    expect(screen.queryByText("流水线配置")).not.toBeInTheDocument();
    expect(screen.queryByText("must-not-render")).not.toBeInTheDocument();
    expect(screen.getByText("Skill · wave-build-workflow")).toBeInTheDocument();
    expect(
      screen.getByText("工具 · workflow_create · succeeded"),
    ).toBeInTheDocument();
  });

  it("approves and rejects proposals and shows deployment keys once", async () => {
    mocks.hookSession = richSession(true);
    window.history.pushState({}, "", "/agent?session=session-1");
    render(<App />);

    expect(await screen.findByText("需要您的批准")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "批准执行" }));
    expect(
      await screen.findByText("wave_sk_one_time_only"),
    ).toBeInTheDocument();
    expect(mocks.approve).toHaveBeenCalledWith(
      "session-1",
      "proposal-1",
      true,
    );

    fireEvent.click(screen.getByRole("button", { name: "拒绝" }));
    await waitFor(() => {
      expect(mocks.approve).toHaveBeenLastCalledWith(
        "session-1",
        "proposal-1",
        false,
      );
    });
  });

  it("redirects the /copilot compatibility route and preserves the session", async () => {
    window.history.pushState({}, "", "/copilot?session=session-1");
    render(<App />);
    await waitFor(() => {
      expect(window.location.pathname).toBe("/agent");
      expect(window.location.search).toBe("?session=session-1");
    });
  });

  it("shows Pangu deployment IDs and OpenAI-compatible models from status", async () => {
    window.history.pushState({}, "", "/agent");
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: /上下文/ }));
    const providerSelect = await screen.findByLabelText("WAVE Agent 模型厂商");
    fireEvent.click(providerSelect);
    expect(
      screen.getByRole("option", { name: "华为盘古 MaaS" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "OpenAI-compatible" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: "华为盘古 MaaS" }));
    expect(screen.getByLabelText("WAVE Agent 模型版本")).toHaveTextContent(
      "deployment-pangu-prod-v2",
    );

    fireEvent.click(providerSelect);
    fireEvent.click(screen.getByRole("option", { name: "OpenAI-compatible" }));
    expect(screen.getByLabelText("WAVE Agent 模型版本")).toHaveTextContent(
      "qwen-production",
    );
  });
});
