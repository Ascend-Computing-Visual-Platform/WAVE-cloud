import {
  api,
  apiErrorMessage,
  isMockEnabled,
  unwrapApi,
} from "@/api/client";
import type { ApiEnvelope } from "@/types/api";

export const AGENT_TOKEN_SCOPES = [
  "agent:read",
  "agent:write",
  "training:read",
  "training:create",
  "deployment:read",
  "deployment:create",
] as const;

export type AgentTokenScope = (typeof AGENT_TOKEN_SCOPES)[number];

export type AgentTokenItem = {
  id: string;
  workspace_id: number;
  label: string;
  prefix: string;
  scopes: AgentTokenScope[];
  created_at: string;
  expires_at?: string | null;
  revoked_at?: string | null;
  last_used_at?: string | null;
  active: boolean;
  token?: string;
  token_display?: "once";
};

const mockTokens: AgentTokenItem[] = [];

function mockPlaintext(): string {
  const suffix = crypto.randomUUID().replaceAll("-", "");
  return `wave_pat_mock_${suffix}`;
}

export async function listAgentTokens(
  workspace: string,
): Promise<AgentTokenItem[]> {
  if (isMockEnabled()) return [...mockTokens];
  try {
    const data = await unwrapApi(
      api.get<ApiEnvelope<{ items: AgentTokenItem[]; count: number }>>(
        "/agent/tokens",
        { params: { workspace } },
      ),
    );
    return data.items;
  } catch (caught: unknown) {
    throw new Error(apiErrorMessage(caught, "加载 WAVE Agent Token 失败"), {
      cause: caught,
    });
  }
}

export async function createAgentToken(
  workspace: string,
  payload: {
    label: string;
    scopes: AgentTokenScope[];
    expires_in_days: number | null;
  },
): Promise<AgentTokenItem> {
  if (isMockEnabled()) {
    const token = mockPlaintext();
    const item: AgentTokenItem = {
      id: crypto.randomUUID(),
      workspace_id: 1,
      label: payload.label,
      prefix: token.split("_").slice(0, 3).join("_"),
      scopes: payload.scopes,
      created_at: new Date().toISOString(),
      expires_at: payload.expires_in_days
        ? new Date(
            Date.now() + payload.expires_in_days * 86_400_000,
          ).toISOString()
        : null,
      active: true,
      token,
      token_display: "once",
    };
    mockTokens.unshift({ ...item, token: undefined, token_display: undefined });
    return item;
  }
  try {
    return await unwrapApi(
      api.post<ApiEnvelope<AgentTokenItem>>("/agent/tokens", {
        workspace,
        ...payload,
      }),
    );
  } catch (caught: unknown) {
    throw new Error(apiErrorMessage(caught, "创建 WAVE Agent Token 失败"), {
      cause: caught,
    });
  }
}

export async function rotateAgentToken(
  workspace: string,
  tokenId: string,
  expiresInDays: number | null = 90,
): Promise<AgentTokenItem> {
  if (isMockEnabled()) {
    const index = mockTokens.findIndex((item) => item.id === tokenId);
    if (index >= 0 && mockTokens[index]) {
      mockTokens[index] = {
        ...mockTokens[index],
        active: false,
        revoked_at: new Date().toISOString(),
      };
    }
    return createAgentToken(workspace, {
      label: mockTokens[index]?.label ?? "WAVE Agent",
      scopes: mockTokens[index]?.scopes ?? ["agent:read"],
      expires_in_days: expiresInDays,
    });
  }
  try {
    return await unwrapApi(
      api.post<ApiEnvelope<AgentTokenItem>>(
        `/agent/tokens/${encodeURIComponent(tokenId)}/rotate`,
        { workspace, expires_in_days: expiresInDays },
      ),
    );
  } catch (caught: unknown) {
    throw new Error(apiErrorMessage(caught, "轮换 WAVE Agent Token 失败"), {
      cause: caught,
    });
  }
}

export async function revokeAgentToken(
  workspace: string,
  tokenId: string,
): Promise<AgentTokenItem> {
  if (isMockEnabled()) {
    const index = mockTokens.findIndex((item) => item.id === tokenId);
    const row = mockTokens[index];
    if (!row) throw new Error("Token 不存在");
    const revoked = {
      ...row,
      active: false,
      revoked_at: new Date().toISOString(),
    };
    mockTokens[index] = revoked;
    return revoked;
  }
  try {
    return await unwrapApi(
      api.delete<ApiEnvelope<AgentTokenItem>>(
        `/agent/tokens/${encodeURIComponent(tokenId)}`,
        { params: { workspace } },
      ),
    );
  } catch (caught: unknown) {
    throw new Error(apiErrorMessage(caught, "撤销 WAVE Agent Token 失败"), {
      cause: caught,
    });
  }
}
