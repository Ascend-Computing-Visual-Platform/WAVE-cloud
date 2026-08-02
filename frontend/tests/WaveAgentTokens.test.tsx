import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceApiKeysTab } from "@/pages/WorkspaceSettings/WorkspaceApiKeysTab";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  list: vi.fn(),
  revoke: vi.fn(),
  rotate: vi.fn(),
}));

vi.mock("@/components/shell/workspaceActiveStorage", () => ({
  getActiveWorkspaceId: vi.fn(() => "vision-ws"),
}));

vi.mock("@/api/workspaces", () => ({
  getWorkspace: vi.fn(() =>
    Promise.resolve({
      id: "1",
      slug: "vision-ws",
      name: "Vision Workspace",
      plan: "standard",
      member_count: 1,
    }),
  ),
}));

vi.mock("@/api/agentTokens", async () => {
  const actual = await vi.importActual<typeof import("@/api/agentTokens")>(
    "@/api/agentTokens",
  );
  return {
    ...actual,
    createAgentToken: (...args: unknown[]) =>
      mocks.create(...args) as Promise<unknown>,
    listAgentTokens: (...args: unknown[]) =>
      mocks.list(...args) as Promise<unknown>,
    revokeAgentToken: (...args: unknown[]) =>
      mocks.revoke(...args) as Promise<unknown>,
    rotateAgentToken: (...args: unknown[]) =>
      mocks.rotate(...args) as Promise<unknown>,
  };
});

const listedToken = {
  id: "token-1",
  workspace_id: 1,
  label: "Codex",
  prefix: "wave_pat_abcd1234",
  scopes: ["agent:read", "training:read"],
  created_at: "2026-07-29T00:00:00Z",
  expires_at: "2026-10-27T00:00:00Z",
  revoked_at: null,
  last_used_at: null,
  active: true,
};

describe("WAVE Agent PAT settings", () => {
  beforeEach(() => {
    mocks.list.mockReset();
    mocks.create.mockReset();
    mocks.revoke.mockReset();
    mocks.rotate.mockReset();
    mocks.list.mockResolvedValue([listedToken]);
    mocks.create.mockResolvedValue({
      ...listedToken,
      id: "token-new",
      label: "Codex / Claude / Cursor",
      prefix: "wave_pat_new12345",
      token: "wave_pat_new12345_one_time_secret",
      token_display: "once",
    });
    mocks.revoke.mockResolvedValue({
      ...listedToken,
      active: false,
      revoked_at: "2026-07-29T01:00:00Z",
    });
    mocks.rotate.mockResolvedValue({
      ...listedToken,
      id: "token-rotated",
      token: "wave_pat_rotated_one_time_secret",
      token_display: "once",
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows a concise MCP setup guide with copyable connection details", async () => {
    render(<WorkspaceApiKeysTab />);

    expect(await screen.findByText("MCP 快速接入")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "创建 Token", level: 4 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "安装客户端", level: 4 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "配置连接", level: 4 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "复制 MCP 地址" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "复制安装命令" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "复制 Token 变量" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/WAVE_AGENT_TOKEN=/)).toBeInTheDocument();
    expect(screen.queryByText(/WAVE_MCP_URL=/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "创建接入 Token" }),
    ).toHaveAttribute("href", "#create-agent-token");
  });

  it("creates a scoped token, displays plaintext once, and never stores it in rows", async () => {
    render(<WorkspaceApiKeysTab />);
    expect(await screen.findByText("Codex")).toBeInTheDocument();
    expect(screen.getByText(/wave_pat_abcd1234/)).toBeInTheDocument();
    expect(
      screen.queryByText("wave_pat_new12345_one_time_secret"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "创建 Token" }));
    expect(
      await screen.findByText("wave_pat_new12345_one_time_secret"),
    ).toBeInTheDocument();
    expect(mocks.create).toHaveBeenCalledWith(
      "vision-ws",
      expect.objectContaining({
        scopes: [
          "agent:read",
          "training:read",
          "deployment:read",
        ],
        expires_in_days: 90,
      }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "我已安全保存，隐藏 Token" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByText("wave_pat_new12345_one_time_secret"),
      ).not.toBeInTheDocument();
    });
  });

  it("revokes an exact token after confirmation", async () => {
    render(<WorkspaceApiKeysTab />);
    await screen.findByText("Codex");
    fireEvent.click(screen.getByRole("button", { name: "撤销" }));
    await waitFor(() => {
      expect(window.confirm).toHaveBeenCalledWith(
        expect.stringContaining("Codex"),
      );
      expect(mocks.revoke).toHaveBeenCalledWith("vision-ws", "token-1");
    });
  });
});
