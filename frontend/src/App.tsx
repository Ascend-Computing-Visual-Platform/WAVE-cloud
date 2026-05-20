import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/AppLayout";
import { PrivateRoute } from "@/components/PrivateRoute";
import { AuthCallbackPage } from "@/pages/AuthCallback";
import { DatasetsPage } from "@/pages/Datasets";
import { LoginPage } from "@/pages/Login";

const AnnotatePage = lazy(async () => {
  const m = await import("@/pages/Annotate");
  return { default: m.AnnotatePage };
});
const GraphEditorPage = lazy(async () => {
  const m = await import("@/pages/GraphEditor");
  return { default: m.GraphEditorPage };
});
const MonitorPage = lazy(async () => {
  const m = await import("@/pages/Monitor");
  return { default: m.MonitorPage };
});
const JobsPage = lazy(async () => {
  const m = await import("@/pages/Jobs");
  return { default: m.JobsPage };
});
const ModelsPage = lazy(async () => {
  const m = await import("@/pages/Models");
  return { default: m.ModelsPage };
});
const TrainReposPage = lazy(async () => {
  const m = await import("@/pages/TrainRepos");
  return { default: m.TrainReposPage };
});
const CopilotPage = lazy(async () => {
  const m = await import("@/pages/Copilot");
  return { default: m.CopilotPage };
});

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-zinc-400">
      加载中…
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <AppLayout />
              </PrivateRoute>
            }
          >
            <Route index element={<Navigate to="/datasets" replace />} />
            <Route path="datasets" element={<DatasetsPage />} />
            <Route path="datasets/:datasetId/annotate" element={<AnnotatePage />} />
            <Route path="editor" element={<GraphEditorPage />} />
            <Route path="models" element={<ModelsPage />} />
            <Route path="train/repos" element={<TrainReposPage />} />
            <Route path="train/monitor" element={<MonitorPage />} />
            <Route path="jobs" element={<JobsPage />} />
            <Route path="copilot" element={<CopilotPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/datasets" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
