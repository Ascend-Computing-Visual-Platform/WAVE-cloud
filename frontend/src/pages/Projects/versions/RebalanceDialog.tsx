import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RebalanceSlider } from "./RebalanceSlider";
import { initialSplitCounts, pctFromCount } from "./versionSplitUtils";

export function RebalanceDialog({
  open,
  totalImages,
  initialTrainPct,
  initialValidPct,
  onCancel,
  onSave,
}: {
  open: boolean;
  totalImages: number;
  initialTrainPct: number;
  initialValidPct: number;
  onCancel: () => void;
  onSave: (trainPct: number, validPct: number) => void;
}) {
  const { t } = useTranslation("projects");
  const [trainCount, setTrainCount] = useState(() =>
    initialSplitCounts(totalImages, initialTrainPct, initialValidPct).trainCount,
  );
  const [validCount, setValidCount] = useState(() =>
    initialSplitCounts(totalImages, initialTrainPct, initialValidPct).validCount,
  );

  function handleSliderChange(newTrain: number, newValid: number) {
    setTrainCount(newTrain);
    setValidCount(newValid);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="sm:max-w-lg" showCloseButton>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <i className="far fa-chart-pie text-primary" aria-hidden />
            {t("versionsPage.rebalanceTitle")}
          </DialogTitle>
        </DialogHeader>

        <Alert variant="default" className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          <i className="fas fa-exclamation-triangle" aria-hidden />
          <AlertDescription>{t("versionsPage.rebalanceWarning")}</AlertDescription>
        </Alert>

        <RebalanceSlider
          trainCount={trainCount}
          validCount={validCount}
          totalImages={totalImages}
          onChange={handleSliderChange}
        />

        <DialogFooter>
          <Button type="button" variant="ghost" size="toolbar" onClick={onCancel}>
            {t("versionsPage.cancel")}
          </Button>
          <Button
            type="button"
            size="toolbar"
            onClick={() =>
              onSave(
                pctFromCount(trainCount, totalImages),
                pctFromCount(validCount, totalImages),
              )
            }
          >
            {t("versionsPage.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
