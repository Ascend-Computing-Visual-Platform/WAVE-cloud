import { useRef, useState } from "react";
import { PRODUCT_NAME } from "@/brand";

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
      className="relative z-10 w-full rounded-2xl p-4 transition-all focus-within:bg-[color-mix(in_srgb,var(--color-purboflow-700)_8%,transparent)]"
      style={{ filter: "drop-shadow(0 0 80px rgba(124, 58, 237, 0.2))" }}
    >
      <div className="w-full rounded-lg border border-[var(--color-purboflow-300)] bg-background shadow transition-all focus-within:border-[var(--color-purboflow-400)]">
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
              <div className="btn2 xsmall !h-6 !gap-1 !rounded-full !border-transparent !bg-muted !px-2 !text-foreground">
                <i className="far fa-bolt text-[11px]" />
                <span className="text-[11px] font-medium">{mode}</span>
                <i className="far fa-chevron-down scale-75 opacity-75" />
              </div>
              <span className="text-[10px] text-muted-foreground">{PRODUCT_NAME} Copilot</span>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                className="btn2 small primary circle relative"
                disabled={!canSend}
                aria-label="发送消息"
                onClick={onSend}
              >
                <i className="fas fa-arrow-up" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
