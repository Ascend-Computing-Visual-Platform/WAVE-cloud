import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyStateHero } from "@/components/ui/empty-state";
import { InputField } from "@/components/ui/input";
import { ScrollAreaFill, ScrollAreaX } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { cardClass, iconFrameClass, sectionTitleClass } from "@/lib/m3Classes";
import { createProjectVersion } from "@/api/versions";
import type { ProjectVersionItem, JobItem } from "@/types/api";
import { apiErrorMessage } from "@/api/client";
import { listJobs } from "@/api/jobs";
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
import { VersionWizardSection, WizardSummaryItem } from "./VersionWizardSection";
import { VersionDetailView } from "./VersionDetailView";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";
import { STEP_ORDER } from "./wizard/versionWizardConstants";
import { useProjectVersions } from "./useProjectVersions";
import {
  addVersion as storeAddVersion,
  updateVersion as storeUpdateVersion,
  removeVersion as storeRemoveVersion,
  setSelectedVersionId as storeSetSelectedVersionId,
  setShowWizard as storeSetShowWizard,
  saveVersionDraft,
  loadVersionDraft,
} from "./projectVersionStore";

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

  // ---- 从全局 store 读取版本列表和 UI 状态 ----
  const versionState = useProjectVersions(projectSlug);
  const { versions, selectedVersionId, showWizard, loading: versionsLoading } = versionState;

  // ---- 恢复向导草稿 ----
  const [versionName, setVersionName] = useState(() => {
    const draft = loadVersionDraft(projectSlug);
    return draft?.versionName ?? defaultVersionName();
  });
  const [versionNotes, setVersionNotes] = useState(() => {
    const draft = loadVersionDraft(projectSlug);
    return draft?.versionNotes ?? "";
  });
  const [trainPct, setTrainPct] = useState(() => {
    const draft = loadVersionDraft(projectSlug);
    return draft?.trainPct ?? 80;
  });
  const [validPct, setValidPct] = useState(() => {
    const draft = loadVersionDraft(projectSlug);
    return draft?.validPct ?? 10;
  });
  const [preprocessingSteps, setPreprocessingSteps] = useState<PreprocessingStep[]>(() => {
    const draft = loadVersionDraft(projectSlug);
    if (draft?.preprocessingSteps && draft.preprocessingSteps.length > 0) {
      return draft.preprocessingSteps as unknown as PreprocessingStep[];
    }
    return [
      { id: newStepId(), type: "auto-orient", params: {} },
      { id: newStepId(), type: "resize", params: { width: 512, height: 512, strategy: "stretch" } },
    ];
  });
  const [augmentationSteps, setAugmentationSteps] = useState<AugmentationStep[]>(() => {
    const draft = loadVersionDraft(projectSlug);
    if (draft?.augmentationSteps && draft.augmentationSteps.length > 0) {
      return draft.augmentationSteps as unknown as AugmentationStep[];
    }
    return [];
  });
  const [confirmedSteps, setConfirmedSteps] = useState<Set<VersionWizardStep>>(() => {
    const draft = loadVersionDraft(projectSlug);
    if (draft?.confirmedSteps && draft.confirmedSteps.length > 0) {
      return new Set(draft.confirmedSteps as VersionWizardStep[]);
    }
    return new Set(hasImages ? ["images"] : []);
  });

  // ---- 本地 UI 状态 ----
  const [expandedStep, setExpandedStep] = useState<VersionWizardStep | null>(() =>
    hasImages ? "splits" : "images",
  );
  const [creating, setCreating] = useState(false);
  const [rebalanceOpen, setRebalanceOpen] = useState(false);
  const [preprocessingOpen, setPreprocessingOpen] = useState(false);
  const [augmentationOpen, setAugmentationOpen] = useState(false);
  const [preprocessingSampleUrl, setPreprocessingSampleUrl] = useState<
    string | undefined
  >();
  const [augmentationSampleUrl, setAugmentationSampleUrl] = useState<
    string | undefined
  >();
  const [trainingJobs, setTrainingJobs] = useState<JobItem[]>([]);

  // 加载训练任务 — 按当前版本过滤
  useEffect(() => {
    if (!selectedVersionId) return;
    let cancelled = false;
    void (async () => {
      try {
        const jobs = await listJobs({ version_id: selectedVersionId });
        if (!cancelled) setTrainingJobs(jobs);
      } catch {
        // ignore
      }
    })();
    return () => { cancelled = true; };
  }, [selectedVersionId]);

  function pickSampleImageUrl() {
    if (dataset.images.length === 0) return undefined;
    const idx = Math.floor(Math.random() * dataset.images.length);
    return dataset.images[idx]?.previewUrl;
  }

  function openPreprocessingDialog() {
    setPreprocessingSampleUrl(pickSampleImageUrl());
    setPreprocessingOpen(true);
  }

  function openAugmentationDialog() {
    setAugmentationSampleUrl(pickSampleImageUrl());
    setAugmentationOpen(true);
  }

  const trainCount = hasImages ? Math.round((trainPct / 100) * imageCount) : 0;
  const validCount = hasImages ? Math.round((validPct / 100) * imageCount) : 0;
  const testCount = hasImages ? imageCount - trainCount - validCount : 0;
  const effectiveWs = workspaceSlug ?? "";

  const selectedVersion = useMemo(
    () => versions.find((v) => v.id === selectedVersionId) ?? null,
    [versions, selectedVersionId],
  );

  // 查找与当前版本关联的训练任务（包括运行中、排队、已完成）
  const trainingJob = useMemo(() => {
    if (!selectedVersion) return null;
    // 优先按 wave_version_id 精确匹配
    const exact = trainingJobs.find((j) => j.wave_version_id === selectedVersion.id);
    if (exact && (exact.status === "running" || exact.status === "queued" || exact.status === "succeeded" || exact.status === "failed")) return exact;
    // 回退：按名称模糊匹配
    return trainingJobs.find((j) => {
      const projectMatch = j.name.includes(projectSlug);
      const versionMatch = j.name.includes(selectedVersion.version_num.toString());
      return projectMatch && versionMatch && (j.status === "running" || j.status === "queued" || j.status === "succeeded" || j.status === "failed");
    }) ?? null;
  }, [selectedVersion, trainingJobs, projectSlug]);

  function handleTrainingJobChanged(updated: JobItem) {
    setTrainingJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
  }

  // 有版本时默认选中 v1（version_num 最小），仅无版本时显示空状态
  useEffect(() => {
    if (showWizard || versionsLoading || versions.length === 0) return;
    const selectionValid =
      selectedVersionId != null && versions.some((v) => v.id === selectedVersionId);
    if (!selectionValid) {
      const v1 = versions.reduce((best, ver) =>
        ver.version_num < best.version_num ? ver : best,
      );
      storeSetSelectedVersionId(projectSlug, v1.id);
    }
  }, [projectSlug, showWizard, versionsLoading, versions, selectedVersionId]);

  // ---- 自动保存向导草稿到后端 UserPreference ----
  useEffect(() => {
    if (!showWizard) return;
    saveVersionDraft(projectSlug, {
      versionName,
      versionNotes,
      trainPct,
      validPct,
      preprocessingSteps: preprocessingSteps as unknown as Record<string, unknown>[],
      augmentationSteps: augmentationSteps as unknown as Record<string, unknown>[],
      confirmedSteps: [...confirmedSteps],
    });
  }, [
    showWizard,
    projectSlug,
    versionName,
    versionNotes,
    trainPct,
    validPct,
    preprocessingSteps,
    augmentationSteps,
    confirmedSteps,
  ]);

  function goToStep(step: VersionWizardStep) {
    const targetIdx = STEP_ORDER.indexOf(step);
    const currentIdx = expandedStep ? STEP_ORDER.indexOf(expandedStep) : -1;
    if (targetIdx < currentIdx) {
      setConfirmedSteps((prev) => {
        const next = new Set(prev);
        for (let i = targetIdx; i < STEP_ORDER.length; i++) {
          next.delete(STEP_ORDER[i]!);
        }
        return next;
      });
    }
    setExpandedStep(step);
  }

  function confirmAndGoNext() {
    if (!expandedStep) return;
    setConfirmedSteps((prev) => new Set(prev).add(expandedStep));
    const idx = STEP_ORDER.indexOf(expandedStep);
    if (idx < STEP_ORDER.length - 1) {
      setExpandedStep(STEP_ORDER[idx + 1]!);
    }
  }

  function handleSelectVersion(id: string) {
    storeSetSelectedVersionId(projectSlug, id);
  }

  function handleShowWizard() {
    storeSetShowWizard(projectSlug, true);
  }

  function handleVersionRenamed(updated: ProjectVersionItem) {
    storeUpdateVersion(projectSlug, updated);
  }

  function handleVersionDeleted() {
    if (!selectedVersionId) return;
    storeRemoveVersion(projectSlug, selectedVersionId);
  }

  async function handleCreate() {
    if (!effectiveWs) {
      toast.error("无法确定工作空间");
      return;
    }
    setCreating(true);
    try {
      const resizeStep = preprocessingSteps.find((s) => s.type === "resize");
      const resizeW = (resizeStep?.params.width as number) ?? 512;
      const resizeH = (resizeStep?.params.height as number) ?? 512;
      const resizeStrategy = resizeStep
        ? `stretch_${resizeW}x${resizeH}`
        : "stretch_512x512";
      const created = await createProjectVersion(effectiveWs, projectSlug, {
        name: versionName.trim() || defaultVersionName(),
        notes: versionNotes.trim() || undefined,
        use_all_images: true,
        train_ratio: trainPct / 100,
        valid_ratio: validPct / 100,
        test_ratio: (100 - trainPct - validPct) / 100,
        resize_strategy: resizeStrategy,
        preprocessing: stepsToApiPayload(preprocessingSteps),
        augmentation:
          augmentationSteps.length > 0 ? augStepsToApiPayload(augmentationSteps) : undefined,
      });
      storeAddVersion(projectSlug, created);
      setVersionName(defaultVersionName());
      setVersionNotes("");
      setExpandedStep("images");
      setConfirmedSteps(new Set(hasImages ? ["images"] : []));
      toast.success(t("versionsPage.versionCreated"));
    } catch (err) {
      toast.error(apiErrorMessage(err, "创建版本失败"));
    } finally {
      setCreating(false);
    }
  }

  if (!hasImages) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
        <ScrollAreaFill>
          <ProjectPageHeader icon="fa-solid fa-code-branch" title={t("versionsPage.title")} />
          <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-8 px-4 pb-10 pt-2 sm:px-6">
            <ProjectNoImagesEmptyPanel uploadHref={`${base}/upload${ws}`} />
          </div>
        </ScrollAreaFill>
      </div>
    );
  }

  return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
        <ScrollAreaFill>
          <ProjectPageHeader icon="fa-solid fa-code-branch" title={t("versionsPage.title")} />

          <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pb-10 pt-4 sm:px-6 sm:pt-6 lg:flex-row lg:items-start">
          <aside className="w-full shrink-0 lg:sticky lg:top-[4.5rem] lg:w-56" aria-label={t("versionsPage.versionList")}>
              {versionsLoading ? (
                <p className="p-4 text-sm text-muted-foreground">...</p>
              ) : versions.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">{t("versionsPage.noVersionsYet")}</p>
              ) : (
                <div className="flex flex-col gap-0.5">
                    {versions.map((ver) => {
                      const selected = ver.id === selectedVersionId && !showWizard;
                      return (
                        <div
                          key={ver.id}
                          className={cn(
                            "cursor-pointer rounded-[var(--radius-md)] px-3 py-2.5 transition-colors",
                            selected
                              ? "bg-[var(--surface-container-high)]"
                              : "hover:bg-[var(--state-hover)]",
                          )}
                          onClick={() => handleSelectVersion(ver.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleSelectVersion(ver.id);
                            }
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          <p className="truncate text-sm font-medium">{ver.name}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-[var(--surface-container-highest)] px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                              v{ver.version_num}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-container-highest)] px-2 py-0.5 text-[10px] text-muted-foreground">
                              <i className="far fa-images text-[9px]" aria-hidden />
                              {ver.image_count}
                            </span>
                            {ver.resize_strategy ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-container-highest)] px-2 py-0.5 text-[10px] text-muted-foreground">
                                <i className="far fa-expand text-[9px]" aria-hidden />
                                {ver.resize_strategy.replace("stretch_", "").replace("x", "\u00d7")}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

            <Button variant="secondary" size="toolbar" className="mt-3 w-full gap-2" onClick={handleShowWizard}>
              <i className="fas fa-plus" aria-hidden />
              <span>
                <span className="hidden xl:inline">创建 </span>新版本
              </span>
            </Button>
          </aside>

          <div className="min-w-0 flex-1">
            {showWizard ? (
              <div className="flex flex-col gap-5">
                <div className={cn(cardClass, "flex flex-col gap-4")}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={iconFrameClass("accent", "md")}>
                        <i className="far fa-wand-magic-sparkles text-base" aria-hidden />
                      </span>
                      <h2 className={sectionTitleClass}>{t("versionsPage.createNewVersion")}</h2>
                    </div>
                    <Badge variant="secondary" className="gap-1.5">
                      <i className="far fa-coins" aria-hidden />
                      {t("versionsPage.usesCredits")}
                    </Badge>
                  </div>
                  <InputField
                    id="versionName"
                    label={t("versionsPage.versionNameLabel")}
                    value={versionName}
                    maxLength={50}
                    placeholder={defaultVersionName()}
                    fieldClassName="gap-0"
                    labelClassName="mb-1.5"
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
                  onCollapse={() => setExpandedStep(null)}
                  expandable={
                    hasImages ? (
                      <>
                        <WizardSummaryItem label={t("versionsPage.images")} value={imageCount} />
                        <WizardSummaryItem label={t("versionsPage.classes")} value={classCount} />
                        {unannotatedCount > 0 ? (
                          <WizardSummaryItem
                            label={t("versionsPage.unannotated")}
                            value={unannotatedCount}
                            warn
                          />
                        ) : null}
                      </>
                    ) : undefined
                  }
                >
                  <div className="mb-3 flex items-center justify-between text-sm">
                    <span>{t("versionsPage.imageCount", { count: imageCount })}</span>
                    <Button variant="link" size="xs" className="h-auto p-0" asChild>
                      <Link to={`${base}/dataset${ws}`}>{t("versionsPage.viewAllImages")}</Link>
                    </Button>
                  </div>
                  <ScrollAreaX>
                    <div className="flex gap-2 pb-2">
                      {dataset.images.slice(0, 12).map((img) => (
                        <span
                          key={img.id}
                          className="block size-[4.5rem] shrink-0 overflow-hidden rounded-md border border-border bg-muted"
                        >
                          <img src={img.previewUrl} alt={img.name} title={img.name} className="size-full object-cover" />
                        </span>
                      ))}
                    </div>
                  </ScrollAreaX>
                  <div className="mt-4 flex flex-wrap gap-2">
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
                  onCollapse={() => setExpandedStep(null)}
                  expandable={
                    <>
                      <WizardSummaryItem
                        label={t("versionsPage.trainingSet")}
                        value={t("versionsPage.imageCount", { count: trainCount })}
                      />
                      <WizardSummaryItem
                        label={t("versionsPage.validationSet")}
                        value={t("versionsPage.imageCount", { count: validCount })}
                      />
                      <WizardSummaryItem
                        label={t("versionsPage.testingSet")}
                        value={t("versionsPage.imageCount", { count: testCount })}
                      />
                    </>
                  }
                >
                  <SplitDisplay trainCount={trainCount} validCount={validCount} testCount={testCount} />
                  <div className="flex flex-wrap gap-2">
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
                      <i className="far fa-scale-balanced" aria-hidden />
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
                  onCollapse={() => setExpandedStep(null)}
                  expandable={
                    <>
                      {preprocessingSteps.map((step) => {
                        const config = getPreprocessingConfig(step.type);
                        return (
                          <WizardSummaryItem
                            key={step.id}
                            label={config?.label ?? step.type}
                            value={preprocessingSummary(step)}
                          />
                        );
                      })}
                    </>
                  }
                >
                  <div className="mb-4 flex flex-col gap-1">
                    {preprocessingSteps.map((step) => {
                      const config = getPreprocessingConfig(step.type);
                      return (
                        <div key={step.id} className="flex items-center gap-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">{config?.label ?? step.type}</p>
                            <p className="text-sm text-muted-foreground">{preprocessingSummary(step)}</p>
                          </div>
                          <Button type="button" variant="link" size="xs" onClick={openPreprocessingDialog}>
                            {t("versionsPage.edit")}
                          </Button>
                        </div>
                      );
                    })}
                    <Button
                      type="button"
                      variant="secondary"
                      size="toolbar"
                      className="w-full gap-2"
                      onClick={openPreprocessingDialog}
                    >
                      <i className="far fa-plus" aria-hidden />
                      {t("versionsPage.addPreprocessing")}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                  onCollapse={() => setExpandedStep(null)}
                  expandable={
                    augmentationSteps.length === 0 ? (
                      <WizardSummaryItem label={t("versionsPage.turnedOff")} value="" />
                    ) : (
                      <>
                        {augmentationSteps.map((step) => {
                          const config = getAugmentationConfig(step.type);
                          return (
                            <WizardSummaryItem
                              key={step.id}
                              label={config?.label ?? step.type}
                              value={augSummaryText(step)}
                            />
                          );
                        })}
                      </>
                    )
                  }
                >
                  <div className="mb-4 flex flex-col gap-1">
                    {augmentationSteps.map((step) => {
                      const config = getAugmentationConfig(step.type);
                      return (
                        <div key={step.id} className="flex items-center gap-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">{config?.label ?? step.type}</p>
                            <p className="text-sm text-muted-foreground">{augSummaryText(step)}</p>
                          </div>
                          <Button type="button" variant="link" size="xs" onClick={openAugmentationDialog}>
                            {t("versionsPage.edit")}
                          </Button>
                        </div>
                      );
                    })}
                    <Button
                      type="button"
                      variant="secondary"
                      size="toolbar"
                      className="w-full gap-2"
                      onClick={openAugmentationDialog}
                    >
                      <i className="far fa-plus" aria-hidden />
                      {t("versionsPage.addAugmentation")}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="ghost" size="toolbar" onClick={() => goToStep("preprocessing")}>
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
                  isLast
                  title={
                    <>
                      {t("versionsPage.create")}
                      <Badge variant="secondary" className="ml-2 gap-1">
                        <i className="far fa-coins" aria-hidden />
                      </Badge>
                    </>
                  }
                  done={confirmedSteps.has("review")}
                  collapsed={expandedStep !== "review"}
                  onEdit={() => goToStep("review")}
                  onCollapse={() => setExpandedStep(null)}
                >
                  <div className="mb-6 space-y-2">
                    <label htmlFor="versionNotes" className="text-sm font-medium">
                      {t("versionsPage.versionNotesLabel")}
                    </label>
                    <Textarea
                      id="versionNotes"
                      rows={5}
                      placeholder={t("versionsPage.versionNotesPlaceholder")}
                      value={versionNotes}
                      onChange={(e) => setVersionNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="ghost" size="toolbar" onClick={() => goToStep("augmentation")}>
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
            ) : selectedVersion ? (
              <VersionDetailView
                key={selectedVersion.id}
                version={selectedVersion}
                projectSlug={projectSlug}
                workspaceSlug={effectiveWs}
                datasetHref={`${base}/dataset${ws}`}
                imagesHref={`${base}/dataset${ws}`}
                trainHref={`${base}/train?version=${selectedVersion.version_num}`}
                onRenamed={handleVersionRenamed}
                onDeleted={handleVersionDeleted}
                trainingJob={trainingJob}
                onTrainingJobChanged={handleTrainingJobChanged}
              />
            ) : versionsLoading ? (
              <div className="flex flex-col gap-4 p-6">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : (
              <EmptyStateHero
                icon="far fa-code-branch"
                title="暂无版本"
                description="创建数据集版本以开始训练模型或导出数据。"
                action={
                  <Button size="toolbar" className="gap-2" onClick={handleShowWizard}>
                    <i className="fas fa-plus" aria-hidden />
                    创建第一个版本
                  </Button>
                }
              />
            )}
          </div>
        </div>
      </ScrollAreaFill>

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
        key={preprocessingOpen ? "open" : "closed"}
        open={preprocessingOpen}
        onOpenChange={setPreprocessingOpen}
        steps={preprocessingSteps}
        sampleImageUrl={preprocessingSampleUrl}
        onConfirm={(newSteps) => {
          setPreprocessingSteps(newSteps);
          toast.success("预处理步骤已更新");
        }}
      />

      <AugmentationDialog
        key={augmentationOpen ? "open" : "closed"}
        open={augmentationOpen}
        onOpenChange={setAugmentationOpen}
        steps={augmentationSteps}
        sampleImageUrl={augmentationSampleUrl}
        onConfirm={(newSteps) => {
          setAugmentationSteps(newSteps);
          toast.success("数据增强步骤已更新");
        }}
      />
    </div >
  );
}
