import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/EmptyState";

export function WorkspaceComingSoonTab({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card>
      <EmptyState title={title} description={description} />
    </Card>
  );
}
