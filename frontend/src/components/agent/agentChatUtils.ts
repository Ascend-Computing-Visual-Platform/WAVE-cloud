import type { CopilotSessionDetail } from "@/types/api";
import type { AgentWorkflowArtifact } from "./AgentWorkflowPanel";

export function isAgentUserRole(role: string): boolean {
  return role === "user" || role === "human";
}

export function isAgentAssistantRole(role: string): boolean {
  return role === "assistant" || role === "model" || role === "ai";
}

export function estimateContextUsagePercent(messageCount: number, totalChars: number): number {
  if (messageCount === 0) return 1;
  return Math.min(99, Math.max(1, Math.round(totalChars / 8000 + messageCount * 0.5)));
}

function workflowSlugFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url, window.location.origin);
    const match = parsed.pathname.match(/\/workflows\/([^/?#]+)/);
    return match?.[1] ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export function findLatestWorkflowArtifact(
  session: CopilotSessionDetail | null,
): AgentWorkflowArtifact | null {
  const messages = session?.messages ?? [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const resources = messages[index]?.content.resources;
    if (!Array.isArray(resources)) continue;
    const workflow = resources.find(
      (resource) => resource.kind === "workflow" && typeof resource.url === "string",
    );
    if (!workflow) continue;
    const urlSlug = workflowSlugFromUrl(workflow.url);
    if (!urlSlug) continue;
    return {
      urlSlug,
      resourceUrl: workflow.url,
      label: workflow.label,
    };
  }
  return null;
}
