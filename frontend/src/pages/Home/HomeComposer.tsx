import { useRef, useState } from "react";
import { PRODUCT_NAME } from "@/brand";
import { Button } from "@/components/ui/button";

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
  const taRef = useRef<HTMLTextAreaElement>(null);
  const [mode] = useState("Agent");

  const canSend = value.trim().length > 0 && !busy && !disabled;

  return (
    <div
      className="relative z-10 w-full rounded-[var(--radius-lg)] p-4 transition-colors focus-within:bg-[var(--state-hover)]"
    >
      <div className="w-full rounded-lg border border-border bg-background shadow-none transition-colors hover:border-primary/40 focus-within:border-primary focus-within:ring-4 focus-within:ring-ring/25">
        <div className="flex flex-col gap-3 p-4">
          <textarea
            ref={taRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label="对话消息"
            placeholder="描述你想构建的计算机视觉方案…"
            disabled={disabled || busy}
            className="relative w-full resize-none border-none bg-transparent p-0 font-sans text-base text-foreground placeholder:font-light placeholder:text-muted-foreground focus:outline-none focus:ring-0"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (canSend) onSend();
              }
            }}
          />
          <div className="flex items-center">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-[11px] font-medium text-foreground">
                <i className="far fa-bolt text-[11px]" />
                {mode}
                <i className="far fa-chevron-down scale-75 opacity-75" />
              </span>
              <span className="text-[10px] text-muted-foreground">{PRODUCT_NAME} Copilot</span>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                size="icon-sm"
                disabled={!canSend}
                aria-label="发送消息"
                onClick={onSend}
              >
                <i className="fas fa-arrow-up" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
