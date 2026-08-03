import { useCallback, useMemo, useState } from "react";
import { approveCopilotAction } from "@/api/copilot";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import type { CopilotTurnContext } from "@/types/api";

export type AnnotationCopilotInput = {
  sessionId?: string | null;
  workspaceSlug?: string;
  projectSlug: string;
  datasetId?: string | null;
  batchId?: string;
  imageId?: string;
  hasUnsavedChanges: boolean;
  currentRoute: string;
};

const ANNOTATION_MISSION_GOAL = "Annotation Mission: assist with the current project annotation work.";

function annotationTurnContext(input: AnnotationCopilotInput): CopilotTurnContext {
  return {
    workspace_slug: input.workspaceSlug,
    project_slug: input.projectSlug,
    dataset_id: input.datasetId,
    batch_id: input.batchId,
    image_id: input.imageId,
    current_route: input.currentRoute,
    has_unsaved_changes: input.hasUnsavedChanges,
  };
}

/** Annotation-editor adapter: all transport and session identity remain in useCopilotSend. */
export function useAnnotationCopilot(input: AnnotationCopilotInput) {
  const sessionId = input.sessionId?.trim() || null;
  const {
    session,
    send,
    busy,
    error,
    annotationState,
    replaceSession,
    loadingSession,
    retryCurrentSessionLoad,
  } = useCopilotSend(sessionId);
  const [approvalBusy, setApprovalBusy] = useState(false);

  const sendAnnotationMessage = useCallback((message: string) => (
    send(message, {
      goal: ANNOTATION_MISSION_GOAL,
      context: annotationTurnContext(input),
    })
  ), [input, send]);

  const submitApproval = useCallback(async (
    approved: boolean,
    inputValue: { editedArguments?: Record<string, unknown>; comment?: string } | string | undefined,
  ) => {
    const pending = session?.pending_action;
    if (!session || !pending) return;
    setApprovalBusy(true);
    try {
      const result = typeof inputValue === "string"
        ? await approveCopilotAction(session.id, pending.id, { response: inputValue })
        : await approveCopilotAction(
            session.id,
            pending.id,
            approved
              ? { approved: true, ...inputValue }
              : { approved: false, ...(inputValue?.comment ? { comment: inputValue.comment } : {}) },
          );
      replaceSession(result.session);
    } finally {
      setApprovalBusy(false);
    }
  }, [replaceSession, session]);

  const openFullSessionHref = useMemo(() => {
    const id = session?.id ?? sessionId;
    return id ? `/copilot?session=${encodeURIComponent(id)}` : "/copilot";
  }, [session?.id, sessionId]);

  return {
    session,
    sendAnnotationMessage,
    busy,
    error,
    loadingSession,
    retrySessionLoad: retryCurrentSessionLoad,
    annotationState,
    openFullSessionHref,
    approvalBusy,
    approvePendingAction: (value: { editedArguments?: Record<string, unknown>; comment?: string }) => submitApproval(true, value),
    rejectPendingAction: (comment?: string) => submitApproval(false, { ...(comment ? { comment } : {}) }),
  };
}
