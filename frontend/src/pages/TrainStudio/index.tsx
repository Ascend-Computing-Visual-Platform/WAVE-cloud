import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import { useTrainStudio, type TrainStudioStore } from "./useTrainStudio";
import { labelForStep } from "./utils";
import { StatusBanner, StepHeader } from "./ui";
import { StepTaskType } from "./steps/StepTaskType";
import { StepDataset } from "./steps/StepDataset";
import { StepModelTrain } from "./steps/StepModelTrain";
import { StepCompression } from "./steps/StepCompression";
import { StepCompute } from "./steps/StepCompute";
import { StepExport } from "./steps/StepExport";
import { StepReview } from "./steps/StepReview";
import { SavedConfigsPanel } from "./panels/SavedConfigsPanel";
import type { TrainStudioProjectBinding } from "./types";

export type { TrainStudioProjectBinding } from "./types";
export type { TrainStudioVersionOption } from "./types";

const TOTAL_STEPS = 8;

function WizardNav({
  store,
}: {
  store: TrainStudioStore;
}) {
  const { t, step, setStep, isStepComplete, stepUnreadyReason, createJobFromSpec, selectedProviderReady, providerUnreadyReason, busy } = store;
  const canGoNext = step < TOTAL_STEPS ? isStepComplete[step] === true : false;
  const stepReason = step < TOTAL_STEPS ? stepUnreadyReason(step) : "";
  return (
    <div className="flex flex-col gap-2">
      {step < TOTAL_STEPS && !canGoNext && stepReason ? (
        <p className="text-sm text-destructive">{stepReason}</p>
      ) : null}
      {step === TOTAL_STEPS && !selectedProviderReady && busy !== "create-job" && providerUnreadyReason ? (
        <p className="text-sm text-destructive">{providerUnreadyReason}</p>
      ) : null}
      <div className="flex items-center justify-between rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container)] px-4 py-3">
        <Button
          variant="secondary"
          size="default"
          disabled={step === 1}
          onClick={() => setStep((step - 1) as typeof step)}
        >
          <i className="fa-solid fa-arrow-left" aria-hidden />
          {t("wizardBack")}
        </Button>
        <span className="text-sm text-muted-foreground">
          {t("wizardStep", { current: step, total: TOTAL_STEPS })}
        </span>
        {step < TOTAL_STEPS ? (
          <Button
            variant="default"
            size="default"
            disabled={!canGoNext}
            onClick={() => setStep((step + 1) as typeof step)}
          >
            {t("wizardNext")}
            <i className="fa-solid fa-arrow-right" aria-hidden />
          </Button>
        ) : (
          <Button
            variant="default"
            size="default"
            disabled={busy === "create-job" || !selectedProviderReady}
            onClick={() => void createJobFromSpec()}
          >
            <i className="fa-solid fa-circle-plus" />
            {busy === "create-job" ? t("creatingJob") : t("createTrainingJob")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function TrainStudioPanel({
  project,
  embedded = false,
}: {
  project?: TrainStudioProjectBinding;
  embedded?: boolean;
}) {
  const { t } = useTranslation("trainStudio");
  const store = useTrainStudio({ project });
  const { error, warnings, step, setStep } = store;

  return (
    <div
      className={cn(
        "bg-background px-4 py-5 text-foreground md:px-8",
        embedded ? "h-full min-h-0 overflow-auto" : "",
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <PageHeader
          eyebrow={t("eyebrow")}
          title={project ? t("projectTitle", { name: project.projectName }) : t("title")}
          actions={
            <div className="flex items-center gap-2">
              <span className="hidden text-sm text-muted-foreground sm:inline">
                {t("wizardStep", { current: step, total: TOTAL_STEPS })}
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={t(`step${labelForStep(n)}`)}
                    className={cn(
                      "size-2.5 rounded-full transition-colors",
                      n === step
                        ? "bg-primary"
                        : n < step
                          ? "bg-primary/60"
                          : "bg-primary/20",
                    )}
                    onClick={() => n < step && setStep(n as typeof step)}
                  />
                ))}
              </div>
            </div>
          }
        />

        {error ? <StatusBanner tone="error" lines={[error]} /> : null}
        {warnings.length ? <StatusBanner tone="warn" lines={warnings} /> : null}

        <div className="sticky top-0 z-20 mx-auto w-full max-w-2xl bg-background/95 py-2 backdrop-blur">
          <WizardNav store={store} />
        </div>

        <main className="flex flex-col gap-5">
          <section className="flex flex-col gap-4">
            {step === 1 ? (
              <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
                <StepHeader title={t("stepConfig")} />
                <SavedConfigsPanel store={store} mode="load" />
              </div>
            ) : null}
            {step === 2 ? <StepTaskType store={store} /> : null}
            {step === 3 ? <StepDataset store={store} /> : null}
            {step === 4 ? <StepModelTrain store={store} /> : null}
            {step === 5 ? <StepCompression store={store} /> : null}
            {step === 6 ? <StepCompute store={store} /> : null}
            {step === 7 ? <StepExport store={store} /> : null}
            {step === 8 ? <StepReview store={store} /> : null}
          </section>
        </main>
      </div>
    </div>
  );
}

export function TrainStudioPage() {
  return <TrainStudioPanel />;
}
