import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { updateWorkflowMeta } from "@/api/workflows";
import { isMockEnabled } from "@/api/client";
import { listFolders } from "@/api/folders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

function slugifySegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function WorkflowConfigureForm({
  urlSlug,
  workflowName,
  workspaceUrlPrefix,
  currentFolderId,
  onOpenChange,
  onSaved,
}: {
  urlSlug: string;
  workflowName: string;
  workspaceUrlPrefix: string;
  currentFolderId?: number | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (meta: { name: string; urlSlug: string; folder_id?: number | null }) => void;
}) {
  const { t } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");
  const [name, setName] = useState(workflowName);
  const [slug, setSlug] = useState(urlSlug);
  const [folderId, setFolderId] = useState<number | null>(currentFolderId ?? null);
  const [saving, setSaving] = useState(false);
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [folders, setFolders] = useState<{ id: number | string; name: string }[]>([]);
  const [locationLabel, setLocationLabel] = useState<string>("");

  useEffect(() => {
    if (folderPickerOpen) {
      listFolders().then(setFolders).catch(() => setFolders([]));
    }
  }, [folderPickerOpen]);

  useEffect(() => {
    if (folderId != null) {
      listFolders()
        .then((list) => {
          const found = list.find((f) => String(f.id) === String(folderId));
          setLocationLabel(found?.name ?? t("configure.root"));
        })
        .catch(() => setLocationLabel(t("configure.root")));
    } else {
      void Promise.resolve(t("configure.root")).then(setLocationLabel);
    }
  }, [folderId, t]);

  const handleSave = async () => {
    const trimmedName = name.trim();
    const trimmedSlug = slugifySegment(slug);
    if (!trimmedName) {
      toast.error(t("configure.nameRequired"));
      return;
    }
    if (!trimmedSlug) {
      toast.error(t("configure.invalidSlug"));
      return;
    }

    setSaving(true);
    try {
      if (isMockEnabled()) {
        onSaved({ name: trimmedName, urlSlug: trimmedSlug, folder_id: folderId });
        onOpenChange(false);
        toast.success(t("configure.saved"));
        return;
      }
      await updateWorkflowMeta(urlSlug, {
        name: trimmedName,
        url_slug: trimmedSlug !== urlSlug ? trimmedSlug : undefined,
        folder_id: folderId ?? undefined,
      });
      onSaved({ name: trimmedName, urlSlug: trimmedSlug, folder_id: folderId });
      onOpenChange(false);
      toast.success(t("configure.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("configure.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex shrink-0 items-center justify-between p-6">
        <DialogTitle className="m-0 flex items-center text-lg font-medium text-foreground">
          <i className="far fa-gear pr-2 text-muted-foreground" aria-hidden />
          {t("configure.title")}
        </DialogTitle>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label={tc("close")}
          onClick={() => onOpenChange(false)}
        >
          <i className="far fa-times" aria-hidden />
        </Button>
      </div>

      <div className="flex flex-1 flex-col justify-center p-6 pb-8">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-muted-foreground" htmlFor="wf-config-name">
              {t("configure.workflowName")}
            </label>
            <Input
              id="wf-config-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-muted-foreground" htmlFor="wf-config-slug">
              {t("configure.uniqueUrl")}
            </label>
            <div className="flex flex-row items-center gap-1">
              <code className="shrink-0 text-xs text-foreground">{workspaceUrlPrefix}</code>
              <Input
                id="wf-config-slug"
                type="text"
                className="min-w-0 flex-1"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-muted-foreground">{t("configure.location")}</span>
            <div className="flex flex-row items-center justify-between">
              <span className="text-[13px] text-muted-foreground">{locationLabel}</span>
              <Popover open={folderPickerOpen} onOpenChange={setFolderPickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="inline-flex items-center"
                  >
                    <i className="far fa-folder mr-1" aria-hidden />
                    {t("configure.move")}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={8}
                  className="w-64 rounded-[var(--radius-lg)] bg-[var(--surface-container-highest)] p-1.5"
                >
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      className={cn(
                        "flex items-center gap-2 rounded-[var(--radius-md)] px-3 py-2.5 text-left text-sm transition-colors",
                        folderId === null
                          ? "bg-secondary text-foreground font-medium"
                          : "text-foreground hover:bg-[var(--state-hover)]",
                      )}
                      onClick={() => {
                        setFolderId(null);
                        setFolderPickerOpen(false);
                      }}
                    >
                      <i className="far fa-home text-xs text-muted-foreground" />
                      {t("configure.root")}
                    </button>
                    {folders.map((f) => (
                      <button
                        key={String(f.id)}
                        type="button"
                        className={cn(
                          "flex items-center gap-2 rounded-[var(--radius-md)] px-3 py-2.5 text-left text-sm transition-colors",
                          folderId === Number(f.id)
                            ? "bg-secondary text-foreground font-medium"
                            : "text-foreground hover:bg-[var(--state-hover)]",
                        )}
                        onClick={() => {
                          setFolderId(Number(f.id));
                          setFolderPickerOpen(false);
                        }}
                      >
                        <i className="far fa-folder text-xs text-muted-foreground" />
                        {f.name}
                      </button>
                    ))}
                    {folders.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-muted-foreground">
                        {t("configure.noFolders")}
                      </p>
                    ) : null}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 p-6">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {tc("cancel")}
        </Button>
        <Button type="button" disabled={saving} onClick={() => void handleSave()}>
          {saving ? t("configure.saving") : tc("save")}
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
  currentFolderId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  urlSlug: string;
  workflowName: string;
  workspaceUrlPrefix: string;
  currentFolderId?: number | null;
  onSaved: (meta: { name: string; urlSlug: string; folder_id?: number | null }) => void;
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
            currentFolderId={currentFolderId}
            onOpenChange={onOpenChange}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
