import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";

import { ProjectConveyor } from "./ProjectConveyor";
import type { ProjectTypeOption } from "./ProjectTypeCard";

export function ProjectPageEmptyState({
  onNewProject,
  onQuickCreate,
}: {
  onNewProject: () => void;
  onQuickCreate: (option: ProjectTypeOption) => void;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation("projects");

  return (
    <div className="flex h-full min-h-0 w-full flex-col md:max-h-full">
      <div className="grid h-full w-full grid-cols-1 grid-rows-[auto_1fr] gap-y-6 lg:grid-cols-2 lg:grid-rows-1 lg:gap-x-4">
        <div className="flex flex-col items-center justify-center px-4 pt-6 sm:px-6 lg:items-start lg:justify-center lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-xl lg:mx-0">
            <p className="text-sm font-medium tracking-wide text-primary uppercase">{t("listEyebrow")}</p>
            <h1 className="mt-2 text-3xl font-normal leading-tight text-foreground sm:text-4xl">
              {t("empty.title")}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              {t("empty.description")}
            </p>
            <div className="mt-8 flex w-full flex-col items-stretch gap-3">
              <Button
                size="lg"
                className="w-full gap-2 rounded-[var(--radius-full)]"
                onClick={onNewProject}
              >
                <i className="far fa-plus text-sm" aria-hidden />
                <span className="whitespace-nowrap">
                  <span className="hidden lg:inline">{t("empty.newProjectShort")}</span>{" "}
                  {t("empty.projectWord")}
                </span>
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="w-full gap-2 rounded-[var(--radius-full)]"
                asChild
              >
                <a
                  href="https://docs.roboflow.com"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <i className="far fa-external-link" aria-hidden />
                  {t("empty.viewTutorial")}
                </a>
              </Button>
              <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card p-4">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
                  <span className="text-center text-sm text-muted-foreground">
                    {t("empty.notSure")}
                  </span>
                  <Button
                    variant="tonal"
                    size="sm"
                    className="gap-2 rounded-[var(--radius-full)]"
                    onClick={() => { void navigate("/copilot"); }}
                  >
                    <i className="far fa-sparkles" aria-hidden />
                    {t("empty.askCopilot")}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="min-h-0 lg:h-full">
          <ProjectConveyor onSelectType={onQuickCreate} />
        </div>
      </div>
    </div>
  );
}
