import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";

import { ProjectConveyor } from "./ProjectConveyor";
import type { ProjectTypeOption } from "./ProjectTypeCard";

export function ProjectOnboardingSkeleton() {
  return (
    <div className="m3-projects-onboarding grid w-full flex-1 grid-cols-1 gap-y-6 px-4 py-8 sm:px-6 lg:grid-cols-2 lg:gap-x-4 lg:px-8">
      <div className="flex flex-col gap-4 lg:justify-center">
        <div className="h-4 w-16 animate-pulse rounded bg-[var(--surface-container-high)]" />
        <div className="h-10 max-w-md animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-container-high)]" />
        <div className="h-20 max-w-lg animate-pulse rounded-[var(--radius-md)] bg-[var(--surface-container-high)]" />
        <div className="mt-4 flex flex-col gap-3">
          <div className="h-12 w-full max-w-xl animate-pulse rounded-[var(--radius-full)] bg-[var(--surface-container-high)]" />
          <div className="h-12 w-full max-w-xl animate-pulse rounded-[var(--radius-full)] bg-[var(--surface-container-high)]" />
        </div>
      </div>
      <div className="min-h-[360px] animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-container-high)] lg:min-h-0" />
    </div>
  );
}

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
    <div className="m3-projects-onboarding flex w-full flex-1 flex-col">
      <div className="grid w-full flex-1 grid-cols-1 gap-y-6 lg:grid-cols-2 lg:gap-x-4">
        <div className="flex flex-col items-center justify-center px-4 pt-6 sm:px-6 lg:items-start lg:justify-center lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-xl lg:mx-0">
            <p className="text-sm font-medium tracking-wide text-primary uppercase">{t("listEyebrow")}</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight leading-tight text-foreground sm:text-3xl">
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
              <div className="overflow-hidden rounded-[var(--radius-md)] bg-[var(--surface-container)] p-4">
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
                    <svg class="inline-block "" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>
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
