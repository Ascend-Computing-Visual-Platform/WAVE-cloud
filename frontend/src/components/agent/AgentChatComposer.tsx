import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ConversationContextRing } from "./ConversationContextRing";
import { estimateContextUsagePercent } from "./agentChatUtils";

export function AgentChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  busy,
  disabled,
  placeholder,
  contextPercent,
  messageCount = 0,
  totalChars = 0,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop?: () => void;
  busy?: boolean;
  disabled?: boolean;
  placeholder?: string;
  contextPercent?: number;
  messageCount?: number;
  totalChars?: number;
}) {
  const { t } = useTranslation("agent");
  const { t: tn } = useTranslation("nav");
  const taRef = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !busy && !disabled;
  const usage =
    contextPercent ?? estimateContextUsagePercent(messageCount, totalChars + value.length);
  const resolvedPlaceholder = placeholder ?? t("placeholder");

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "24px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  return (
    <div className="absolute bottom-0 left-0 right-0 z-20">
      <div className="h-4 bg-gradient-to-t from-background to-transparent" />
      <div className="bg-background">
        <div className="mx-auto w-full max-w-[742px]">
          <div className="flex flex-col px-4 pb-4 md:px-6 md:pb-8">
            <div className="w-full rounded-lg border border-border bg-background transition-all focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20">
              <div className="flex flex-col gap-3 p-4">
                <div className="relative">
                  <textarea
                    ref={taRef}
                    rows={1}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label={t("chatMessage")}
                    placeholder={resolvedPlaceholder}
                    disabled={disabled || (busy && !onStop)}
                    className="relative w-full resize-none border-none bg-transparent p-0 font-sans text-base text-foreground placeholder:font-light placeholder:text-muted-foreground focus:outline-none focus:ring-0"
                    style={{ minHeight: 24, maxHeight: 200 }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (busy && onStop) onStop();
                        else if (canSend) onSend();
                      }
                    }}
                  />
                </div>
                <div className="flex items-center">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="inline-flex h-6 items-center justify-between gap-1 rounded-full border border-transparent bg-muted px-2 pl-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted/80"
                    >
                      <span className="flex items-center gap-1 pl-0.5">
                        <i className="far fa-bolt text-[11px]" aria-hidden />
                        <span>{tn("agent")}</span>
                      </span>
                      <i className="far fa-chevron-down scale-75 opacity-75" aria-hidden />
                    </button>
                    <ConversationContextRing
                      percent={usage}
                      className="inline-flex h-6 cursor-default items-center justify-center"
                    />
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    {busy && onStop ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon-sm"
                        className="rounded-full"
                        aria-label={t("stopGenerating")}
                        onClick={onStop}
                      >
                        <i className="fas fa-stop" aria-hidden />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="icon-sm"
                        className="rounded-full shadow-none"
                        disabled={!canSend}
                        aria-label={t("sendMessage")}
                        title={t("sendMessage")}
                        onClick={onSend}
                      >
                        <i className="fas fa-arrow-up" aria-hidden />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
