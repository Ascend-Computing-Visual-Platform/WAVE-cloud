import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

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

import { LICENSE_OPTIONS, PROJECT_TYPES, type ProjectTypeId } from "./projectTypes";

type CreateProjectModalProps = {
  workspaceName: string;
  initialName?: string;
  initialType?: ProjectTypeId;
  busy?: boolean;
  onCancel: () => void;
  onSubmit: (payload: {
    name: string;
    visibility: "public" | "private";
    projectType: ProjectTypeId;
  }) => void;
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
      {children}
    </div>
  );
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
    <div
      className="flex rounded-[var(--radius-sm)] bg-[var(--surface-container-highest)] p-1"
      role="group"
    >
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] px-3 py-2 text-sm font-medium transition-colors",
              selected
                ? "bg-secondary text-secondary-foreground shadow-none"
                : "text-muted-foreground hover:bg-[var(--state-hover)]",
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
  busy = false,
  onCancel,
  onSubmit,
}: CreateProjectModalProps) {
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

  const createLabel =
    visibility === "public" ? "创建公开项目" : "创建私有项目";

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header className="flex shrink-0 items-center gap-3 border-b border-[var(--outline-variant)] px-4 py-3 md:px-6">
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
        <div className="min-w-0 flex-1">
          <h1
            id="create-project-title"
            className="truncate text-lg font-normal leading-6 text-foreground"
          >
            创建项目
          </h1>
          <p className="truncate text-xs text-muted-foreground">{workspaceName}</p>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-normal leading-8 text-foreground sm:text-[1.75rem]">
              开始创建你的项目
            </h2>
            <div className="flex flex-row flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Chip color="muted" className="gap-1 rounded-[var(--radius-xs)] px-2 py-0.5">
                <i
                  className={visibility === "public" ? "far fa-globe" : "far fa-lock"}
                  aria-hidden
                />
                {visibility === "public" ? "公开" : "私有"}
              </Chip>
              <span className="font-medium text-foreground">{name || "未命名"}</span>
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] bg-card p-4 sm:p-5">
            <div className="flex flex-col gap-5 md:flex-row md:gap-6">
              <div className="flex flex-1 flex-col gap-4">
                <div>
                  <SectionLabel>项目名称</SectionLabel>
                  <Input
                    id="datasetName"
                    value={name}
                    maxLength={32}
                    placeholder="例如：犬种识别、车型检测"
                    className="rounded-[var(--radius-xs)] border-[var(--outline-variant)] bg-background"
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <SectionLabel>可见性</SectionLabel>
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

              <div className="flex flex-1 flex-col gap-4">
                <div>
                  <SectionLabel>许可证</SectionLabel>
                  <Select value={license} onValueChange={setLicense}>
                    <SelectTrigger className="w-full rounded-[var(--radius-xs)] border-[var(--outline-variant)]">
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
                  <SectionLabel>标注工具</SectionLabel>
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
                  <SectionLabel>标注组</SectionLabel>
                  <div className="flex min-h-10 items-center gap-3 rounded-[var(--radius-xs)] px-1">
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
            <SectionLabel>项目类型</SectionLabel>
            <div className="flex w-full flex-col gap-4 lg:flex-row">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card">
                  <div className="border-b border-[var(--outline-variant)] bg-[var(--surface-container-high)] px-4 py-4 lg:px-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <i className="far fa-sparkles text-primary" aria-hidden />
                        <p className="text-sm font-medium text-foreground">
                          不确定选哪种类型？问问 WAVE 助手
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="tonal"
                        size="sm"
                        className="w-fit shrink-0 gap-2 rounded-[var(--radius-full)]"
                        onClick={() => { void navigate("/copilot"); }}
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
                          "relative flex w-full cursor-pointer flex-row items-start gap-3 border-t border-[var(--outline-variant)] px-4 py-4 text-left transition-colors lg:px-5",
                          selected
                            ? "bg-secondary/60 text-secondary-foreground"
                            : "text-foreground hover:bg-[var(--state-hover)]",
                        )}
                        onClick={() => setSelectedType(type.id)}
                      >
                        {selected && (
                          <span
                            className="absolute inset-y-0 left-0 w-1 bg-primary"
                            aria-hidden
                          />
                        )}
                        <div className="flex w-full flex-1 flex-col gap-2 pl-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3 className="text-sm font-medium text-foreground">{type.label}</h3>
                            <div className="flex flex-wrap justify-start gap-1">
                              {type.chips.map((chip) => (
                                <Chip
                                  key={chip.label}
                                  color={selected ? "accent" : "muted"}
                                  className="gap-1 rounded-[var(--radius-xs)] text-[11px]"
                                >
                                  <i className={chip.icon} aria-hidden />
                                  {chip.label}
                                </Chip>
                              ))}
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground lg:text-sm">
                            {type.description}
                          </p>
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
                className="relative hidden min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-[var(--radius-md)] lg:flex lg:min-h-[420px]"
                style={{ background: activeType.gradient }}
                aria-hidden
              >
                <div className="absolute inset-0 bg-black/10" />
                <span className="relative z-10 rounded-[var(--radius-sm)] bg-card/90 px-4 py-2 text-sm font-medium text-foreground">
                  {activeType.label}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-[var(--outline-variant)] bg-background px-4 py-3 sm:px-6">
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
          disabled={busy || !name.trim()}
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
