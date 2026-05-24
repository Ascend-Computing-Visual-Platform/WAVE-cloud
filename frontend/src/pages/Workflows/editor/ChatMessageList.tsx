import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/stores/chatStore";

const STARTER_EXAMPLES = [
  { icon: "fa-envelope", label: "Email me if >3 objects are detected" },
  { icon: "fa-font", label: "Show the number of detections on the image" },
  { icon: "fa-arrows-left-right", label: "Track and count detections crossing a line" },
  { icon: "fa-code", label: "Run this workflow in my React app" },
] as const;

const exampleButtonClass =
  "flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left text-[13px] text-foreground shadow-none transition-colors hover:bg-[var(--state-hover)] active:bg-[var(--menu-list-item-active-bg)] active:text-[var(--menu-list-item-active-fg)] active:[&_.example-icon]:bg-[var(--menu-list-item-active-fg)] active:[&_.example-icon]:text-[var(--menu-list-item-active-bg)]";

function LennyTalking({ className }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-purple-600 animate-bounce dark:bg-muted dark:text-primary",
          className,
        )}
        style={{ animationDuration: "1.5s" }}
      >
        <i className="far fa-sparkles text-xs" aria-hidden />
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
  const showExamples = messages.length === 0 && !busy;

  return (
    <div className="mx-auto flex min-h-full min-w-0 max-w-3xl flex-col pb-28">
      <div className="flex min-w-0 max-w-full flex-col gap-5 overflow-x-hidden px-4 py-8 md:px-6">
        {showExamples ? (
          <div className="flex w-full flex-col items-center py-8">
            <h3 className="mb-2 text-xl font-semibold text-gray-900 dark:text-foreground">
              What should we build?
            </h3>
            <p className="mb-8 text-[13px] text-gray-500 dark:text-muted-foreground">
              Try one of these examples to get started.
            </p>
            <div className="flex w-full max-w-sm flex-col gap-2">
              {STARTER_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  className={exampleButtonClass}
                  onClick={() => onExampleSelect(ex.label)}
                >
                  <div className="example-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground transition-colors">
                    <i className={`far ${ex.icon} text-sm`} aria-hidden />
                  </div>
                  <span className="flex-1 font-medium leading-snug">{ex.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((m) =>
              m.sender === "user" ? (
                <div key={m.id}>
                  <div className="group/message flex w-full min-w-0 max-w-full justify-end overflow-x-hidden">
                    <div className="flex min-w-0 max-w-[85%] flex-col items-end gap-1">
                      <div className="max-w-full whitespace-pre-wrap rounded-lg border border-gray-300 bg-gray-100 px-4 py-3 text-base text-gray-900 [overflow-wrap:anywhere] dark:border-border dark:bg-muted dark:text-foreground">
                        {m.content}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div key={m.id}>
                  <div className="group/message flex w-full min-w-0 max-w-full justify-start overflow-x-hidden">
                    <div className="flex min-w-0 max-w-[85%] flex-col gap-1">
                      <div className="prose prose-sm max-w-full whitespace-pre-wrap rounded-lg border border-gray-200 bg-white px-4 py-3 text-base text-gray-900 [overflow-wrap:anywhere] dark:border-border dark:bg-background dark:text-foreground dark:prose-invert">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                      </div>
                    </div>
                  </div>
                </div>
              ),
            )}

            {busy ? (
              <div className="flex items-center gap-2 py-1.5 text-sm text-gray-500 dark:text-muted-foreground">
                <LennyTalking />
                <span>Sniffing out bounding boxes</span>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
