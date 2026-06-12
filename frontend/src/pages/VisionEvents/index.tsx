import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { VisionEventsOnboarding } from "./VisionEventsOnboarding";
import { VisionEventsSetupDialog } from "./VisionEventsSetupDialog";
import { VisionEventsUseCaseDetail } from "./VisionEventsUseCaseDetail";
import { VisionEventsUseCasesList } from "./VisionEventsUseCasesList";
import { useVisionUseCases } from "./useVisionUseCases";
import { getVisionUseCase, type VisionUseCase } from "./visionEventsStorage";

export function VisionEventsPage() {
  const { useCaseId } = useParams<{ useCaseId?: string }>();
  const navigate = useNavigate();
  const [setupOpen, setSetupOpen] = useState(false);
  const { useCases, hasUseCases, refresh, archive, unarchive, remove } = useVisionUseCases();

  const detailUseCase = useCaseId ? getVisionUseCase(useCaseId) : null;

  function openCreate() {
    setSetupOpen(true);
  }

  function openUseCase(id: string) {
    void navigate(`/vision-events/${id}`);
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
          onCreateClick={openCreate}
          onOpenUseCase={(row) => openUseCase(row.id)}
          onArchive={archive}
          onUnarchive={unarchive}
          onDelete={remove}
        />
      ) : (
        <VisionEventsOnboarding onSetupClick={openCreate} />
      )}

      <VisionEventsSetupDialog
        open={setupOpen}
        onOpenChange={setSetupOpen}
        onCreated={(created: VisionUseCase) => {
          refresh();
          void navigate(`/vision-events/${created.id}`);
        }}
        initialStep={0}
        createOnFinish
      />
    </>
  );
}
