import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/Chip";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

const MOCK = [
  { id: "1", name: "COCO 子集", tasks: 120, type: "detection" },
  { id: "2", name: "工业缺陷", tasks: 45, type: "classification" },
];

export function UniversePage() {
  return (
    <PageContainer>
      <PageHeader
        title="Universe"
        description="浏览公开数据集与预训练模型"
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MOCK.map((item) => (
          <Link key={item.id} to={`/universe/${item.id}`}>
            <Card className="hover:shadow-md">
              <div className="mb-2 h-24 rounded-lg bg-gradient-to-br from-violet-50 to-gray-100" />
              <h3 className="font-medium text-foreground">{item.name}</h3>
              <div className="mt-2 flex gap-2">
                <Chip>{item.type}</Chip>
                <span className="text-xs text-muted-foreground">{item.tasks} 任务</span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </PageContainer>
  );
}
