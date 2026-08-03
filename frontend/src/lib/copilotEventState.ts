import type {
  CopilotAnnotationState,
  CopilotPendingAction,
  CopilotSseEvent,
  CopilotVerification,
  AnnotationReadinessCheck,
} from "@/types/api";

const invalidEvent = (): CopilotSseEvent => ({
  type: "error",
  message: "Agent 事件格式无效",
  recoverable: true,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPendingAction = (value: unknown): value is CopilotPendingAction =>
  isRecord(value) && typeof value.id === "string" && typeof value.tool_name === "string";

/** Parse one SSE block while preserving the browser SSE data-line semantics. */
export function parseCopilotSseBlock(block: string): CopilotSseEvent | null {
  const lines = block.replace(/\r\n?/g, "\n").split("\n");
  let type = "message";
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith("event:")) type = line.slice(6).trim();
    if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
  }
  if (dataLines.length === 0) return null;

  let data: unknown;
  try {
    data = JSON.parse(dataLines.join("\n"));
  } catch {
    return invalidEvent();
  }
  if (!isRecord(data)) return invalidEvent();

  if (type === "context" && isRecord(data.scope)) return { type, scope: data.scope };
  if (type === "mission" && isRecord(data.mission)) {
    return {
      type,
      mission: data.mission,
      ...(Array.isArray(data.readiness) ? { readiness: data.readiness as AnnotationReadinessCheck[] } : {}),
    };
  }
  if (type === "action_proposed" && isRecord(data.action)) return { type, action: data.action };
  if (type === "approval_required" && isPendingAction(data.pending_action)) {
    return { type, pending_action: data.pending_action, ...(typeof data.summary === "string" ? { summary: data.summary } : {}) };
  }
  if (type === "clarification_required" && typeof data.question === "string") {
    return {
      type,
      question: data.question,
      ...(isPendingAction(data.pending_action) ? { pending_action: data.pending_action } : {}),
      ...(typeof data.expected_answer_field === "string" ? { expected_answer_field: data.expected_answer_field } : {}),
    };
  }
  if (type === "action_result" && isRecord(data.result)) return { type, result: data.result };
  if (type === "verification" && isRecord(data.verification) && typeof data.verification.verified === "boolean") {
    return { type, verification: data.verification as CopilotVerification };
  }
  if (type === "navigation") {
    const navigation = isRecord(data.navigation) ? data.navigation : data;
    if (typeof navigation.path === "string") {
      const value = { ...navigation };
      delete value.type;
      return { type, navigation: value as { path: string } };
    }
  }
  if (type === "error" && typeof data.message === "string") return { type, message: data.message, ...(typeof data.recoverable === "boolean" ? { recoverable: data.recoverable } : {}) };
  if (["message", "plan", "tool", "interrupt", "done"].includes(type)) return { type: type as "message" | "plan" | "tool" | "interrupt" | "done", ...data };
  return invalidEvent();
}

/** Apply one typed event without losing earlier mission facts or verification evidence. */
export function reduceCopilotEvent(
  previous: CopilotAnnotationState | null,
  event: CopilotSseEvent,
): CopilotAnnotationState | null {
  const state = previous ?? {};
  switch (event.type) {
    case "context":
      return { ...state, scope: event.scope };
    case "mission":
      return {
        ...state,
        mission: { ...(state.mission ?? {}), ...event.mission },
        readiness: event.readiness ?? state.readiness,
      };
    case "action_proposed":
      return { ...state, latest_action: event.action };
    case "approval_required":
      return { ...state, pending_action: event.pending_action };
    case "clarification_required":
      return event.pending_action ? { ...state, pending_action: event.pending_action } : state;
    case "verification":
      return {
        ...state,
        verification: {
          ...(state.verification ?? {}),
          ...event.verification,
          evidence: [...(state.verification?.evidence ?? []), ...(event.verification.evidence ?? [])],
        },
      };
    case "navigation":
      return { ...state, navigation: event.navigation };
    default:
      return previous;
  }
}
