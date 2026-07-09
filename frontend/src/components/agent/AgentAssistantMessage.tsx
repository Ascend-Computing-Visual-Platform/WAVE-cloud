import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { AgentMarkdown } from "./AgentMarkdown";
import { AgentMessageActions } from "./AgentMessageActions";

export function AgentAssistantMessage({
  text,
  reasoning,
  defaultReasoningOpen = false,
}: {
  text: string;
  reasoning?: string | null;
  defaultReasoningOpen?: boolean;
}) {
  const { t } = useTranslation("agent");
  const reasoningId = useId();
  const [reasoningOpen, setReasoningOpen] = useState(defaultReasoningOpen);
  const hasReasoning = Boolean(reasoning?.trim());
  const hasText = Boolean(text.trim());

  return (
    <div className="group/message flex w-full min-w-0 max-w-full items-start overflow-x-hidden">
      <div className="flex min-w-0 max-w-full flex-1 flex-col items-start gap-1">
        {hasReasoning ? (
          <div className="min-w-0 max-w-full">
            <button
              type="button"
              aria-expanded={reasoningOpen}
              aria-label={t("toggleReasoning")}
              aria-controls={reasoningId}
              className="flex items-center gap-1.5 rounded-[var(--radius-full)] px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-[var(--state-hover)] hover:text-foreground"
              onClick={() => setReasoningOpen((o) => !o)}
            >
              <i
                className={cn(
                  "fas fa-fw fa-chevron-down text-[8px] transition-transform",
                  !reasoningOpen && "-rotate-90",
                )}
                aria-hidden
              />
              {t("thoughtBriefly")}
            </button>
            {reasoningOpen ? (
              <div
                id={reasoningId}
                className="mt-1 mb-3 min-w-0 max-w-full overflow-hidden rounded-[var(--radius-md)] bg-[var(--surface-container-high)] px-3 py-2.5"
                role="region"
                aria-label={t("reasoningDetails")}
              >
                <AgentMarkdown tone="reasoning">{reasoning!}</AgentMarkdown>
              </div>
            ) : null}
          </div>
        ) : null}
        {hasText ? (
          <div className="w-full min-w-0 max-w-full break-words [overflow-wrap:anywhere]">
            <AgentMarkdown tone="body">{text}</AgentMarkdown>
          </div>
        ) : null}
        {hasText ? <AgentMessageActions text={text} /> : null}
      </div>
    </div>
  );
}
