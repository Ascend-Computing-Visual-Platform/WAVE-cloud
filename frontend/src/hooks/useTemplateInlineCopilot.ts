import { useCallback, useEffect, useMemo } from "react";
import { isMockEnabled } from "@/api/client";
import { getCopilotSession } from "@/api/copilot";
import { isCopilotAvailable } from "@/api/copilotHealth";
import { useCopilotSend } from "@/hooks/useCopilotSend";
import {
  buildTemplateCopilotUserMessage,
  extractTemplateXmlFromText,
  fallbackTemplateXmlFromPrompt,
  lastAssistantMessageText,
  TEMPLATE_COPILOT_GOAL,
  templateCopilotSessionStorageKey,
} from "@/lib/templateCopilot";

export function useTemplateInlineCopilot({
  workspaceSlug,
  projectSlug,
  currentXml,
  onApplyXml,
}: {
  workspaceSlug?: string;
  projectSlug?: string;
  currentXml: string;
  onApplyXml: (xml: string) => void;
}) {
  const storageKey = templateCopilotSessionStorageKey(workspaceSlug, projectSlug);
  const storedSessionId =
    typeof sessionStorage !== "undefined" ? sessionStorage.getItem(storageKey) : null;

  const { session, send, busy, error, setError, refresh } = useCopilotSend(storedSessionId);

  useEffect(() => {
    if (!session?.id) return;
    sessionStorage.setItem(storageKey, session.id);
  }, [session?.id, storageKey]);

  const submitPrompt = useCallback(
    async (prompt: string) => {
      const trimmed = prompt.trim();
      if (!trimmed) return;

      setError(undefined);
      const available = await isCopilotAvailable();
      if (!available) {
        setError("Copilot 未启用，无法保存到 Agent 对话记录");
        throw new Error("Copilot 未启用");
      }

      const message = buildTemplateCopilotUserMessage(trimmed, currentXml);
      const sessionId = await send(message, {
        stream: !isMockEnabled(),
        goal: TEMPLATE_COPILOT_GOAL,
      });

      if (!sessionId) {
        throw new Error("发送失败");
      }

      const updated = await getCopilotSession(sessionId);
      await refresh(sessionId);

      const assistantText = lastAssistantMessageText(updated);
      const xml =
        extractTemplateXmlFromText(assistantText) ?? fallbackTemplateXmlFromPrompt(trimmed);
      onApplyXml(xml);
    },
    [currentXml, onApplyXml, refresh, send, setError],
  );

  const sessionId = session?.id ?? storedSessionId;

  const agentHistoryHref = useMemo(
    () => (sessionId ? `/copilot?session=${encodeURIComponent(sessionId)}` : "/copilot"),
    [sessionId],
  );

  return {
    submitPrompt,
    busy,
    error,
    sessionId,
    agentHistoryHref,
  };
}
