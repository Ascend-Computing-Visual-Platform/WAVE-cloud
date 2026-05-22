import { useState } from "react";
import { toast } from "sonner";
import { updateWorkflowMeta } from "@/api/workflows";
import { isMockEnabled } from "@/api/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";

function slugifySegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const fieldInputClass =
  "w-full border-0 border-b border-border bg-transparent px-3 py-2 text-[13px] text-foreground transition duration-200 outline-none hover:border-primary/40 hover:bg-[var(--state-hover)] focus:border-primary focus:bg-[var(--state-hover)] focus:ring-0";

function WorkflowConfigureForm({
  urlSlug,
  workflowName,
  workspaceUrlPrefix,
  onOpenChange,
  onSaved,
}: {
  urlSlug: string;
  workflowName: string;
  workspaceUrlPrefix: string;
  onOpenChange: (open: boolean) => void;
  onSaved: (meta: { name: string; urlSlug: string }) => void;
}) {
  const [name, setName] = useState(workflowName);
  const [slug, setSlug] = useState(urlSlug);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const trimmedName = name.trim();
    const trimmedSlug = slugifySegment(slug);
    if (!trimmedName) {
      toast.error("请输入工作流名称");
      return;
    }
    if (!trimmedSlug) {
      toast.error("URL 片段无效");
      return;
    }

    setSaving(true);
    try {
      if (isMockEnabled()) {
        onSaved({ name: trimmedName, urlSlug: trimmedSlug });
        onOpenChange(false);
        toast.success("已保存工作流设置");
        return;
      }
      await updateWorkflowMeta(urlSlug, {
        name: trimmedName,
        url_slug: trimmedSlug !== urlSlug ? trimmedSlug : undefined,
      });
      onSaved({ name: trimmedName, urlSlug: trimmedSlug });
      onOpenChange(false);
      toast.success("已保存工作流设置");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute right-5 top-5 z-50"
        aria-label="关闭"
        onClick={() => onOpenChange(false)}
      >
        <i className="far fa-times" aria-hidden />
      </Button>

      <div className="shrink-0 border-b border-border p-6">
        <DialogTitle className="m-0 flex items-center pr-8 text-lg font-medium text-foreground">
          <i className="far fa-gear pr-2 text-muted-foreground" aria-hidden />
          Configure Workflow
        </DialogTitle>
      </div>

      <div className="flex flex-1 flex-col justify-center p-6 pb-8">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-muted-foreground" htmlFor="wf-config-name">
              Workflow Name
            </label>
            <input
              id="wf-config-name"
              type="text"
              className={fieldInputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-muted-foreground" htmlFor="wf-config-slug">
              Unique URL
            </label>
            <div className="flex flex-row items-center gap-1">
              <code className="shrink-0 text-xs text-foreground">{workspaceUrlPrefix}</code>
              <input
                id="wf-config-slug"
                type="text"
                className={cn(fieldInputClass, "min-w-0 flex-1")}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-muted-foreground">Location</span>
            <div className="flex flex-row items-center justify-between">
              <span className="text-[13px] text-muted-foreground">Root</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="inline-flex items-center"
                onClick={() => notifyComingSoon("移动工作流位置")}
              >
                <i className="far fa-folder mr-1" aria-hidden />
                Move
              </Button>
            </div>
          </div>

          <button
            type="button"
            className="mt-2 self-start bg-transparent text-sm font-medium text-primary transition-colors hover:underline"
            onClick={() => notifyComingSoon("旧版编辑器")}
          >
            Use legacy editor
          </button>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border p-6">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="button" disabled={saving} onClick={() => void handleSave()}>
          {saving ? "保存中…" : "Save"}
        </Button>
      </div>
    </>
  );
}

export function WorkflowConfigureDialog({
  open,
  onOpenChange,
  urlSlug,
  workflowName,
  workspaceUrlPrefix,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  urlSlug: string;
  workflowName: string;
  workspaceUrlPrefix: string;
  onSaved: (meta: { name: string; urlSlug: string }) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-w-2xl flex-col gap-0 overflow-hidden p-0 text-left sm:max-w-2xl"
      >
        {open ? (
          <WorkflowConfigureForm
            key={`${workflowName}:${urlSlug}`}
            urlSlug={urlSlug}
            workflowName={workflowName}
            workspaceUrlPrefix={workspaceUrlPrefix}
            onOpenChange={onOpenChange}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
