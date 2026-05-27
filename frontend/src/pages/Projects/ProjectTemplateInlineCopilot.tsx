import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

export function ProjectTemplateInlineCopilot({
  open,
  top,
  left,
  onClose,
  onSubmit,
  busy = false,
  error,
  agentHistoryHref,
}: {
  open: boolean;
  top: number;
  left: number;
  onClose: () => void;
  onSubmit: (prompt: string) => Promise<void>;
  busy?: boolean;
  error?: string | null;
  /** 在 Agent 全屏对话中查看同一会话 */
  agentHistoryHref?: string;
}) {
  const [prompt, setPrompt] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();

  const handleClose = useCallback(() => {
    setPrompt("");
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const handleSubmit = useCallback(async () => {
    const text = prompt.trim();
    if (!text || busy) return;
    try {
      await onSubmit(text);
      setPrompt("");
      onClose();
    } catch {
      /* error shown via error prop */
    }
  }, [busy, onClose, onSubmit, prompt]);

  const stopParentInteraction = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  if (!open) return null;

  const copilotPanel = (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- stop parent canvas from capturing panel input
    <div
      className="absolute z-30 w-[min(420px,calc(100%-16px))]"
      style={{ top, left: Math.max(8, left) }}
      onMouseDown={stopParentInteraction}
    >
      <div
        className="tpl-inline-copilot"
        role="dialog"
        aria-modal="true"
        aria-label="WAVE Copilot 行内对话框"
      >
        <div className="tpl-inline-copilot__header">
          <i className="far fa-sparkles text-[10px] text-primary" aria-hidden />
          <span>WAVE Copilot</span>
          <span className="tpl-inline-copilot__hint">Ctrl+K</span>
        </div>
        {error ? (
          <p className="tpl-inline-copilot__error" role="alert">
            {error}
          </p>
        ) : null}
        <textarea
          ref={inputRef}
          rows={2}
          value={prompt}
          disabled={busy}
          placeholder="描述模板需求，例如：添加矩形框标注和分类标签"
          className="tpl-inline-copilot__input"
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              handleClose();
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSubmit();
            }
          }}
        />
        <div className="tpl-inline-copilot__actions">
          {agentHistoryHref ? (
            <button
              type="button"
              className="tpl-inline-copilot__link"
              onClick={() => {
                handleClose();
                void navigate(agentHistoryHref);
              }}
            >
              Agent 对话记录
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button type="button" className="tpl-inline-copilot__btn" onClick={handleClose}>
              取消
            </button>
            <button
              type="button"
              className={cn(
                "tpl-inline-copilot__btn tpl-inline-copilot__btn--primary",
                busy && "opacity-60",
              )}
              disabled={busy || !prompt.trim()}
              onClick={() => void handleSubmit()}
            >
              {busy ? "生成中…" : "生成"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        className="absolute inset-0 z-20 cursor-default"
        aria-label="关闭 Copilot"
        onClick={handleClose}
      />
      {copilotPanel}
    </>
  );
}
