import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listDatasets } from "@/api/datasets";
import type { DatasetItem } from "@/types/api";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

export function UniversePage() {
  const [items, setItems] = useState<DatasetItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void listDatasets()
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <PageContainer>
      <PageHeader
        title="Universe"
        description="浏览你可访问的数据集（与标注 API 同步）"
      />
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="暂无数据集" description="创建数据集后将显示在此" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Link key={item.id} to={`/universe/${item.id}`}>
              <Card className="">
                <div className="mb-2 h-24 rounded-lg bg-gradient-to-br from-violet-50 to-gray-100" />
                <h3 className="font-medium text-foreground">{item.name}</h3>
                <div className="mt-2 flex gap-2">
                  <Chip>dataset</Chip>
                  <span className="text-xs text-muted-foreground">{item.image_count} 张图片</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
