import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { VISION_FEATURES, VISION_EVENTS_DOCS, type VisionFeatureId } from "./visionEventsConfig";
import { ScrollAreaFill } from "@/components/ui/scroll-area";

/* ─── 模拟光标 ─── */

function FakeCursor({ className }: { className?: string }) {
  return (
    <svg
      className={cn("pointer-events-none absolute z-20 size-4 transition-all duration-700 ease-out", className)}
      viewBox="0 0 16 20"
      fill="none"
    >
      <path d="M0 0L12 10H6L10 20L0 0Z" fill="currentColor" className="text-foreground" />
    </svg>
  );
}

/* ─── 固定尺寸动画容器（等比缩小，尺寸不变） ─── */

/** 在 DESIGN 画布上渲染，整体等比缩放到 DISPLAY 像素尺寸 */
const ANIM_DESIGN_W = 560;
const ANIM_DESIGN_H = 400;
const ANIM_DISPLAY_W = 480;

function AnimFrame({ children }: { children: React.ReactNode }) {
  const scale = ANIM_DISPLAY_W / ANIM_DESIGN_W;
  const displayH = ANIM_DESIGN_H * scale;

  return (
    <div
      className="relative mx-auto shrink-0 overflow-hidden rounded-lg"
      style={{ width: ANIM_DISPLAY_W, height: displayH }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          width: ANIM_DESIGN_W,
          height: ANIM_DESIGN_H,
          transform: `scale(${scale})`,
        }}
      >
        <div className="relative h-full w-full overflow-hidden">{children}</div>
      </div>
    </div>
  );
}

/* ─── 真实页面壳：返回按钮 + 面包屑 + Tab 栏 ─── */

function PageShell({ children, tab, onTabChange }: {
  children: React.ReactNode;
  tab: "overview" | "search";
  onTabChange?: (t: "overview" | "search") => void;
}) {
  const { t: tv } = useTranslation("visionEvents");
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-background">
      {/* 头部 */}
      <div className="shrink-0 bg-card">
        {/* 面包屑 */}
        <div className="px-3 pt-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 pb-1">
            <div className="flex size-5 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <i className="far fa-arrow-left text-[7px]" aria-hidden />
            </div>
            <div className="flex min-w-0 flex-1 flex-col truncate">
              <span className="text-[7px] font-medium text-muted-foreground normal-case tracking-normal">{tv("pageShell.breadcrumb")}</span>
              <span className="truncate text-[10px] font-medium text-foreground" title={tv("pageShell.defaultUseCase")}>{tv("pageShell.defaultUseCase")}</span>
            </div>
          </div>
        </div>
        {/* Tab 栏 */}
        <div className="flex gap-0 border-b border-(--outline-variant) px-3">
          {(["overview", "search"] as const).map((tabId) => (
            <button
              key={tabId}
              type="button"
              onClick={() => onTabChange?.(tabId)}
              className={cn(
                "relative flex items-center gap-1 px-2 py-1 text-[9px] font-medium transition-colors duration-200",
                tab === tabId
                  ? "text-primary after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <i className={cn("far text-[7px]", tabId === "overview" ? "fa-chart-column" : "fa-magnifying-glass")} aria-hidden />
              {tabId === "overview" ? tv("pageShell.tabOverview") : tv("pageShell.tabSearch")}
            </button>
          ))}
        </div>
      </div>
      {/* 内容 */}
      <div className="flex min-h-0 flex-1 flex-col bg-background">
        {children}
      </div>
    </div>
  );
}

/* ─── 状态横幅 ─── */

function StatusBanner({ spinning, text }: { spinning?: boolean; text: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-center gap-2 rounded-md border border-(--outline-variant) bg-(--surface-container-high) px-3 py-2 text-center">
      {spinning && <i className="far fa-spinner-third fa-spin text-[9px] text-primary" aria-hidden />}
      <span className="text-[9px] leading-relaxed text-muted-foreground">{text}</span>
    </div>
  );
}

/* ─── Segmented Tabs（工作流/API/边缘设备） ─── */

const WIRE_TABS = [
  { id: "workflow", labelKey: "wireTabs.workflow", icon: "fa-diagram-project" },
  { id: "api", labelKey: "wireTabs.api", icon: "fa-code" },
  { id: "edge", labelKey: "wireTabs.edge", icon: "fa-server" },
] as const;

function SegmentedTabs({ active }: { active: string }) {
  const { t } = useTranslation("visionEvents");
  return (
    <div className="flex gap-1 rounded-md border border-(--outline-variant) bg-(--surface-container-highest) p-0.5">
      {WIRE_TABS.map((tab) => (
        <span
          key={tab.id}
          className={cn(
            "flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-1 text-[8px] font-medium transition-colors duration-200",
            active === tab.id ? "bg-card text-primary" : "text-muted-foreground",
          )}
        >
          <i className={cn("far text-[7px]", tab.icon)} aria-hidden />
          {t(tab.labelKey)}
        </span>
      ))}
    </div>
  );
}

/* ─── 模块预览卡片 ─── */

function ModuleCard({ active }: { active?: boolean }) {
  const { t } = useTranslation("visionEvents");
  return (
    <div className="relative overflow-hidden rounded-md border border-(--outline-variant) bg-(--surface-container-high) px-3 py-3"
      style={{ backgroundImage: "radial-gradient(color-mix(in srgb, var(--border) 80%, transparent) 1px, transparent 1px)", backgroundSize: "10px 10px" }}
    >
        <div className="relative mx-auto flex max-w-45 flex-col items-stretch">
        {/* 连接点 */}
        <div className="relative h-0">
          <div className="absolute left-1/2 top-0 z-10 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-(--outline-variant) bg-card" aria-hidden />
        </div>
        {/* 模块卡片 */}
        <div className={cn(
          "flex overflow-hidden rounded-md border bg-card transition-all duration-300",
          active ? "border-primary/40" : "border-(--outline-variant)",
        )}>
          <div className="w-0.5 flex-none bg-primary" aria-hidden />
          <div className="flex flex-1 flex-col gap-1.5 p-2">
            <div className="flex items-center gap-1.5">
              <div className="flex size-4 flex-none items-center justify-center rounded-sm bg-primary/10 text-primary">
                <i className="far fa-eye text-[7px]" aria-hidden />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[6px] uppercase tracking-wide text-muted-foreground">WAVE Vision Events</span>
                <span className="truncate text-[8px] font-semibold text-foreground">wave_vision_events</span>
              </div>
            </div>
            {/* 事件类型字段 */}
            <div className="flex flex-col gap-0.5">
              <div className="text-[7px] font-semibold text-foreground">{t("moduleCard.eventType")} <span className="text-primary">*</span></div>
              <div className="flex items-center justify-between rounded-sm border border-(--outline-variant) bg-card px-1.5 py-0.5 text-[7px] text-foreground">
                <span className="truncate">{t("moduleCard.qualityCheck")}</span>
                <i className="far fa-chevron-up text-[6px] text-muted-foreground" aria-hidden />
              </div>
            </div>
            {/* 用例字段 */}
            <div className="flex flex-col gap-0.5">
              <div className="text-[7px] font-semibold text-foreground">{t("moduleCard.useCase")} <span className="text-primary">*</span></div>
              <div className="flex items-center justify-between rounded-sm border border-(--outline-variant) bg-card px-1.5 py-0.5 text-[7px] text-foreground">
                <span className="truncate">{t("pageShell.defaultUseCase")}</span>
                <i className="far fa-chevron-down text-[6px] text-muted-foreground" aria-hidden />
              </div>
            </div>
          </div>
        </div>
        {/* 连接点 */}
        <div className="relative h-0">
          <div className="absolute left-1/2 top-0 z-10 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-(--outline-variant) bg-card" aria-hidden />
        </div>
      </div>
    </div>
  );
}

/* ─── 编号步骤列表 ─── */

function GuideSteps({ step: activeStep }: { step: number }) {
  const { t } = useTranslation("visionEvents");
  const steps = [
    t("guideSteps.step1"),
    t("guideSteps.step2"),
    t("guideSteps.step3"),
  ];
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((text, i) => (
        <li key={text} className={cn(
          "flex gap-2 transition-opacity duration-400",
          activeStep >= i ? "opacity-100" : "invisible",
        )}>
          <span className="flex size-4 flex-none items-center justify-center rounded-full bg-primary/15 text-[8px] font-semibold text-primary" aria-hidden>
            {i + 1}
          </span>
          <span className="flex-1 text-[8px] leading-relaxed text-muted-foreground">{text}</span>
        </li>
      ))}
    </ol>
  );
}

/* ─── 侧边栏事件列表项 ─── */

function SidebarEventItem({ title, time, active, visible }: {
  title: string; time: string; active?: boolean; visible?: boolean;
}) {
  return (
    <li className={cn(
      "flex items-center gap-2 rounded-sm px-2 py-1 text-[9px] transition-colors duration-400",
      visible === false ? "invisible" : "visible",
      active ? "bg-(--state-hover) text-foreground" : "text-muted-foreground hover:bg-(--state-hover)",
    )}>
      <div className={cn(
        "size-4 shrink-0 rounded transition-colors duration-300",
        active ? "bg-primary/20" : "bg-muted/50",
      )} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        <p className="text-[7px] opacity-70">{time}</p>
      </div>
      {active && <i className="far fa-chevron-right text-[6px] text-primary" aria-hidden />}
    </li>
  );
}

/* ═══════════════════════════════════════════
   动画 1：保存事件、图像与更多
   真实结构：概览 Tab → 状态横幅 → WireUp 卡片（segmented tabs + 模块预览 + 步骤）
   ═══════════════════════════════════════════ */

function AnimSave() {
  const { t } = useTranslation("visionEvents");
  const useCase = t("pageShell.defaultUseCase");
  const [step, setStep] = useState(0);

  useEffect(() => {
    const delays = [900, 1400, 1400, 1200, 1200, 1200, 2000];
    let idx = 0;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setStep(idx);
      idx = (idx + 1) % delays.length;
      t = setTimeout(tick, delays[idx]);
    };
    t = setTimeout(tick, delays[0]);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimFrame>
      <PageShell tab="overview">
        <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden p-3">
          {/* 状态横幅（固定占位，仅透明度变化） */}
          <div className={cn("shrink-0 transition-opacity duration-500", step >= 1 ? "opacity-100" : "opacity-0")}>
            <StatusBanner
              spinning={step < 5}
              text={step >= 5
                ? t("animSave.received", { count: 3 })
                : t("animSave.listening", { useCase })}
            />
          </div>

          {/* WireUp 卡片（固定高度区域，仅透明度变化） */}
          <div className={cn(
            "flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-(--outline-variant) bg-card transition-opacity duration-500",
            step >= 2 ? "opacity-100" : "opacity-0",
          )}>
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2.5">
              <div className="flex shrink-0 flex-col gap-0.5">
                <h4 className="text-[10px] font-medium text-foreground">
                  {t("animSave.wireUpTitle", { useCase })}
                </h4>
                <p className="text-[8px] text-muted-foreground leading-relaxed">{t("animSave.wireUpDesc")}</p>
              </div>

              <SegmentedTabs active="workflow" />

              <p className="shrink-0 text-[8px] leading-relaxed text-foreground">
                {t("animSave.workflowHint")}
              </p>

              <div className="flex min-h-0 flex-1 flex-row gap-2 overflow-hidden">
                <div className="w-1/2 shrink-0 overflow-hidden">
                  <ModuleCard active={step >= 4} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-center overflow-hidden">
                  <GuideSteps step={step - 2} />
                </div>
              </div>

              <a className={cn(
                "shrink-0 self-start text-[9px] font-medium text-primary underline-offset-4 transition-opacity duration-400 hover:underline",
                step >= 5 ? "opacity-100" : "invisible",
              )}>
                {t("animSave.openWorkflow")}
              </a>
            </div>
          </div>
        </div>
      </PageShell>

      <FakeCursor className={cn(
        step === 0 && "left-1 top-0.5 opacity-0",
        step === 1 && "left-12 top-10",
        step === 2 && "left-6 top-14",
        step === 3 && "left-6 top-18",
        step === 4 && "left-6 top-22",
        step === 5 && "left-6 top-26",
        step >= 6 && "left-6 top-30",
      )} />
    </AnimFrame>
  );
}

/* ═══════════════════════════════════════════
   动画 2：精准查找特定事件
   真实结构：搜索 Tab → 筛选 chip → 侧边栏事件列表 → 详情空态
   ═══════════════════════════════════════════ */

function AnimFind() {
  const { t } = useTranslation("visionEvents");
  const findEvents = [
    { title: t("animFind.events.lineQc"), time: t("animFind.times.twoMin") },
    { title: t("animFind.events.warehouse"), time: t("animFind.times.fiveMin") },
    { title: t("animFind.events.parking"), time: t("animFind.times.twelveMin") },
  ];
  const [step, setStep] = useState(0);

  useEffect(() => {
    const delays = [900, 1400, 1200, 1200, 1200, 1400, 2000];
    let idx = 0;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setStep(idx);
      idx = (idx + 1) % delays.length;
      t = setTimeout(tick, delays[idx]);
    };
    t = setTimeout(tick, delays[0]);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimFrame>
      <PageShell tab="search">
        {/* 筛选栏（固定高度） */}
        <div className="flex h-7 shrink-0 items-center gap-2 border-b px-3">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <div className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[8px] transition-all duration-300",
              step === 1
                ? "border-primary bg-primary/10 text-primary"
                : "border-dashed border-muted-foreground/30 text-muted-foreground",
            )}>
              <i className={cn("far text-[6px]", step === 1 ? "fa-check" : "fa-plus")} aria-hidden />
              {t("animFind.filter")}
            </div>
          </div>
          <div className="flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground">
            <i className="far fa-arrows-rotate text-[7px]" aria-hidden />
          </div>
        </div>

        {/* 内容区：侧边栏 + 详情（固定高度） */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="w-36 shrink-0 border-r bg-card">
            <div className="border-b px-2 py-0.5">
              <span className="text-[8px] text-muted-foreground">{t("animFind.eventCount")}</span>
            </div>
            <ul className="space-y-0.5 p-0.5">
              {findEvents.map((ev, i) => (
                <SidebarEventItem
                  key={ev.title}
                  title={ev.title}
                  time={ev.time}
                  active={step === i + 3}
                  visible={step >= i + 2}
                />
              ))}
            </ul>
          </aside>
          <div className="relative min-w-0 flex-1 bg-background">
            <div className={cn(
              "absolute inset-0 flex items-center justify-center transition-opacity duration-500",
              step >= 6 ? "opacity-100" : "opacity-0",
            )}>
              <div className="text-center">
                <div className="mx-auto mb-1 flex size-6 items-center justify-center rounded-full bg-muted/40">
                  <i className="far fa-hand-pointer text-[9px] text-muted-foreground" aria-hidden />
                </div>
                <p className="text-[8px] text-muted-foreground">{t("animFind.selectEventHint")}</p>
              </div>
            </div>
          </div>
        </div>
      </PageShell>

      <FakeCursor className={cn(
        step === 0 && "left-1 top-0.5 opacity-0",
        step === 1 && "left-6 top-16",
        step === 2 && "left-6 top-20",
        step === 3 && "left-6 top-24",
        step === 4 && "left-6 top-28",
        step === 5 && "left-6 top-32",
        step >= 6 && "left-28 top-20",
      )} />
    </AnimFrame>
  );
}

/* ═══════════════════════════════════════════
   动画 3：提升模型性能
   真实结构：搜索 Tab → 操作栏 → 侧边栏事件 → 详情面板（图像 + 添加训练图片）
   ═══════════════════════════════════════════ */

function AnimImprove() {
  const { t } = useTranslation("visionEvents");
  const [step, setStep] = useState(0);

  useEffect(() => {
    const delays = [900, 1400, 1400, 1400, 1400, 2000];
    let idx = 0;
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setStep(idx);
      idx = (idx + 1) % delays.length;
      t = setTimeout(tick, delays[idx]);
    };
    t = setTimeout(tick, delays[0]);
    return () => clearTimeout(t);
  }, []);

  return (
    <AnimFrame>
      <PageShell tab="search">
        {/* 操作栏（固定高度） */}
        <div className="flex h-7 shrink-0 items-center gap-2 border-b px-3">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <div className="inline-flex items-center gap-1 rounded-full border border-dashed border-muted-foreground/30 px-2 py-0.5 text-[8px] text-muted-foreground">
              <i className="far fa-plus text-[6px]" aria-hidden />
              {t("animFind.filter")}
            </div>
          </div>
          <div className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[8px] transition-all duration-300",
            step === 5 ? "border-primary bg-primary/10 text-primary" : "border-transparent text-muted-foreground",
          )}>
            <i className="far fa-bullseye-arrow text-[6px]" aria-hidden />
            {t("animImprove.addTrainingImages")}
          </div>
        </div>

        {/* 内容区（固定高度） */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="w-36 shrink-0 border-r bg-card">
            <div className="border-b px-2 py-0.5">
              <span className="text-[8px] text-muted-foreground">{t("animFind.eventCount")}</span>
            </div>
            <ul className="space-y-0.5 p-0.5">
              <SidebarEventItem title={t("animFind.events.lineQc")} time={t("animFind.times.twoMin")} active={step >= 2} visible />
              <SidebarEventItem title={t("animFind.events.warehouse")} time={t("animFind.times.fiveMin")} visible />
              <SidebarEventItem title={t("animFind.events.parking")} time={t("animFind.times.twelveMin")} visible />
            </ul>
          </aside>

          <div className="relative min-w-0 flex-1 bg-background">
            <div className={cn(
              "absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 transition-opacity duration-500",
              step >= 3 ? "opacity-100" : "opacity-0",
            )}>
              <div className={cn(
                "flex size-10 items-center justify-center rounded-md border bg-muted/30 transition-all duration-300",
                step >= 4 && "ring-2 ring-primary/40",
              )}>
                <i className={cn(
                  "far text-xs transition-colors duration-300",
                  step >= 4 ? "fa-check-circle text-primary" : "fa-image text-muted-foreground/50",
                )} aria-hidden />
              </div>
              <div className="text-center">
                <p className="text-[8px] font-medium text-foreground">{t("animImprove.frameName")}</p>
                <p className="text-[7px] text-muted-foreground">{t("animFind.events.lineQc")}</p>
              </div>
              <div className={cn(
                "flex gap-1 transition-opacity duration-400",
                step >= 4 ? "opacity-100" : "invisible",
              )}>
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[7px] text-primary">{t("animImprove.pass")}</span>
                <span className="rounded-full bg-muted/50 px-1.5 py-0.5 text-[7px] text-muted-foreground">{t("animImprove.defect")}</span>
              </div>
            </div>
          </div>
        </div>
      </PageShell>

      <FakeCursor className={cn(
        step === 0 && "left-1 top-0.5 opacity-0",
        step === 1 && "left-36 top-16",
        step === 2 && "left-6 top-20",
        step === 3 && "left-28 top-18",
        step === 4 && "left-30 top-20",
        step >= 5 && "left-36 top-16",
      )} />
    </AnimFrame>
  );
}

/* ═══════════════════════════════════════════
   主组件
   ═══════════════════════════════════════════ */

const ANIM_MAP: Record<string, React.FC> = {
  save: AnimSave,
  find: AnimFind,
  improve: AnimImprove,
};

const ANIM_MS: Record<string, number> = {
  save: 9200,
  find: 8300,
  improve: 7500,
};

export function VisionEventsOnboarding({ onSetupClick }: { onSetupClick: () => void }) {
  const { t } = useTranslation("visionEvents");
  const { t: tc } = useTranslation("common");
  const [activeId, setActiveId] = useState<VisionFeatureId>(VISION_FEATURES[0]!.id);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const advance = useCallback(() => {
    setActiveId((cur) => {
      const i = VISION_FEATURES.findIndex((f) => f.id === cur);
      return VISION_FEATURES[(i + 1) % VISION_FEATURES.length]!.id;
    });
  }, []);

  useEffect(() => {
    timerRef.current = setTimeout(advance, ANIM_MS[activeId] ?? 8000);
    return () => clearTimeout(timerRef.current);
  }, [activeId, advance]);

  const idx = VISION_FEATURES.findIndex((f) => f.id === activeId);
  const feat = VISION_FEATURES[idx]!;

  const jump = (id: VisionFeatureId) => {
    clearTimeout(timerRef.current);
    setActiveId(id);
  };
  const prev = () => jump(VISION_FEATURES[(idx - 1 + VISION_FEATURES.length) % VISION_FEATURES.length]!.id);
  const next = () => jump(VISION_FEATURES[(idx + 1) % VISION_FEATURES.length]!.id);

  const Anim = ANIM_MAP[activeId] ?? AnimSave;

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden">
      <div className="home-page-gradient pointer-events-none absolute inset-0 z-0 opacity-90" aria-hidden />
      <ScrollAreaFill className="relative z-10 min-h-0 flex-1">
        <div className="flex min-h-full flex-col items-center justify-start px-4 pt-[clamp(5rem,18vh,9rem)] pb-[clamp(3rem,10vh,6rem)] md:px-6 lg:w-full lg:px-8">
          <div className="flex w-full max-w-6xl flex-col items-center gap-8 lg:gap-10">
            <div className="flex flex-col items-center gap-2 text-center">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("title")}</h1>
              <p className="text-base text-foreground">
                {t("subtitle")}
                <a
                  href={VISION_EVENTS_DOCS.overview}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1 text-primary underline-offset-4 hover:underline"
                >
                  {tc("learnMore")}
                </a>
              </p>
            </div>

            <div className="flex w-full max-w-3xl flex-col overflow-hidden rounded-md bg-primary/5 sm:max-w-4xl lg:max-w-5xl">
              <div className="flex min-w-0 flex-1 flex-col lg:justify-center">
                <div className="px-6 py-6 lg:px-8 lg:py-10">
                  <div className="mb-8 flex justify-center">
                    <Anim key={activeId} />
                  </div>

                  <div className="flex flex-col gap-6">
                    <div className="flex items-center justify-between gap-4">
                      <Button type="button" variant="tonal" size="icon-sm" aria-label={t("previous")} onClick={prev} className="shrink-0">
                        <i className="far fa-chevron-left" aria-hidden />
                      </Button>
                      <div className="flex justify-center gap-2">
                        {VISION_FEATURES.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            aria-label={t(`features.${f.id}.title`)}
                            className={cn(
                              "h-2 w-8 overflow-hidden rounded-full transition-all duration-300",
                              activeId === f.id ? "bg-primary" : "bg-muted",
                            )}
                            onClick={() => jump(f.id)}
                          />
                        ))}
                      </div>
                      <Button type="button" variant="tonal" size="icon-sm" aria-label={t("next")} onClick={next} className="shrink-0">
                        <i className="far fa-chevron-right" aria-hidden />
                      </Button>
                    </div>

                    <div className="flex flex-col gap-3">
                      <h3 className="text-xl font-medium text-foreground">{t(`features.${feat.id}.title`)}</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">{t(`features.${feat.id}.description`)}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <Button variant="default" size="default" className="gap-2" onClick={onSetupClick}>
              <i className="far fa-plus text-xs" aria-hidden />
              {t("setupButton")}
            </Button>
          </div>
        </div>
      </ScrollAreaFill>
    </div>
  );
}
