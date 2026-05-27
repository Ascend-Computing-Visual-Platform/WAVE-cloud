import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

vi.mock("@/api/datasets", () => ({
  listDatasets: vi.fn(async () => []),
  createDataset: vi.fn(),
  uploadDatasetImage: vi.fn(),
}));

vi.mock("@/api/activity", () => ({
  listActivity: vi.fn(async () => []),
}));

vi.mock("@/api/copilot", () => ({
  createCopilotSession: vi.fn(),
  listCopilotSessions: vi.fn(async () => []),
  sendCopilotMessage: vi.fn(),
  streamCopilotMessage: vi.fn(),
}));

vi.mock("@/api/copilotHealth", () => ({
  isCopilotAvailable: vi.fn(async () => true),
}));

vi.mock("@/api/workspaces", () => ({
  createWorkspace: vi.fn(),
  getWorkspaceUsage: vi.fn(async () => ({
    workspace_id: "demo",
    used: 0,
    limit: 15,
    reset_at: "2026-05-27T00:00:00Z",
    reset_label: "monthly",
  })),
  listWorkspaces: vi.fn(async () => [
    { id: "demo", name: "Demo Workspace", slug: "demo", plan: "Free", member_count: 1 },
  ]),
}));

vi.mock("@/api/auth", () => ({
  login: vi.fn(async (username: string, password: string) => {
    if (username === "homeuser" && password === "password1") {
      return {
        access_token: "jwt-for-homeuser",
        user: {
          id: 1,
          username,
          display_name: "Home User",
          created_at: "2026-05-27T00:00:00Z",
        },
      };
    }
    throw new Error("用户名或密码错误");
  }),
  persistUserSession: vi.fn(
    (
      res: {
        access_token: string;
        user: { username: string; email?: string | null; avatar_url?: string | null };
      },
      authProvider?: string,
    ) => {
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
  ),
  register: vi.fn(),
  githubAuthorize: vi.fn(),
  wechatAuthorize: vi.fn(),
  huaweiConsumerAuthorize: vi.fn(),
  huaweiDemoLogin: vi.fn(),
  githubExchangeCode: vi.fn(),
  wechatExchangeCode: vi.fn(),
  huaweiConsumerExchangeCode: vi.fn(),
  huaweiExchangeCode: vi.fn(),
}));

vi.mock("@/socket/socketClient", () => ({
  connectSocket: vi.fn(),
  disconnectSocket: vi.fn(),
}));

describe("home login flow", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/");
  });

  it("redirects anonymous home visits to login and returns to home after login", async () => {
    render(<App />);

    expect(await screen.findByText("快捷登录")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");

    fireEvent.change(screen.getByLabelText("用户名"), {
      target: { value: "homeuser" },
    });
    fireEvent.change(screen.getByLabelText("安全密码"), {
      target: { value: "password1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "登录系统" }));

    await waitFor(() => {
      expect(localStorage.getItem("access_token")).toBe("jwt-for-homeuser");
      expect(window.location.pathname).toBe("/home");
    });
    expect(await screen.findByRole("heading", { name: /homeuser/ })).toBeInTheDocument();
  });
});
