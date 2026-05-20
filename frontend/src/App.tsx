import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppLayout } from "@/components/AppLayout";
import { PrivateRoute } from "@/components/PrivateRoute";
import { AuthCallbackPage } from "@/pages/AuthCallback";
import { DatasetsPage } from "@/pages/Datasets";
import { LoginPage } from "@/pages/Login";

const AnnotatePage = lazy(async () => {
  const m = await import("@/pages/Annotate/index.tsx");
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
const WorkspacesPage = lazy(async () => {
  const m = await import("@/pages/Workspaces");
  return { default: m.WorkspacesPage };
});
const ProjectsHomePage = lazy(async () => {
  const m = await import("@/pages/Projects/index");
  return { default: m.ProjectsHomePage };
});
const WorkspaceSettingsPage = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/index");
  return { default: m.WorkspaceSettingsPage };
});
const WorkspaceMembersTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/MembersTab");
<<<<<<< Updated upstream
  return { default: m.WorkspaceMembersTab };
});
const WorkspaceTeamsTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/TeamsTab");
  return { default: m.WorkspaceTeamsTab };
});
const WorkspaceRolesTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/RolesTab");
  return { default: m.WorkspaceRolesTab };
});
const TrainPage = lazy(async () => {
  const m = await import("@/pages/Train/index");
  return { default: m.TrainPage };
});
const DeployPage = lazy(async () => {
  const m = await import("@/pages/Deploy/index");
  return { default: m.DeployPage };
=======
  return { default: m.MembersTab };
});
const WorkspaceTeamsTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/TeamsTab");
  return { default: m.TeamsTab };
});
const WorkspaceRolesTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/RolesTab");
  return { default: m.RolesTab };
});
const CollaboratorsTab = lazy(async () => {
  const m = await import("@/pages/Projects/ProjectSettings/CollaboratorsTab");
  return { default: m.CollaboratorsTab };
});
const DangerZoneTab = lazy(async () => {
  const m = await import("@/pages/Projects/ProjectSettings/DangerZoneTab");
  return { default: m.DangerZoneTab };
>>>>>>> Stashed changes
});
const UniversePage = lazy(async () => {
  const m = await import("@/pages/Universe/index");
  return { default: m.UniversePage };
});
const UniverseDetailPage = lazy(async () => {
  const m = await import("@/pages/Universe/Detail");
  return { default: m.UniverseDetailPage };
});
<<<<<<< Updated upstream
const WorkflowsListPage = lazy(async () => {
  const m = await import("@/pages/Workflows/WorkflowsListPage");
  return { default: m.WorkflowsListPage };
});
const WorkflowEditorPage = lazy(async () => {
  const m = await import("@/pages/Workflows/WorkflowEditorPage");
  return { default: m.WorkflowEditorPage };
});
const HomePage = lazy(async () => {
  const m = await import("@/pages/Home/index");
  return { default: m.HomePage };
=======
const WorkflowsPage = lazy(async () => {
  const m = await import("@/pages/Workflows/index");
  return { default: m.WorkflowsPage };
});
const DeployPage = lazy(async () => {
  const m = await import("@/pages/Deploy/index");
  return { default: m.DeployPage };
});
const TrainPage = lazy(async () => {
  const m = await import("@/pages/Train/index");
  return { default: m.TrainPage };
>>>>>>> Stashed changes
});

function RouteFallback() {
  return (
<<<<<<< Updated upstream
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-gray-500">
=======
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--color-text-muted)]">
>>>>>>> Stashed changes
      加载中…
    </div>
  );
}

export default function App() {
  return (
<<<<<<< Updated upstream
    <ErrorBoundary>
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
              <Route index element={<Navigate to="/home" replace />} />
              <Route path="home" element={<HomePage />} />
              <Route path="workspaces" element={<WorkspacesPage />} />
              <Route path="projects" element={<ProjectsHomePage />} />
              <Route path="workflows" element={<WorkflowsListPage />} />
              <Route path="workflows/:urlSlug" element={<WorkflowEditorPage />} />
              <Route path="train" element={<TrainPage />} />
              <Route path="deploy" element={<DeployPage />} />
              <Route path="universe" element={<UniversePage />} />
              <Route path="universe/:id" element={<UniverseDetailPage />} />
              <Route path="workspace-settings" element={<WorkspaceSettingsPage />}>
                <Route index element={<Navigate to="members" replace />} />
                <Route path="members" element={<WorkspaceMembersTab />} />
                <Route path="teams" element={<WorkspaceTeamsTab />} />
                <Route path="roles" element={<WorkspaceRolesTab />} />
              </Route>
              <Route path="datasets" element={<DatasetsPage />} />
              <Route path="datasets/:datasetId/annotate" element={<AnnotatePage />} />
              <Route path="editor" element={<GraphEditorPage />} />
              <Route path="models" element={<ModelsPage />} />
              <Route path="train/repos" element={<TrainReposPage />} />
              <Route path="train/monitor" element={<MonitorPage />} />
              <Route path="jobs" element={<JobsPage />} />
              <Route path="copilot" element={<CopilotPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
=======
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
            <Route index element={<Navigate to="/workspaces" replace />} />
            <Route path="universe" element={<UniversePage />} />
            <Route path="universe/:id" element={<UniverseDetailPage />} />
            <Route path="workspaces" element={<WorkspacesPage />} />
            <Route path="workspaces/:slug/projects" element={<ProjectsHomePage />} />
            <Route path="workspaces/:slug/settings" element={<WorkspaceSettingsPage />}>
              <Route index element={<Navigate to="members" replace />} />
              <Route path="members" element={<WorkspaceMembersTab />} />
              <Route path="teams" element={<WorkspaceTeamsTab />} />
              <Route path="roles" element={<WorkspaceRolesTab />} />
            </Route>
            <Route
              path="workspaces/:slug/projects/:projectSlug/settings"
              element={<Navigate to="collaborators" replace />}
            />
            <Route
              path="workspaces/:slug/projects/:projectSlug/settings/collaborators"
              element={<CollaboratorsTab />}
            />
            <Route
              path="workspaces/:slug/projects/:projectSlug/settings/danger"
              element={<DangerZoneTab />}
            />
            <Route path="datasets" element={<DatasetsPage />} />
            <Route path="datasets/:datasetId/annotate" element={<AnnotatePage />} />
            <Route path="editor" element={<GraphEditorPage />} />
            <Route path="models" element={<ModelsPage />} />
            <Route path="train" element={<TrainPage />} />
            <Route path="train/repos" element={<TrainReposPage />} />
            <Route path="train/monitor" element={<MonitorPage />} />
            <Route path="deploy" element={<DeployPage />} />
            <Route path="workflows" element={<WorkflowsPage />} />
            <Route path="jobs" element={<JobsPage />} />
            <Route path="copilot" element={<CopilotPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/workspaces" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
>>>>>>> Stashed changes
  );
}
