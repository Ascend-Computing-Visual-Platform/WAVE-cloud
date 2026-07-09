import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { listDatasets } from "@/api/datasets";
import type { DatasetItem } from "@/types/api";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/ui/layout";
import { PageHeader } from "@/components/ui/layout";
import { Skeleton } from "@/components/ui/skeleton";

export function UniversePage() {
  const { t } = useTranslation("projects");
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
        title={t("universe.title")}
        description={t("universe.comingSoonDesc")}
      />
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={t("universe.comingSoonTitle")}
          description={t("universe.comingSoonDesc")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Link key={item.id} to={`/universe/${item.id}`}>
              <Card className="">
                <div className="mb-2 h-24 rounded-lg bg-gradient-to-br from-violet-50 to-gray-100" />
                <h3 className="font-medium text-foreground">{item.name}</h3>
                <div className="mt-2 flex gap-2">
                  <Chip>dataset</Chip>
                  <span className="text-xs text-muted-foreground">{item.image_count} ???</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
