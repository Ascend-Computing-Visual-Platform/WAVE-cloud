import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  generateDryRun,
  listTaskTemplates,
  previewPipeline,
  validateTaskSpec,
  validateYoloDataset,
} from "@/api/trainStudio";
import { listDatasets } from "@/api/datasets";
import { apiErrorMessage } from "@/api/client";
import type {
  ComputeProviderName,
  DryRunCommand,
  ExportFormat,
  DatasetFormat,
  PipelinePreview,
  TaskTemplate,
  TaskType,
  YoloDatasetCheck,
} from "@/types/taskSpec";
import { cn } from "@/lib/utils";
import {
  applyTemplate,
  buildTaskSpec,
  DEFAULT_LOCAL_DATASET_PATH,
  EXPORT_LABELS,
  loadStoredTrainStudioForm,
  PROVIDER_LABELS,
  PROVIDERS,
  saveTrainStudioForm,
  TASK_LABELS,
  type TrainStudioFormState,
} from "./trainStudioState";

// ── shared UI components ──
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { M3Select, type M3SelectOption } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl, type SegmentedControlItem } from "@/components/ui/segmented-control";

const TASK_ORDER: TaskType[] = ["classify", "detect", "track", "segment"];
const EXPORT_ORDER: ExportFormat[] = ["torchscript", "onnx", "tensorrt", "ascend_om"];

const TASK_ITEMS: SegmentedControlItem<TaskType>[] = TASK_ORDER.map((value) => ({
  value,
  label: TASK_LABELS[value],
  ariaLabel: TASK_LABELS[value],
}));

export type TrainStudioVersionOption = {
  id: string;
  label: string;
  imageCount?: number;
  status?: string;
};

export type TrainStudioProjectBinding = {
  projectSlug: string;
  projectName: string;
  datasetId?: string;
  defaultVersionId?: string;
  versions?: TrainStudioVersionOption[];
  versionsLoading?: boolean;
};

export function TrainStudioPanel({
  project,
  embedded = false,
}: {
  project?: TrainStudioProjectBinding;
  embedded?: boolean;
}) {
  const { t } = useTranslation("trainStudio");
  const storageKey = project?.projectSlug
    ? `wave.trainStudio.form.project.${project.projectSlug}`
    : undefined;
  const [form, setForm] = useState<TrainStudioFormState>(() => loadStoredTrainStudioForm(storageKey));
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [yoloCheck, setYoloCheck] = useState<YoloDatasetCheck | null>(null);
  const [pipeline, setPipeline] = useState<PipelinePreview | null>(null);
  const [dryRun, setDryRun] = useState<DryRunCommand | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [datasets, setDatasets] = useState<M3SelectOption[]>([]);
  const [loadingDatasets, setLoadingDatasets] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        setTemplates(await listTaskTemplates());
      } catch (err) {
        setError(apiErrorMessage(err));
      } finally {
        setLoadingTemplates(false);
      }
    })();
  }, []);

  useEffect(() => {
    saveTrainStudioForm(form, storageKey);
  }, [form, storageKey]);

  useEffect(() => {
    if (project) return; // auto-set from project binding
    let cancelled = false;
    void (async () => {
      setLoadingDatasets(true);
      try {
        const items = await listDatasets();
        if (!cancelled) {
          setDatasets(items.map((d) => ({ value: d.id, label: d.name })));
        }
      } catch {
        // keep empty list on error
      } finally {
        if (!cancelled) setLoadingDatasets(false);
      }
    })();
    return () => { cancelled = true; };
  }, [project]);

  useEffect(() => {
    if (!project) return;
    const nextDatasetId = project.datasetId?.trim();
    const nextVersionId = project.defaultVersionId?.trim();

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm((prev) => {
      const datasetId = nextDatasetId || prev.datasetId || project.projectSlug;
      const datasetVersionId = prev.datasetVersionId || nextVersionId || "";
      if (prev.datasetId === datasetId && prev.datasetVersionId === datasetVersionId) return prev;
      return { ...prev, datasetId, datasetVersionId };
    });
  }, [project]);

  const currentTemplate = useMemo(
    () => templates.find((item) => item.task_type === form.taskType) ?? null,
    [templates, form.taskType],
  );
  const modelOptions = currentTemplate?.recommended_models ?? [];
  const datasetFormats = currentTemplate?.dataset_formats ?? [form.datasetFormat];
  const exportFormats = currentTemplate?.export_formats ?? EXPORT_ORDER;

  const selectedTaskDesc = currentTemplate?.description ?? null;

  function update(patch: Partial<TrainStudioFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setError(null);
  }

  function updateTrain(patch: Partial<TrainStudioFormState["train"]>) {
    setForm((prev) => ({ ...prev, train: { ...prev.train, ...patch } }));
    setError(null);
  }

  function selectTask(taskType: TaskType) {
    const template = templates.find((item) => item.task_type === taskType);
    setForm((prev) =>
      template ? applyTemplate(prev, template) : { ...prev, taskType },
    );
    setPipeline(null);
    setDryRun(null);
    setError(null);
  }

  function toggleExport(format: ExportFormat) {
    setForm((prev) => {
      const has = prev.exportFormats.includes(format);
      const next = has
        ? prev.exportFormats.filter((item) => item !== format)
        : [...prev.exportFormats, format];
      return { ...prev, exportFormats: next.length ? next : ["onnx"] };
    });
  }

  async function runYoloCheck() {
    setBusy("yolo");
    setError(null);
    try {
      setYoloCheck(await validateYoloDataset(form.datasetPath));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function runPreview() {
    setBusy("preview");
    setError(null);
    try {
      const spec = buildTaskSpec(form);
      const validated = await validateTaskSpec(spec);
      setWarnings(validated.warnings);
      setPipeline(await previewPipeline(spec));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function runDryRun() {
    setBusy("dry-run");
    setError(null);
    try {
      setDryRun(await generateDryRun(buildTaskSpec(form)));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  // ── derived option lists ──

  const modelSelectOptions: M3SelectOption[] = modelOptions.map((m) => ({
    value: m.name,
    label: m.label,
  }));

  const datasetFormatOptions: M3SelectOption[] = datasetFormats.map((f) => ({
    value: f,
    label: f,
  }));

  const datasetVersionOptions: M3SelectOption[] = project?.versions?.length
    ? project.versions.map((v) => ({
        value: v.id,
        label: `${v.label}${v.imageCount != null ? ` (${v.imageCount})` : ""}`,
      }))
    : [];

  const batchOptions: M3SelectOption[] = [
    { value: "auto", label: "auto" },
    ...[4, 8, 16, 32, 64].map((b) => ({ value: String(b), label: String(b) })),
  ];

  const pruneMethodOptions: M3SelectOption[] = [
    { value: "magnitude", label: "magnitude" },
    { value: "structured", label: "structured" },
    { value: "unstructured", label: "unstructured" },
    { value: "bn_channel", label: "bn_channel" },
  ];

  const quantizeMethodOptions: M3SelectOption[] = [
    { value: "fp16", label: "fp16" },
    { value: "int8_ptq", label: "int8_ptq" },
    { value: "int8_qat", label: "int8_qat" },
  ];

  const quantizeBackendOptions: M3SelectOption[] = [
    { value: "torch", label: "torch" },
    { value: "onnxruntime", label: "onnxruntime" },
    { value: "tensorrt", label: "tensorrt" },
    { value: "ascend", label: "ascend" },
  ];

  const providerOptions: M3SelectOption[] = PROVIDERS.map((p) => ({
    value: p,
    label: PROVIDER_LABELS[p],
  }));

  return (
    <div
      className={cn(
        "bg-background px-4 py-5 text-foreground md:px-8",
        embedded ? "h-full min-h-0 overflow-auto" : "min-h-full",
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        {/* ── Header ── */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("eyebrow")}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              {project ? t("projectTitle", { name: project.projectName }) : t("title")}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy === "yolo"} onClick={() => void runYoloCheck()}>
              <i className="fa-solid fa-list-check" />
              {busy === "yolo" ? t("checking") : t("validateYolo")}
            </Button>
            <Button disabled={busy === "preview"} onClick={() => void runPreview()}>
              <i className="fa-solid fa-diagram-project" />
              {busy === "preview" ? t("generating") : t("previewPipeline")}
            </Button>
            <Button variant="outline" disabled={busy === "dry-run"} onClick={() => void runDryRun()}>
              <i className="fa-solid fa-terminal" />
              {busy === "dry-run" ? t("generating") : t("dryRun")}
            </Button>
          </div>
        </header>

        {/* ── Alerts ── */}
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {warnings.length ? (
          <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200">
            <AlertTitle>Warning</AlertTitle>
            <AlertDescription>
              {warnings.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* ── Main ── */}
        <main className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(380px,0.95fr)]">
          {/* ── Left column: form ── */}
          <section className="flex flex-col gap-4">
            {/* Task type */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-layer-group mr-2 text-primary" />
                    {t("taskType")}
                  </>
                }
                description={selectedTaskDesc}
                className="mb-3"
              />
              <SegmentedControl
                items={TASK_ITEMS}
                value={form.taskType}
                onChange={(v) => selectTask(v)}
                role="tablist"
              />
            </Card>

            {/* Dataset */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-database mr-2 text-primary" />
                    {t("dataset")}
                  </>
                }
                className="mb-3"
              />
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t("datasetId")}>
                  {datasets.length > 0 ? (
                    <M3Select
                      value={form.datasetId}
                      onValueChange={(v) => update({ datasetId: v })}
                      options={datasets}
                      className="w-full" triggerClassName="!h-9"
                      disabled={!!project}
                    />
                  ) : (
                    <Input
                      size="sm"
                      value={form.datasetId}
                      onChange={(e) => update({ datasetId: e.target.value })}
                      disabled={loadingDatasets}
                    />
                  )}
                </Field>
                <Field label={t("datasetVersion")}>
                  {project?.versions?.length ? (
                    <M3Select
                      value={form.datasetVersionId}
                      onValueChange={(v) => update({ datasetVersionId: v })}
                      options={datasetVersionOptions}
                      className="w-full" triggerClassName="!h-9"
                    />
                  ) : (
                    <Input
                      size="sm"
                      placeholder={project?.versionsLoading ? t("versionsLoading") : "v1 / optional"}
                      value={form.datasetVersionId}
                      onChange={(e) => update({ datasetVersionId: e.target.value })}
                    />
                  )}
                </Field>
                <Field label={t("datasetPath")} className="md:col-span-2">
                  <Input
                    list="train-studio-dataset-paths"
                    placeholder={DEFAULT_LOCAL_DATASET_PATH}
                    value={form.datasetPath}
                    onChange={(e) => update({ datasetPath: e.target.value })}
                    size="sm"
                    className="[&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-list-button]:hidden"
                  />
                  <datalist id="train-studio-dataset-paths">
                    <option value={DEFAULT_LOCAL_DATASET_PATH} />
                  </datalist>
                </Field>
                <Field label={t("datasetFormat")}>
                  <M3Select
                    value={form.datasetFormat}
                    onValueChange={(v) => update({ datasetFormat: v as DatasetFormat })}
                    options={datasetFormatOptions}
                    className="w-full" triggerClassName="!h-9"
                  />
                </Field>
                <div className="rounded-md bg-[var(--surface-container)] /30 p-3 text-sm">
                  {renderYoloCheck(yoloCheck, t)}
                </div>
              </div>
            </Card>

            {/* Model & Train */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-microchip mr-2 text-primary" />
                    {t("modelAndTrain")}
                  </>
                }
                className="mb-3"
              />
              <div className="grid gap-3 md:grid-cols-3">
                <Field label={t("model")}>
                  <M3Select
                    value={form.modelName}
                    onValueChange={(v) => update({ modelName: v })}
                    options={modelSelectOptions}
                    className="w-full" triggerClassName="!h-9"
                    disabled={loadingTemplates}
                  />
                </Field>
                <Field label={t("epochs")}>
                  <Input
                    size="sm"
                    type="number"
                    min={1}
                    value={form.train.epochs}
                    onChange={(e) => updateTrain({ epochs: Number(e.target.value) })}
                  />
                </Field>
                <Field label={t("batch")}>
                  <M3Select
                    value={String(form.train.batch)}
                    onValueChange={(v) =>
                      updateTrain({
                        batch: v === "auto" ? "auto" : Number(v),
                      })
                    }
                    options={batchOptions}
                    className="w-full" triggerClassName="!h-9"
                  />
                </Field>
                <Field label={t("imageSize")}>
                  <Input
                    size="sm"
                    type="number"
                    min={32}
                    value={form.train.imgsz}
                    onChange={(e) => updateTrain({ imgsz: Number(e.target.value) })}
                  />
                </Field>
                <Field label={t("optimizer")}>
                  <Input
                    size="sm"
                    value={form.train.optimizer}
                    onChange={(e) => updateTrain({ optimizer: e.target.value })}
                  />
                </Field>
                <Field label={t("learningRate")}>
                  <Input
                    size="sm"
                    type="number"
                    step="0.0001"
                    value={form.train.lr}
                    onChange={(e) => updateTrain({ lr: Number(e.target.value) })}
                  />
                </Field>
              </div>
            </Card>

            {/* Compression */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-gauge-high mr-2 text-primary" />
                    {t("compression")}
                  </>
                }
                className="mb-3"
              />
              <div className="grid gap-3 lg:grid-cols-3">
                <ToggleBox
                  checked={form.distillEnabled}
                  title={t("distill")}
                  onChange={(checked) => update({ distillEnabled: checked })}
                >
                  <Input
                    size="sm"
                    value={form.distillTeacher}
                    onChange={(e) => update({ distillTeacher: e.target.value })}
                  />
                </ToggleBox>
                <ToggleBox
                  checked={form.pruneEnabled}
                  title={t("prune")}
                  onChange={(checked) => update({ pruneEnabled: checked })}
                >
                  <M3Select
                    value={form.pruneMethod}
                    onValueChange={(v) =>
                      update({ pruneMethod: v as TrainStudioFormState["pruneMethod"] })
                    }
                    options={pruneMethodOptions}
                    className="w-full" triggerClassName="!h-9"
                  />
                  <Input
                    size="sm"
                    type="number"
                    min={0}
                    max={0.95}
                    step={0.05}
                    value={form.pruneRatio}
                    onChange={(e) => update({ pruneRatio: Number(e.target.value) })}
                  />
                </ToggleBox>
                <ToggleBox
                  checked={form.quantizeEnabled}
                  title={t("quantize")}
                  onChange={(checked) => update({ quantizeEnabled: checked })}
                >
                  <M3Select
                    value={form.quantizeMethod}
                    onValueChange={(v) =>
                      update({ quantizeMethod: v as TrainStudioFormState["quantizeMethod"] })
                    }
                    options={quantizeMethodOptions}
                    className="w-full" triggerClassName="!h-9"
                  />
                  <M3Select
                    value={form.quantizeBackend}
                    onValueChange={(v) =>
                      update({ quantizeBackend: v as TrainStudioFormState["quantizeBackend"] })
                    }
                    options={quantizeBackendOptions}
                    className="w-full" triggerClassName="!h-9"
                  />
                </ToggleBox>
              </div>
            </Card>

            {/* Compute & Export */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-cloud mr-2 text-primary" />
                    {t("computeAndExport")}
                  </>
                }
                className="mb-3"
              />
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t("provider")}>
                  <M3Select
                    value={form.provider}
                    onValueChange={(v) => update({ provider: v as ComputeProviderName })}
                    options={providerOptions}
                    className="w-full" triggerClassName="!h-9"
                  />
                </Field>
                <Field label={t("profileId")}>
                  <Input
                    size="sm"
                    value={form.profileId}
                    onChange={(e) => update({ profileId: e.target.value })}
                  />
                </Field>
                <Field label={t("maxBudget")}>
                  <Input
                    size="sm"
                    type="number"
                    value={form.maxBudget}
                    onChange={(e) =>
                      update({ maxBudget: e.target.value === "" ? "" : Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label={t("maxHours")}>
                  <Input
                    size="sm"
                    type="number"
                    value={form.maxHours}
                    onChange={(e) =>
                      update({ maxHours: e.target.value === "" ? "" : Number(e.target.value) })
                    }
                  />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {exportFormats.map((format) => (
                  <label key={format} className={chipClass}>
                    <input
                      type="checkbox"
                      checked={form.exportFormats.includes(format)}
                      onChange={() => toggleExport(format)}
                    />
                    {EXPORT_LABELS[format]}
                  </label>
                ))}
                <label className={chipClass}>
                  <input
                    type="checkbox"
                    checked={form.benchmark}
                    onChange={(e) => update({ benchmark: e.target.checked })}
                  />
                  Benchmark
                </label>
              </div>
            </Card>
          </section>

          {/* ── Right column: preview / dry-run / docker ── */}
          <aside className="flex flex-col gap-4">
            {/* Pipeline Preview */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-diagram-project mr-2 text-primary" />
                    {t("pipelinePreview")}
                  </>
                }
                className="mb-3"
              />
              {pipeline ? (
                <div className="space-y-2">
                  {pipeline.steps.map((step, index) => (
                    <div key={step.id} className="rounded-md bg-[var(--surface-container)] p-3">
                      <div className="flex items-center gap-2">
                        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                          {index + 1}
                        </span>
                        <div>
                          <div className="text-sm font-semibold">{step.name}</div>
                          <div className="text-xs text-muted-foreground">{step.type}</div>
                        </div>
                      </div>
                      {step.artifacts.length ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {step.artifacts.map((artifact) => (
                            <span key={`${step.id}-${artifact.name}`} className={artifactClass}>
                              {artifact.name}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title={t("noPipeline")} />
              )}
            </Card>

            {/* Dry-run command */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-terminal mr-2 text-primary" />
                    {t("dryRunCommand")}
                  </>
                }
                className="mb-3"
              />
              {dryRun ? (
                <div className="space-y-3">
                  <pre className="max-h-72 overflow-auto rounded-md bg-zinc-950 p-3 text-xs text-zinc-100">
                    {dryRun.commands.join("\n\n")}
                  </pre>
                  {dryRun.required_profile_fields.length ? (
                    <div className="text-xs text-muted-foreground">
                      {t("requiredProfile")}: {dryRun.required_profile_fields.join(", ")}
                    </div>
                  ) : null}
                  {dryRun.safety_notes.map((note) => (
                    <div key={note} className="rounded-md bg-muted px-3 py-2 text-xs">
                      {note}
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title={t("noDryRun")} />
              )}
            </Card>

            {/* Docker guide */}
            <Card className="p-4">
              <SectionHeader
                title={
                  <>
                    <i className="fa-solid fa-box mr-2 text-primary" />
                    {t("dockerGuide")}
                  </>
                }
                className="mb-3"
              />
              <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
                <li>{t("dockerStep1")}</li>
                <li>{t("dockerStep2")}</li>
                <li>{t("dockerStep3")}</li>
              </ol>
              <pre className="mt-3 overflow-auto rounded-md bg-muted p-3 text-xs">
                docker compose up --build{"\n"}# 前端 http://127.0.0.1:5173{"\n"}# 后端 http://127.0.0.1:5000/health
              </pre>
            </Card>
          </aside>
        </main>
      </div>
    </div>
  );
}

export function TrainStudioPage() {
  return <TrainStudioPanel />;
}

function Panel({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg bg-[var(--surface-container)] p-4 shadow-none">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <i className={`fa-solid ${icon} text-primary`} />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${className ?? ""}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ToggleBox({
  checked,
  title,
  onChange,
  children,
}: {
  checked: boolean;
  title: string;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-md bg-[var(--surface-container)] p-3">
      <label className="mb-3 flex items-center justify-between gap-3 text-sm font-semibold">
        <span>{title}</span>
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
      </label>
      <div className={checked ? "grid gap-2" : "pointer-events-none grid gap-2 opacity-45"}>
        {children}
      </div>
    </div>
  );
}

function StatusBanner({ tone, lines }: { tone: "error" | "warn"; lines: string[] }) {
  const color =
    tone === "error"
      ? "border-destructive/40 bg-destructive/10 text-destructive"
      : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200";
  return (
    <div className={`rounded-md border px-3 py-2 text-sm ${color}`}>
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}

function EmptyLine({ text }: { text: string }) {
  return (
    <div className="rounded-md border border-dashed border-[var(--outline-variant)] p-4 text-sm text-muted-foreground">
      {text}
    </div>
  );
}

function renderYoloCheck(check: YoloDatasetCheck | null, t: ReturnType<typeof useTranslation>["t"]) {
  if (!check) {
    return <span className="text-muted-foreground">{t("yoloCheck.pending")}</span>;
  }
  return (
    <div className="space-y-2">
      <div className={check.valid ? "font-semibold text-emerald-600" : "font-semibold text-destructive"}>
        {check.valid ? t("yoloCheck.valid") : t("yoloCheck.invalid")}
      </div>
      <div className="text-xs text-muted-foreground">{check.root}</div>
      {check.splits.map((split) => (
        <div key={split.name} className="text-xs">
          {split.name}: {split.image_count} images / {split.label_count} labels
          {split.missing_label_count ? ` / missing ${split.missing_label_count}` : ""}
        </div>
      ))}
      {[...check.errors, ...check.warnings].map((line) => (
        <div key={line} className="text-xs text-muted-foreground">
          {line}
        </div>
      ))}
    </div>
  );
}

const primaryButton =
  "inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm disabled:opacity-60";
const secondaryButton =
  "inline-flex h-10 items-center gap-2 rounded-md bg-[var(--surface-container)] px-4 text-sm font-medium shadow-sm disabled:opacity-60";
const inputClass =
  "h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-primary";
const tile =
  "flex min-h-28 flex-col gap-2 rounded-lg bg-[var(--surface-container)] p-3 text-left transition hover:border-primary/60";
const selectedTile =
  "flex min-h-28 flex-col gap-2 rounded-lg border border-primary bg-primary/10 p-3 text-left transition";
const chipClass =
  "inline-flex h-9 items-center gap-2 rounded-full bg-[var(--surface-container)] px-3 text-sm";
const artifactClass =
  "rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground";
