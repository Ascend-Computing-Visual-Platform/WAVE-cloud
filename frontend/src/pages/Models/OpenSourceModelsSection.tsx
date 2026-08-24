import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { StaggerItem, StaggerList } from "@/components/ui/motion";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import {
  MODEL_TASKS,
  OPEN_SOURCE_MODELS,
  TASK_LABELS,
  type ModelTask,
  type OpenSourceModel,
} from "./openSourceCatalog";

function OpenSourceModelCard({
  model,
  onUse,
}: {
  model: OpenSourceModel;
  onUse?: (model: OpenSourceModel, variant: string) => void;
}) {
  const { t } = useTranslation("models");
  const navigate = useNavigate();
  const [variant, setVariant] = useState(model.variants?.[0] ?? "");

  function onUseModel() {
    toast.success(
      t("openSource.selected", {
        name: model.name,
        variant: variant ? ` (${variant})` : "",
      }),
    );
    if (onUse) {
      onUse(model, variant);
    } else {
      void navigate("/workflows");
    }
  }

  const iconClass = model.iconBrand ? `fa-brands ${model.icon}` : `far ${model.icon}`;

  return (
    <article className="group/card flex flex-col justify-between rounded-lg bg-primary/5 p-4 transition-colors hover:bg-primary/10">
      <div>
        <div className="flex items-center gap-3.5">
          <div
            className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] bg-primary/10 transition-colors group-hover/card:bg-primary/20"
            aria-hidden
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover/card:opacity-100"
              style={{
                background:
                  "radial-gradient(circle at left bottom, color-mix(in srgb, var(--primary) 20%, transparent), transparent 70%), radial-gradient(circle at right top, color-mix(in srgb, #3b82f6 10%, transparent), transparent 70%)",
              }}
            />
            <i
              className={cn(
                "relative text-base text-muted-foreground transition-colors group-hover/card:text-primary",
                iconClass,
              )}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex w-full items-center justify-between gap-1.5">
              <h4 className="truncate text-base font-semibold text-foreground">{model.name}</h4>
              <Chip color="muted" className="shrink-0 px-2 py-0 text-[10px]">
                {TASK_LABELS[model.task]}
              </Chip>
            </div>
            <span className="text-[11px] text-muted-foreground">{model.vendor}</span>
          </div>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{model.description}</p>
      </div>
      <div className={cn("mt-4 flex items-center gap-2", !model.variants && "justify-stretch")}>
        {model.variants ? (
          <M3Select
            value={variant}
            onValueChange={setVariant}
            triggerClassName="h-9 flex-1 text-xs"
            options={model.variants.map((v) => ({ value: v, label: v }))}
          />
        ) : null}
        <Button
          type="button"
          variant="default"
          size="sm"
          className={cn("gap-1.5", model.variants ? "shrink-0" : "w-full")}
          onClick={onUseModel}
        >
          <i className="far fa-bolt text-xs" aria-hidden />
          {t("openSource.useModel")}
        </Button>
      </div>
    </article>
  );
}

export function OpenSourceModelsSection({
  showHeading = true,
  onUseModel,
}: {
  showHeading?: boolean;
  onUseModel?: (model: OpenSourceModel, variant: string) => void;
}) {
  const { t } = useTranslation("models");
  const [query, setQuery] = useState("");
  const [task, setTask] = useState<ModelTask | "all">("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OPEN_SOURCE_MODELS.filter((m) => {
      if (task !== "all" && m.task !== task) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.vendor.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        TASK_LABELS[m.task].includes(q)
      );
    });
  }, [query, task]);

  return (
    <section className="space-y-6">
      {showHeading ? (
        <div>
          <h2 className="text-lg font-medium text-foreground">{t("openSource.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("openSource.subtitle")}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          placeholder={t("openSource.searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          size="sm"
          className="max-w-xs"
        />
        <M3Select
          value={task}
          onValueChange={(v) => setTask(v as ModelTask | "all")}
          prefix={<span className="text-muted-foreground">{t("openSource.taskPrefix")}</span>}
          triggerClassName="min-w-[140px]"
          options={MODEL_TASKS.map((taskKey) => ({
            value: taskKey,
            label: TASK_LABELS[taskKey],
          }))}
        />
      </div>

      {filtered.length === 0 ? (
        <div className={emptyStateClass}>
            <p className="text-sm text-muted-foreground">{t("openSource.noMatch")}</p>
          </div>
      ) : (
        <StaggerList
          enabled={filtered.length > 0}
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
        >
          {filtered.map((model) => (
            <StaggerItem key={model.id}>
              <OpenSourceModelCard model={model} onUse={onUseModel} />
            </StaggerItem>
          ))}
        </StaggerList>
      )}
    </section>
  );
}
