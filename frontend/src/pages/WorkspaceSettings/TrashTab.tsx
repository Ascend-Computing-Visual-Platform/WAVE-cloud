import { useCallback, useEffect, useMemo, useState, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  getWorkspace,
  listWorkspaceTrash,
  purgeTrashItem,
  restoreTrashItem,
  type TrashItem,
} from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip/Tooltip";
import { cn } from "@/lib/utils";
import { pe } from "@/pages/Projects/shared/projectM3Classes";
import { M3ConfirmDialog } from "@/pages/Projects/shared/M3ConfirmDialog";
import { WorkspaceSettingsTitle } from "./WorkspaceSettingsTitle";
import { DeleteWorkspaceSection } from "./DeleteWorkspaceSection";
import "./workspace-settings.css";

const settingsPageClass = "w-full p-6 pb-10 md:px-8";

function trashKey(item: TrashItem): string {
  return `${item.type}:${item.id}`;
}

function formatDeletedMeta(
  item: TrashItem,
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  const parts: string[] = [];
  if (item.deleted_at) {
    const date = new Date(item.deleted_at);
    parts.push(
      t("trashDeletedOn", {
        date: date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        }),
      }),
    );
  }
  if (item.deleted_by_email) {
    parts.push(t("trashDeletedBy", { email: item.deleted_by_email }));
  }
  if (item.days_remaining != null) {
    parts.push(t("trashDaysRemaining", { count: item.days_remaining }));
  }
  return parts.join(" · ");
}

function getTrashItemIcon(item: TrashItem): string {
  switch (item.type) {
    case "folder":
      return "fa-folder";
    case "project":
      return "fa-image";
    case "workflow":
      return "fa-diagram-project";
    default:
      return "fa-file";
  }
}

function FolderContentsTooltip({ item, t }: { item: TrashItem; t: (key: string, opts?: Record<string, unknown>) => string }) {
  if (item.type !== "folder" || !item.children || item.children.length === 0) {
    return null;
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="mt-2 inline-flex cursor-help">
            <Chip
              color="muted"
              className="gap-1 rounded-sm px-2 py-0.5 text-[11px] font-medium"
            >
              <i className="far fa-folder-open text-[10px]" aria-hidden />
              {t("trashFolderContentsCount", { count: item.children.length })}
            </Chip>
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="start" className="max-w-xs">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium">{t("trashFolderContents")}:</p>
            <ul className="flex flex-col gap-0.5">
              {item.children.slice(0, 10).map((child) => (
                <li key={child.id} className="flex items-center gap-1.5 text-xs opacity-90">
                  <i className="far fa-image text-[10px]" aria-hidden />
                  <span className="truncate">{child.name}</span>
                </li>
              ))}
              {item.children.length > 10 && (
                <li className="text-xs opacity-75">
                  {t("trashFolderContentsMore", { count: item.children.length - 10 })}
                </li>
              )}
            </ul>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function TrashSectionBlock({
  title,
  items,
  selected,
  onToggleSection,
  onToggleItem,
  t,
}: {
  title: string;
  items: TrashItem[];
  selected: Set<string>;
  onToggleSection: (checked: boolean) => void;
  onToggleItem: (item: TrashItem, checked: boolean) => void;
  t: (key: string, opts?: Record<string, unknown>) => string;
}) {
  if (items.length === 0) return null;

  const sectionKeys = items.map(trashKey);
  const allSelected = sectionKeys.every((k) => selected.has(k));
  const someSelected = sectionKeys.some((k) => selected.has(k));
  const sectionCheckState: boolean | "indeterminate" =
    allSelected ? true : someSelected ? "indeterminate" : false;

  return (
    <section className="m3-trash-section" aria-label={title}>
      <div className="m3-trash-section__head">
        <Checkbox
          checked={sectionCheckState}
          onCheckedChange={(v) => onToggleSection(v === true)}
          aria-label={title}
        />
        <h3 className={cn(pe.fieldLabel, "flex items-baseline gap-1.5")}>
          {title}
          <span className="text-sm font-normal text-muted-foreground">({items.length})</span>
        </h3>
      </div>
      <div role="list">
        {items.map((item) => {
          const key = trashKey(item);
          const isSelected = selected.has(key);
          return (
            <div
              key={key}
              role="listitem"
              className={cn("m3-trash-row", isSelected && "m3-trash-row--selected")}
            >
              <Checkbox
                checked={isSelected}
                onCheckedChange={(v) => onToggleItem(item, v === true)}
                aria-label={item.name}
              />
              <div className="m3-trash-row__thumb" aria-hidden>
                <i className={cn("far text-base", getTrashItemIcon(item))} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-foreground">{item.name}</div>
                {item.type === "folder" && item.full_path && (
                  <p className="mt-0.5 text-xs text-muted-foreground truncate" title={item.full_path}>
                    {item.full_path}
                  </p>
                )}
                <p className={cn(pe.body, "mt-0.5 text-xs")}>{formatDeletedMeta(item, t)}</p>
                {item.type === "project" && (
                  <span title={t("trashAssetLibraryHintTitle")} className="mt-2 inline-flex">
                    <Chip
                      color="muted"
                      className="gap-1 rounded-sm px-2 py-0.5 text-[11px] font-medium"
                    >
                      <i className="far fa-images text-[10px]" aria-hidden />
                      {t("trashAssetLibraryHint")}
                    </Chip>
                  </span>
                )}
                <FolderContentsTooltip item={item} t={t} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function WorkspaceTrashTab() {
  const { t } = useTranslation("workspace");
  const { t: tc } = useTranslation("common");
  const wsSlug = getActiveWorkspaceId();
  const [workspaceName, setWorkspaceName] = useState(t("defaultWorkspaceName"));
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [emptyOpen, setEmptyOpen] = useState(false);

  const refresh = useCallback(async () => {
    if (!wsSlug) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await listWorkspaceTrash(wsSlug);
      setItems(data.items);
      setSelected(new Set());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("loadTrashFailed"));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [wsSlug, t]);

  useEffect(() => {
    if (!wsSlug) return;
    let cancelled = false;
    void getWorkspace(wsSlug)
      .then((ws) => {
        if (!cancelled) setWorkspaceName(ws.name);
      })
      .catch(() => {
        if (!cancelled) setWorkspaceName(t("defaultWorkspaceName"));
      });
    return () => {
      cancelled = true;
    };
  }, [wsSlug, t]);

  useEffect(() => {
    startTransition(() => {
      void refresh();
    });
  }, [refresh]);

  const folders = useMemo(() => items.filter((i) => i.type === "folder"), [items]);
  const projects = useMemo(() => items.filter((i) => i.type === "project"), [items]);
  const workflows = useMemo(() => items.filter((i) => i.type === "workflow"), [items]);
  const itemCount = items.length;

  const targetItems = useMemo(() => {
    if (selected.size === 0) return items;
    return items.filter((i) => selected.has(trashKey(i)));
  }, [items, selected]);

  function toggleItem(item: TrashItem, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      const key = trashKey(item);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function toggleSection(sectionItems: TrashItem[], checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const item of sectionItems) {
        const key = trashKey(item);
        if (checked) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  async function handleRestoreAll() {
    if (!wsSlug || targetItems.length === 0) return;
    setBusy(true);
    try {
      for (const item of targetItems) {
        await restoreTrashItem(wsSlug, item.type, item.id);
      }
      toast.success(t("trashRestoreAllSuccess", { count: targetItems.length }));
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("restoreFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleEmptyTrash() {
    if (!wsSlug || targetItems.length === 0) return;
    setBusy(true);
    try {
      for (const item of targetItems) {
        await purgeTrashItem(wsSlug, item.type, item.id);
      }
      toast.success(t("trashEmptySuccess", { count: targetItems.length }));
      setEmptyOpen(false);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("trashEmptyFailed"));
    } finally {
      setBusy(false);
    }
  }

  if (!wsSlug) {
    return (
      <div className={settingsPageClass}>
        <EmptyState title={t("noWorkspaceSelected")} description={t("noWorkspaceSelectedDesc")} />
      </div>
    );
  }

  return (
    <div className={settingsPageClass}>
      <WorkspaceSettingsTitle workspaceName={workspaceName} />

      <div className="m3-trash-card">
        <header className="m3-trash-card__header">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className={pe.titleSm}>{t("trashTitle")}</h2>
              <p className={pe.label}>
                {itemCount === 0
                  ? t("trashEmptyCount")
                  : t("trashItemCount", { count: itemCount })}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                variant="tonal"
                size="toolbar"
                disabled={busy || targetItems.length === 0}
                onClick={() => void handleRestoreAll()}
              >
                <i className="far fa-rotate-left text-xs" aria-hidden />
                {t("trashRestoreAll")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="toolbar"
                disabled={busy || targetItems.length === 0}
                onClick={() => setEmptyOpen(true)}
              >
                <i className="far fa-trash-alt text-xs" aria-hidden />
                {selected.size > 0
                  ? t("trashEmptySelected", { count: targetItems.length })
                  : t("trashEmptyAll", { count: itemCount })}
              </Button>
            </div>
          </div>
        </header>

        <div className="m3-trash-card__body">
          <p className={cn(pe.body, "max-w-2xl")}>{t("trashDesc")}</p>

          {loading ? (
            <Skeleton className="h-36 w-full rounded-[var(--radius-lg)]" />
          ) : itemCount === 0 ? (
            <div className="m3-trash-empty">
              <div className={cn(pe.iconFrame, "size-14 text-xl")}>
                <i className="far fa-trash-can" aria-hidden />
              </div>
              <p className="text-sm font-medium text-foreground">{t("trashIsEmpty")}</p>
              <p className={cn(pe.body, "max-w-sm")}>{t("trashEmptyCount")}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <TrashSectionBlock
                title={t("trashSectionFolders")}
                items={folders}
                selected={selected}
                onToggleSection={(checked) => toggleSection(folders, checked)}
                onToggleItem={toggleItem}
                t={t}
              />
              <TrashSectionBlock
                title={t("trashSectionProjects")}
                items={projects}
                selected={selected}
                onToggleSection={(checked) => toggleSection(projects, checked)}
                onToggleItem={toggleItem}
                t={t}
              />
              <TrashSectionBlock
                title={t("trashSectionWorkflows")}
                items={workflows}
                selected={selected}
                onToggleSection={(checked) => toggleSection(workflows, checked)}
                onToggleItem={toggleItem}
                t={t}
              />
            </div>
          )}
        </div>
      </div>

      <DeleteWorkspaceSection />

      <M3ConfirmDialog
        open={emptyOpen}
        onOpenChange={(next) => {
          if (!busy) setEmptyOpen(next);
        }}
        title={t("trashEmptyConfirmTitle")}
        cancelLabel={tc("cancel")}
        confirmLabel={t("trashEmptyConfirmButton")}
        confirmBusy={busy}
        onConfirm={() => void handleEmptyTrash()}
      >
        <p className={pe.body}>{t("trashEmptyConfirmDesc", { count: targetItems.length })}</p>
      </M3ConfirmDialog>
    </div>
  );
}
