import { useState, useMemo, useCallback, useEffect, startTransition } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { SectionHeader } from "@/components/ui/section-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { XIcon, ChartNetworkIcon } from "lucide-react";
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[min(70vh,calc(100dvh-2rem))] w-full max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
        showCloseButton={false}
        aria-describedby="model-select-dialog-description"
      >
        <DialogTitle className="sr-only">{t("selectModel")}</DialogTitle>
        <DialogDescription id="model-select-dialog-description" className="sr-only">
          {t("blocks.fieldHints.roboflowModelId")}
        </DialogDescription>
        <div className="relative shrink-0 px-6 pt-6">
          <SectionHeader
            title={
              <span className="inline-flex items-center gap-2">
                <ChartNetworkIcon className="size-5 text-muted-foreground" aria-hidden />
                {t("selectModel")}
              </span>
            }
            info={t("blocks.fieldHints.roboflowModelId")}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute right-4 top-4"
            onClick={() => onOpenChange(false)}
          >
            <XIcon className="size-4" />
          </Button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-6 pb-4 pt-4">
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
                <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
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

        <DialogFooter className="mx-0 mb-0 shrink-0 justify-end border-0 bg-transparent px-6 py-4">
          <Button onClick={handleSelect} disabled={!tempSelectedModel}>
            {t("modelSelect.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
