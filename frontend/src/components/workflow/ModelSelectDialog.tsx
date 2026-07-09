import { useState, useMemo, useCallback } from "react";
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
import { cn } from "@/lib/utils";
import { XIcon, ChartNetworkIcon } from "lucide-react";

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

const MOCK_WORKSPACE_MODELS: ModelItem[] = [
  {
    id: "loner459s-workspace/my-first-project-hjlwt-instant-1",
    displayName: "loner459s-workspace/my-first-project-hjlwt-instant-1",
    type: "Instant",
    version: "v1",
    project: "All Projects",
    createdAt: "May 30, 2026, 1:14 PM",
  },
  {
    id: "workspace/object-detection-v2",
    displayName: "workspace/object-detection-v2",
    type: "Instant",
    version: "v2",
    project: "Object Detection",
    createdAt: "May 28, 2026, 3:45 PM",
  },
  {
    id: "workspace/segmentation-model",
    displayName: "workspace/segmentation-model",
    type: "Core",
    version: "v1",
    project: "Segmentation",
    createdAt: "May 25, 2026, 10:30 AM",
  },
];

const MOCK_PUBLIC_MODELS: ModelItem[] = [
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

  const projects = useMemo(() => {
    const projectSet = new Set<string>(["All Projects"]);
    MOCK_WORKSPACE_MODELS.forEach((m) => {
      if (m.project) projectSet.add(m.project);
    });
    return Array.from(projectSet);
  }, []);

  const filteredWorkspaceModels = useMemo(() => {
    let models = [...MOCK_WORKSPACE_MODELS];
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
  }, [searchQuery, selectedProject, sortBy]);

  const filteredPublicModels = useMemo(() => {
    if (!searchQuery) return MOCK_PUBLIC_MODELS;
    const query = searchQuery.toLowerCase();
    return MOCK_PUBLIC_MODELS.filter(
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
              {models.length === 0 ? (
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
