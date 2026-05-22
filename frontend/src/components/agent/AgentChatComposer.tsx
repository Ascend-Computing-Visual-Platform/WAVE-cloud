import { useEffect, useRef } from "react";
import { PRODUCT_NAME } from "@/brand";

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
      <div className="h-4 bg-gradient-to-t from-white to-transparent" />
      <div className="bg-background">
        <div className="mx-auto w-full max-w-[742px]">
          <div className="flex flex-col px-4 pb-4 md:px-6 md:pb-8">
            <div className="w-full rounded-lg border border-border bg-background transition-all focus-within:border-purple-300 focus-within:ring-4 focus-within:ring-purple-100">
              <div className="flex flex-col gap-3 p-4">
                <div className="relative">
                  <textarea
                    ref={taRef}
                    rows={1}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    aria-label="对话消息"
                    placeholder="输入消息…"
                    disabled={disabled || (busy && !onStop)}
                    className="relative w-full resize-none border-none bg-transparent p-0 font-sans text-base text-foreground placeholder:font-light placeholder:text-muted-foreground focus:outline-none focus:ring-0"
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
                    <div className="btn2 xxsmall !h-6 !gap-1 !rounded-full !border-transparent !bg-muted !px-2 !text-foreground">
                      <i className="far fa-bolt text-[11px]" aria-hidden />
                      <span className="text-[11px] font-medium">Agent</span>
                      <i className="far fa-chevron-down scale-75 opacity-75" aria-hidden />
                    </div>
                    <span className="hidden text-[10px] text-muted-foreground sm:inline">
                      {PRODUCT_NAME}
                    </span>
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    {busy && onStop ? (
                      <button
                        type="button"
                        className="btn2 small danger circle relative"
                        aria-label="停止生成"
                        onClick={onStop}
                      >
                        <i className="fas fa-stop" aria-hidden />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn2 small primary circle relative"
                        disabled={!canSend}
                        aria-label="发送消息"
                        onClick={onSend}
                      >
                        <i className="fas fa-arrow-up" aria-hidden />
                      </button>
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
