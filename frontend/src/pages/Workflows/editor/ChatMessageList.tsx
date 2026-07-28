import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AgentAssistantMessage } from "@/components/agent/AgentAssistantMessage";
import { AgentUserBubble } from "@/components/agent/AgentUserBubble";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/stores/chatStore";

const STARTER_EXAMPLE_KEYS = [
  { icon: "fa-envelope", key: "starterExamples.emailOnDetections" },
  { icon: "fa-font", key: "starterExamples.showDetectionCount" },
  { icon: "fa-arrows-left-right", key: "starterExamples.trackCrossings" },
  { icon: "fa-code", key: "starterExamples.runInReact" },
] as const;

const exampleButtonClass =
  "flex w-full items-center gap-3 rounded-xl bg-[var(--surface-container)] px-4 py-3 text-left text-[13px] text-foreground shadow-none transition-colors hover:bg-[var(--state-hover)] active:bg-[var(--menu-list-item-active-bg)] active:text-[var(--menu-list-item-active-fg)] active:[&_.example-icon]:bg-[var(--menu-list-item-active-fg)] active:[&_.example-icon]:text-[var(--menu-list-item-active-bg)]";

function LennyTalking({ className }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded-full bg-muted text-purple-600 animate-bounce dark:bg-muted dark:text-primary",
          className,
        )}
        style={{ animationDuration: "1.5s" }}
      >
        <svg class="inline-block text-xs"" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>
      </span>
    );
  }

  return (
    <img
      src="/images/lenny-talking.png"
      alt=""
      className={cn("h-6 w-6 animate-bounce", className)}
      style={{ imageRendering: "pixelated", animationDuration: "1.5s" }}
      onError={() => setFailed(true)}
    />
  );
}

export function ChatMessageList({
  messages,
  busy,
  onExampleSelect,
}: {
  messages: ChatMessage[];
  busy: boolean;
  onExampleSelect: (text: string) => void;
}) {
  const { t } = useTranslation("workflows");
  const showExamples = messages.length === 0 && !busy;

  return (
    <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col pb-28">
      <div className="flex min-w-0 max-w-full flex-col gap-5 overflow-x-hidden px-4 py-8 md:px-6">
        {showExamples ? (
          <div className="flex w-full flex-col items-center py-8">
            <h3 className="mb-2 text-xl font-semibold text-foreground dark:text-foreground">
              {t("whatShouldWeBuild")}
            </h3>
            <p className="mb-8 text-[13px] text-muted-foreground dark:text-muted-foreground">
              {t("tryExamplesHint")}
            </p>
            <div className="flex w-full max-w-sm flex-col gap-2">
              {STARTER_EXAMPLE_KEYS.map((ex) => (
                <button
                  key={ex.key}
                  type="button"
                  className={exampleButtonClass}
                  onClick={() => onExampleSelect(t(ex.key))}
                >
                  <div className="example-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground transition-colors">
                    <i className={`far ${ex.icon} text-sm`} aria-hidden />
                  </div>
                  <span className="flex-1 font-medium leading-snug">{t(ex.key)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((m) =>
              m.sender === "user" ? (
                <AgentUserBubble key={m.id} text={m.content} />
              ) : (
                <AgentAssistantMessage key={m.id} text={m.content} />
              ),
            )}

            {busy ? (
              <div className="flex items-center gap-2 py-1.5 text-sm text-muted-foreground dark:text-muted-foreground">
                <LennyTalking />
                <span>{t("sniffingBoundingBoxes")}</span>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
