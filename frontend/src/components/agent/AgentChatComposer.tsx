import { useEffect, useRef } from "react";
import { PRODUCT_NAME } from "@/brand";
import { Button } from "@/components/ui/button";

export function AgentChatComposer({
  value,
  onChange,
  onSend,
  onStop,
  busy,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop?: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !busy && !disabled;

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "24px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  return (
    <div className="absolute bottom-0 left-0 right-0 z-20">
      <div className="h-4 bg-gradient-to-t from-white to-transparent dark:from-background" />
      <div className="bg-white dark:bg-background">
        <div className="mx-auto w-full max-w-[742px]">
          <div className="flex flex-col px-4 pb-4 md:px-6 md:pb-8">
            <div className="w-full rounded-lg border border-gray-200 bg-white transition-all focus-within:border-purple-300 focus-within:ring-4 focus-within:ring-purple-100 dark:border-border dark:bg-background dark:focus-within:border-primary dark:focus-within:ring-primary/20">
              <div className="flex flex-col gap-3 p-4">
                <div className="relative">
                  <textarea
                    ref={taRef}
                    rows={1}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label="对话消息"
                    placeholder="Enter text..."
                    disabled={disabled || (busy && !onStop)}
                    className="relative w-full resize-none border-none bg-transparent p-0 font-sans text-base text-gray-900 placeholder:font-light placeholder:text-gray-400 focus:outline-none focus:ring-0 dark:text-foreground dark:placeholder:text-muted-foreground"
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
                    <span className="inline-flex h-6 items-center gap-1 rounded-full border border-transparent bg-gray-100 px-2 pl-0.5 text-[11px] font-medium text-gray-700 dark:bg-muted dark:text-foreground">
                      <i className="far fa-bolt text-[11px]" aria-hidden />
                      Agent
                      <i className="far fa-chevron-down scale-75 opacity-75" aria-hidden />
                    </span>
                    <span className="hidden text-[10px] text-muted-foreground sm:inline">
                      {PRODUCT_NAME}
                    </span>
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    {busy && onStop ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon-sm"
                        aria-label="停止生成"
                        onClick={onStop}
                      >
                        <i className="fas fa-stop" aria-hidden />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="icon-sm"
                        disabled={!canSend}
                        aria-label="发送消息"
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
