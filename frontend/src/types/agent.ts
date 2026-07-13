export type AgentChatRequest = {
  message: string;
  session_id?: string;
  compute_target_kind?: "local" | "cloud";
  compute_target_id?: string;
};

export type AgentChatResponse = {
  session_id: string;
  reply: string;
  proposals: AgentProposalSummary[];
};

export type AgentProposalSummary = {
  id: string;
  tool_name: string;
  summary: string;
  status: string;
  created_at?: string;
};

export type AgentProposalItem = {
  id: string;
  session_id: string;
  tool_name: string;
  risk_tier: number;
  target_kind?: string;
  target_id?: string;
  summary: string;
  status: "pending" | "approved" | "rejected" | "expired" | "executed" | "failed";
  created_at?: string;
  resolved_at?: string;
  resolved_by?: number;
  payload_json?: string;
  execution_result_json?: string;
};

export type AgentSessionItem = {
  id: string;
  title?: string;
  compute_target_kind?: string;
  compute_target_id?: string;
  created_at?: string;
  updated_at?: string;
};

export type AgentSessionDetail = AgentSessionItem & {
  messages: AgentMessage[];
};

export type AgentMessage = {
  role: "user" | "assistant" | "system";
  content: string;
  proposal_ids?: string[];
};

export type AgentStatusResponse = {
  module: string;
  version: string;
  tools: {
    total: number;
    tier0_read: number;
    tier1_low_risk: number;
    tier2_sensitive: number;
  };
};

export type ComputeTargetItem = {
  kind: "local" | "cloud";
  id: string;
  label: string;
  status: "online" | "offline" | "busy";
  capabilities?: Record<string, unknown>;
};
