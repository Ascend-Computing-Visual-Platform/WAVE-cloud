import { useNavigate } from "react-router-dom";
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
            <h1 className="text-base font-semibold leading-6 text-brand">Projects</h1>
            <h2 className="text-4xl font-semibold leading-tight tracking-tight text-gray-900 sm:text-5xl">
              构建可识别万物的视觉模型
            </h2>
            <p className="mt-6 text-xl leading-normal text-gray-900">
              上传数据、标注标签，并训练视觉模型。
            </p>
            <div className="mt-10 flex w-full flex-col items-stretch gap-4">
              <div className="flex w-full flex-col gap-4">
                <button
                  type="button"
                  className="btn2 primary create-project relative w-full text-xs xlarge !text-base"
                  onClick={onNewProject}
                >
                  <div className="icon">
                    <i className="far fa-plus text-xs" aria-hidden />
                  </div>
                  <div className="info">
                    <span className="flex flex-row flex-nowrap gap-1 whitespace-nowrap">
                      <span className="hidden lg:inline">新建</span> 项目
                    </span>
                  </div>
                </button>
                <a
                  href="https://docs.roboflow.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn2 secondary w-full"
                >
                  <i className="far fa-external-link" aria-hidden />
                  查看教程
                </a>
                <div className="relative isolate overflow-hidden rounded-xl border border-purboflow-100 shadow-sm">
                  <div
                    className="pointer-events-none absolute inset-0 z-0"
                    aria-hidden
                    style={{
                      background:
                        "radial-gradient(circle at 50% 0%, rgba(192, 132, 252, 0.05) 0px, transparent 30%), radial-gradient(circle at 0% 100%, rgba(59, 130, 246, 0.05) 0px, transparent 30%), radial-gradient(circle at 100% 50%, rgba(237, 233, 254, 0.05) 0px, transparent 30%), linear-gradient(rgb(255, 255, 255) 0%, rgb(247, 247, 251) 50%)",
                    }}
                  />
                  <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-3 p-3">
                    <span className="pl-2 text-center text-sm font-medium text-gray-600">
                      不知道从何开始？
                    </span>
                    <button
                      type="button"
                      className="btn2 medium tertiary relative rounded-md border-none bg-white shadow ring-1 ring-purple-300 hover:ring-offset-2 focus:ring-purboflow-400 active:ring-purboflow-500"
                      onClick={() => navigate("/copilot")}
                    >
                      <i className="far fa-sparkles" aria-hidden />
                      询问 WAVE 助手
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <ProjectConveyor onSelectType={onQuickCreate} />
      </div>
    </div>
  );
}
