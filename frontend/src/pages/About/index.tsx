import { useEffect, useState } from "react";
import { getAccountStats } from "@/api/auth";
import { Card } from "@/components/ui/card";
import { PageContainer, PageHeader } from "@/components/ui/layout";
import { AboutNavigation } from "./AboutNavigation";

const teamHighlights = [
  {
    icon: "fa-users",
    title: "跨学科协作",
    description: "来自医学、计算机、交通、化工等不同专业背景，在真实问题中共同寻找工程答案。",
  },
  {
    icon: "fa-lightbulb",
    title: "从问题出发",
    description: "把专业场景中的需求转化为可验证、可复用的视觉 AI 方案，持续打磨从数据到部署的完整链路。",
  },
  {
    icon: "fa-rocket",
    title: "让想法落地",
    description: "重视实践与反馈，用年轻团队的行动力快速验证想法，让技术真正服务于具体场景。",
  },
];

export function AboutPage() {
  const [accountCount, setAccountCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getAccountStats()
      .then((stats) => {
        if (!cancelled) setAccountCount(stats.account_count);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <PageContainer className="gap-10 pb-10">
      <AboutNavigation />
      <PageHeader
        eyebrow="ABOUT WAVE"
        title="关于我们的团队"
        description="跨学科的年轻团队，让专业问题与工程落地彼此对齐。"
      />

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)] lg:items-center">
        <div className="order-2 flex flex-col gap-5 lg:order-1">
          <div className="flex items-center gap-3 text-sm font-medium text-[var(--primary)]">
            <span className="flex size-10 items-center justify-center rounded-full bg-[var(--primary-container)]">
              <i className="fas fa-wave-square" aria-hidden />
            </span>
            <span>WAVE Visual AI Platform</span>
          </div>
          <h2 className="max-w-2xl text-3xl leading-[1.25] font-semibold tracking-tight text-foreground md:text-4xl">
            因为热爱，也因为在各自专业领域中遇到了共同的问题。
          </h2>
          <p className="max-w-2xl text-base leading-7 text-muted-foreground">
            八位来自不同学院的同学，因为对视觉 AI 的兴趣聚集在一起。我们希望把专业知识、数据能力和工程实践连接起来，
            让每一个有价值的想法都能经过验证，最终成为真正可用的产品。
          </p>
          {accountCount !== null ? (
            <div className="flex w-fit items-center gap-3 rounded-2xl bg-[var(--primary-container)] px-5 py-3 text-[var(--on-primary-container)]">
              <span className="flex items-baseline font-bold leading-none tabular-nums">
                <span className="text-4xl">{accountCount.toLocaleString("zh-CN")}</span>
                <span className="ml-1 text-sm">位</span>
              </span>
              <span className="text-sm font-semibold">平台注册账号</span>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
            <span className="rounded-full bg-[var(--secondary-container)] px-3 py-1.5">8 位核心成员</span>
            <span className="rounded-full bg-[var(--secondary-container)] px-3 py-1.5">跨 6 个专业方向</span>
            <span className="rounded-full bg-[var(--secondary-container)] px-3 py-1.5">面向真实场景</span>
          </div>
        </div>

        <div className="order-1 overflow-hidden rounded-[var(--radius-xl)] border border-[var(--outline-variant)] bg-[var(--surface-container-low)] p-2 lg:order-2">
          <img
            src="/team-intro.webp"
            alt="WAVE 视觉 AI 平台团队介绍：八位来自不同学院的团队成员"
            className="h-auto w-full rounded-[calc(var(--radius-xl)-8px)] object-contain"
          />
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">OUR VALUES</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">我们相信的事情</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {teamHighlights.map((highlight) => (
            <Card key={highlight.title} className="h-full">
              <span className="flex size-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--primary-container)] text-[var(--primary)]">
                <i className={`fas ${highlight.icon} text-lg`} aria-hidden />
              </span>
              <div className="flex flex-col gap-2">
                <h3 className="text-base font-semibold text-foreground">{highlight.title}</h3>
                <p className="text-sm leading-6 text-muted-foreground">{highlight.description}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="rounded-[var(--radius-xl)] bg-[var(--primary-container)] px-6 py-8 text-center md:px-10">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-[var(--surface-container-lowest)] text-[var(--primary)]">
            <i className="fas fa-people-group" aria-hidden />
          </span>
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--on-primary-container)]">一起把专业想法变成现实</h2>
          <p className="text-sm leading-6 text-[var(--on-primary-container)]/80">
            WAVE 不只是一个平台，也是我们共同学习、协作和实践的地方。感谢每一位帮助项目成长的人。
          </p>
        </div>
      </section>
    </PageContainer>
  );
}
