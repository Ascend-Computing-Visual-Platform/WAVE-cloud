import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppLayout } from "@/components/AppLayout";
import { PrivateRoute } from "@/components/PrivateRoute";
import { AuthCallbackPage } from "@/pages/auth/AuthCallback";
import { LoginPage } from "@/pages/auth/Login";

const CopilotPage = lazy(async () => {
  const m = await import("@/pages/Copilot/index");
  return { default: m.CopilotPage };
});
const HomePage = lazy(async () => {
  const m = await import("@/pages/Home/index");
  return { default: m.HomePage };
});
const ProjectsHomePage = lazy(async () => {
  const m = await import("@/pages/Projects/index");
  return { default: m.ProjectsHomePage };
});
const CreateProjectPage = lazy(async () => {
  const m = await import("@/pages/Projects/list/CreateProjectPage");
  return { default: m.CreateProjectPage };
});
const ProjectUploadPage = lazy(async () => {
  const m = await import("@/pages/Projects/upload/ProjectUploadPage");
  return { default: m.ProjectUploadPage };
});
const ProjectAnnotatePage = lazy(async () => {
  const m = await import("@/pages/Projects/annotate/ProjectAnnotatePage");
  return { default: m.ProjectAnnotatePage };
});
const ProjectDatasetPage = lazy(async () => {
  const m = await import("@/pages/Projects/dataset/ProjectDatasetPage");
  return { default: m.ProjectDatasetPage };
});
const ProjectVersionsPage = lazy(async () => {
  const m = await import("@/pages/Projects/versions/ProjectVersionsPage");
  return { default: m.ProjectVersionsPage };
});
const ProjectAnalyticsPage = lazy(async () => {
  const m = await import("@/pages/Projects/analytics/ProjectAnalyticsPage");
  return { default: m.ProjectAnalyticsPage };
});
const ProjectClassesPage = lazy(async () => {
  const m = await import("@/pages/Projects/classes/ProjectClassesPage");
  return { default: m.ProjectClassesPage };
});
const ProjectTrainPage = lazy(async () => {
  const m = await import("@/pages/Projects/train/ProjectTrainPage");
  return { default: m.ProjectTrainPage };
});
const ProjectModelsPage = lazy(async () => {
  const m = await import("@/pages/Projects/models/ProjectModelsPage");
  return { default: m.ProjectModelsPage };
});
const ProjectLayout = lazy(async () => {
  const m = await import("@/pages/Projects/ProjectLayout");
  return { default: m.ProjectLayout };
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
const TeamDetailPage = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/TeamDetail");
  return { default: m.TeamDetailPage };
});
const WorkspaceRolesTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/RolesTab");
  return { default: m.WorkspaceRolesTab };
});
const WorkspaceTrashTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/TrashTab");
  return { default: m.WorkspaceTrashTab };
});
const WorkspaceSettingsSoonTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/WorkspaceSettingsSoonTab");
  return { default: m.WorkspaceSettingsSoonTab };
});
const WorkspacePlanBillingTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/PlanBillingTab");
  return { default: m.WorkspacePlanBillingTab };
});
const ModelsPage = lazy(async () => {
  const m = await import("@/pages/Models");
  return { default: m.ModelsPage };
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
const VisionEventsPage = lazy(async () => {
  const m = await import("@/pages/VisionEvents/index");
  return { default: m.VisionEventsPage };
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
              <Route path="workspaces" element={<Navigate to="/home" replace />} />
              <Route path="projects" element={<ProjectsHomePage />} />
              <Route path="projects/create" element={<CreateProjectPage />} />
              <Route path="projects/:projectSlug" element={<ProjectLayout />}>
                <Route path="upload" element={<ProjectUploadPage />} />
                <Route path="annotate" element={<ProjectAnnotatePage />} />
                <Route path="dataset" element={<ProjectDatasetPage />} />
                <Route path="versions" element={<ProjectVersionsPage />} />
                <Route path="analytics" element={<ProjectAnalyticsPage />} />
                <Route path="classes" element={<ProjectClassesPage />} />
                <Route path="train" element={<ProjectTrainPage />} />
                <Route path="models" element={<ProjectModelsPage />} />
              </Route>
              <Route path="workflows" element={<WorkflowsListPage />} />
              <Route path="workflows/:urlSlug" element={<WorkflowEditorPage />} />
              <Route path="deploy" element={<DeployPage />} />
              <Route path="vision-events" element={<VisionEventsPage />} />
              <Route path="vision-events/:useCaseId" element={<VisionEventsPage />} />
              <Route path="universe" element={<UniversePage />} />
              <Route path="universe/:id" element={<UniverseDetailPage />} />
              <Route path="join/:token" element={<JoinWorkspacePage />} />
              <Route path="workspace-settings" element={<WorkspaceSettingsPage />}>
                <Route index element={<Navigate to="account" replace />} />
                <Route path="account" element={<AccountLoginTab />} />
                <Route path="members" element={<WorkspaceMembersTab />} />
                <Route path="teams" element={<WorkspaceTeamsTab />} />
                <Route path="teams/:teamSlug" element={<TeamDetailPage />} />
                <Route path="roles" element={<WorkspaceRolesTab />} />
                <Route path="trash" element={<WorkspaceTrashTab />} />
                <Route path="plan" element={<WorkspacePlanBillingTab />} />
                <Route path="usage" element={<WorkspaceSettingsSoonTab pageKey="usage" />} />
                <Route path="audit-logs" element={<WorkspaceSettingsSoonTab pageKey="auditLogs" />} />
                <Route path="api" element={<WorkspaceSettingsSoonTab pageKey="apiKeys" />} />
                <Route
                  path="datasources"
                  element={<WorkspaceSettingsSoonTab pageKey="thirdPartyKeys" />}
                />
              </Route>
              <Route path="models" element={<ModelsPage />} />
              <Route path="copilot" element={<CopilotPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
