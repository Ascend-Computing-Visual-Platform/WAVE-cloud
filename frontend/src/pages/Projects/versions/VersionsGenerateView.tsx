import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/input";
import { listProjectVersions, createProjectVersion } from "@/api/versions";
import type { ProjectVersionItem } from "@/types/api";
import { apiErrorMessage } from "@/api/client";
import { ProjectNoImagesEmptyPanel } from "../shared/ProjectNoImagesEmptyPanel";
import type { ProjectDataset } from "../shared/projectDatasetStore";
import {
  countDatasetClasses,
  countUnannotatedImages,
  defaultVersionName,
  type VersionWizardStep,
} from "./versionUtils";
import type { PreprocessingStep } from "./preprocessingTypes";
import {
  getPreprocessingConfig,
  newStepId,
  preprocessingSummary,
  stepsToApiPayload,
} from "./preprocessingTypes";
import { PreprocessingDialog } from "./PreprocessingDialog";
import type { AugmentationStep } from "./augmentationTypes";
import { augStepsToApiPayload, augSummaryText, getAugmentationConfig } from "./augmentationTypes";
import { AugmentationDialog } from "./AugmentationDialog";
import { RebalanceDialog } from "./RebalanceDialog";
import { SplitDisplay } from "./SplitDisplay";
import { UsesCreditsChip } from "./UsesCreditsChip";
import { VersionWizardSection } from "./VersionWizardSection";
import { VersionsPageHeader } from "./VersionsPageHeader";
import "./project-versions.css";

const STEP_ORDER: VersionWizardStep[] = [
  "images",
  "splits",
  "preprocessing",
  "augmentation",
  "review",
];

export function VersionsGenerateView({
  projectSlug,
  workspaceSlug,
  folderGroupSlug,
  dataset,
}: {
  projectSlug: string;
  workspaceSlug?: string;
  folderGroupSlug?: string;
  dataset: ProjectDataset;
}) {
  const { t } = useTranslation("projects");
  const params = new URLSearchParams();
  if (workspaceSlug) params.set("workspace", workspaceSlug);
  if (folderGroupSlug) params.set("group", folderGroupSlug);
  const ws = params.toString() ? `?${params.toString()}` : "";
  const base = `/projects/${projectSlug}`;

  const imageCount = dataset.serverImageTotal ?? dataset.images.length;
  const classCount = useMemo(() => countDatasetClasses(dataset), [dataset]);
  const unannotatedCount = useMemo(() => countUnannotatedImages(dataset), [dataset]);
  const hasImages = imageCount > 0;

  const [versionName, setVersionName] = useState(() => defaultVersionName());
  const [versionNotes, setVersionNotes] = useState("");
  const [expandedStep, setExpandedStep] = useState<VersionWizardStep>(() =>
    hasImages ? "splits" : "images",
  );
  const [versions, setVersions] = useState<ProjectVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(() => !!workspaceSlug);
  const [creating, setCreating] = useState(false);
  const [rebalanceOpen, setRebalanceOpen] = useState(false);
  const [trainPct, setTrainPct] = useState(80);
  const [validPct, setValidPct] = useState(10);
  const [preprocessingOpen, setPreprocessingOpen] = useState(false);
  const [preprocessingSteps, setPreprocessingSteps] = useState<PreprocessingStep[]>(() => [
    { id: newStepId(), type: "auto-orient", params: {} },
    { id: newStepId(), type: "resize", params: { width: 512, height: 512, strategy: "stretch" } },
  ]);
  const [augmentationOpen, setAugmentationOpen] = useState(false);
  const [augmentationSteps, setAugmentationSteps] = useState<AugmentationStep[]>([]);
  const [confirmedSteps, setConfirmedSteps] = useState<Set<VersionWizardStep>>(
    () => new Set(hasImages ? ["images"] : []),
  );

  const trainCount = hasImages ? Math.round((trainPct / 100) * imageCount) : 0;
  const validCount = hasImages ? Math.round((validPct / 100) * imageCount) : 0;
  const testCount = hasImages ? imageCount - trainCount - validCount : 0;
  const effectiveWs = workspaceSlug ?? "";

  useEffect(() => {
    if (!effectiveWs) return;
    let cancelled = false;
    void listProjectVersions(effectiveWs, projectSlug)
      .then((data) => {
        if (!cancelled) setVersions(data);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setVersionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveWs, projectSlug]);

  function goToStep(step: VersionWizardStep) {
    const targetIdx = STEP_ORDER.indexOf(step);
    const currentIdx = STEP_ORDER.indexOf(expandedStep);
    if (targetIdx < currentIdx) {
      setConfirmedSteps((prev) => {
        const next = new Set(prev);
        for (let i = targetIdx; i < STEP_ORDER.length; i++) {
          next.delete(STEP_ORDER[i]);
        }
        return next;
      });
    }
    setExpandedStep(step);
  }

  function confirmAndGoNext() {
    setConfirmedSteps((prev) => new Set(prev).add(expandedStep));
    const idx = STEP_ORDER.indexOf(expandedStep);
    if (idx < STEP_ORDER.length - 1) {
      setExpandedStep(STEP_ORDER[idx + 1]);
    }
  }

  async function handleCreate() {
    if (!effectiveWs) {
      toast.error("无法确定工作空间");
      return;
    }
    setCreating(true);
    try {
      const imageIds = dataset.images.map((img) => img.id);
      const resizeStep = preprocessingSteps.find((s) => s.type === "resize");
      const resizeW = (resizeStep?.params.width as number) ?? 512;
      const resizeH = (resizeStep?.params.height as number) ?? 512;
      const resizeStrategy = resizeStep
        ? `stretch_${resizeW}x${resizeH}`
        : "stretch_512x512";
      const created = await createProjectVersion(effectiveWs, projectSlug, {
        name: versionName.trim() || defaultVersionName(),
        notes: versionNotes.trim() || undefined,
        image_ids: imageIds,
        train_ratio: trainPct / 100,
        valid_ratio: validPct / 100,
        test_ratio: (100 - trainPct - validPct) / 100,
        resize_strategy: resizeStrategy,
        preprocessing: stepsToApiPayload(preprocessingSteps),
        augmentation:
          augmentationSteps.length > 0 ? augStepsToApiPayload(augmentationSteps) : undefined,
      });
      setVersions((prev) => [created, ...prev]);
      setVersionName(defaultVersionName());
      setVersionNotes("");
      setExpandedStep("images");
      toast.success(t("versionsPage.versionCreated"));
    } catch (err) {
      toast.error(apiErrorMessage(err, "创建版本失败"));
    } finally {
      setCreating(false);
    }
  }

  if (!hasImages) {
    return (
      <div className="m3-versions-page">
        <div className="m3-versions-scroll">
          <VersionsPageHeader iconClassName="fal fa-layer-plus" />
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 pb-10 pt-2 sm:px-6">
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
              {versionsLoading ? (
                <div className="m3-version-list-empty">
                  <p className="m-0 text-muted-foreground">...</p>
                </div>
              ) : versions.length === 0 ? (
                <div className="m3-version-list-empty">
                  <p className="m-0">{t("versionsPage.noVersionsYet")}</p>
                </div>
              ) : (
                <div className="m3-version-list-items">
                  {versions.map((ver) => (
                    <div key={ver.id} className="m3-version-card">
                      <div className="m3-version-card-top">
                        <span className="m3-version-card-name">{ver.name}</span>
                      </div>
                      <div className="m3-version-card-chips">
                        <span className="m3-version-chip m3-version-chip-id">v{ver.version_num}</span>
                        <span className="m3-version-chip">
                          <i className="far fa-images" aria-hidden />
                          {ver.image_count}
                        </span>
                        {ver.resize_strategy ? (
                          <span className="m3-version-chip">
                            <i className="far fa-expand" aria-hidden />
                            {ver.resize_strategy.replace("stretch_", "").replace("x", "\u00d7")}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          <div className="m3-versions-content">
            <div className="m3-version-train-alert" role="status">
              <div className="m3-version-train-alert-head">
                <i className="far fa-bolt text-sm" aria-hidden />
                <span>{t("versionsPage.trainAlertTitle")}</span>
              </div>
              <div className="m3-version-train-alert-body">{t("versionsPage.trainAlertBody")}</div>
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
                <InputField
                  id="versionName"
                  label={t("versionsPage.versionNameLabel")}
                  value={versionName}
                  maxLength={50}
                  placeholder={defaultVersionName()}
                  fieldClassName="mt-8 max-w-lg"
                  onChange={(e) => setVersionName(e.target.value)}
                />
              </div>

              <VersionWizardSection
                step="images"
                number={1}
                title={t("versionsPage.sourceImages")}
                done={confirmedSteps.has("images")}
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
                <div className="m3-version-spread">
                  <div>{t("versionsPage.imageCount", { count: imageCount })}</div>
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
                <div className="m3-version-actions">
                  <Button type="button" size="toolbar" onClick={confirmAndGoNext}>
                    {t("versionsPage.continue")}
                  </Button>
                  <Button type="button" variant="secondary" size="toolbar" className="gap-2" asChild>
                    <Link to={`${base}/upload${ws}`}>
                      <i className="far fa-plus" aria-hidden />
                      {t("versionsPage.addMoreImages")}
                    </Link>
                  </Button>
                </div>
              </VersionWizardSection>

              <VersionWizardSection
                step="splits"
                number={2}
                title={t("versionsPage.trainTestSplit")}
                done={confirmedSteps.has("splits")}
                collapsed={expandedStep !== "splits"}
                onEdit={() => goToStep("splits")}
                expandable={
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
                  <Button type="button" variant="ghost" size="toolbar" onClick={() => goToStep("images")}>
                    {t("versionsPage.back")}
                  </Button>
                  <Button type="button" size="toolbar" onClick={confirmAndGoNext}>
                    {t("versionsPage.continue")}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="toolbar"
                    className="ml-auto gap-2"
                    onClick={() => setRebalanceOpen(true)}
                  >
                    <i className="far fa-balance-scale-right" aria-hidden />
                    {t("versionsPage.rebalance")}
                  </Button>
                </div>
              </VersionWizardSection>

              <VersionWizardSection
                step="preprocessing"
                number={3}
                title={t("versionsPage.preprocessing")}
                done={confirmedSteps.has("preprocessing")}
                collapsed={expandedStep !== "preprocessing"}
                onEdit={() => goToStep("preprocessing")}
                expandable={
                  <>
                    {preprocessingSteps.map((step) => {
                      const config = getPreprocessingConfig(step.type);
                      return (
                        <div key={step.id}>
                          <div>{config?.label ?? step.type}:</div>
                          <div>{preprocessingSummary(step)}</div>
                        </div>
                      );
                    })}
                  </>
                }
              >
                <p className="m3-version-section-desc">{t("versionsPage.preprocessingDesc")}</p>
                <div className="m3-version-setting-list">
                  {preprocessingSteps.map((step) => {
                    const config = getPreprocessingConfig(step.type);
                    return (
                      <div key={step.id} className="m3-version-setting-row">
                        <div className="content">
                          <h4>{config?.label ?? step.type}</h4>
                          <p>{preprocessingSummary(step)}</p>
                        </div>
                        <button
                          type="button"
                          className="edit-link"
                          onClick={() => setPreprocessingOpen(true)}
                        >
                          {t("versionsPage.edit")}
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    className="m3-version-add-row"
                    onClick={() => setPreprocessingOpen(true)}
                  >
                    <i className="fas fa-plus-circle" aria-hidden />
                    {t("versionsPage.addPreprocessing")}
                  </button>
                </div>
                <div className="m3-version-actions">
                  <Button type="button" variant="ghost" size="toolbar" onClick={() => goToStep("splits")}>
                    {t("versionsPage.back")}
                  </Button>
                  <Button type="button" size="toolbar" onClick={confirmAndGoNext}>
                    {t("versionsPage.continue")}
                  </Button>
                </div>
              </VersionWizardSection>

              <VersionWizardSection
                step="augmentation"
                number={4}
                title={t("versionsPage.augmentation")}
                done={confirmedSteps.has("augmentation")}
                collapsed={expandedStep !== "augmentation"}
                onEdit={() => goToStep("augmentation")}
                expandable={
                  augmentationSteps.length === 0 ? (
                    <div>
                      <div>{t("versionsPage.turnedOff")}</div>
                    </div>
                  ) : (
                    <>
                      {augmentationSteps.map((step) => {
                        const config = getAugmentationConfig(step.type);
                        return (
                          <div key={step.id}>
                            <div>{config?.label ?? step.type}:</div>
                            <div>{augSummaryText(step)}</div>
                          </div>
                        );
                      })}
                    </>
                  )
                }
              >
                <p className="m3-version-section-desc">{t("versionsPage.augmentationDesc")}</p>
                <div className="m3-version-setting-list">
                  {augmentationSteps.map((step) => {
                    const config = getAugmentationConfig(step.type);
                    return (
                      <div key={step.id} className="m3-version-setting-row">
                        <div className="content">
                          <h4>{config?.label ?? step.type}</h4>
                          <p>{augSummaryText(step)}</p>
                        </div>
                        <button
                          type="button"
                          className="edit-link"
                          onClick={() => setAugmentationOpen(true)}
                        >
                          {t("versionsPage.edit")}
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    className="m3-version-add-row"
                    onClick={() => setAugmentationOpen(true)}
                  >
                    <i className="fa-regular fa-plus" aria-hidden />
                    {t("versionsPage.addAugmentation")}
                  </button>
                </div>
                <div className="m3-version-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    size="toolbar"
                    onClick={() => goToStep("preprocessing")}
                  >
                    {t("versionsPage.back")}
                  </Button>
                  <Button type="button" size="toolbar" onClick={confirmAndGoNext}>
                    {t("versionsPage.continue")}
                  </Button>
                </div>
              </VersionWizardSection>

              <VersionWizardSection
                step="review"
                number={5}
                title={
                  <>
                    {t("versionsPage.create")}
                    <UsesCreditsChip />
                  </>
                }
                done={confirmedSteps.has("review")}
                collapsed={expandedStep !== "review"}
                onEdit={() => goToStep("review")}
              >
                <p className="m3-version-section-desc">{t("versionsPage.reviewDesc")}</p>
                <p className="my-3 text-sm text-foreground">
                  <strong>{t("versionsPage.maxVersionSize")}:</strong> {imageCount}
                </p>
                <div className="mb-6 mt-4">
                  <label htmlFor="versionNotes" className="mb-2 block text-sm font-medium text-foreground">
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
                    size="toolbar"
                    onClick={() => goToStep("augmentation")}
                  >
                    {t("versionsPage.back")}
                  </Button>
                  <Button
                    type="button"
                    size="toolbar"
                    disabled={!hasImages || !versionName.trim() || creating}
                    onClick={() => {
                      void handleCreate();
                    }}
                  >
                    {creating ? t("versionsPage.creating") : t("versionsPage.create")}
                  </Button>
                </div>
              </VersionWizardSection>
            </div>
          </div>
        </div>
      </div>

      <RebalanceDialog
        key={rebalanceOpen ? "open" : "closed"}
        open={rebalanceOpen}
        totalImages={imageCount}
        initialTrainPct={trainPct}
        initialValidPct={validPct}
        onCancel={() => setRebalanceOpen(false)}
        onSave={(newTrain, newValid) => {
          setTrainPct(newTrain);
          setValidPct(newValid);
          setRebalanceOpen(false);
          toast.success(`${t("versionsPage.rebalance")} - 已保存`);
        }}
      />

      <PreprocessingDialog
        open={preprocessingOpen}
        onOpenChange={setPreprocessingOpen}
        steps={preprocessingSteps}
        onConfirm={(newSteps) => {
          setPreprocessingSteps(newSteps);
          toast.success("预处理步骤已更新");
        }}
      />

      <AugmentationDialog
        open={augmentationOpen}
        onOpenChange={setAugmentationOpen}
        steps={augmentationSteps}
        onConfirm={(newSteps) => {
          setAugmentationSteps(newSteps);
          toast.success("数据增强步骤已更新");
        }}
      />
    </div>
  );
}
