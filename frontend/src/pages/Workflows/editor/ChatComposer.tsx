import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const TEXTAREA_MIN_HEIGHT = 24;
const TEXTAREA_MAX_HEIGHT = 160;

export function ChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  busy,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop?: () => void;
  busy: boolean;
  placeholder: string;
}) {
  const { t } = useTranslation("workflows");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !busy;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!value.trim()) {
      el.style.height = `${TEXTAREA_MIN_HEIGHT}px`;
      return;
    }
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, TEXTAREA_MAX_HEIGHT)}px`;
  }, [value]);

  return (
    <div className="absolute bottom-0 left-0 right-0 z-20">
      <div className="h-4 bg-gradient-to-t from-white to-transparent dark:from-background" />
      <div className="bg-card dark:bg-background">
        <div className="mx-auto w-full max-w-[742px]">
          <div className="flex flex-col px-4 pb-4 md:px-6 md:pb-8">
            <div className="w-full rounded-lg border border-gray-200 bg-white transition-all focus-within:border-purple-300 focus-within:ring-4 focus-within:ring-purple-100 dark:border-[var(--outline-variant)] dark:bg-background dark:focus-within:border-primary dark:focus-within:ring-primary/20">
              <div className="flex flex-col gap-3 p-4">
                <div className="relative">
                  <textarea
                    ref={textareaRef}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    aria-label={t("chatMessage")}
                    rows={1}
                    disabled={busy && !onStop}
                    className="relative w-full resize-none overflow-hidden border-none bg-transparent p-0 font-sans text-base leading-normal text-foreground placeholder:font-light placeholder:text-muted-foreground focus:outline-none focus:ring-0 dark:text-foreground dark:placeholder:text-muted-foreground"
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
                      className="inline-flex h-6 items-center justify-between gap-1 rounded-full border border-transparent bg-muted px-2 pl-0.5 text-foreground transition-colors hover:bg-muted dark:bg-muted dark:text-foreground dark:hover:bg-muted/80"
                      onClick={() => toast.info(t("agentModeHint"))}
                    >
                      <span className="flex items-center gap-1 pl-0.5">
                        <i className="far fa-bolt text-[11px]" aria-hidden />
                        <span className="text-[11px] font-medium">{t("agent")}</span>
                      </span>
                      <i className="far fa-chevron-down scale-75 opacity-75" aria-hidden />
                    </button>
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
