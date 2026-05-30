import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pe } from "./projectM3Classes";

export function ProjectNoImagesEmptyPanel({
  uploadHref,
  titleKey = "versionsPage.emptyTitle",
  descriptionKey = "versionsPage.emptyDescription",
  buttonKey = "versionsPage.uploadImages",
  iconClassName = "fal fa-layer-plus",
}: {
  uploadHref: string;
  titleKey?: string;
  descriptionKey?: string;
  buttonKey?: string;
  iconClassName?: string;
}) {
  const { t } = useTranslation("projects");

  return (
    <div className="emptyWrapper w-full">
      <div className="emptyStateContent mb-10">
        <div
          className="emptyStateGlow absolute z-0 size-60 rounded-full md:size-72"
          aria-hidden
        />
        <div
          className={cn(
            pe.iconFrame,
            "emptyStateIcon relative z-10 size-48 rounded-[var(--radius-xl)] text-5xl md:size-72 md:text-6xl",
          )}
          aria-hidden
        >
          <i className={iconClassName} />
        </div>
      </div>
      <div className="emptyStateCTAGroup">
        <div className="emptyStateText">
          <span className={cn(pe.titleSm, "title block text-foreground")}>{t(titleKey)}</span>
          <span className={cn(pe.body, "description block")}>{t(descriptionKey)}</span>
        </div>
        <div className="emptyStateButtons">
          <Button
            size="sm"
            className="gap-2 rounded-[var(--radius-full)] shadow-none"
            asChild
          >
            <Link to={uploadHref}>
              <i className="fas fa-arrow-up text-xs" aria-hidden />
              {t(buttonKey)}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
