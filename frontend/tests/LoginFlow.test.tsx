import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

vi.mock("@/api/datasets", () => ({
  listDatasets: vi.fn(() => Promise.resolve([])),
  createDataset: vi.fn(),
  uploadDatasetImage: vi.fn(),
}));

vi.mock("@/api/copilotHealth", () => ({
  isCopilotAvailable: vi.fn(() => Promise.resolve(false)),
}));

vi.mock("@/api/copilot", () => ({
  createCopilotSession: vi.fn(),
  listCopilotSessions: vi.fn(() => Promise.resolve([])),
  sendCopilotMessage: vi.fn(),
  streamCopilotMessage: vi.fn(),
}));

vi.mock("@/api/activity", () => ({
  listActivity: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/api/workspaces", () => ({
  listWorkspaces: vi.fn(() => Promise.resolve([])),
  createWorkspace: vi.fn(),
  getWorkspaceUsage: vi.fn(() =>
    Promise.resolve({
      workspace_id: "ws-test",
      used: 0,
      limit: 15,
      reset_label: "每月 1 日重置",
    }),
  ),
}));

vi.mock("@/hooks/useCopilotSend", () => ({
  useCopilotSend: vi.fn(() => ({
    busy: false,
    error: null,
    startConversation: vi.fn(() => Promise.resolve(null)),
  })),
}));

vi.mock("@/api/auth", () => ({
  persistUserSession(
    res: { access_token: string; user: { username: string; avatar_url?: string; email?: string } },
    authProvider?: string,
  ) {
    localStorage.setItem("access_token", res.access_token);
    localStorage.setItem("username", res.user.username);
    if (authProvider) {
      localStorage.setItem("auth_provider", authProvider);
    }
    if (res.user.avatar_url) {
      localStorage.setItem("avatar_url", res.user.avatar_url);
    } else {
      localStorage.removeItem("avatar_url");
    }
    const email = res.user.email ?? res.user.username;
    if (email.includes("@")) {
      localStorage.setItem("user_email", email);
    } else {
      localStorage.removeItem("user_email");
    }
  },
  login: vi.fn((username: string, password: string) => {
    if (username === "homeuser" && password === "password1") {
      return Promise.resolve({
        access_token: "jwt-for-homeuser",
        user: {
          id: 1,
          username,
          display_name: "Home User",
          created_at: "2026-05-27T00:00:00Z",
        },
      });
    }
    return Promise.reject(new Error("用户名或密码错误"));
  }),
  register: vi.fn(),
  getMe: vi.fn(),
  huaweiAuthorize: vi.fn(),
  huaweiExchangeCode: vi.fn(),
  huaweiDemoLogin: vi.fn(),
  githubAuthorize: vi.fn(),
  wechatAuthorize: vi.fn(),
  huaweiConsumerAuthorize: vi.fn(),
  getAuthProviders: vi.fn(() =>
    Promise.resolve({
      password: true,
      test_account: false,
      github: true,
      wechat: true,
      wechat_native: false,
      huawei_consumer: true,
    }),
  ),
  testLogin: vi.fn(() =>
    Promise.resolve({
      access_token: "test-token",
      user: { username: "tester" },
    }),
  ),
  exchangeOAuthGrant: vi.fn(),
  verifyAndConsumeOAuthFlow: vi.fn(),
}));

vi.mock("@/socket/socketClient", () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
}));

describe("home login flow", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("wave.privacy-consent", JSON.stringify({ policyVersion: "2026-08-03-v3", consentedAt: "2026-08-08T00:00:00.000Z" }));
    window.history.pushState({}, "", "/");
  });

  afterEach(async () => {
    cleanup();
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });
  });

  it("redirects anonymous home visits to login and returns home after login", async () => {
    const { unmount } = render(<App />);

    expect(await screen.findByRole("heading", { name: "登录" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");

    fireEvent.change(screen.getByLabelText("用户名"), {
      target: { value: "homeuser" },
    });
    fireEvent.change(screen.getByLabelText("安全密码"), {
      target: { value: "password1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "登录" }));

    await waitFor(() => {
      expect(localStorage.getItem("access_token")).toBe("jwt-for-homeuser");
      expect(localStorage.getItem("username")).toBe("homeuser");
      expect(window.location.pathname).toBe("/home");
    });
    expect(
      await screen.findByRole("link", { name: /配置 MCP/ }),
    ).toHaveAttribute(
      "href",
      "/workspace-settings/api#mcp-connect",
    );

    unmount();
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });
  });
});
