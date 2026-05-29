import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";
import "./projects-workspace.css";

export function ProjectWorkspaceEmptyPanel({ onNewProject }: { onNewProject: () => void }) {
  const { t } = useTranslation("projects");

  return (
    <div className="m3-workspace-empty col-span-3 flex w-full flex-col items-center py-8 md:py-12">
      <div className="relative mb-8 flex items-center justify-center">
        <div
          className="m3-workspace-empty-glow absolute size-48 rounded-full md:size-64 -z-10"
          aria-hidden
        />
        <div
          className={cn(
            pe.iconFrame,
            "relative z-10 size-24 rounded-[var(--radius-lg)] text-3xl md:size-28",
          )}
          aria-hidden
        >
          <i className="far fa-folder-open" />
        </div>
      </div>
      <div className="z-10 flex max-w-md flex-col items-center gap-3 px-4 text-center">
        <h2 className={cn(pe.titleSm, "text-foreground")}>{t("empty.title")}</h2>
        <p className={pe.body}>{t("workspaceList.emptyWorkspaceHint")}</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-2 rounded-[var(--radius-full)] shadow-none"
            asChild
          >
            <a href="https://docs.roboflow.com" target="_blank" rel="noopener noreferrer">
              <i className="far fa-external-link text-xs" aria-hidden />
              {t("empty.viewTutorial")}
            </a>
          </Button>
          <Button size="sm" className="gap-2 rounded-[var(--radius-full)] shadow-none" onClick={onNewProject}>
            <i className="far fa-plus text-xs" aria-hidden />
            <span className="whitespace-nowrap">
              <span className="hidden lg:inline">{t("empty.newProjectShort")}</span> {t("empty.projectWord")}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
