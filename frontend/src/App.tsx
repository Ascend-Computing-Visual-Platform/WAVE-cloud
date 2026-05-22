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
  return { default: m.WorkspaceMembersTab };
});
const AccountLoginTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/AccountLoginTab");
  return { default: m.AccountLoginTab };
});
const JoinWorkspacePage = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/JoinWorkspacePage");
  return { default: m.JoinWorkspacePage };
});
const WorkspaceTeamsTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/TeamsTab");
  return { default: m.WorkspaceTeamsTab };
});
const WorkspaceRolesTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/RolesTab");
  return { default: m.WorkspaceRolesTab };
});
const WorkspaceTrashTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/TrashTab");
  return { default: m.WorkspaceTrashTab };
});
const WorkspacePlanBillingTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/PlanBillingTab");
  return { default: m.WorkspacePlanBillingTab };
});
const TrainPage = lazy(async () => {
  const m = await import("@/pages/Train/index");
  return { default: m.TrainPage };
});
const DeployPage = lazy(async () => {
  const m = await import("@/pages/Deploy/index");
  return { default: m.DeployPage };
});
const UniversePage = lazy(async () => {
  const m = await import("@/pages/Universe/index");
  return { default: m.UniversePage };
});
const UniverseDetailPage = lazy(async () => {
  const m = await import("@/pages/Universe/Detail");
  return { default: m.UniverseDetailPage };
});
const WorkflowsListPage = lazy(async () => {
  const m = await import("@/pages/Workflows");
  return { default: m.WorkflowsListPage };
});
const WorkflowEditorPage = lazy(async () => {
  const m = await import("@/pages/Workflows");
  return { default: m.WorkflowEditorPage };
});
const HomePage = lazy(async () => {
  const m = await import("@/pages/Home/index");
  return { default: m.HomePage };
});

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
      加载中…
    </div>
  );
}

export default function App() {
  return (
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
              <Route path="join/:token" element={<JoinWorkspacePage />} />
              <Route path="workspace-settings" element={<WorkspaceSettingsPage />}>
                <Route index element={<Navigate to="account" replace />} />
                <Route path="account" element={<AccountLoginTab />} />
                <Route path="members" element={<WorkspaceMembersTab />} />
                <Route path="teams" element={<WorkspaceTeamsTab />} />
                <Route path="roles" element={<WorkspaceRolesTab />} />
                <Route path="trash" element={<WorkspaceTrashTab />} />
                <Route path="plan" element={<WorkspacePlanBillingTab />} />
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
  );
}
