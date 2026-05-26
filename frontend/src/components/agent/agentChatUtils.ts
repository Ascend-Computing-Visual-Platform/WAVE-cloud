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
