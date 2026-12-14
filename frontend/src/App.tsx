import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PrivateRoute } from "@/components/PrivateRoute";

// Public viewers should not download the workspace shell or login dependencies.
const AppLayout = lazy(async () => {
  const m = await import("@/components/AppLayout");
  return { default: m.AppLayout };
});
const AuthCallbackPage = lazy(async () => {
  const m = await import("@/pages/auth/AuthCallback");
  return { default: m.AuthCallbackPage };
});
const LoginPage = lazy(async () => {
  const m = await import("@/pages/auth/Login");
  return { default: m.LoginPage };
});
const PrivacyConsentGate = lazy(async () => {
  const m = await import("@/components/privacy/PrivacyConsentGate");
  return { default: m.PrivacyConsentGate };
});

const DemoVideoPage = lazy(async () => {
  const m = await import("@/pages/DemoVideo");
  return { default: m.DemoVideoPage };
});

const CopilotPage = lazy(async () => {
  const m = await import("@/pages/Copilot/index");
  return { default: m.CopilotPage };
});
const HomePage = lazy(async () => {
  const m = await import("@/pages/Home/index");
  return { default: m.HomePage };
});
const AboutPage = lazy(async () => {
  const m = await import("@/pages/About");
  return { default: m.AboutPage };
});
const ProjectsHomePage = lazy(async () => {
  const m = await import("@/pages/Projects/index");
  return { default: m.ProjectsHomePage };
});
const ProjectLayout = lazy(async () => {
  const m = await import("@/pages/Projects/ProjectLayout");
  return { default: m.ProjectLayout };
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
const ProjectTrainPage = lazy(async () => {
  const m = await import("@/pages/Projects/train/ProjectTrainPage");
  return { default: m.ProjectTrainPage };
});
const ProjectTestPage = lazy(async () => {
  const m = await import("@/pages/Projects/test/ProjectTestPage");
  return { default: m.ProjectTestPage };
});
const ProjectDeployPage = lazy(async () => {
  const m = await import("@/pages/Projects/deploy/ProjectDeployPage");
  return { default: m.ProjectDeployPage };
});
const ProjectModelsPage = lazy(async () => {
  const m = await import("@/pages/Projects/models/ProjectModelsPage");
  return { default: m.ProjectModelsPage };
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
const WorkspaceApiKeysTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/WorkspaceApiKeysTab");
  return { default: m.WorkspaceApiKeysTab };
});
const WorkspaceUsageTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/WorkspaceUsageTab");
  return { default: m.WorkspaceUsageTab };
});
const WorkspaceAuditLogsTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/WorkspaceAuditLogsTab");
  return { default: m.WorkspaceAuditLogsTab };
});
const WorkspaceLogsTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/WorkspaceLogsTab");
  return { default: m.WorkspaceLogsTab };
});
const WorkspaceStorageTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/WorkspaceStorageTab");
  return { default: m.WorkspaceStorageTab };
});
const WorkspaceDatasourcesTab = lazy(async () => {
  const m = await import("@/pages/WorkspaceSettings/WorkspaceDatasourcesTab");
  return { default: m.WorkspaceDatasourcesTab };
});
const ModelsPage = lazy(async () => {
  const m = await import("@/pages/Models");
  return { default: m.ModelsPage };
});
const MarketplacePage = lazy(async () => {
  const m = await import("@/pages/Marketplace");
  return { default: m.MarketplacePage };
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

function RouteFallback() {
  const { t } = useTranslation("common");
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
      {t("loading")}
    </div>
  );
}

function CopilotCompatibilityRedirect() {
  const location = useLocation();
  return <Navigate to={`/agent${location.search}`} replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/demo" element={<DemoVideoPage />} />
            <Route element={<PrivacyConsentGate><Outlet /></PrivacyConsentGate>}>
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
                <Route path="about" element={<AboutPage />} />
                <Route path="workspaces" element={<Navigate to="/home" replace />} />
                <Route path="projects" element={<ProjectsHomePage />} />
                <Route path="projects/create" element={<CreateProjectPage />} />
                <Route path="projects/:projectSlug" element={<ProjectLayout />}>
                  <Route index element={<Navigate to="upload" replace />} />
                  <Route path="upload" element={<ProjectUploadPage />} />
                  <Route path="annotate" element={<ProjectAnnotatePage />} />
                  <Route path="dataset" element={<ProjectDatasetPage />} />
                  <Route path="versions" element={<ProjectVersionsPage />} />
                  <Route path="train" element={<ProjectTrainPage />} />
                  <Route path="analytics" element={<ProjectAnalyticsPage />} />
                  <Route path="test" element={<ProjectTestPage />} />
                  <Route path="deploy" element={<ProjectDeployPage />} />
                  <Route path="models" element={<ProjectModelsPage />} />
                </Route>
                <Route path="workflows" element={<WorkflowsListPage />} />
                <Route path="workflows/:urlSlug" element={<WorkflowEditorPage />} />
                <Route path="deploy" element={<DeployPage />} />
               <Route path="universe" element={<UniversePage />} />
                <Route path="universe/:id" element={<UniverseDetailPage />} />
                <Route path="join/:token" element={<JoinWorkspacePage />} />
                <Route path="workspace-settings/account" element={<AccountLoginTab />} />
                <Route path="workspace-settings" element={<WorkspaceSettingsPage />}>
                  <Route index element={<Navigate to="members" replace />} />
                  <Route path="members" element={<WorkspaceMembersTab />} />
                  <Route path="teams" element={<WorkspaceTeamsTab />} />
                  <Route path="teams/:teamSlug" element={<TeamDetailPage />} />
                  <Route path="roles" element={<WorkspaceRolesTab />} />
                  <Route path="trash" element={<WorkspaceTrashTab />} />
                  <Route path="plan" element={<Navigate to="../usage" replace />} />
                  <Route path="usage" element={<WorkspaceUsageTab />} />
                  <Route path="audit-logs" element={<WorkspaceAuditLogsTab />} />
                  <Route path="logs" element={<WorkspaceLogsTab />} />
                  <Route path="storage" element={<WorkspaceStorageTab />} />
                  <Route path="api" element={<WorkspaceApiKeysTab />} />
                  <Route path="datasources" element={<WorkspaceDatasourcesTab />} />
                </Route>
                <Route path="models" element={<ModelsPage />} />
                <Route path="marketplace" element={<MarketplacePage />} />
                <Route path="agent" element={<CopilotPage />} />
                <Route path="copilot" element={<CopilotCompatibilityRedirect />} />
              </Route>
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
