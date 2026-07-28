import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { TEMPLATE_INLINE_SUGGESTIONS } from "@/lib/templateCopilot";

const PANEL_MARGIN = 8;
const PANEL_DEFAULT_WIDTH = 320;
const PANEL_DEFAULT_HEIGHT = 152;
const PANEL_MIN_WIDTH = 240;
const PANEL_MIN_HEIGHT = 120;
const PANEL_MAX_WIDTH = 420;

const PANEL_LINE_GAP = 6;

type PanelLayout = { x: number; y: number; width: number; height: number };
type AnchorLine = { top: number; bottom: number };
type DragMode = "move" | "resize" | null;

function overlapsAnchorLine(
  y: number,
  height: number,
  anchor: AnchorLine,
  gap = PANEL_LINE_GAP,
): boolean {
  return y + height > anchor.top - gap && y < anchor.bottom + gap;
}

function clampInlineCopilotLayout(
  layout: PanelLayout,
  bounds: { width: number; height: number },
  anchor?: AnchorLine | null,
): PanelLayout {
  const maxW = Math.min(PANEL_MAX_WIDTH, bounds.width - PANEL_MARGIN * 2);
  const width = Math.max(PANEL_MIN_WIDTH, Math.min(layout.width, maxW));
  const x = Math.max(PANEL_MARGIN, Math.min(layout.x, bounds.width - width - PANEL_MARGIN));

  let y = Math.max(PANEL_MARGIN, layout.y);
  let height = Math.max(PANEL_MIN_HEIGHT, Math.min(layout.height, bounds.height - PANEL_MARGIN * 2));

  // 底部超出容器：优先缩小高度，不把面板整体上移（避免盖住光标行）
  if (y + height > bounds.height - PANEL_MARGIN) {
    height = Math.max(PANEL_MIN_HEIGHT, bounds.height - PANEL_MARGIN - y);
  }

  if (anchor && overlapsAnchorLine(y, height, anchor)) {
    const belowY = anchor.bottom + PANEL_LINE_GAP;
    if (belowY + height <= bounds.height - PANEL_MARGIN) {
      y = belowY;
    } else {
      const aboveY = anchor.top - PANEL_LINE_GAP - height;
      if (aboveY >= PANEL_MARGIN) {
        y = aboveY;
      } else {
        y = belowY;
        height = Math.max(PANEL_MIN_HEIGHT, bounds.height - PANEL_MARGIN - y);
      }
    }
  }

  return { x, y, width, height };
}

function getContainerBounds(panel: HTMLElement | null): { width: number; height: number } | null {
  const container = panel?.closest("[data-template-cm-wrap]") as HTMLElement | null;
  if (!container) return null;
  return { width: container.clientWidth, height: container.clientHeight };
}

export function ProjectTemplateInlineCopilot({
  open,
  top,
  left,
  anchorLine,
  onClose,
  onSubmit,
  busy = false,
  error,
  agentHistoryHref,
}: {
  open: boolean;
  top: number;
  left: number;
  /** 打开面板时的光标行范围（相对编辑器容器），用于避免遮挡当前行 */
  anchorLine?: AnchorLine;
  onClose: () => void;
  onSubmit: (prompt: string) => Promise<void>;
  busy?: boolean;
  error?: string | null;
  /** 在 Agent 全屏对话中查看同一会话 */
  agentHistoryHref?: string;
}) {
  const { t } = useTranslation("workflows");
  const [prompt, setPrompt] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [layout, setLayout] = useState<PanelLayout>({
    x: left,
    y: top,
    width: PANEL_DEFAULT_WIDTH,
    height: PANEL_DEFAULT_HEIGHT,
  });

  const dragRef = useRef<{
    mode: Exclude<DragMode, null>;
    startX: number;
    startY: number;
    origin: PanelLayout;
  } | null>(null);

  const clampToContainer = useCallback(
    (next: PanelLayout) => {
      const bounds = getContainerBounds(panelRef.current);
      if (!bounds) return next;
      return clampInlineCopilotLayout(next, bounds, anchorLine);
    },
    [anchorLine],
  );

  useEffect(() => {
    if (!open) return;
    const container = panelRef.current?.closest("[data-template-cm-wrap]") as HTMLElement | null;
    if (!container) return;
    const ro = new ResizeObserver(() => {
      setLayout((prev) =>
        clampInlineCopilotLayout(prev, {
          width: container.clientWidth,
          height: container.clientHeight,
        }, anchorLine),
      );
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [open, anchorLine]);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (drag.mode === "move") {
        setLayout(
          clampToContainer({
            ...drag.origin,
            x: drag.origin.x + dx,
            y: drag.origin.y + dy,
          }),
        );
      } else {
        setLayout(
          clampToContainer({
            ...drag.origin,
            width: drag.origin.width + dx,
            height: drag.origin.height + dy,
          }),
        );
      }
    };

    const onPointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [clampToContainer]);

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

  const startDrag = useCallback(
    (mode: Exclude<DragMode, null>, event: ReactPointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      dragRef.current = {
        mode,
        startX: event.clientX,
        startY: event.clientY,
        origin: layout,
      };
    },
    [layout],
  );

  if (!open) return null;

  const copilotPanel = (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- stop parent canvas from capturing panel input
    <div
      ref={panelRef}
      className="absolute z-30 flex flex-col"
      style={{
        top: layout.y,
        left: layout.x,
        width: layout.width,
        height: layout.height,
      }}
      onMouseDown={stopParentInteraction}
    >
      <div
        className="tpl-inline-copilot flex min-h-0 flex-1 flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="WAVE Copilot 行内对话框"
      >
        <div
          className="tpl-inline-copilot__header cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => startDrag("move", e)}
        >
          <i className="far fa-grip-dots-vertical text-[10px] text-muted-foreground" aria-hidden />
          <svg class="inline-block text-[10px] text-muted-foreground"" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>
          <span>WAVE Copilot</span>
          <span className="tpl-inline-copilot__hint">{t("tips.templateCopilotShortcut")}</span>
        </div>
        {error ? (
          <p className="tpl-inline-copilot__error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="tpl-inline-copilot__suggestions" aria-label="Copilot 建议">
          {TEMPLATE_INLINE_SUGGESTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="tpl-inline-copilot__chip"
              disabled={busy}
              onClick={() => void onSubmit(item.prompt)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <textarea
          ref={inputRef}
          rows={2}
          value={prompt}
          disabled={busy}
          placeholder="描述模板需求，例如：添加矩形框标注和分类标签"
          className="tpl-inline-copilot__input min-h-0 flex-1"
          onChange={(e) => setPrompt(e.target.value)}
          onPointerDown={(e) => e.stopPropagation()}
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
        <div className="tpl-inline-copilot__actions shrink-0">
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
              className="tpl-inline-copilot__btn tpl-inline-copilot__btn--primary"
              disabled={busy || !prompt.trim()}
              onClick={() => void handleSubmit()}
            >
              {busy ? "生成中…" : "生成"}
            </button>
          </div>
        </div>
      </div>
      <button
        type="button"
        className="tpl-inline-copilot__resize-handle"
        aria-label="缩放 Copilot 面板"
        onPointerDown={(e) => startDrag("resize", e)}
      >
        <i className="far fa-up-right-and-down-left-from-center text-[9px]" aria-hidden />
      </button>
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
