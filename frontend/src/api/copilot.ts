import { api, isMockEnabled, resolveApiBase, unwrapApi } from "@/api/client";
import {
  mockCopilotApprove,
  mockCopilotMessage,
  mockCopilotSessions,
  mockCreateCopilotSession,
  mockGetCopilotSession,
} from "@/mocks/mockApi";
import type {
  ApiEnvelope,
  CopilotSessionDetail,
  CopilotSessionSummary,
} from "@/types/api";

const AGENT_BASE = "/agent";

export type WaveAgentSessionCreate = {
  workspace?: string;
  project?: string | number;
  provider?: "deepseek" | "pangu" | "openai_compatible";
  model?: string;
};

export type WaveAgentModelOption = {
  id: string;
  label: string;
  provider: string;
};

export type WaveAgentLlmStatus = {
  enabled: boolean;
  configured: boolean;
  configuration_state: "configured" | "incomplete";
  connectivity: "not_tested";
  provider: string;
  model: string;
  reason?: string | null;
  degraded_readonly_available: boolean;
  models: Record<string, WaveAgentModelOption[]>;
  providers: Array<{
    id: string;
    label: string;
    models: WaveAgentModelOption[];
    configured: boolean;
    configuration_state: "configured" | "incomplete";
    connectivity: "not_tested";
    reason?: string | null;
  }>;
};

export async function listCopilotSessions(): Promise<CopilotSessionSummary[]> {
  if (isMockEnabled()) {
    const res = await mockCopilotSessions();
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.get<ApiEnvelope<CopilotSessionSummary[]>>(`${AGENT_BASE}/sessions`),
  );
}

export async function createCopilotSession(
  goal?: string,
  options: WaveAgentSessionCreate = {},
): Promise<CopilotSessionDetail> {
  if (isMockEnabled()) {
    const res = await mockCreateCopilotSession(goal);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.post<ApiEnvelope<CopilotSessionDetail>>(`${AGENT_BASE}/sessions`, {
      goal: goal ?? "",
      ...options,
    }),
  );
}

export async function getCopilotSession(sessionId: string): Promise<CopilotSessionDetail> {
  if (isMockEnabled()) {
    const res = await mockGetCopilotSession(sessionId);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.get<ApiEnvelope<CopilotSessionDetail>>(
      `${AGENT_BASE}/sessions/${sessionId}`,
    ),
  );
}

export async function sendCopilotMessage(
  sessionId: string,
  content: string,
): Promise<{ status: string; events?: unknown[]; job_id?: string | null }> {
  if (isMockEnabled()) {
    const res = await mockCopilotMessage(sessionId, content);
    if (!res.ok) throw new Error(res.error);
    return res.data;
  }
  return unwrapApi(
    api.post<ApiEnvelope<{ status: string; events?: unknown[]; job_id?: string | null }>>(
      `${AGENT_BASE}/sessions/${sessionId}/messages`,
      { content },
    ),
  );
}

export async function approveCopilotAction(
  sessionId: string,
  actionId: string,
  approved: boolean,
  comment?: string,
): Promise<{
  session: CopilotSessionDetail;
  proposal: Record<string, unknown>;
  one_time_api_key?: string | null;
}> {
  if (isMockEnabled()) {
    const res = await mockCopilotApprove(sessionId, actionId, approved);
    if (!res.ok) throw new Error(res.error);
    return { ...res.data, proposal: {} };
  }
  return unwrapApi(
    api.post<ApiEnvelope<{
      session: CopilotSessionDetail;
      proposal: Record<string, unknown>;
      one_time_api_key?: string | null;
    }>>(
      `${AGENT_BASE}/sessions/${sessionId}/approve`,
      { action_id: actionId, approved, comment },
    ),
  );
}

export async function renameCopilotSession(sessionId: string, goalText: string): Promise<CopilotSessionSummary> {
  if (isMockEnabled()) {
    return { id: sessionId, status: "active", goal_text: goalText, updated_at: new Date().toISOString() };
  }
  return unwrapApi(
    api.patch<ApiEnvelope<CopilotSessionSummary>>(
      `${AGENT_BASE}/sessions/${sessionId}`,
      { goal_text: goalText },
    ),
  );
}

export async function deleteCopilotSession(sessionId: string): Promise<void> {
  if (isMockEnabled()) {
    return;
  }
  await unwrapApi(
    api.delete<ApiEnvelope<{ deleted: true }>>(
      `${AGENT_BASE}/sessions/${sessionId}`,
    ),
  );
}

export function streamCopilotMessage(
  sessionId: string,
  content: string,
  onEvent: (type: string, data: Record<string, unknown>) => void,
  onDone: (completion?: "completed" | "aborted") => void,
  onError: (err: Error) => void,
): () => void {
  if (isMockEnabled()) {
    let aborted = false;
    const timers: number[] = [];
    const createsWorkflow = /工作流|workflow/i.test(content);
    const later = (delay: number, callback: () => void) => {
      timers.push(window.setTimeout(() => {
        if (!aborted) callback();
      }, delay));
    };
    if (createsWorkflow) {
      later(80, () => onEvent("skill_selected", { skill: "wave-build-workflow" }));
      later(180, () => onEvent("tool_started", { tool: "workflow_create" }));
    }
    later(320, () => {
      void mockCopilotMessage(sessionId, content)
        .then(() => {
          if (aborted) return;
          if (createsWorkflow) {
            onEvent("tool_result", { tool: "workflow_create" });
          }
          onDone("completed");
        })
        .catch((error: unknown) => {
          if (!aborted) onError(error instanceof Error ? error : new Error(String(error)));
        });
    });
    return () => {
      aborted = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      onDone("aborted");
    };
  }

  const base = resolveApiBase();
  const token = localStorage.getItem("access_token");
  const controller = new AbortController();
  let settled = false;

  const finish = (completion: "completed" | "aborted") => {
    if (settled) return;
    settled = true;
    onDone(completion);
  };

  const emitBlock = (block: string): boolean => {
    const lines = block.split(/\r?\n/);
    let eventType = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) eventType = line.slice(6).trim();
      if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    if (dataLines.length) {
      const dataText = dataLines.join("\n");
      try {
        onEvent(eventType, JSON.parse(dataText) as Record<string, unknown>);
      } catch {
        onEvent(eventType, { raw: dataText });
      }
    }
    if (eventType === "done") {
      finish("completed");
      return true;
    }
    return false;
  };

  void (async () => {
    try {
      const res = await fetch(`${base}${AGENT_BASE}/sessions/${sessionId}/messages/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ content }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      const reader = res.body?.getReader();
      if (!reader) throw new Error("无响应流");

      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? "";
        for (const block of parts) {
          if (emitBlock(block)) {
            await reader.cancel();
            return;
          }
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) emitBlock(buffer);
      finish("completed");
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        finish("aborted");
      } else if (!settled) {
        settled = true;
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  })();

  return () => {
    controller.abort();
    finish("aborted");
  };
}

export async function getCopilotLlmStatus(): Promise<WaveAgentLlmStatus> {
  return unwrapApi(
    api.get<ApiEnvelope<WaveAgentLlmStatus>>(`${AGENT_BASE}/llm/status`),
  );
}

export async function getWaveAgentModels(): Promise<
  Record<string, WaveAgentModelOption[]>
> {
  return unwrapApi(
    api.get<ApiEnvelope<Record<string, WaveAgentModelOption[]>>>(
      `${AGENT_BASE}/llm/models`,
    ),
  );
}

export async function testCopilotLlmConnection(provider?: string, model?: string): Promise<Record<string, unknown>> {
  return unwrapApi(
    api.post<ApiEnvelope<Record<string, unknown>>>(`${AGENT_BASE}/llm/test`, {
      provider,
      model,
    }),
  );
}

// ---------------------------------------------------------------------------
// Agent 会话流 / 一次性对话（接口层对齐）
// ---------------------------------------------------------------------------

export async function agentChat(message: string, workspaceSlug?: string) {
  return unwrapApi(
    api.post<ApiEnvelope<unknown>>(`${AGENT_BASE}/chat`, {
      message,
      ...(workspaceSlug ? { workspace_slug: workspaceSlug } : {}),
    }),
  );
}
