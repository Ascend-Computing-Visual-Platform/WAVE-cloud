import { useTranslation } from "react-i18next";
import { ConversationContextRing } from "@/components/agent/ConversationContextRing";
import { estimateContextUsagePercent } from "@/components/agent/agentChatUtils";
import { Button } from "@/components/ui/button";
import { useEffect, useRef } from "react";

export function HomeComposer({
  value,
  onChange,
  onSend,
  busy,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation("workflows");
  const taRef = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !busy && !disabled;
  const usage = estimateContextUsagePercent(0, value.length);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "24px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  return (
    <div className="relative z-10 w-full max-w-[742px]">
      <div className="w-full rounded-lg border border-gray-200 bg-white transition-all focus-within:border-purple-300 focus-within:ring-4 focus-within:ring-purple-100 dark:border-[var(--outline-variant)] dark:bg-background dark:focus-within:border-primary dark:focus-within:ring-primary/20">
        <div className="flex flex-col gap-3 p-4">
          <textarea
            ref={taRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label={t("chatMessage")}
            placeholder={t("enterText")}
            disabled={disabled || busy}
            className="relative w-full resize-none border-none bg-transparent p-0 font-sans text-base text-foreground placeholder:font-light placeholder:text-muted-foreground focus:outline-none focus:ring-0 dark:text-foreground dark:placeholder:text-muted-foreground"
            style={{ minHeight: 24, maxHeight: 200 }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (canSend) onSend();
              }
            }}
          />
          <div className="flex items-center">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-6 items-center gap-1 rounded-full border border-transparent bg-muted px-2 pl-0.5 text-[11px] font-medium text-foreground dark:bg-muted dark:text-foreground">
                <i className="far fa-bolt text-[11px]" aria-hidden />
                Agent
                <i className="far fa-chevron-down scale-75 opacity-75" aria-hidden />
              </span>
              <ConversationContextRing
                percent={usage}
                className="inline-flex h-6 cursor-default items-center justify-center"
              />
            </div>
            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                size="icon-sm"
                className="rounded-full shadow-none"
                disabled={!canSend}
                aria-label={t("sendMessage")}
                onClick={onSend}
              >
                <i className="fas fa-arrow-up" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
