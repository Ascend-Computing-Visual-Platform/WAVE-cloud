import { useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { xml } from "@codemirror/lang-xml";
import { cn } from "@/lib/utils";
import { getFirstProjectTemplateXmlError } from "@/lib/projectTemplateXml";
import { projectTemplateXmlEditorLinter } from "@/lib/projectTemplateXmlLinter";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import { getVscodeEditorExtensions } from "@/lib/vscodeEditorTheme";
import "./project-template-editor.css";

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
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [editorHeight, setEditorHeight] = useState(280);
  const theme = useResolvedTheme();
  const parseError = useMemo(() => getFirstProjectTemplateXmlError(value), [value]);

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

  const extensions = useMemo(
    () => [xml(), projectTemplateXmlEditorLinter(), ...getVscodeEditorExtensions(theme)],
    [theme],
  );

  return (
    <div
      className={cn(
        "project-template-editor flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card",
        className,
      )}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-2">
        <span className="flex items-center gap-2 text-xs font-medium text-foreground select-none">
          <i className="far fa-code text-[10px] text-muted-foreground" aria-hidden />
          鏍囨敞妯℃澘 XML
        </span>
      </div>

      {parseError ? (
        <div
          className="mx-3 mt-2 shrink-0 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] leading-snug text-destructive"
          role="alert"
        >
          <i className="far fa-circle-exclamation mr-1.5" aria-hidden />
          {parseError}
        </div>
      ) : null}

      <div ref={wrapRef} className="min-h-0 flex-1 overflow-hidden">
        <CodeMirror
          value={value}
          height={`${editorHeight}px`}
          className="project-template-cm text-left"
          extensions={extensions}
          basicSetup={cmBasicSetup}
          onChange={onChange}
        />
      </div>
    </div>
  );
}
