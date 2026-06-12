import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { M3Select } from "@/components/ui/select";
import type { ProjectSummary } from "@/types/workspace";
import { formatProjectDisplayLabel } from "../shared/projectI18nUtils";

export function AssetAddToProjectDialog({
  open,
  onOpenChange,
  projects,
  selectedCount,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projects: ProjectSummary[];
  selectedCount: number;
  onConfirm: (targetSlug: string) => void | Promise<void>;
}) {
  const { t } = useTranslation("projects");
  const [targetSlug, setTargetSlug] = useState(projects[0]?.slug ?? "");
  const [loading, setLoading] = useState(false);

  const options = projects.map((p) => ({
    value: p.slug,
    label: formatProjectDisplayLabel(p.name),
  }));

  const handleSubmit = async () => {
    if (!targetSlug) return;
    setLoading(true);
    try {
      await onConfirm(targetSlug);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("assetLibrary.addToProjectTitle")}</DialogTitle>
          <DialogDescription>
            {t("assetLibrary.addToProjectDesc", { count: selectedCount })}
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <M3Select
            value={targetSlug}
            onValueChange={setTargetSlug}
            aria-label={t("assetLibrary.filterProjects")}
            options={options}
            disabled={options.length === 0}
          />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {t("versionsPage.cancel")}
          </Button>
          <Button type="button" onClick={() => void handleSubmit()} disabled={loading || !targetSlug}>
            {loading ? t("assetLibrary.addingToProject") : t("assetLibrary.addToProjectConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
