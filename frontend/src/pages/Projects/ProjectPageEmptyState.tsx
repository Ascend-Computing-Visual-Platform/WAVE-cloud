import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";

import { ProjectConveyor } from "./ProjectConveyor";
import type { ProjectTypeOption } from "./ProjectTypeCard";

export function ProjectPageEmptyState({
  onNewProject,
  onQuickCreate,
}: {
  onNewProject: () => void;
  onQuickCreate: (option: ProjectTypeOption) => void;
}) {
  const navigate = useNavigate();

  return (
    <div className="flex h-full min-h-[calc(100vh-4rem)] w-full flex-col md:max-h-full">
      <div className="grid h-full w-full grid-cols-1 grid-rows-[auto_1fr] gap-y-8 lg:grid-cols-2 lg:grid-rows-1">
        <div className="flex flex-col items-center justify-center px-6 pt-8 sm:px-8 sm:pt-0 lg:items-start lg:justify-center lg:px-10 lg:py-10">
          <div className="mx-auto w-full max-w-xl lg:mx-0">
            <h1 className="text-base font-semibold leading-6 text-primary">Projects</h1>
            <h2 className="text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
              构建可识别万物的视觉模型
            </h2>
            <p className="mt-6 text-xl leading-normal text-foreground">
              上传数据、标注标签，并训练视觉模型。
            </p>
            <div className="mt-10 flex w-full flex-col items-stretch gap-4">
              <div className="flex w-full flex-col gap-4">
                <Button size="lg" className="w-full gap-2" onClick={onNewProject}>
                  <i className="far fa-plus text-sm" aria-hidden />
                  <span className="whitespace-nowrap">
                    <span className="hidden lg:inline">新建</span> 项目
                  </span>
                </Button>
                <Button variant="outline" size="lg" className="w-full gap-2" asChild>
                  <a
                    href="https://docs.roboflow.com"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <i className="far fa-external-link" aria-hidden />
                    查看教程
                  </a>
                </Button>
                <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-card p-3 ">
                  <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
                    <span className="pl-2 text-center text-sm font-medium text-muted-foreground">
                      不知道从何开始？
                    </span>
                    <Button
                      variant="tonal"
                      size="sm"
                      className="gap-2"
                      onClick={() => navigate("/copilot")}
                    >
                      <i className="far fa-sparkles" aria-hidden />
                      询问 WAVE 助手
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="min-h-0 lg:h-full">
          <ProjectConveyor onSelectType={onQuickCreate} />
        </div>
      </div>
    </div>
  );
}
