# Prompt 10 — Frontend SPA

> **Role:** Build the WAVE-cloud React SPA from scratch: application shell + navigation,
> all pages (Home, Projects workspace with upload/annotate/dataset/versions/train/
> analytics tabs, TrainStudio 7-step wizard, Workflow canvas + training canvas + chat
> editor, Models, Deploy, Marketplace, Universe, Agent/Copilot chat, Workspace
> Settings), the API/SSE/Socket.IO clients, state stores, M3 design system, and
> zh-CN i18n. The UI is the user-facing surface of parts 01–09; every call goes
> through `frontend/src/api/` — never direct cloud/provider/db access.
> Follow `00-global-conventions.md` for API semantics.
> **Needs from:** backend parts (endpoints below), `docs/ui.md` design language
> (M3 tokens, surface/card language), `docs/frontend.md` route truth (reproduced
> here). **Exports to:** nothing backend-side; consumed by 11 (build artifact).

## 1. Tech stack (exact)

React 19 + TypeScript, Vite (rolldown binding), React Router 7, Tailwind CSS 4 via
`@tailwindcss/vite`, **Material Design 3 tokens** in `src/styles/tokens.css`,
Radix UI (`radix-ui` package) + local `src/components/ui/*` wrappers (button, card,
dialog, sheet, dropdown-menu, select, input, checkbox, radio-group, segmented-control,
tooltip, popover, badge, avatar, skeleton, table, tabs/line-tabs, alert, empty-state,
json-viewer, stat-card, section-header, toolbar-icon-button, workbench-port-chip,
layout, menu, charts, motion…), `@xyflow/react` 12 (two canvases), Zustand 5, axios,
socket.io-client 4, i18next + react-i18next (zh-CN primary), CodeMirror via
`@uiw/react-codemirror` (+lang-json/xml), `@antv/g2plot` (analytics charts),
framer-motion, sonner (toasts), react-markdown + remark-gfm/breaks, react-resizable-panels,
@fortawesome/fontawesome-free (copied by `scripts/copy-fontawesome.mjs` before dev/build),
qrcode. Node >=22 (`engines.node`). Tests: Vitest + jsdom + Testing Library
(`tests/` at frontend root). Lint: `tsc -b && eslint` (biome.json exists but eslint
is the gate). Vite dev server on :5173, proxy `/api` → `http://localhost:5000`
(with Docker-redirect rewrite helper `src/lib/proxyRedirect.ts`).

## 2. Route table (register EXACTLY these in `src/App.tsx`; lazy-load every page)

Public: `/login` (LoginPage), `/auth/callback` (OAuth callback), `/` → redirect `/home`,
`*` → redirect `/home`.

Authenticated (inside `PrivateRoute` + `AppLayout`):
- `/home` HomePage (hero, composer, quick chips, solution cards, activity)
- `/projects` ProjectsHomePage · `/projects/create` CreateProjectPage
- `/projects/:projectSlug` ProjectLayout → index redirect `upload`:
  - `upload` ProjectUploadPage · `annotate` ProjectAnnotatePage ·
    `dataset` ProjectDatasetPage · `versions` ProjectVersionsPage ·
    `train` ProjectTrainPage (TrainStudio) · `analytics` ProjectAnalyticsPage ·
    (also `test`/`deploy`/`models` project pages exist as components — keep them
    registered per `docs/frontend.md`; mark them honestly per backend capability)
- `/workflows` WorkflowsListPage · `/workflows/:urlSlug` WorkflowEditorPage
- `/deploy` DeployPage · `/universe` UniversePage · `/universe/:id` UniverseDetailPage
- `/models` ModelsPage · `/marketplace` MarketplacePage · `/copilot` CopilotPage
- `/join/:token` JoinWorkspacePage
- `/workspace-settings` → redirect `members`; tabs: `account`, `members`, `teams`,
  `teams/:teamSlug`, `roles`, `trash`, `plan`, `usage`, `audit-logs`, `api`,
  `datasources`, `logs`, `storage` (WorkspaceSettingsLayout + lazy tab components)

Not registered (keep out): any `/vision-events` route, legacy Agent page (source may
exist but must NOT be reachable), executor console.

## 3. API client layer (`src/api/`)

- `client.ts`: axios instance, `baseURL = resolveApiBase()` (default `/api`; refuses
  Docker hostnames `api|web`, rewrites to relative), Bearer token from
  `localStorage.access_token`, response interceptor: 401 → redirect `/login`
  (preserving return path), 402 TIER_REQUIRED → `tierUpgradeStore` notification,
  envelope unwrap with typed errors. `resolveMediaUrl(path)` for media tokens.
- One module per domain (mirror backend routers): auth, projects, folders, datasets,
  versions, train, trainStudio, jobs, models, deploy, marketplace, workflows, workflow
  (editor), workflowChat, copilot, copilotHealth, agentTokens, activity, logs,
  teams, roles, workspaces, storage, resourceFiles, preferences, detect, editor,
  projectPreview, billing, collaboration. Typed request/response interfaces per module.
- SSE: agent/copilot chat streams + job log streaming helpers (fetch-based reader);
  Socket.IO client in `lib/`/`stores/connectionStore.ts` (join job rooms, listen
  `job:metrics`/`job:log`/`agent:proposal`/`agent:message`/`activity:updated`).

## 4. State & shared libs (`src/stores/`, `src/lib/`, `src/types/`)

- `stores/`: `chatStore` (agent/copilot chat state), `connectionStore` (Socket.IO
  status + ConnectionBadge), `shellNavStore` (active nav), `trainCanvasStore`,
  `workflowStore` (editor state, history).
- `lib/`: `authSession` (login state, token), `theme` + `themeContext` (dark/light/
  system via `localStorage["wave-theme"]`, applied in index.html inline script before
  paint), `tierUpgradeStore` (402 → upgrade dialog), `persistedState`, `id`,
  `logger`, `formatRelativeTime`, `mediaQueryBreakpoints` (mobile drawer nav),
  `motion`/`motionClasses`, `m3Classes` (M3 surface tokens), `previewAnnotations`,
  `projectTemplateXml*` (annotation template XML linter/completions — CodeMirror),
  `templateCopilot` (inline template AI assist), `workflowAdapter`, `workflowEditorJson`,
  `workflowJsonLinter`, `workflowListPreview`, `workflowRunBody`, `workflowSnapshot`,
  `workflowStepJson`, `workflowStepSubgraph`, `vscodeEditorTheme`, `proxyRedirect`,
  `apiStorage`, `jsonStorage`, `sessionUser`, `siblingNameUtils`, `uiFeedback`, `utils`.
- `types/`: `api.ts` (envelope), `taskSpec.ts` (mirror of backend TaskSpec),
  `workflow.ts`, `workspace.ts`, `dsl.ts`, `trainPipeline.ts`.
- `hooks/`: `useCopilotSend`, `useMediaQuery`, `useTheme`, `useResolvedTheme`,
  `useTemplateInlineCopilot`.
- i18n: `src/i18n/index.ts` + `locales/` (zh-CN default; strings in UI are Chinese —
  e.g. tabs 上传/标注/数据集/版本/训练/分析/测试/部署/模型, TrainStudio steps
  ①任务类型 ②数据集 ③模型与训练 ④压缩 ⑤算力配置 ⑥导出格式 ⑦预览与提交).

## 5. Pages (behavior contracts; all honor the honesty-label rule)

**Home:** hero + search/composer entry, quick chips (创建项目/训练/部署), example
solutions cards, recent projects/activity; guest-friendly copy.

**Projects list & create:** folder tree (create/rename/delete folders), project tiles
(cover, name, stats, overflow menu: archive/delete/rename), create modal with project
type cards, asset library tab (browse/add to project), workspace switching.

**Project tabs** (ProjectSidebar + header; shared `projectDatasetStore` hydrates the
whole project dataset state via `useHydrateProjectDataset`):
- **upload:** drag-drop multi-file upload (chunked/batched via `uploadBatches`),
  duplicate detection (sha256 from server), annotation-file import (YOLO/label-studio
  → converts to API annotation payloads), upload progress + error states.
- **annotate:** annotation board (`AnnotateBoard`) with image canvas, rectangle tool
  (+ polygon/semseg keypoint stubs honest), label list, job cards (annotation jobs
  per image/batch), batch + team assignment (assign jobs to team members), template
  system (XML annotation template editor with CodeMirror, live preview
  `PreviewAnnotationSvg`, inline copilot for template generation), unsaved-changes
  guard, delete/reassign/rename job dialogs.
- **dataset:** browse grid (paged, filters split/empty/label/tag/search), image cards
  with annotation overlays + thumbnails, bulk ops (split assignment, tag, mark empty,
  delete), dataset stats header.
- **versions:** versions list + create wizard (split slider 70/15/15 with stratified
  rebalance preview `RebalanceSlider`), augmentation/preprocessing dialogs
  (parameter forms from the backend registries), version detail (split stats,
  training progress section, export), step preview canvas for recipes.
- **train:** TrainStudio (below) + training history (jobs list with live status via
  Socket.IO, metrics charts, logs viewer).
- **analytics:** G2Plot charts (class distribution, label counts, split balance,
  annotation progress over time) via `buildDatasetAnalytics`.
- **test/deploy/models project tabs:** test inference upload (detect endpoint),
  deploy panel per project, models list per project — honest empty/limited states.

**TrainStudio (`pages/TrainStudio/`):** 7-step wizard with local state
(`trainStudioState.ts`, `useTrainStudio.ts`):
1. TaskType (classify/detect/track/segment cards — segment/track submit shows honest
   "runner not implemented" error; no simulation)
2. Dataset (project version picker + split)
3. ModelTrain (model picker from catalog, epochs/batch/imgsz/lr/optimizer/workers/seed)
4. Compression (distill/prune/quantize toggles — flagged "local runner: skipped")
5. Compute (provider: local_gpu_agent / autodl / huawei_modelarts / dry_run; SKU +
   quote preview from `/compute/quote`, budget)
6. Export (formats incl. ascend_om → auto-prepends onnx; benchmark toggle)
7. Review (full TaskSpec JSON + generated CLI preview from `/pipelines/preview`,
   submit → `POST /jobs` → job card with live logs)
- `computeTrainingArtifacts.ts`, `renderers.tsx` (per-step render), saved configs
  panel (task templates from `/task-templates`).

**Workflows:** list (cards with mini node preview, context menu, filter by status),
editor (`WorkflowEditorPage`): XYFlow canvas with block catalog
(`workflowBlockCatalog.ts`, block registry per category: data-input, annotation,
transformation, model-training, model-evaluation, deployment, flow-control, custom),
node side panels (step fields + output refs), JSON inspector + history panel,
builder-assist menu, run sidebar (`WorkflowRunPanelContent`: run/run-step, media
inputs, outputs with source badges real/simulation/placeholder), chat panel
(`ChatPanel` → `/workflows/chat` assistant: question cards + draft workflow apply).
Training canvas (`training-canvas/`): pipeline cards + TrainBlockNode for
TrainingPipelineNode, `trainCanvasStore`.

**Models:** my models list (upload + training checkpoints, source badges), open-source
catalog section, deployment services panel (create service dialog, API keys with
one-time plaintext copy, stop/start/restart/rotate), ONNX validation results, Deploy
cloud panels (SWR/ModelArts/FunctionGraph status — labeled).

**Deploy (`pages/Deploy/`):** overview panel (service cards + health), batch panel,
dedicated panel, edge panel (honest "placeholder" badges), upgrade feature cards
(tier-gated), inference playground (upload image → boxes overlay).

**Marketplace:** asset browse (kind filters, search, save), asset detail (markdown
description, import button), publish flow (feature-gated), community threads +
replies editor.

**Universe:** public dataset directory + detail (stats, preview grid).

**Agent/Copilot (`pages/Copilot/` + components/agent/):** full chat UI — message list
(agent markdown rendering), composer, session history (side panel), activity timeline
(`AgentActivityTimeline`), proposal cards (`ApprovalCard` approve/reject),
AskHumanCard, PlanCard, conversation context ring (scope indicator), tokens
management tab, connection badge. SSE streaming with token UI updates.

**Workspace Settings:** layout + tabs: account (login tab, change email, deletion
request flow), members (invite, roles, remove), teams (CRUD + detail with members +
project permissions), roles (custom role editor with permission checkboxes), trash
(restore/purge), plan (tier cards + upgrade dialog + subscription simulation label),
usage (counters vs limits), audit-logs (table), api (workspace API keys), datasources,
logs, storage.

## 6. Design system (`src/styles/tokens.css` + `src/components/ui/`)

- M3 tokens: color roles (primary/secondary/tertiary/surface/error + on-* variants),
  elevation, shape (rounded corners), typography scale, spacing, motion durations;
  `dark` class on `<html>` toggles the dark palette. All pages consume tokens — no
  page-level hardcoded colors.
- Shared shells: `AppLayout` (desktop rail + mobile drawer via `shell/` components),
  `ShellNavLinks`/`ShellNavRailUi` with active-path logic, `ProjectSidebar`,
  `WorkspaceSettingsLayout`, `M3DialogShell` + `M3ConfirmDialog`, `ErrorBoundary`,
  `PrivateRoute`, `ConnectionBadge`, `CreditsBar`/`AccountMenu`.
- Empty states everywhere (no bare "nothing here"): `EmptyState` component + per-page
  onboarding copy.

## 7. Frontend tests (`frontend/tests/`)

Cover at least: LoginFlow (login → redirect), PrivateRoute (unauthenticated redirect),
PrivacyConsent gate, WaveAgentPage render + SSE happy path, WaveAgentTokens (create →
plaintext shown once), UpgradePromptDialog (402 → upgrade card), AskHumanCard,
LabelClassesField, annotateBoardUtils (box normalization), assetLibraryUtils,
workflow editor utils (JSON linter errors), version split utils. Run:
`npm ci && npm run test` (vitest), `npm run build` (tsc -b + vite build),
`npm run lint:ci`.

## 8. Acceptance criteria

1. `npm run dev` on :5173 → login → home; every route in §2 renders its page
   (lazy chunks load; no blank screens; unknown routes redirect home).
2. Project round-trip: create project → upload images → annotate a box → dataset
   browse shows overlay → create version 70/15/15 → TrainStudio submits a job →
   job card shows live metrics/logs via Socket.IO.
3. TrainStudio review step preview matches backend `/pipelines/preview` output.
4. Agent chat streams tokens; proposal card approve executes and shows result;
   simulation badges visible on compute/deploy panels.
5. Workflow editor: add blocks from catalog, connect ports, validate (errors shown),
   run/run-step with source badges; assistant chat creates draft → opens in canvas.
6. Models: upload ONNX → validate → create service → copy key once → test inference
   draws boxes.
7. Dark/light theme persists; mobile nav drawer works at <768px; zh-CN strings
   consistent (no raw English UI chrome except technical terms).
8. `npm run test` + `npm run build` + `npm run lint:ci` green.

## 9. Non-goals

- No mock-data fallbacks for real endpoints (VITE_USE_MOCK exists but default false —
  do not build the app around it).
- No pages for removed features (vision-events, NAS, classes tabs).
- No direct WebSocket to providers; everything via backend.
