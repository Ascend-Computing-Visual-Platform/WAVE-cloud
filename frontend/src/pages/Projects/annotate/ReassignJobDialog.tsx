import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { apiErrorMessage } from "@/api/client";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import {
  assignBatchToAnnotating,
  getProjectBatch,
  reassignBatchLabeler,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import { autoAnnotateBatch } from "./autoAnnotateBatch";
import { getLabelerName } from "./annotateBoardUtils";
import { getStoredUsername } from "@/lib/sessionUser";

type LabelerOption = {
  id: string;
  displayName: string;
  email?: string;
  avatarUrl?: string;
  type: "member" | "service" | "auto";
};

const AUTO_ANNOTATION_ID = "auto-annotation";

function getAvailableLabelers(
  youLabel: string,
  externalLabel: string,
  autoLabel: string,
): LabelerOption[] {
  const username = getStoredUsername() || youLabel;
  const email =
    typeof localStorage !== "undefined" ? localStorage.getItem("user_email") ?? undefined : undefined;
  const avatarUrl =
    typeof localStorage !== "undefined" ? localStorage.getItem("avatar_url") ?? undefined : undefined;

  return [
    {
      id: "current-user",
      displayName: username,
      email,
      avatarUrl,
      type: "member",
    },
    {
      id: "wave-labeling",
      displayName: externalLabel,
      type: "service",
    },
    {
      id: AUTO_ANNOTATION_ID,
      displayName: autoLabel,
      type: "auto",
    },
  ];
}

function findLabelerOptionByName(
  labelers: LabelerOption[],
  name: string,
): LabelerOption | undefined {
  return labelers.find((l) => l.displayName === name);
}

function resolveLabelerOptionId(labelers: LabelerOption[], labelerName: string): string {
  return findLabelerOptionByName(labelers, labelerName)?.id ?? labelers[0]?.id ?? "current-user";
}

function LabelerOptionRow({
  option,
  selected,
  disabled,
  onSelect,
}: {
  option: LabelerOption;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        "m3-labeler-option w-full cursor-pointer rounded-[var(--radius-sm)] border border-transparent p-2 text-left transition-colors",
        selected && "m3-labeler-option--selected",
        disabled && "cursor-not-allowed opacity-60",
      )}
      onClick={onSelect}
    >
      <div className="flex min-w-0 items-center gap-3">
        {option.type === "auto" ? (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--tertiary-container,var(--primary))] text-[var(--on-tertiary-container,var(--primary-foreground))] shadow-sm">
            <i className="fas fa-wand-magic pt-px text-xs" aria-hidden />
          </div>
        ) : option.type === "service" ? (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
            <i className="fas fa-bolt pt-px text-xs" aria-hidden />
          </div>
        ) : (
          <Avatar size="sm" className="size-8 shrink-0">
            {option.avatarUrl ? (
              <AvatarImage src={option.avatarUrl} alt={option.displayName} />
            ) : null}
            <AvatarFallback className="text-xs font-semibold">
              {option.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-foreground">{option.displayName}</div>
          {option.email ? (
            <div className="truncate text-xs text-muted-foreground">{option.email}</div>
          ) : null}
        </div>
      </div>
    </button>
  );
}

export function ReassignJobDialog({
  projectSlug,
  batchId,
  open,
  onOpenChange,
}: {
  projectSlug: string;
  batchId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("projects");
  useProjectDataset(projectSlug);
  const batch = getProjectBatch(projectSlug, batchId);
  const autoLabel = t("annotateBoard.reassignDialog.autoAnnotation");
  const labelers = useMemo(
    () =>
      getAvailableLabelers(
        t("annotateBoard.you"),
        t("annotateBoard.reassignDialog.waveLabeling"),
        autoLabel,
      ),
    [t, autoLabel],
  );
  const currentLabeler = batch?.labeler ?? getLabelerName();

  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(() =>
    resolveLabelerOptionId(labelers, currentLabeler),
  );
  const [autoRunning, setAutoRunning] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setSearch("");
      setSelectedId(resolveLabelerOptionId(labelers, currentLabeler));
    }
    onOpenChange(nextOpen);
  };

  const filteredLabelers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return labelers;
    return labelers.filter(
      (l) =>
        l.displayName.toLowerCase().includes(q) ||
        (l.email?.toLowerCase().includes(q) ?? false),
    );
  }, [labelers, search]);

  const selectedOption = labelers.find((l) => l.id === selectedId);
  const hasChange = selectedOption != null && selectedOption.displayName !== currentLabeler;
  // 自动标注是可重复执行的动作（失败可重试），不受“标注员是否变化”限制。
  const canConfirm = selectedOption != null && (hasChange || selectedOption.type === "auto");

  async function runAutoAnnotation() {
    if (autoRunning) return;
    setAutoRunning(true);
    const toastId = toast.loading(t("annotateBoard.autoLabelRunning"));
    try {
      assignBatchToAnnotating(projectSlug, batchId, autoLabel);
      const result = await autoAnnotateBatch(projectSlug, batchId);
      if (result.totalShapes > 0) {
        toast.success(
          t("annotateBoard.autoLabelNeedsReview", {
            images: result.labeledImages,
            shapes: result.totalShapes,
            unannotated: result.unannotatedImages,
          }),
          { id: toastId },
        );
      } else {
        toast.info(t("annotateBoard.autoLabelEmpty"), { id: toastId });
      }
      handleOpenChange(false);
    } catch (err) {
      toast.error(apiErrorMessage(err, t("annotateBoard.autoLabelFailed")), { id: toastId });
    } finally {
      setAutoRunning(false);
    }
  }

  const handleReassign = () => {
    if (!selectedOption || !canConfirm || autoRunning) return;
    if (selectedOption.type === "auto") {
      void runAutoAnnotation();
      return;
    }
    reassignBatchLabeler(projectSlug, batchId, selectedOption.displayName);
    handleOpenChange(false);
  };

  if (!batch) return null;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        aria-describedby={undefined}
        className="m3-reassign-dialog flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        <div className="flex items-center border-b px-6 py-4 pr-12">
          <SheetTitle className="text-lg font-semibold">{t("annotateBoard.reassignDialog.title")}</SheetTitle>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-6 py-4">
          <div className="relative mb-4">
            <i
              className="far fa-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              placeholder={t("annotateBoard.reassignDialog.searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-9 text-sm shadow-none"
            />
          </div>

          <ScrollAreaFill className="flex min-h-0 flex-1 flex-col">
            <h2 className="mb-2 text-sm font-semibold text-foreground">
              {t("annotateBoard.reassignDialog.labelers")}
            </h2>
            <div className="flex flex-col gap-1">
              {filteredLabelers.map((option) => (
                <LabelerOptionRow
                  key={option.id}
                  option={option}
                  selected={selectedId === option.id}
                  disabled={autoRunning}
                  onSelect={() => setSelectedId(option.id)}
                />
              ))}
              {filteredLabelers.length === 0 ? (
                <div className={emptyStateClass}>
                  <p className="text-sm text-muted-foreground">
                    {t("annotateBoard.reassignDialog.noLabelersFound")}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="mt-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="gap-2 shadow-none"
                onClick={() => toast.info(`${t("annotateBoard.reassignDialog.inviteLabeler")} - 功能开发中`)}
              >
                <i className="far fa-user-plus" aria-hidden />
                {t("annotateBoard.reassignDialog.inviteLabeler")}
              </Button>
            </div>
          </ScrollAreaFill>
        </div>

        <div className="border-t px-6 py-4">
          <Button
            type="button"
            size="toolbar"
            className="w-full gap-2"
            disabled={!canConfirm || autoRunning}
            onClick={handleReassign}
          >
            {autoRunning ? (
              <i className="fas fa-circle-notch fa-spin text-xs" aria-hidden />
            ) : null}
            {selectedOption?.type === "auto"
              ? t("annotateBoard.reassignDialog.runAutoAnnotation")
              : t("annotateBoard.reassignDialog.confirm")}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
