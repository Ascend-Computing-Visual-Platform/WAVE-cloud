import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { pe } from "./projectM3Classes";
import { ProjectTemplateAskAI } from "./ProjectTemplateAskAI";
import { ProjectTemplateCodeEditor } from "./ProjectTemplateCodeEditor";

const DEFAULT_TEMPLATE = `<View>
  <Image name="image" value="$image"/>
  <Choices name="choice" toName="image">
    <Choice value="Adult content"/>
    <Choice value="Weapons" />
    <Choice value="Violence" />
  </Choices>
</View>`;

const PREVIEW_CHOICES = ["Adult content", "Weapons", "Violence"] as const;

type TopTab = "gallery" | "builder";
type EditorMode = "ai" | "code" | "visual";

const TOP_TABS = [
  { id: "gallery" as const, label: "模板库" },
  { id: "builder" as const, label: "模板构建" },
] as const;

const EDITOR_MODES = [
  { id: "ai" as const, label: "AI 生成", badge: "Beta" as const },
  { id: "code" as const, label: "代码", badge: undefined },
  { id: "visual" as const, label: "可视化", badge: undefined },
] as const;

function M3SegmentedButton<T extends string>({
  active,
  onSelect,
  items,
  className,
}: {
  active: T;
  onSelect: (id: T) => void;
  items: readonly { id: T; label: string; badge?: string }[];
  className?: string;
}) {
  return (
    <div className={cn(pe.m3SegmentedTrack, className)} role="tablist">
      {items.map((item) => {
        const selected = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(pe.m3SegmentedItem, selected && pe.m3SegmentedItemActive)}
            onClick={() => onSelect(item.id)}
          >
            {item.label}
            {item.badge ? (
              <span className="ml-1 rounded-[var(--radius-xs)] bg-primary/15 px-1 py-px text-[9px] font-semibold leading-none text-primary">
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function TemplatePreview() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline-variant)] bg-card">
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--outline-variant)] px-3 py-2">
        <h3 className="text-xs font-medium tracking-wide text-foreground">预览</h3>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="全屏预览">
          <i className="far fa-expand text-xs" aria-hidden />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <div className="relative aspect-[3/2] w-full overflow-hidden rounded-[var(--radius-md)] bg-[var(--surface-container-high)] ring-1 ring-inset ring-[var(--outline-variant)]">
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <i className="far fa-image text-3xl opacity-40" aria-hidden />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {PREVIEW_CHOICES.map((label, i) => (
            <label
              key={label}
              className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-xs text-foreground hover:bg-[var(--state-hover)]"
            >
              <input type="checkbox" className="size-3.5 rounded border-[var(--outline-variant)]" readOnly />
              <span>
                {label}
                <sup className="ml-0.5 text-[9px] text-muted-foreground">[{i + 1}]</sup>
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProjectTemplateBuilder() {
  const [topTab, setTopTab] = useState<TopTab>("builder");
  const [advancedMode, setAdvancedMode] = useState(false);
  const [editorMode, setEditorMode] = useState<EditorMode>("code");
  const [templateXml, setTemplateXml] = useState(DEFAULT_TEMPLATE);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          "flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 md:px-4",
          pe.outline,
          "bg-[var(--surface-container-low)]",
        )}
      >
        <M3SegmentedButton<TopTab>
          active={topTab}
          onSelect={(id) => setTopTab(id)}
          items={TOP_TABS}
        />
        <div className="flex items-center gap-1.5">
          <Label htmlFor="annotate-advanced" className={pe.m3SwitchLabel}>
            高级模式
          </Label>
          <Switch
            id="annotate-advanced"
            size="sm"
            checked={advancedMode}
            onCheckedChange={setAdvancedMode}
          />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {topTab === "gallery" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <div className={pe.iconFrame}>
              <i className="far fa-grid-2" aria-hidden />
            </div>
            <p className="text-base font-medium text-foreground">模板库即将上线</p>
            <p className="max-w-md text-sm text-muted-foreground">
              可从常用计算机视觉任务模板快速开始；当前请使用「模板构建」自定义配置。
            </p>
            <Button type="button" variant="tonal" size="sm" onClick={() => setTopTab("builder")}>
              打开模板构建
            </Button>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[minmax(300px,1.45fr)_minmax(0,1fr)]">
            <div className="flex min-h-[240px] min-w-0 flex-col border-b border-[var(--outline-variant)] p-3 xl:min-h-0 xl:border-b-0 xl:border-r">
              <TemplatePreview />
            </div>

            <div className="flex min-h-0 min-w-0 flex-col overflow-hidden xl:border-l xl:border-[var(--outline-variant)]">
              <div className="flex shrink-0 items-center border-b border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-1.5">
                <M3SegmentedButton<EditorMode>
                  active={editorMode}
                  onSelect={(id) => setEditorMode(id)}
                  items={EDITOR_MODES}
                />
              </div>

              <div
                className={cn(
                  "flex min-h-0 flex-1 flex-col p-3",
                  editorMode === "code" || editorMode === "ai"
                    ? "overflow-hidden"
                    : "overflow-y-auto",
                )}
              >
                {editorMode === "ai" ? (
                  <ProjectTemplateAskAI
                    onApplyTemplate={(xml) => setTemplateXml(xml)}
                  />
                ) : null}
                {editorMode === "code" ? (
                  <ProjectTemplateCodeEditor
                    value={templateXml}
                    onChange={setTemplateXml}
                    className="min-h-[280px]"
                  />
                ) : null}
                {editorMode === "visual" ? (
                  <div className="flex flex-col gap-2">
                    {["标签与选项", "配置数据", "设置"].map((title) => (
                      <div
                        key={title}
                        className="rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-card px-3 py-2"
                      >
                        <button
                          type="button"
                          className="flex w-full items-center justify-between text-xs font-medium text-foreground"
                        >
                          {title}
                          <i className="far fa-chevron-down text-[10px] text-muted-foreground" aria-hidden />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
