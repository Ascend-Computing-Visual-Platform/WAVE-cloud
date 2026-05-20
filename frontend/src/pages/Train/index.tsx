import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Btn } from "@/components/ui/Btn";

export function TrainPage() {
  return (
    <PageContainer>
      <PageHeader
        title="训练"
        description="配置超参并启动训练任务"
        actions={<Btn>新建训练</Btn>}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="text-sm font-semibold text-gray-900">训练配置</h3>
          <div className="mt-4 space-y-3">
            <label className="block text-xs text-gray-500">
              学习率
              <input
                type="number"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                defaultValue={0.001}
                step={0.0001}
              />
            </label>
            <label className="block text-xs text-gray-500">
              Epochs
              <input
                type="number"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                defaultValue={50}
              />
            </label>
          </div>
        </Card>
        <Card>
          <h3 className="text-sm font-semibold text-gray-900">版本历史</h3>
          <p className="mt-4 text-sm text-gray-500">暂无训练记录</p>
        </Card>
      </div>
    </PageContainer>
  );
}
