import { useState, useMemo, useCallback, useEffect, startTransition } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
} from "@/components/dialogs/M3DialogShell";
import { listModels } from "@/api/models";
import type { ModelFileItem } from "@/types/api";

export interface ModelItem {
  id: string;
  displayName: string;
  type: string;
  version: string;
  project?: string;
  createdAt?: string;
}

type ModelTab = "your-models" | "public-models";

interface ModelSelectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (modelId: string) => void;
  selectedModelId?: string;
}

const PUBLIC_MODELS_CATALOG: ModelItem[] = [
  {
    id: "coco/dataset-256x256",
    displayName: "COCO 256x256",
    type: "Pretrained",
    version: "v1",
    project: "COCO",
    createdAt: "Jan 15, 2026",
  },
  {
    id: "yolov8/yolov8n-640",
    displayName: "YOLOv8 Nano 640",
    type: "Pretrained",
    version: "v1",
    project: "YOLOv8",
    createdAt: "Feb 20, 2026",
  },
];

function mapModelFileToItem(m: ModelFileItem): ModelItem {
  const ext = m.filename.split(".").pop()?.toLowerCase() ?? "";
  const type = ext === "onnx" ? "ONNX" : ext === "pt" ? "PyTorch" : "Instant";
  return {
    id: m.id,
    displayName: m.filename,
    type,
    version: "v1",
    project: undefined,
    createdAt: m.created_at ?? undefined,
  };
}

export function ModelSelectDialog({
  open,
  onOpenChange,
  onSelect,
  selectedModelId,
}: ModelSelectDialogProps) {
  const { t } = useTranslation("workflows");
  const [activeTab, setActiveTab] = useState<ModelTab>("your-models");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProject, setSelectedProject] = useState("All Projects");
  const [sortBy, setSortBy] = useState("newest");
  const [tempSelectedModel, setTempSelectedModel] = useState<string | undefined>(
    selectedModelId,
  );
  const [workspaceModels, setWorkspaceModels] = useState<ModelItem[]>([]);
  const [loadingModels, setLoadingModels] = useState(true);

  const fetchWorkspaceModels = useCallback(async () => {
    setLoadingModels(true);
    try {
      const items = await listModels();
      setWorkspaceModels(items.map(mapModelFileToItem));
    } catch {
      setWorkspaceModels([]);
    } finally {
      setLoadingModels(false);
    }
  }, []);

  // Fetch real workspace models from backend when dialog opens
  useEffect(() => {
    if (!open) return;
    startTransition(() => {
      void fetchWorkspaceModels();
    });
  }, [open, fetchWorkspaceModels]);

  const projects = useMemo(() => {
    const projectSet = new Set<string>(["All Projects"]);
    workspaceModels.forEach((m) => {
      if (m.project) projectSet.add(m.project);
    });
    return Array.from(projectSet);
  }, [workspaceModels]);

  const filteredWorkspaceModels = useMemo(() => {
    let models = [...workspaceModels];
    const query = searchQuery.toLowerCase();

    if (query) {
      models = models.filter(
        (m) =>
          m.displayName.toLowerCase().includes(query) ||
          m.project?.toLowerCase().includes(query),
      );
    }
    if (selectedProject !== "All Projects") {
      models = models.filter((m) => m.project === selectedProject);
    }
    if (sortBy === "newest") {
      models.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    } else if (sortBy === "oldest") {
      models.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
    } else if (sortBy === "name") {
      models.sort((a, b) => a.displayName.localeCompare(b.displayName));
    }
    return models;
  }, [searchQuery, selectedProject, sortBy, workspaceModels]);

  const filteredPublicModels = useMemo(() => {
    if (!searchQuery) return PUBLIC_MODELS_CATALOG;
    const query = searchQuery.toLowerCase();
    return PUBLIC_MODELS_CATALOG.filter(
      (m) =>
        m.displayName.toLowerCase().includes(query) ||
        m.id.toLowerCase().includes(query),
    );
  }, [searchQuery]);

  const handleSelect = useCallback(() => {
    if (tempSelectedModel) {
      onSelect(tempSelectedModel);
      onOpenChange(false);
    }
  }, [tempSelectedModel, onSelect, onOpenChange]);

  const tabItems = useMemo(
    () =>
      [
        {
          value: "your-models" as const,
          label: t("modelSelect.yourModels"),
          ariaLabel: t("modelSelect.yourModels"),
        },
        {
          value: "public-models" as const,
          label: t("modelSelect.publicModels"),
          ariaLabel: t("modelSelect.publicModels"),
        },
      ] as const,
    [t],
  );

  const models = activeTab === "your-models" ? filteredWorkspaceModels : filteredPublicModels;
  const emptyMessage =
    activeTab === "your-models"
      ? t("modelSelect.noModelsFound")
      : t("modelSelect.noPublicModelsFound");

  return (
    <M3DialogFrame
      open={open}
      onOpenChange={onOpenChange}
      maxWidthClass="sm:max-w-2xl"
    >
      <M3DialogHeader
        title={t("selectModel")}
        icon="far fa-diagram-project"
        onClose={() => onOpenChange(false)}
        closeLabel={t("close", { ns: "common" })}
      />

      <M3DialogBody className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-0">
        <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-4 pt-4">
          <SegmentedControl<ModelTab>
            role="tablist"
            value={activeTab}
            onChange={(tab) => setActiveTab(tab)}
            items={tabItems}
            className="w-fit"
          />

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <SearchInput
                containerClassName="min-w-48 flex-1"
                placeholder={
                  activeTab === "your-models"
                    ? t("modelSelect.searchWorkspace")
                    : t("modelSelect.searchPublic")
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={t("modelSelect.searchWorkspace")}
              />
              {activeTab === "your-models" ? (
                <>
                  <M3Select
                    compact
                    value={selectedProject}
                    onValueChange={setSelectedProject}
                    aria-label={t("modelSelect.project")}
                    prefix={
                      <span className="text-muted-foreground">{t("modelSelect.project")}</span>
                    }
                    options={projects.map((p) => ({ value: p, label: p }))}
                  />
                  <M3Select
                    compact
                    value={sortBy}
                    onValueChange={setSortBy}
                    aria-label={t("modelSelect.sortBy")}
                    prefix={
                      <span className="text-muted-foreground">{t("modelSelect.sortBy")}</span>
                    }
                    options={[
                      { value: "newest", label: t("modelSelect.sortNewest") },
                      { value: "oldest", label: t("modelSelect.sortOldest") },
                      { value: "name", label: t("modelSelect.sortName") },
                    ]}
                  />
                  <Button variant="outline" size="sm" className="shrink-0 gap-1.5 rounded-full">
                    <i className="far fa-plus" aria-hidden />
                    {t("modelSelect.newModel")}
                  </Button>
                </>
              ) : null}
            </div>

            <ScrollArea className="min-h-0 flex-1">
              {loadingModels && activeTab === "your-models" ? (
                <div className="space-y-2 p-1">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full rounded-lg" />
                  ))}
                </div>
              ) : models.length === 0 ? (
                <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
              ) : (
                <RadioGroup
                  value={tempSelectedModel ?? ""}
                  onValueChange={setTempSelectedModel}
                  className="gap-1 p-1"
                >
                  {models.map((model) => (
                    <ModelListItem key={model.id} model={model} />
                  ))}
                </RadioGroup>
              )}
            </ScrollArea>
          </div>
        </div>
      </M3DialogBody>

      <M3DialogFooter
        cancelLabel={t("close", { ns: "common" })}
        confirmLabel={t("modelSelect.confirm")}
        onCancel={() => onOpenChange(false)}
        onConfirm={handleSelect}
        confirmDisabled={!tempSelectedModel}
        confirmVariant="default"
      />
    </M3DialogFrame>
  );
}

function ModelListItem({ model }: { model: ModelItem }) {
  const id = `model-${model.id.replace(/[^a-z0-9]/gi, "-")}`;

  return (
    <Label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg p-3 transition-colors",
        "hover:bg-muted/50 has-data-[state=checked]:bg-primary/10",
      )}
    >
      <RadioGroupItem value={model.id} id={id} className="mt-1" />
      <span className="min-w-0 flex-1">
        <span className="mb-1 flex flex-wrap items-center gap-2">
          <Chip color="accent">{model.type}</Chip>
          <Chip color="muted">{model.version}</Chip>
          <span className="truncate text-sm font-medium text-foreground">
            {model.displayName}
          </span>
        </span>
        <span className="block text-xs text-muted-foreground">
          {model.version} - Roboflow {model.type}
        </span>
        <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <span>{model.type}</span>
          <span>·</span>
          <span>{model.createdAt}</span>
        </span>
      </span>
    </Label>
  );
}
