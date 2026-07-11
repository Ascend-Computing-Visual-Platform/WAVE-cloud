import { useParams } from "react-router-dom";
import { ModelsPage } from "@/pages/Models";

export function ProjectModelsPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  // Rendering the global Models page; in the future this should filter
  // to models belonging to projectSlug and show a project-specific empty state.
  void projectSlug;
  return <ModelsPage />;
}
