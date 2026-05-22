import { useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";

export function UniverseDetailPage() {
  const { id } = useParams();
  return (
    <PageContainer>
      <PageHeader title={`Universe #${id}`} description="数据集详情与统计" />
      <Card>
        <p className="text-sm text-muted-foreground">图表与分析占位（G2Plot 可后续接入）</p>
      </Card>
    </PageContainer>
  );
}
