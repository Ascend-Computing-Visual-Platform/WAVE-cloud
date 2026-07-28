import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { jsonParseLinter } from "@codemirror/lang-json";
import { lintGutter, linter } from "@codemirror/lint";
import { xml } from "@codemirror/lang-xml";
import { keymap, EditorView } from "@codemirror/view";
import { cn } from "@/lib/utils";
import { projectTemplateXmlCompletions } from "@/lib/projectTemplateXmlCompletions";
import { getFirstProjectTemplateXmlError, tryRepairProjectTemplateXml } from "@/lib/projectTemplateXml";
import { projectTemplateXmlEditorLinter } from "@/lib/projectTemplateXmlLinter";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { getVscodeEditorExtensions } from "@/lib/vscodeEditorTheme";
import {
  ProjectTemplateInlineCopilot,
} from "./ProjectTemplateInlineCopilot";
import "./project-template-editor.css";

const INLINE_COPILOT_DEFAULT_WIDTH = 320;
const INLINE_COPILOT_MARGIN = 8;
const INLINE_COPILOT_GAP = 6;
const INLINE_COPILOT_EST_HEIGHT = 152;

function clampInlineCopilotPosition(
  anchor: { top: number; bottom: number; left: number },
  container: { width: number; height: number },
): { top: number; left: number } {
  const panelW = Math.min(INLINE_COPILOT_DEFAULT_WIDTH, container.width - INLINE_COPILOT_MARGIN * 2);
  let left = anchor.left;
  left = Math.max(
    INLINE_COPILOT_MARGIN,
    Math.min(left, container.width - panelW - INLINE_COPILOT_MARGIN),
  );

  const panelH = INLINE_COPILOT_EST_HEIGHT;
  const spaceBelow = container.height - INLINE_COPILOT_MARGIN - (anchor.bottom + INLINE_COPILOT_GAP);
  const spaceAbove = anchor.top - INLINE_COPILOT_GAP - INLINE_COPILOT_MARGIN;

  let top: number;
  if (spaceBelow >= panelH) {
    // 优先：光标行下方，不遮挡当前行
    top = anchor.bottom + INLINE_COPILOT_GAP;
  } else if (spaceAbove >= panelH) {
    // 下方不够：整面板移到光标行上方
    top = anchor.top - panelH - INLINE_COPILOT_GAP;
  } else if (spaceBelow >= spaceAbove) {
    // 两侧都放不下完整面板：仍贴在光标下方，允许底部裁切
    top = anchor.bottom + INLINE_COPILOT_GAP;
  } else {
    // 上方空间更大但仍不足：仍优先贴在光标下方，避免压到当前行
    top = anchor.bottom + INLINE_COPILOT_GAP;
  }

  return { top, left };
}

function openInlineCopilotAtCursor(
  view: EditorView,
  wrapEl: Element | null,
  setState: (
    s:
      | { open: true; top: number; left: number; anchorTop: number; anchorBottom: number }
      | { open: false },
  ) => void,
) {
  const pos = view.state.selection.main.head;
  const coords = view.coordsAtPos(pos);
  const wrapBox = wrapEl?.getBoundingClientRect();
  if (!coords || !wrapBox) {
    setState({ open: true, top: 48, left: INLINE_COPILOT_MARGIN, anchorTop: 40, anchorBottom: 56 });
    return;
  }
  const anchorTop = coords.top - wrapBox.top;
  const anchorBottom = coords.bottom - wrapBox.top;
  const { top, left } = clampInlineCopilotPosition(
    {
      top: anchorTop,
      bottom: anchorBottom,
      left: coords.left - wrapBox.left,
    },
    { width: wrapBox.width, height: wrapBox.height },
  );
  setState({ open: true, top, left, anchorTop, anchorBottom });
}

const cmBasicSetup = {
  lineNumbers: true,
  foldGutter: true,
  highlightActiveLine: true,
  highlightActiveLineGutter: true,
  bracketMatching: true,
  closeBrackets: true,
  autocompletion: false,
  indentOnInput: true,
  lintKeymap: true,
} as const;

export function ProjectTemplateCodeEditor({
  value,
  onChange,
  className,
  language = "xml",
  title = "标注模板 XML",
  readOnly = false,
  showLint = true,
  error: externalError,
  hideHeader = false,
  borderless = false,
  inlineCopilot = false,
  restoreOnBlurIfEmpty,
  inlineCopilotSubmit,
  inlineCopilotBusy,
  inlineCopilotError,
  inlineCopilotAgentHref,
  layoutKey,
}: {
  value: string;
  onChange?: (value: string) => void;
  className?: string;
  language?: "xml" | "json";
  title?: string;
  readOnly?: boolean;
  showLint?: boolean;
  error?: string | null;
  hideHeader?: boolean;
  borderless?: boolean;
  /** XML 编辑器：行内建议 + Ctrl+K 行内 Copilot */
  inlineCopilot?: boolean;
  /** 失焦且内容为空时恢复为此模板 */
  restoreOnBlurIfEmpty?: string;
  /** @deprecated 自动格式化已移除以避免覆盖用户手动编辑 */
  autoFormat?: boolean;
  /** 行内 Copilot 提交（写入 Agent 会话） */
  inlineCopilotSubmit?: (prompt: string) => Promise<void>;
  inlineCopilotBusy?: boolean;
  inlineCopilotError?: string | null;
  inlineCopilotAgentHref?: string;
  /** 布局变化时（如 Tab 切换显示）触发编辑器重新测量高度 */
  layoutKey?: string | number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [editorHeight, setEditorHeight] = useState(280);
  const [copilotPos, setCopilotPos] = useState<
    | { open: true; top: number; left: number; anchorTop: number; anchorBottom: number }
    | { open: false }
  >({ open: false });
  const theme = useResolvedTheme();

  const xmlError = useMemo(
    () => (language === "xml" && showLint ? getFirstProjectTemplateXmlError(value) : null),
    [language, showLint, value],
  );

  const parseError = externalError ?? xmlError;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight;
      if (h > 0) setEditorHeight(h);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (layoutKey === undefined) return;
    const id = window.requestAnimationFrame(() => {
      const el = wrapRef.current;
      if (!el) return;
      const h = el.clientHeight;
      if (h > 0) setEditorHeight(h);
    });
    return () => window.cancelAnimationFrame(id);
  }, [layoutKey]);

  const handleChange = useCallback(
    (newValue: string) => {
      onChange?.(newValue);
    },
    [onChange],
  );

  const handleOpenCopilot = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    const wrap = view.dom.closest("[data-template-cm-wrap]");
    openInlineCopilotAtCursor(view, wrap, setCopilotPos);
  }, []);

  const extensions = useMemo(() => {
    const langExt = language === "json" ? json() : xml();
    const lintExts =
      showLint && language === "json"
        ? [lintGutter(), linter(jsonParseLinter())]
        : showLint && language === "xml"
          ? [projectTemplateXmlEditorLinter()]
          : [];
    const readOnlyExt = readOnly ? EditorView.editable.of(false) : null;
    const blurRestoreExt =
      !readOnly && restoreOnBlurIfEmpty
        ? EditorView.domEventHandlers({
            blur(_event, view) {
              const text = view.state.doc.toString();
              if (!text.trim()) {
                onChange?.(restoreOnBlurIfEmpty);
                return false;
              }
              // 内容有语法错误时尝试最小改动修复
              if (language === "xml" && showLint && getFirstProjectTemplateXmlError(text)) {
                const repaired = tryRepairProjectTemplateXml(text);
                onChange?.(repaired ?? restoreOnBlurIfEmpty);
              }
              return false;
            },
          })
        : null;
    const copilotExts =
      inlineCopilot && language === "xml" && !readOnly
        ? [
            projectTemplateXmlCompletions(),
            keymap.of([
              {
                key: "Mod-k",
                run: (view) => {
                  const wrap = view.dom.closest("[data-template-cm-wrap]");
                  openInlineCopilotAtCursor(view, wrap, setCopilotPos);
                  return true;
                },
              },
            ]),
          ]
        : [];
    return [
      langExt,
      ...lintExts,
      ...copilotExts,
      ...(readOnlyExt ? [readOnlyExt] : []),
      ...(blurRestoreExt ? [blurRestoreExt] : []),
      ...getVscodeEditorExtensions(theme),
    ];
  }, [inlineCopilot, language, onChange, readOnly, restoreOnBlurIfEmpty, showLint, theme]);

  return (
    <div
      className={cn(
        "project-template-editor flex min-h-0 flex-1 flex-col overflow-hidden bg-card",
        borderless
          ? "rounded-none border-0 shadow-none"
          : "rounded-[var(--radius-xl)] border border-[var(--outline-variant)]/40",
        className,
      )}
    >
      {!hideHeader ? (
        <div
          className={cn(
            "flex shrink-0 items-center justify-between px-3 py-2",
            borderless ? "bg-transparent" : "bg-[var(--surface-container-low)]",
          )}
        >
          <span className="flex items-center gap-2 text-xs font-medium text-foreground select-none">
            <i className="far fa-code text-[10px] text-muted-foreground" aria-hidden />
            {title}
          </span>
        </div>
      ) : null}

      {parseError ? (
        <div
          className="mx-3 mt-2 shrink-0 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] leading-snug text-destructive"
          role="alert"
        >
          <i className="far fa-circle-exclamation mr-1.5" aria-hidden />
          {parseError}
        </div>
      ) : null}

      <div ref={wrapRef} data-template-cm-wrap className="relative min-h-0 flex-1 overflow-hidden">
        <CodeMirror
          value={value}
          height={`${editorHeight}px`}
          className="project-template-cm text-left"
          extensions={extensions}
          basicSetup={cmBasicSetup}
          onChange={readOnly ? undefined : handleChange}
          onCreateEditor={(view) => {
            viewRef.current = view;
          }}
        />
        {inlineCopilot && language === "xml" && inlineCopilotSubmit ? (
          <ProjectTemplateInlineCopilot
            key={
              copilotPos.open
                ? `copilot-${copilotPos.top}-${copilotPos.left}`
                : "copilot-closed"
            }
            open={copilotPos.open}
            top={copilotPos.open ? copilotPos.top : 0}
            left={copilotPos.open ? copilotPos.left : 0}
            anchorLine={
              copilotPos.open
                ? { top: copilotPos.anchorTop, bottom: copilotPos.anchorBottom }
                : undefined
            }
            onClose={() => setCopilotPos({ open: false })}
            onSubmit={inlineCopilotSubmit}
            busy={inlineCopilotBusy}
            error={inlineCopilotError}
            agentHistoryHref={inlineCopilotAgentHref}
          />
        ) : null}
      </div>
      {inlineCopilot && language === "xml" && !readOnly ? (
        <div className="flex shrink-0 items-center justify-between border-t border-border/30 px-3 py-1.5 text-[10px] text-muted-foreground">
          <span>输入 &lt; 触发标签建议 · 点击建议或 Ctrl+K 写入 Agent</span>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition-colors hover:bg-muted hover:text-foreground"
            onClick={handleOpenCopilot}
          >
            <svg class="inline-block text-[9px]"" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>
            Ctrl+K Copilot
          </button>
        </div>
      ) : null}
    </div>
  );
}
