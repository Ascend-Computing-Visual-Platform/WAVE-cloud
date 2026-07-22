import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ProjectEmptyState } from "./ProjectEmptyState";

export function ProjectNoImagesEmptyPanel({
  uploadHref,
  titleKey = "versionsPage.emptyTitle",
  descriptionKey = "versionsPage.emptyDescription",
  buttonKey = "versionsPage.uploadImages",
  iconClassName = "far fa-code-branch",
}: {
  uploadHref: string;
  titleKey?: string;
  descriptionKey?: string;
  buttonKey?: string;
  iconClassName?: string;
}) {
  const { t } = useTranslation("projects");

  return (
    <ProjectEmptyState
      variant="hero"
      iconClassName={iconClassName}
      title={t(titleKey)}
      description={t(descriptionKey)}
      actions={
        <Button size="toolbar" className="gap-2" asChild>
          <Link to={uploadHref}>
            <i className="fas fa-arrow-up text-xs" aria-hidden />
            {t(buttonKey)}
          </Link>
        </Button>
      }
    />
  );
}
