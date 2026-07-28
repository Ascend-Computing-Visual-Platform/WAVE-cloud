import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/chip";
import { FieldLabel, InputField } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { M3Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { pe } from "../shared/projectM3Classes";
import { LICENSE_OPTIONS, PROJECT_TYPES, type ProjectTypeId } from "../shared/projectTypes";
import { isSiblingNameTaken } from "@/lib/siblingNameUtils";

type CreateProjectModalProps = {
  workspaceName: string;
  initialName?: string;
  initialType?: ProjectTypeId;
  siblingNames?: readonly string[];
  busy?: boolean;
  onCancel: () => void;
  onSubmit: (payload: {
    name: string;
    visibility: "public" | "private";
    projectType: ProjectTypeId;
  }) => void;
};

function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className={pe.segmentedTrack} role="group">
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            className={cn(
              pe.segmentedItem,
              selected && pe.segmentedItemActive,
            )}
            aria-pressed={selected}
            onClick={() => onChange(opt.value)}
          >
            {opt.icon && <i className={cn(opt.icon, "text-xs")} aria-hidden />}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function CreateProjectModal({
  workspaceName,
  initialName = "My First Project",
  initialType = "object-detection",
  siblingNames = [],
  busy = false,
  onCancel,
  onSubmit,
}: CreateProjectModalProps) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(initialName);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [license, setLicense] = useState<string>(LICENSE_OPTIONS[0]);
  const [tool, setTool] = useState<"traditional" | "rapid">("traditional");
  const [shareAnnotations, setShareAnnotations] = useState(false);
  const [selectedType, setSelectedType] = useState<ProjectTypeId>(initialType);
  const [showMore, setShowMore] = useState(false);

  const visibleTypes = useMemo(
    () => PROJECT_TYPES.filter((type) => showMore || !type.hidden),
    [showMore],
  );
  const activeType = PROJECT_TYPES.find((type) => type.id === selectedType) ?? PROJECT_TYPES[0]!;

  const duplicateName = useMemo(
    () => isSiblingNameTaken(name, siblingNames),
    [name, siblingNames],
  );

  const createLabel =
    visibility === "public" ? t("create.createPublic") : t("create.createPrivate");

  const canProceed = name.trim() && !duplicateName;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header className={pe.pageHeader}>
        {step === 2 ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={t("create.backToList")}
            onClick={() => setStep(1)}
          >
            <i className="far fa-arrow-left" aria-hidden />
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={t("create.backToList")}
            onClick={onCancel}
          >
            <i className="far fa-arrow-left" aria-hidden />
          </Button>
        )}
        <div className={pe.iconFrame}>
          <i className="far fa-folder-plus text-base" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h1 id="create-project-title" className={pe.titleMd}>
            {t("create.title")}
          </h1>
          <p className="truncate text-sm text-muted-foreground">{workspaceName}</p>
        </div>
        {/* Step indicator */}
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              "size-2 rounded-full transition-colors",
              step === 1 ? "bg-primary" : "bg-primary/30",
            )}
          />
          <span
            className={cn(
              "size-2 rounded-full transition-colors",
              step === 2 ? "bg-primary" : "bg-primary/30",
            )}
          />
        </div>
      </header>

      {/* Step 1: Choose project type */}
      {step === 1 && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
            <div className="flex flex-col gap-2">
              <h2 className={pe.titleLg}>{t("create.heading")}</h2>
              <div className="flex flex-row flex-wrap items-center gap-2">
                <Chip
                  color="muted"
                  className="gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs"
                >
                  <i
                    className={visibility === "public" ? "far fa-globe" : "far fa-lock"}
                    aria-hidden
                  />
                  {visibility === "public"
                    ? t("create.visibilityOptions.public")
                    : t("create.visibilityOptions.private")}
                </Chip>
                <span className="text-sm font-medium text-foreground">
                  {name || t("create.unnamed")}
                </span>
              </div>
            </div>

            <div>
              <FieldLabel>{t("create.fields.projectType")}</FieldLabel>
              <div className="flex w-full flex-col gap-4 lg:flex-row lg:gap-6">
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className={pe.card}>
                    <div
                      className={cn(
                        "border-b px-4 py-4 lg:px-5",
                        pe.outline,
                        pe.surfaceHigh,
                      )}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <div className={cn(pe.iconFrame, "size-9")}>
                            <svg class="inline-block text-sm"" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>
                          </div>
                          <p className="text-sm font-medium text-foreground">
                            {t("create.typeHelp")}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="tonal"
                          size="sm"
                          className="w-fit shrink-0 gap-2 rounded-[var(--radius-full)]"
                          onClick={() => {
                            void navigate("/copilot");
                          }}
                        >
                          <svg class="inline-block "" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.8a1 1 0 001.3.6l5.8-1.9-1.9 5.8a1 1 0 00.6 1.3l5.8 1.9-5.8 1.9a1 1 0 00-.6 1.3l1.9 5.8-5.8-1.9a1 1 0 00-1.3.6L12 21l-1.9-5.8a1 1 0 00-1.3-.6l-5.8 1.9 1.9-5.8a1 1 0 00-.6-1.3l-5.8-1.9 5.8-1.9a1 1 0 00.6-1.3L5.3 3l5.8 1.9a1 1 0 001.3-.6L12 3z"/></svg>
                          {t("create.openCopilot")}
                        </Button>
                      </div>
                    </div>

                    {visibleTypes.map((type) => {
                      const selected = selectedType === type.id;
                      return (
                        <button
                          key={type.id}
                          type="button"
                          className={cn(
                            pe.listItem,
                            selected && pe.listItemActive,
                          )}
                          onClick={() => setSelectedType(type.id)}
                        >
                          <div className="flex w-full flex-1 flex-col gap-2">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <h3 className="text-sm font-medium text-foreground">
                                {type.label}
                              </h3>
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="flex flex-wrap justify-start gap-1">
                                  {type.chips.map((chip) => (
                                    <Chip key={chip.label} color="muted" className="gap-1 text-[11px]">
                                      <i className={chip.icon} aria-hidden />
                                      {chip.label}
                                    </Chip>
                                  ))}
                                </div>
                                {selected && (
                                  <i
                                    className="far fa-circle-check shrink-0 text-primary"
                                    aria-hidden
                                  />
                                )}
                              </div>
                            </div>
                            <p className={pe.body}>{type.description}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {!showMore && PROJECT_TYPES.some((type) => type.hidden) && (
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full gap-2 rounded-[var(--radius-full)]"
                      onClick={() => setShowMore(true)}
                    >
                      {t("create.showMore")}
                      <i className="far fa-arrow-down" aria-hidden />
                    </Button>
                  )}
                </div>

                <div
                  className={cn(
                    "relative hidden min-h-[280px] flex-1 overflow-hidden rounded-[var(--radius-xl)] lg:flex lg:min-h-[420px]",
                    pe.outline,
                    "bg-[var(--surface-container-high)]",
                  )}
                  aria-hidden
                >
                  <div
                    className="absolute inset-0 opacity-90"
                    style={{ background: activeType.gradient }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent" />
                  <div className="relative z-10 flex flex-col items-center justify-end gap-2 p-6 pb-8">
                    <span className="rounded-[var(--radius-sm)] bg-card px-4 py-2 text-sm font-medium text-foreground shadow-sm ring-1 ring-[var(--outline-variant)]">
                      {activeType.label}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Project details */}
      {step === 2 && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
            <h2 className={pe.titleLg}>{t("create.fields.projectType")}</h2>

            {/* Selected type summary */}
            <div className={cn(pe.card, "p-4")}>
              <div className="flex items-center gap-3">
                <div className={cn(pe.iconFrame, "size-9")}>
                  <i className={cn(activeType.chips[0]?.icon ?? "far fa-cube", "text-sm")} aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{activeType.label}</p>
                  <p className={pe.body}>{activeType.description}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="shrink-0 rounded-full"
                  onClick={() => setStep(1)}
                >
                  {t("create.changeType", "更改")}
                </Button>
              </div>
            </div>

            <div className={cn(pe.card, "p-5 sm:p-6")}>
              <div className="flex flex-col gap-5">
                <InputField
                  id="datasetName"
                  label={t("create.fields.name")}
                  value={name}
                  maxLength={32}
                  placeholder={t("create.fields.namePlaceholder")}
                  fieldClassName="gap-0"
                  labelClassName="mb-1.5"
                  className={
                    duplicateName && name.trim()
                      ? "border-red-500 focus-visible:ring-red-500 dark:border-red-400 dark:focus-visible:ring-red-400"
                      : undefined
                  }
                  error={duplicateName && name.trim() ? t("folder.duplicateName") : undefined}
                  onChange={(e) => setName(e.target.value)}
                />
                <div>
                  <FieldLabel>{t("create.fields.visibility")}</FieldLabel>
                  <SegmentedControl<"public" | "private">
                    value={visibility}
                    options={[
                      {
                        value: "private",
                        label: t("create.visibilityOptions.private"),
                        icon: "far fa-lock",
                      },
                      {
                        value: "public",
                        label: t("create.visibilityOptions.public"),
                        icon: "far fa-globe",
                      },
                    ]}
                    onChange={setVisibility}
                  />
                </div>
                <div>
                  <FieldLabel>{t("create.fields.license")}</FieldLabel>
                  <M3Select
                    value={license}
                    onValueChange={setLicense}
                    size="default"
                    triggerClassName="h-10 w-full"
                    options={LICENSE_OPTIONS.map((opt) => ({
                      value: opt,
                      label: opt,
                    }))}
                  />
                </div>
                <div>
                  <FieldLabel>{t("create.fields.annotationTool")}</FieldLabel>
                  <SegmentedControl<"traditional" | "rapid">
                    value={tool}
                    options={[
                      {
                        value: "traditional",
                        label: t("create.annotationToolOptions.traditional"),
                        icon: "far fa-scroll",
                      },
                      {
                        value: "rapid",
                        label: t("create.annotationToolOptions.rapid"),
                        icon: "far fa-bolt",
                      },
                    ]}
                    onChange={setTool}
                  />
                </div>
                <div>
                  <FieldLabel>{t("create.fields.annotationGroup")}</FieldLabel>
                  <div className="flex min-h-11 items-center gap-3 rounded-[var(--radius-sm)] px-1">
                    <Checkbox
                      id="share-annotations"
                      checked={shareAnnotations}
                      onCheckedChange={(v) => setShareAnnotations(v === true)}
                    />
                    <Label
                      htmlFor="share-annotations"
                      className="text-sm font-normal text-muted-foreground"
                    >
                      {t("create.fields.shareAnnotations")}
                    </Label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <footer
        className={cn(
          "flex shrink-0 items-center justify-between gap-3 border-t px-4 py-4 sm:px-6",
          pe.outline,
          "bg-card",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          className="rounded-[var(--radius-full)]"
          onClick={step === 1 ? onCancel : () => setStep(1)}
          disabled={busy}
        >
          {step === 1 ? t("create.cancel") : t("create.backToList", "上一步")}
        </Button>
        {step === 1 ? (
          <Button
            type="button"
            className="rounded-[var(--radius-full)]"
            onClick={() => setStep(2)}
          >
            {t("create.next", "下一步")}
          </Button>
        ) : (
          <Button
            type="button"
            className="rounded-[var(--radius-full)]"
            disabled={busy || !canProceed}
            onClick={() =>
              onSubmit({
                name: name.trim(),
                visibility,
                projectType: selectedType,
              })
            }
          >
            {busy ? t("create.creating") : createLabel}
          </Button>
        )}
      </footer>
    </div>
  );
}
