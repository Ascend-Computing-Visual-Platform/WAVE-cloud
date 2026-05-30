import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/Chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  if (htmlFor) {
    return (
      <Label htmlFor={htmlFor} className={cn(pe.fieldLabel, "mb-1.5 block")}>
        {children}
      </Label>
    );
  }
  return <div className={cn(pe.fieldLabel, "mb-1.5")}>{children}</div>;
}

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
  const [name, setName] = useState(initialName);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [license, setLicense] = useState<string>(LICENSE_OPTIONS[0]);
  const [tool, setTool] = useState<"traditional" | "rapid">("traditional");
  const [shareAnnotations, setShareAnnotations] = useState(false);
  const [selectedType, setSelectedType] = useState<ProjectTypeId>(initialType);
  const [showMore, setShowMore] = useState(false);

  const visibleTypes = useMemo(
    () => PROJECT_TYPES.filter((t) => showMore || !t.hidden),
    [showMore],
  );
  const activeType = PROJECT_TYPES.find((t) => t.id === selectedType) ?? PROJECT_TYPES[0];

  const duplicateName = useMemo(
    () => isSiblingNameTaken(name, siblingNames),
    [name, siblingNames],
  );

  const createLabel =
    visibility === "public" ? "创建公开项目" : "创建私有项目";

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header
        className={cn(
          "flex shrink-0 items-center gap-3 border-b px-4 py-4 md:px-6",
          pe.outline,
          "bg-card",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-full"
          aria-label="返回项目列表"
          onClick={onCancel}
        >
          <i className="far fa-arrow-left" aria-hidden />
        </Button>
        <div className={pe.iconFrame}>
          <i className="far fa-folder-plus text-base" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h1 id="create-project-title" className={pe.titleMd}>
            创建项目
          </h1>
          <p className="truncate text-sm text-muted-foreground">{workspaceName}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
          <div className="flex flex-col gap-2">
            <h2 className={pe.titleLg}>开始创建你的项目</h2>
            <div className="flex flex-row flex-wrap items-center gap-2">
              <Chip
                color="muted"
                className="gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs"
              >
                <i
                  className={visibility === "public" ? "far fa-globe" : "far fa-lock"}
                  aria-hidden
                />
                {visibility === "public" ? "公开" : "私有"}
              </Chip>
              <span className="text-sm font-medium text-foreground">
                {name || "未命名"}
              </span>
            </div>
          </div>

          <div className={cn(pe.card, "p-5 sm:p-6")}>
            <div className="flex flex-col gap-6 md:flex-row md:gap-8">
              <div className="flex flex-1 flex-col gap-5">
                <div>
                  <FieldLabel htmlFor="datasetName">项目名称</FieldLabel>
                  <Input
                    id="datasetName"
                    value={name}
                    maxLength={32}
                    placeholder="例如：犬种识别、车型检测"
                    className={cn(
                      "rounded-[var(--radius-sm)] border-[var(--outline-variant)] bg-background",
                      duplicateName && name.trim() && "border-red-500 focus-visible:ring-red-500",
                    )}
                    onChange={(e) => setName(e.target.value)}
                  />
                  {duplicateName && name.trim() ? (
                    <p className="mt-1.5 text-sm text-red-600">{t("folder.duplicateName")}</p>
                  ) : null}
                </div>
                <div>
                  <FieldLabel>可见性</FieldLabel>
                  <SegmentedControl<"public" | "private">
                    value={visibility}
                    options={[
                      { value: "private", label: "私有", icon: "far fa-lock" },
                      { value: "public", label: "公开", icon: "far fa-globe" },
                    ]}
                    onChange={setVisibility}
                  />
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-5">
                <div>
                  <FieldLabel>许可证</FieldLabel>
                  <Select value={license} onValueChange={setLicense}>
                    <SelectTrigger className="h-10 w-full rounded-[var(--radius-sm)] border-[var(--outline-variant)] bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LICENSE_OPTIONS.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <FieldLabel>标注工具</FieldLabel>
                  <SegmentedControl<"traditional" | "rapid">
                    value={tool}
                    options={[
                      { value: "traditional", label: "传统", icon: "far fa-scroll" },
                      { value: "rapid", label: "快速", icon: "far fa-bolt" },
                    ]}
                    onChange={setTool}
                  />
                </div>
                <div>
                  <FieldLabel>标注组</FieldLabel>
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
                      在项目之间共享标注
                    </Label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <FieldLabel>项目类型</FieldLabel>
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
                          <i className="far fa-sparkles text-sm" aria-hidden />
                        </div>
                        <p className="text-sm font-medium text-foreground">
                          不确定选哪种类型？问问 WAVE 助手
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
                        <i className="far fa-sparkles" aria-hidden />
                        打开 Copilot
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
                                  <span
                                    key={chip.label}
                                    className={cn(
                                      pe.filterChip,
                                      selected && pe.filterChipActive,
                                    )}
                                  >
                                    <i className={chip.icon} aria-hidden />
                                    {chip.label}
                                  </span>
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

                {!showMore && PROJECT_TYPES.some((t) => t.hidden) && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 rounded-[var(--radius-full)]"
                    onClick={() => setShowMore(true)}
                  >
                    显示更多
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

      <footer
        className={cn(
          "flex shrink-0 items-center justify-end gap-3 border-t px-4 py-4 sm:px-6",
          pe.outline,
          "bg-card",
        )}
      >
        <Button
          type="button"
          variant="ghost"
          className="rounded-[var(--radius-full)]"
          onClick={onCancel}
          disabled={busy}
        >
          取消
        </Button>
        <Button
          type="button"
          className="rounded-[var(--radius-full)]"
          disabled={busy || !name.trim() || duplicateName}
          onClick={() =>
            onSubmit({
              name: name.trim(),
              visibility,
              projectType: selectedType,
            })
          }
        >
          {busy ? "创建中…" : createLabel}
        </Button>
      </footer>
    </div>
  );
}
