import { Btn } from "@/components/ui/Btn";
import { Chip } from "@/components/ui/Chip";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

export function DeployPage() {
  return (
    <PageContainer>
      <PageHeader title="部署" description="测试并发布模型端点" />
      <div
        className="mx-auto max-w-lg rounded-2xl border border-white/70 p-8 text-center shadow-lg ring-1 ring-violet-950/5"
        style={{
          background:
            "radial-gradient(rgb(167, 139, 250) 0%, rgb(238, 235, 255) 40%, rgb(255, 255, 255) 70%)",
        }}
      >
        <Chip color="purple">Playground</Chip>
        <h2 className="mt-4 text-xl font-semibold text-gray-900">测试部署</h2>
        <p className="mt-2 text-sm text-gray-600">上传样本图像进行推理</p>
        <div className="mt-6 rounded-xl border-2 border-dashed border-gray-300 bg-white/90 px-6 py-10">
          <i className="fas fa-upload text-2xl text-gray-400" />
          <p className="mt-2 text-sm text-gray-600">拖放或选择文件</p>
        </div>
        <Btn className="mt-6 w-full" disabled>
          运行推理
        </Btn>
      </div>
    </PageContainer>
  );
}
