import { api, isMockEnabled, unwrapApi } from "@/api/client";
import type { ApiEnvelope } from "@/types/api";
import type {
  AgentChatRequest,
  AgentChatResponse,
  AgentProposalItem,
  AgentProposalSummary,
  AgentSessionDetail,
  AgentSessionItem,
  AgentStatusResponse,
} from "@/types/agent";

/** 审批提案状态，与后端 `agent_action_proposals.status` 一致 */
export type AgentProposalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "expired"
  | "executed"
  | "failed";

export type ProposalApproveResult = {
  proposal_id: string;
  status: AgentProposalStatus;
  execution_result?: unknown;
};

export type ProposalRejectResult = {
  proposal_id: string;
  status: AgentProposalStatus;
};

// ---------------------------------------------------------------------------
// Mock（VITE_USE_MOCK=true 时本地演示，不请求后端）
// ---------------------------------------------------------------------------

let mockSessionId = "mock-session-1";
const mockProposalsStore: AgentProposalItem[] = [];

function mockChat(req: AgentChatRequest): AgentChatResponse {
  if (!mockSessionId) mockSessionId = `mock-session-${Date.now()}`;
  const reply =
    req.message.includes("总览") || req.message.includes("概况")
      ? "**平台资源总览（Mock）**\n\n```json\n{\"datasets\": 1, \"training_jobs\": {\"total\": 2}}\n```"
      : "我是 WAVE Agent（Mock 模式）。可尝试发送「平台总览」「数据集」「训练任务」等。";
  return { session_id: req.session_id ?? mockSessionId, reply, proposals: [] };
}

function mockListProposals(status?: string): AgentProposalItem[] {
  if (!status) return [...mockProposalsStore];
  return mockProposalsStore.filter((p) => p.status === status);
}

// ---------------------------------------------------------------------------
// 对话
// ---------------------------------------------------------------------------

/** 发送一条消息并获取 Agent 回复（可附带算力目标与会话 ID） */
export async function agentChat(req: AgentChatRequest): Promise<AgentChatResponse> {
  if (isMockEnabled()) {
    return mockChat(req);
  }
  return unwrapApi(api.post<ApiEnvelope<AgentChatResponse>>("/agent/chat", req));
}

// ---------------------------------------------------------------------------
// 会话
// ---------------------------------------------------------------------------

export async function listAgentSessions(): Promise<AgentSessionItem[]> {
  if (isMockEnabled()) {
    return [
      {
        id: mockSessionId,
        compute_target_kind: "local",
        compute_target_id: "default",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];
  }
  return unwrapApi(api.get<ApiEnvelope<AgentSessionItem[]>>("/agent/sessions"));
}

export async function getAgentSession(sessionId: string): Promise<AgentSessionDetail> {
  if (isMockEnabled()) {
    return {
      id: sessionId,
      compute_target_kind: "local",
      compute_target_id: "default",
      title: "Mock Session",
      created_at: new Date().toISOString(),
      messages: [
        { role: "user", content: "列出数据集" },
        { role: "assistant", content: "**数据集列表（Mock）**\n\n```json\n[]\n```" },
      ],
    };
  }
  return unwrapApi(
    api.get<ApiEnvelope<AgentSessionDetail>>(`/agent/sessions/${sessionId}`),
  );
}

// ---------------------------------------------------------------------------
// 审批提案
// ---------------------------------------------------------------------------

export async function listAgentProposals(
  status?: AgentProposalStatus,
): Promise<AgentProposalItem[]> {
  if (isMockEnabled()) {
    return mockListProposals(status);
  }
  const params = status ? { status } : undefined;
  return unwrapApi(
    api.get<ApiEnvelope<AgentProposalItem[]>>("/agent/proposals", { params }),
  );
}

export async function getAgentProposal(
  proposalId: string,
): Promise<AgentProposalItem> {
  if (isMockEnabled()) {
    const found = mockProposalsStore.find((p) => p.id === proposalId);
    if (!found) throw new Error("提案不存在");
    return found;
  }
  return unwrapApi(
    api.get<ApiEnvelope<AgentProposalItem>>(`/agent/proposals/${proposalId}`),
  );
}

export async function approveProposal(
  proposalId: string,
): Promise<ProposalApproveResult> {
  if (isMockEnabled()) {
    const p = mockProposalsStore.find((x) => x.id === proposalId);
    if (!p) throw new Error("提案不存在");
    p.status = "executed";
    p.resolved_at = new Date().toISOString();
    return { proposal_id: proposalId, status: "executed" };
  }
  return unwrapApi(
    api.post<ApiEnvelope<ProposalApproveResult>>(
      `/agent/proposals/${proposalId}/approve`,
      {},
    ),
  );
}

export async function rejectProposal(
  proposalId: string,
  reason?: string,
): Promise<ProposalRejectResult> {
  if (isMockEnabled()) {
    const p = mockProposalsStore.find((x) => x.id === proposalId);
    if (!p) throw new Error("提案不存在");
    p.status = "rejected";
    p.resolved_at = new Date().toISOString();
    if (reason) p.execution_result_json = JSON.stringify({ rejection_reason: reason });
    return { proposal_id: proposalId, status: "rejected" };
  }
  return unwrapApi(
    api.post<ApiEnvelope<ProposalRejectResult>>(
      `/agent/proposals/${proposalId}/reject`,
      reason ? { reason } : {},
    ),
  );
}

// ---------------------------------------------------------------------------
// 健康检查
// ---------------------------------------------------------------------------

/** 无需登录；用于确认 Agent 模块与工具注册是否正常 */
export async function getAgentStatus(): Promise<AgentStatusResponse> {
  if (isMockEnabled()) {
    return {
      module: "wave-agent",
      version: "0.1.0-mock",
      tools: { total: 36, tier0_read: 22, tier1_low_risk: 7, tier2_sensitive: 7 },
    };
  }
  return unwrapApi(api.get<ApiEnvelope<AgentStatusResponse>>("/agent/status"));
}

/** 对话响应中的提案摘要（与列表项字段兼容） */
export type { AgentProposalSummary };
