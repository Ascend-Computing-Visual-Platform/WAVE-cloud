"use client";

import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { EditorView } from "@codemirror/view";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { getVscodeEditorExtensions } from "@/lib/vscodeEditorTheme";
import { useResolvedTheme } from "@/hooks/useResolvedTheme";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export function JsonInspectorSheet({
  open,
  onOpenChange,
  title,
  value,
  className,
  wide = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  value: string;
  className?: string;
  /** 步骤完整 JSON 等长内容 */
  wide?: boolean;
}) {
  const { t } = useTranslation("common");
  const resolvedTheme = useResolvedTheme();

  const extensions = useMemo(
    () => [
      json(),
      EditorView.editable.of(false),
      ...getVscodeEditorExtensions(resolvedTheme),
    ],
    [resolvedTheme],
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn("flex w-full flex-col gap-0", wide ? "sm:max-w-2xl" : "sm:max-w-lg", className)}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <SheetHeader className="shrink-0 border-b border-[var(--divider)] pb-3">
          <SheetTitle className="flex items-center gap-2 text-sm font-medium">
            <i className="far fa-code text-xs text-muted-foreground" aria-hidden />
            {title}
          </SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-hidden pt-3">
          <CodeMirror
            value={value}
            height="100%"
            className="workflow-json-cm h-full min-h-[280px] text-left"
            extensions={extensions}
            editable={false}
            basicSetup={{
              lineNumbers: true,
              foldGutter: true,
              highlightActiveLine: false,
              bracketMatching: true,
            }}
          />
        </div>
        <p className="shrink-0 pt-2 text-[10px] text-muted-foreground">
          {t("readOnly", { defaultValue: "Read only" })}
        </p>
      </SheetContent>
    </Sheet>
  );
}
