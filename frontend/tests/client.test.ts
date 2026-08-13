import type { AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiEnvelope } from "@/types/api";
import { api, extractTierRequiredPayload, resolveApiBase, unwrapApi } from "@/api/client";
import { listDatasets } from "@/api/datasets";
import {
  invalidateWorkspaceListCache,
  listWorkspaces,
} from "@/api/workspaces";
import { listAutoDLInstances } from "@/api/trainStudio";

// 本地开发 .env（vite.config.ts envDir 指向仓库根）可能开启 VITE_USE_MOCK=true，
// 导致本文件测试 listDatasets 走 mock 分支而非 axios adapter。
// 这里强制关闭 mock，保证 adapter 层断言在任意环境都成立。
vi.mock("@/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/client")>();
  return { ...actual, isMockEnabled: () => false };
});

const originalAdapter = api.defaults.adapter;

describe("unwrapApi", () => {
  it("returns data when ok is true", async () => {
    const envelope: ApiEnvelope<{ id: number }> = { ok: true, data: { id: 1 } };
    const promise = Promise.resolve({ data: envelope } as AxiosResponse<
      ApiEnvelope<{ id: number }>
    >);
    await expect(unwrapApi(promise)).resolves.toEqual({ id: 1 });
  });

  it("throws when ok is false", async () => {
    const envelope: ApiEnvelope<null> = { ok: false, error: "bad request" };
    const promise = Promise.resolve({ data: envelope } as AxiosResponse<ApiEnvelope<null>>);
    await expect(unwrapApi(promise)).rejects.toThrow("bad request");
  });
});

describe("extractTierRequiredPayload", () => {
  it("returns payload for valid 402 TIER_REQUIRED", () => {
    const body = {
      code: "TIER_REQUIRED",
      data: {
        required: "business",
        current: "standard",
        upgrade_url: "/workspace-settings/plan",
      },
    };
    expect(extractTierRequiredPayload(402, body)).toEqual(body.data);
  });

  it("returns null for non-402 status", () => {
    expect(extractTierRequiredPayload(403, { code: "TIER_REQUIRED", data: {} })).toBeNull();
  });

  it("returns null when fields are missing", () => {
    expect(extractTierRequiredPayload(402, { code: "TIER_REQUIRED", data: {} })).toBeNull();
    expect(extractTierRequiredPayload(402, { code: "OTHER" })).toBeNull();
  });
});

describe("resolveApiBase", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns /api when VITE_API_BASE is unset", () => {
    vi.stubEnv("VITE_API_BASE", "");
    expect(resolveApiBase()).toBe("/api");
  });

  it("rewrites docker api host to /api in browser", () => {
    vi.stubEnv("VITE_API_BASE", "http://api:5000/api");
    expect(resolveApiBase()).toBe("/api");
  });

  it("passes through custom base URL", () => {
    vi.stubEnv("VITE_API_BASE", "https://api.example.com/v1");
    expect(resolveApiBase()).toBe("https://api.example.com/v1");
  });
});

describe("API collection paths", () => {
  const requestedUrls: Array<string | undefined> = [];

  beforeEach(() => {
    requestedUrls.length = 0;
    api.defaults.adapter = (config) => {
      requestedUrls.push(config.url);
      return Promise.resolve({
        config,
        data: { ok: true, data: [] },
        headers: {},
        status: 200,
        statusText: "OK",
      });
    };
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    invalidateWorkspaceListCache();
  });

  it("uses the backend canonical datasets path to avoid auth-dropping redirects", async () => {
    await expect(listDatasets()).resolves.toEqual([]);
    expect(requestedUrls).toEqual(["/datasets"]);
  });

  it("coalesces concurrent workspace list requests and supports invalidation", async () => {
    const first = listWorkspaces();
    const second = listWorkspaces();

    await expect(Promise.all([first, second])).resolves.toEqual([[], []]);
    expect(requestedUrls).toEqual(["/workspaces/"]);

    invalidateWorkspaceListCache();
    await expect(listWorkspaces()).resolves.toEqual([]);
    expect(requestedUrls).toEqual(["/workspaces/", "/workspaces/"]);
  });
});

describe("listAutoDLInstances", () => {
  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  it("returns the standardized WAVE array response", async () => {
    api.defaults.adapter = (config) => Promise.resolve({
      config,
      data: { ok: true, data: [{ uuid: "pro-standard" }] },
      headers: {},
      status: 200,
      statusText: "OK",
    });

    await expect(listAutoDLInstances()).resolves.toEqual([{ uuid: "pro-standard" }]);
  });

  it("accepts the legacy nested AutoDL response without crashing the page", async () => {
    api.defaults.adapter = (config) => Promise.resolve({
      config,
      data: {
        ok: true,
        data: { code: "Success", data: { list: [{ uuid: "pro-legacy" }] } },
      },
      headers: {},
      status: 200,
      statusText: "OK",
    });

    await expect(listAutoDLInstances()).resolves.toEqual([{ uuid: "pro-legacy" }]);
  });

  it("rejects malformed responses instead of leaking them into React state", async () => {
    api.defaults.adapter = (config) => Promise.resolve({
      config,
      data: { ok: true, data: { code: "Success", data: {} } },
      headers: {},
      status: 200,
      statusText: "OK",
    });

    await expect(listAutoDLInstances()).rejects.toThrow(
      "AutoDL instance list response is invalid",
    );
  });
});
