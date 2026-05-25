import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getDataset, listDatasetImages } from "@/api/datasets";
import type { DatasetDetail } from "@/api/datasets";
import type { DatasetImageItem } from "@/types/api";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";

export function UniverseDetailPage() {
  const { id } = useParams();
  const [dataset, setDataset] = useState<DatasetDetail | null>(null);
  const [images, setImages] = useState<DatasetImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    void Promise.all([getDataset(id), listDatasetImages(id)])
      .then(([d, imgs]) => {
        if (cancelled) return;
        setDataset(d);
        setImages(imgs);
        setError(null);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "加载失败");
          setDataset(null);
          setImages([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (!id) {
    return (
      <PageContainer>
        <EmptyState title="无效的数据集" description="缺少数据集 ID" />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <Link to="/universe" className="text-sm text-muted-foreground hover:text-foreground">
        ← 返回 Universe
      </Link>
      {loading ? (
        <Skeleton className="mt-4 h-32 w-full" />
      ) : error ? (
        <EmptyState title="加载失败" description={error} />
      ) : dataset ? (
        <>
          <PageHeader
            title={dataset.name}
            description={`${dataset.image_count} 张图片 · 更新于 ${new Date(dataset.updated_at).toLocaleString()}`}
          />
          <Card>
            {dataset.label_config?.labels?.length ? (
              <p className="text-sm text-muted-foreground">
                标签：{dataset.label_config.labels.join(", ")}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">暂无标签配置</p>
            )}
            {images.length > 0 ? (
              <ul className="mt-4 space-y-1 text-sm text-foreground">
                {images.slice(0, 10).map((img) => (
                  <li key={img.id}>{img.filename}</li>
                ))}
                {images.length > 10 ? (
                  <li className="text-muted-foreground">… 另有 {images.length - 10} 张</li>
                ) : null}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">暂无图片</p>
            )}
          </Card>
        </>
      ) : null}
    </PageContainer>
  );
}
