import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { ProjectNoImagesEmptyPanel } from "../shared/ProjectNoImagesEmptyPanel";
import { pe } from "../shared/projectM3Classes";
import type { ProjectDataset } from "../shared/projectDatasetStore";
import {
  countDatasetClasses,
  countUnannotatedImages,
  defaultVersionName,
  type VersionWizardStep,
} from "./versionUtils";
import "./project-versions.css";

function VersionsPageHeader({ iconClassName }: { iconClassName: string }) {
  const { t } = useTranslation("projects");
  return (
    <header className="m3-versions-header">
      <div className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
          <i className={iconClassName} aria-hidden />
        </div>
        <h1 className={pe.titleMd}>{t("versionsPage.title")}</h1>
      </div>
    </header>
  );
}

function SplitDisplay({
  trainCount,
  validCount,
  testCount,
}: {
  trainCount: number;
  validCount: number;
  testCount: number;
}) {
  const total = trainCount + validCount + testCount || 1;
  const trainPct = Math.round((trainCount / total) * 100);
  const validPct = Math.round((validCount / total) * 100);
  const testPct = Math.round((testCount / total) * 100);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 items-center justify-between gap-3 px-2 text-sm md:gap-4 md:px-6">
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-primary bg-primary/10 px-1.5 text-xs text-primary">
            <span className="fa fa-running" aria-hidden />
            <span className="font-bold">Train</span>
          </div>
          <span className="text-muted-foreground">
            {trainCount} ({trainPct}%)
          </span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-sky-600 bg-sky-100 px-1.5 text-xs text-sky-700 dark:border-sky-500 dark:bg-sky-950/40 dark:text-sky-300">
            <span className="fa fa-shield-check" aria-hidden />
            <span className="font-bold">Valid</span>
          </div>
          <span className="text-muted-foreground">
            {validCount} ({validPct}%)
          </span>
        </div>
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex h-6 w-16 items-center gap-1.5 overflow-hidden rounded-md border-2 border-amber-600 bg-amber-100 px-1.5 text-xs text-yellow-700 dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-300">
            <span className="fa fa-vial" aria-hidden />
            <span className="font-bold">Test</span>
          </div>
          <span className="text-muted-foreground">
            {testCount} ({testPct}%)
          </span>
        </div>
      </div>
      <div className="m3-version-split-bar">
        <div
          className="m3-version-split-segment rounded-l-full bg-primary/25 ring-1 ring-inset ring-primary"
          style={{ width: `${trainPct}%` }}
        />
        <div
          className="m3-version-split-segment bg-sky-200 ring-1 ring-inset ring-sky-600 dark:bg-sky-900/50"
          style={{ width: `${validPct}%` }}
        />
        <div
          className="m3-version-split-segment rounded-r-full bg-amber-200 ring-1 ring-inset ring-amber-600 dark:bg-amber-900/50"
          style={{ width: `${testPct}%` }}
        />
      </div>
    </div>
  );
}

function UsesCreditsChip({ showText }: { showText?: boolean }) {
  const { t } = useTranslation("projects");
  return (
    <span className="m3-version-credits-chip">
      <i className="far fa-coins" aria-hidden />
      {showText ? t("versionsPage.usesCredits") : null}
    </span>
  );
}

function WizardSection({
  step,
  number,
  title,
  done,
  collapsed,
  expandable,
  onEdit,
  children,
}: {
  step: VersionWizardStep;
  number: number;
  title: React.ReactNode;
  done?: boolean;
  collapsed: boolean;
  expandable?: React.ReactNode;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation("projects");
  return (
    <section
      data-section={step}
      className={cn(
        "m3-version-section",
        done && "done",
        collapsed && "collapsed",
      )}
    >
      <div className="m3-version-section-number">{number}</div>
      <div className="min-w-0">
        <div className="m3-version-section-head">
          <h4>{title}</h4>
          {expandable ? (
            <div className="m3-version-expandable">{expandable}</div>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-7 shrink-0 px-2 text-xs shadow-none"
            onClick={onEdit}
          >
            {collapsed ? t("versionsPage.edit") : t("versionsPage.collapse")}
          </Button>
        </div>
        <div className="m3-version-section-body">{children}</div>
      </div>
    </section>
  );
}

export function VersionsGenerateView({
  projectSlug,
  workspaceSlug,
  dataset,
}: {
  projectSlug: string;
  workspaceSlug?: string;
  dataset: ProjectDataset;
}) {
  const { t } = useTranslation("projects");
  const ws = workspaceSlug ? `?workspace=${encodeURIComponent(workspaceSlug)}` : "";
  const base = `/projects/${projectSlug}`;

  const imageCount = dataset.images.length;
  const classCount = useMemo(() => countDatasetClasses(dataset), [dataset]);
  const unannotatedCount = useMemo(() => countUnannotatedImages(dataset), [dataset]);
  const hasImages = imageCount > 0;

  const [versionName, setVersionName] = useState(() => defaultVersionName());
  const [versionNotes, setVersionNotes] = useState("");
  const [expandedStep, setExpandedStep] = useState<VersionWizardStep>(() =>
    hasImages ? "splits" : "images",
  );

  const trainCount = hasImages ? imageCount : 0;
  const validCount = 0;
  const testCount = 0;

  function goToStep(step: VersionWizardStep) {
    setExpandedStep(step);
  }

  function handleCreate() {
    notifyComingSoon(t("versionsPage.createVersion"));
  }

  if (!hasImages) {
    return (
      <div className="m3-versions-page">
        <div className="m3-versions-scroll">
          <VersionsPageHeader iconClassName="fal fa-layer-plus" />
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pb-10 pt-2 sm:px-6">
            <ProjectNoImagesEmptyPanel uploadHref={`${base}/upload${ws}`} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="m3-versions-page">
      <div className="m3-versions-scroll">
        <VersionsPageHeader iconClassName="fa-light fa-rectangle-vertical-history" />

        <div className="m3-versions-body">
          <aside className="m3-version-selector" aria-label={t("versionsPage.versionList")}>
            <div className="m3-version-list">
              <div className="m3-version-list-header">{t("versionsPage.title")}</div>
              <div className="m3-version-list-empty">
                <p className="m-0">{t("versionsPage.noVersionsYet")}</p>
              </div>
            </div>
          </aside>

          <div className="m3-versions-content">
            <div className="m3-version-train-alert" role="status">
              <div className="m3-version-train-alert-head">
                <i className="far fa-bolt text-sm" aria-hidden />
                <span>{t("versionsPage.trainAlertTitle")}</span>
              </div>
              <div className="m3-version-train-alert-body">
                {t("versionsPage.trainAlertBody")}
              </div>
            </div>

            <div className="m3-version-wizard">
              <div className="m3-version-wizard-intro">
                <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground">
                  {t("versionsPage.createNewVersion")}
                  <UsesCreditsChip showText />
                </h2>
                <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
                  {t("versionsPage.createNewVersionDesc")}
                </p>
                <div className="mt-8 flex max-w-lg flex-col gap-2">
                  <label htmlFor="versionName" className="text-sm font-medium text-foreground">
                    {t("versionsPage.versionNameLabel")}
                  </label>
                  <input
                    id="versionName"
                    type="text"
                    className="m3-versions-input"
                    value={versionName}
                    maxLength={50}
                    placeholder={defaultVersionName()}
                    onChange={(e) => setVersionName(e.target.value)}
                  />
                </div>
              </div>

              <WizardSection
                step="images"
                number={1}
                title={t("versionsPage.sourceImages")}
                done={hasImages}
                collapsed={expandedStep !== "images"}
                onEdit={() => goToStep("images")}
                expandable={
                  hasImages ? (
                    <>
                      <div>
                        <div>{t("versionsPage.images")}:</div>
                        <div>{imageCount}</div>
                      </div>
                      <div>
                        <div>{t("versionsPage.classes")}:</div>
                        <div>{classCount}</div>
                      </div>
                      {unannotatedCount > 0 ? (
                        <div className="warn">
                          <div>{t("versionsPage.unannotated")}:</div>
                          <div>{unannotatedCount}</div>
                        </div>
                      ) : null}
                    </>
                  ) : undefined
                }
              >
                <p className="m3-version-section-desc">{t("versionsPage.sourceImagesDesc")}</p>
                {hasImages ? (
                  <>
                    <div className="m3-version-spread">
                      <div>
                        {t("versionsPage.imageCount", { count: imageCount })}
                      </div>
                      <Link to={`${base}/dataset${ws}`}>{t("versionsPage.viewAllImages")}</Link>
                    </div>
                    <div className="m3-version-image-strip">
                      <div className="m3-version-image-strip-inner">
                        {dataset.images.slice(0, 12).map((img) => (
                          <span key={img.id} className="m3-version-image-thumb">
                            <img src={img.previewUrl} alt={img.name} title={img.name} />
                          </span>
                        ))}
                      </div>
                      {dataset.images.length > 4 ? (
                        <div className="m3-version-image-fade" aria-hidden />
                      ) : null}
                    </div>
                  </>
                ) : (
                  <p className="mb-4 text-sm text-muted-foreground">
                    {t("versionsPage.noImagesHint")}
                  </p>
                )}
                <div className="m3-version-actions">
                  {hasImages ? (
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-[var(--radius-full)] shadow-none"
                      onClick={() => goToStep("splits")}
                    >
                      {t("versionsPage.continue")}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="gap-2 rounded-[var(--radius-full)] shadow-none"
                    asChild
                  >
                    <Link to={`${base}/upload${ws}`}>
                      <i className="far fa-plus" aria-hidden />
                      {t("versionsPage.addMoreImages")}
                    </Link>
                  </Button>
                </div>
              </WizardSection>

              <WizardSection
                step="splits"
                number={2}
                title={t("versionsPage.trainTestSplit")}
                done={hasImages}
                collapsed={expandedStep !== "splits"}
                onEdit={() => goToStep("splits")}
                expandable={
                  hasImages ? (
                    <>
                      <div>
                        <div>{t("versionsPage.trainingSet")}:</div>
                        <div>{t("versionsPage.imageCount", { count: trainCount })}</div>
                      </div>
                      <div>
                        <div>{t("versionsPage.validationSet")}:</div>
                        <div>{t("versionsPage.imageCount", { count: validCount })}</div>
                      </div>
                      <div>
                        <div>{t("versionsPage.testingSet")}:</div>
                        <div>{t("versionsPage.imageCount", { count: testCount })}</div>
                      </div>
                    </>
                  ) : undefined
                }
              >
                <div className="m3-version-split-panel">
                  <SplitDisplay
                    trainCount={trainCount}
                    validCount={validCount}
                    testCount={testCount}
                  />
                </div>
                <div className="m3-version-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    onClick={() => goToStep("images")}
                  >
                    {t("versionsPage.back")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    disabled={!hasImages}
                    onClick={() => goToStep("preprocessing")}
                  >
                    {t("versionsPage.continue")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="gap-2 rounded-[var(--radius-full)] shadow-none"
                    onClick={() => notifyComingSoon(t("versionsPage.rebalance"))}
                  >
                    <i className="far fa-balance-scale-right" aria-hidden />
                    {t("versionsPage.rebalance")}
                  </Button>
                </div>
              </WizardSection>

              <WizardSection
                step="preprocessing"
                number={3}
                title={t("versionsPage.preprocessing")}
                collapsed={expandedStep !== "preprocessing"}
                onEdit={() => goToStep("preprocessing")}
                expandable={
                  <>
                    <div>
                      <div>{t("versionsPage.autoOrient")}:</div>
                      <div>{t("versionsPage.applied")}</div>
                    </div>
                    <div>
                      <div>{t("versionsPage.resize")}:</div>
                      <div>{t("versionsPage.resizeStretch512")}</div>
                    </div>
                  </>
                }
              >
                <p className="m3-version-section-desc">{t("versionsPage.preprocessingDesc")}</p>
                <div className="m3-version-setting-list">
                  <div className="m3-version-setting-row">
                    <div className="content">
                      <h4>{t("versionsPage.autoOrient")}</h4>
                    </div>
                    <button
                      type="button"
                      className="edit-link"
                      onClick={() => notifyComingSoon(t("versionsPage.autoOrient"))}
                    >
                      {t("versionsPage.edit")}
                    </button>
                  </div>
                  <div className="m3-version-setting-row">
                    <div className="content">
                      <h4>{t("versionsPage.resize")}</h4>
                      <p>{t("versionsPage.resizeStretch512")}</p>
                    </div>
                    <button
                      type="button"
                      className="edit-link"
                      onClick={() => notifyComingSoon(t("versionsPage.resize"))}
                    >
                      {t("versionsPage.edit")}
                    </button>
                  </div>
                  <button
                    type="button"
                    className="m3-version-add-row"
                    onClick={() => notifyComingSoon(t("versionsPage.addPreprocessing"))}
                  >
                    <i className="fas fa-plus-circle" aria-hidden />
                    {t("versionsPage.addPreprocessing")}
                  </button>
                </div>
                <div className="m3-version-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    onClick={() => goToStep("splits")}
                  >
                    {t("versionsPage.back")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    onClick={() => goToStep("augmentation")}
                  >
                    {t("versionsPage.continue")}
                  </Button>
                </div>
              </WizardSection>

              <WizardSection
                step="augmentation"
                number={4}
                title={t("versionsPage.augmentation")}
                collapsed={expandedStep !== "augmentation"}
                onEdit={() => goToStep("augmentation")}
                expandable={
                  <div>
                    <div>{t("versionsPage.turnedOff")}</div>
                  </div>
                }
              >
                <p className="m3-version-section-desc">{t("versionsPage.augmentationDesc")}</p>
                <div className="m3-version-setting-list">
                  <button
                    type="button"
                    className="m3-version-add-row"
                    onClick={() => notifyComingSoon(t("versionsPage.addAugmentation"))}
                  >
                    <i className="fa-regular fa-plus" aria-hidden />
                    {t("versionsPage.addAugmentation")}
                  </button>
                </div>
                <div className="m3-version-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    onClick={() => goToStep("preprocessing")}
                  >
                    {t("versionsPage.back")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    onClick={() => goToStep("review")}
                  >
                    {t("versionsPage.continue")}
                  </Button>
                </div>
              </WizardSection>

              <WizardSection
                step="review"
                number={5}
                title={
                  <>
                    {t("versionsPage.create")}
                    <UsesCreditsChip />
                  </>
                }
                collapsed={expandedStep !== "review"}
                onEdit={() => goToStep("review")}
              >
                <p className="m3-version-section-desc">{t("versionsPage.reviewDesc")}</p>
                <p className="my-3 text-sm text-foreground">
                  <strong>{t("versionsPage.maxVersionSize")}:</strong> {imageCount}
                  <br />
                  <button
                    type="button"
                    className="mt-1 text-sm font-medium text-primary hover:underline"
                    onClick={() => notifyComingSoon(t("versionsPage.sizeCalculation"))}
                  >
                    {t("versionsPage.seeCalculation")}
                  </button>
                </p>
                <div className="mb-6 mt-4">
                  <label
                    htmlFor="versionNotes"
                    className="mb-2 block text-sm font-medium text-foreground"
                  >
                    {t("versionsPage.versionNotesLabel")}
                  </label>
                  <textarea
                    id="versionNotes"
                    rows={5}
                    className="m3-versions-textarea"
                    placeholder={t("versionsPage.versionNotesPlaceholder")}
                    value={versionNotes}
                    onChange={(e) => setVersionNotes(e.target.value)}
                  />
                </div>
                <div className="m3-version-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    onClick={() => goToStep("augmentation")}
                  >
                    {t("versionsPage.back")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-[var(--radius-full)] shadow-none"
                    disabled={!hasImages || !versionName.trim()}
                    onClick={handleCreate}
                  >
                    {t("versionsPage.create")}
                  </Button>
                </div>
              </WizardSection>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
