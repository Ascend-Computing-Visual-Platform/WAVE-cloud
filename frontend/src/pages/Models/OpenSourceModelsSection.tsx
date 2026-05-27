import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/Chip";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StaggerItem, StaggerList } from "@/components/motion/StaggerList";
import { cn } from "@/lib/utils";
import {
  MODEL_TASKS,
  OPEN_SOURCE_MODELS,
  TASK_LABELS,
  type ModelTask,
  type OpenSourceModel,
} from "./openSourceCatalog";

function OpenSourceModelCard({ model }: { model: OpenSourceModel }) {
  const navigate = useNavigate();
  const [variant, setVariant] = useState(model.variants?.[0] ?? "");

  function onUseModel() {
    toast.success(`已选择 ${model.name}${variant ? ` (${variant})` : ""}`);
    void navigate("/workflows");
  }

  const iconClass = model.iconBrand ? `fa-brands ${model.icon}` : `far ${model.icon}`;

  return (
    <article className="group/card flex flex-col justify-between rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-[var(--state-hover)]">
      <div>
        <div className="flex items-center gap-3.5">
          <div
            className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-border bg-muted/50 transition-colors group-hover/card:border-primary/50"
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
          <Select value={variant} onValueChange={setVariant}>
            <SelectTrigger size="sm" className="h-9 flex-1 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {model.variants.map((v) => (
                <SelectItem key={v} value={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn("gap-1.5 border-primary text-primary hover:bg-secondary", model.variants ? "shrink-0" : "w-full")}
          onClick={onUseModel}
        >
          <i className="far fa-bolt text-xs" aria-hidden />
          使用模型
        </Button>
      </div>
    </article>
  );
}

export function OpenSourceModelsSection({
  showHeading = true,
}: {
  showHeading?: boolean;
}) {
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
          <h2 className="text-lg font-medium text-foreground">开源模型</h2>
          <p className="text-sm text-muted-foreground">由 WAVE 托管，可通过 API 直接调用。</p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          placeholder="搜索模型…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 max-w-xs text-sm"
        />
        <Select value={task} onValueChange={(v) => setTask(v as ModelTask | "all")}>
          <SelectTrigger size="sm" className="h-9 min-w-[140px] gap-2 text-sm">
            <span className="text-muted-foreground">任务</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODEL_TASKS.map((t) => (
              <SelectItem key={t} value={t}>
                {TASK_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">没有匹配的模型</p>
      ) : (
        <StaggerList
          enabled={filtered.length > 0}
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
        >
          {filtered.map((model) => (
            <StaggerItem key={model.id}>
              <OpenSourceModelCard model={model} />
            </StaggerItem>
          ))}
        </StaggerList>
      )}
    </section>
  );
}
