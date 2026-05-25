import { useCallback, useEffect, useState, startTransition } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { VisionEventsOnboarding } from "./VisionEventsOnboarding";
import { VisionEventsSetupDialog } from "./VisionEventsSetupDialog";
import { VisionEventsUseCaseDetail } from "./VisionEventsUseCaseDetail";
import { VisionEventsUseCasesList } from "./VisionEventsUseCasesList";
import {
  getVisionUseCase,
  listVisionUseCases,
  type VisionUseCase,
} from "./visionEventsStorage";

export function VisionEventsPage() {
  const { useCaseId } = useParams<{ useCaseId?: string }>();
  const navigate = useNavigate();
  const [useCases, setUseCases] = useState<VisionUseCase[]>([]);
  const [setupOpen, setSetupOpen] = useState(false);
  const wsSlug = getActiveWorkspaceId();

  const refresh = useCallback(() => {
    startTransition(() => {
      setUseCases(listVisionUseCases({ includeArchived: true }));
    });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, wsSlug]);

  const activeCount = useCases.filter((u) => !u.archived).length;
  const hasUseCases = activeCount > 0;

  const detailUseCase = useCaseId ? getVisionUseCase(useCaseId) : null;

  function openCreate() {
    setSetupOpen(true);
  }

  function openUseCase(useCase: VisionUseCase) {
    void navigate(`/vision-events/${useCase.id}`);
  }

  if (useCaseId && !detailUseCase) {
    return <Navigate to="/vision-events" replace />;
  }

  if (detailUseCase) {
    return <VisionEventsUseCaseDetail useCase={detailUseCase} />;
  }

  return (
    <>
      {hasUseCases ? (
        <VisionEventsUseCasesList
          useCases={useCases}
          onRefresh={refresh}
          onCreateClick={openCreate}
          onOpenUseCase={openUseCase}
        />
      ) : (
        <VisionEventsOnboarding onSetupClick={openCreate} />
      )}

      <VisionEventsSetupDialog
        open={setupOpen}
        onOpenChange={setSetupOpen}
        onCreated={(created) => {
          refresh();
          void navigate(`/vision-events/${created.id}`);
        }}
        initialStep={0}
        createOnFinish
      />
    </>
  );
}
