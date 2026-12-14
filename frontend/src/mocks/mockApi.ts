import type {
  AnnotationPayload,
  AnnotationTaskItem,
  ApiEnvelope,
  CodeArtsRepoItem,
  DatasetImageItem,
  DatasetItem,
  HuaweiAuthorizeResponse,
  JobItem,
  ModelFileItem,
  PresignResponse,
  TranslateDslResponse,
  UserProfile,
  WorkflowValidateResponse,
} from "@/types/api";
import type { DslDocument } from "@/types/dsl";

const delay = async (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function mockLogin(username: string): Promise<ApiEnvelope<{ access_token: string; user: UserProfile }>> {
  await delay(120);
  return {
    ok: true,
    data: {
      access_token: `mock.${btoa(username)}.token`,
      user: { id: 1, username, display_name: username, created_at: new Date().toISOString() },
    },
  };
}

export async function mockDatasets(): Promise<ApiEnvelope<DatasetItem[]>> {
  await delay(120);
  return {
    ok: true,
    data: [
      { id: "ds-001", name: "示例数据集 A", image_count: 128, updated_at: new Date().toISOString() },
      { id: "ds-002", name: "示例数据集 B", image_count: 42, updated_at: new Date().toISOString() },
    ],
  };
}

export async function mockPresign(datasetId: string, imageId: string): Promise<ApiEnvelope<PresignResponse>> {
  await delay(80);
  return {
    ok: true,
    data: {
      url: `https://picsum.photos/seed/${datasetId}-${imageId}/1200/800`,
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    },
  };
}

export async function mockSaveAnnotations(
  datasetId: string,
  payload: AnnotationPayload,
): Promise<ApiEnvelope<{ saved: true; dataset_id: string }>> {
  await delay(120);
  void payload.boxes;
  return { ok: true, data: { saved: true, dataset_id: datasetId } };
}

export async function mockTranslateDsl(dsl: DslDocument): Promise<ApiEnvelope<TranslateDslResponse>> {
  await delay(200);
  void dsl.version;
  return {
    ok: true,
    data: {
      preview:
        "import torch\nimport torch.nn as nn\n\nclass GeneratedModel(nn.Module):\n    def __init__(self):\n        super().__init__()\n        self.net = nn.Sequential(nn.Conv2d(3, 16, 3, padding=1), nn.ReLU())\n\n    def forward(self, x):\n        return self.net(x)\n",
      commit_hint: "mock-commit-0000000",
    },
  };
}

export async function mockJobs(): Promise<ApiEnvelope<JobItem[]>> {
  await delay(120);
  return {
    ok: true,
    data: [
      {
        id: "job-001",
        name: "yolov8n 微调",
        status: "running",
        mode: "local",
        git_commit: "a1b2c3d",
        obs_checkpoint_key: "obs://bucket/experiments/job-001/latest.pth",
        db_meta_version: "meta-7",
        wave_project_id: null,
        wave_version_id: null,
        updated_at: new Date().toISOString(),
        metrics_summary: {
          loss: 0.34,
          mAP50: 0.725,
          precision: 0.689,
          recall: 0.853,
          f1: 0.762,
          loss_history: Array.from({ length: 30 }, (_, i) => ({
            epoch: i,
            value: 2.5 * Math.exp(-0.12 * i) * (0.9 + Math.random() * 0.2),
          })),
        },
      },
      {
        id: "job-002",
        name: "rfdetr-small-t1",
        status: "succeeded",
        mode: "local",
        git_commit: "b2c3d4e",
        obs_checkpoint_key: "obs://bucket/experiments/job-002/latest.pth",
        db_meta_version: "meta-3",
        wave_project_id: null,
        wave_version_id: null,
        updated_at: new Date().toISOString(),
        metrics_summary: {
          loss: 0.12,
          mAP50: 0.043,
          precision: 0.034,
          recall: 1.0,
          f1: 0.066,
          loss_history: Array.from({ length: 30 }, (_, i) => ({
            epoch: i,
            value: 1.8 * Math.exp(-0.15 * i) * (0.85 + Math.random() * 0.3),
          })),
        },
      },
    ],
  };
}

export async function mockMigrate(jobId: string): Promise<ApiEnvelope<{ accepted: true; job_id: string }>> {
  await delay(150);
  return { ok: true, data: { accepted: true, job_id: jobId } };
}

export async function mockHuaweiAuthorize(): Promise<ApiEnvelope<HuaweiAuthorizeResponse>> {
  await delay(80);
  return { ok: true, data: { mode: "demo", message: "Mock：请使用演示登录" } };
}

export async function mockHuaweiDemoLogin(): Promise<ApiEnvelope<{ access_token: string; user: UserProfile }>> {
  await delay(100);
  return {
    ok: true,
    data: {
      access_token: `mock.huawei.${btoa("iam_demo")}.token`,
      user: { id: 99, username: "iam_demo", display_name: "华为 IAM（Mock）", created_at: new Date().toISOString() },
    },
  };
}

export async function mockCreateDataset(
  name: string,
  label_config?: { labels: string[] },
): Promise<ApiEnvelope<DatasetItem>> {
  await delay(100);
  void label_config;
  return {
    ok: true,
    data: { id: `ds-${Date.now()}`, name, image_count: 0, updated_at: new Date().toISOString() },
  };
}

export async function mockListDatasetImages(datasetId: string): Promise<ApiEnvelope<DatasetImageItem[]>> {
  await delay(80);
  void datasetId;
  return {
    ok: true,
    data: [
      { id: "img-001", filename: "demo_001.jpg", created_at: new Date().toISOString(), annotated: true },
      { id: "img-002", filename: "demo_002.jpg", created_at: new Date().toISOString(), annotated: false },
    ],
  };
}

export async function mockUploadDatasetImage(
  datasetId: string,
  filename: string,
): Promise<ApiEnvelope<{ image_id: string; task_id: string; preview_url: string }>> {
  await delay(120);
  const imageId = `img-${Date.now()}`;
  void filename;
  return {
    ok: true,
    data: {
      image_id: imageId,
      task_id: `task-${Date.now()}`,
      preview_url: `https://picsum.photos/seed/${datasetId}-${imageId}/1200/800`,
    },
  };
}

export async function mockListTasks(datasetId: string): Promise<ApiEnvelope<AnnotationTaskItem[]>> {
  await delay(90);
  void datasetId;
  return {
    ok: true,
    data: [
      { id: "task-1", image_id: "img-001", filename: "demo_001.jpg", status: "pending" },
      { id: "task-2", image_id: "img-002", filename: "demo_002.jpg", status: "completed" },
    ],
  };
}

export async function mockPatchTask(
  datasetId: string,
  taskId: string,
  status?: string,
): Promise<ApiEnvelope<{ id: string; status: string }>> {
  await delay(60);
  void datasetId;
  return { ok: true, data: { id: taskId, status: status ?? "in_progress" } };
}

export async function mockExportAnnotations(
  datasetId: string,
  format: string,
): Promise<ApiEnvelope<{ format: string; tasks: unknown[] }>> {
  await delay(100);
  void datasetId;
  return { ok: true, data: { format, tasks: [] } };
}

export async function mockListModels(): Promise<ApiEnvelope<ModelFileItem[]>> {
  await delay(90);
  return {
    ok: true,
    data: [
      {
        id: "mf-001",
        filename: "yolov8n.pt",
        size_bytes: 6_000_000,
        created_at: new Date().toISOString(),
      },
    ],
  };
}

export async function mockUploadModel(filename: string, size: number): Promise<ApiEnvelope<ModelFileItem>> {
  await delay(150);
  return {
    ok: true,
    data: { id: `mf-${Date.now()}`, filename, size_bytes: size, created_at: new Date().toISOString() },
  };
}

export async function mockListCodeArtsRepos(): Promise<ApiEnvelope<CodeArtsRepoItem[]>> {
  await delay(100);
  return {
    ok: true,
    data: [
      {
        id: "ca-001",
        name: "示例训练仓库",
        repo_url: "https://example.codearts/repo/wave-train",
        default_branch: "main",
        project_id: "proj-mock",
        created_at: new Date().toISOString(),
        meta: { stub: true },
      },
    ],
  };
}

export async function mockValidateWorkflow(body: {
  nodes: { id?: string }[];
  edges: { id?: string; source?: string; target?: string }[];
}): Promise<ApiEnvelope<WorkflowValidateResponse>> {
  await delay(80);
  const nodeIds = new Set(body.nodes.map((n) => n.id).filter(Boolean) as string[]);
  const errors: string[] = [];
  for (const e of body.edges) {
    if (!e.source || !e.target || !nodeIds.has(e.source) || !nodeIds.has(e.target)) {
      errors.push(`invalid edge ${e.id ?? ""}`);
    }
  }
  return { ok: true, data: { valid: errors.length === 0, errors } };
}

const mockCopilotSessionId = "copilot-mock-1";

type MockCopilotMessage = {
  id: string;
  role: string;
  content: import("@/types/api").CopilotMessageItem["content"];
  created_at?: string;
};

let mockCopilotMessages: MockCopilotMessage[] = [];
let mockCopilotGoal: string | null = null;

function mockCopilotSessionDetail(): import("@/types/api").CopilotSessionDetail {
  return {
    id: mockCopilotSessionId,
    status: "active",
    goal_text: mockCopilotGoal,
    job_id: null,
    graph_thread_id: "thread-mock",
    pipeline_config: {},
    pending_action: null,
    messages: mockCopilotMessages.map((m) => ({ ...m })),
  };
}

export async function mockCopilotSessions(): Promise<
  ApiEnvelope<{ id: string; status: string; goal_text?: string; updated_at?: string }[]>
> {
  await delay(80);
  return {
    ok: true,
    data: [
      {
        id: mockCopilotSessionId,
        status: "active",
        goal_text: "示例 Copilot 会话",
        updated_at: new Date().toISOString(),
      },
    ],
  };
}

export async function mockCreateCopilotSession(
  goal?: string,
): Promise<ApiEnvelope<import("@/types/api").CopilotSessionDetail>> {
  await delay(100);
  mockCopilotGoal = goal?.trim() || null;
  if (goal?.trim()) {
    mockCopilotMessages = [
      {
        id: `m-${Date.now()}`,
        role: "user",
        content: { text: goal.trim() },
        created_at: new Date().toISOString(),
      },
    ];
  } else {
    mockCopilotMessages = [];
  }
  return {
    ok: true,
    data: mockCopilotSessionDetail(),
  };
}

export async function mockGetCopilotSession(
  _sessionId = "some-mock-session-id", // eslint-disable-line @typescript-eslint/no-unused-vars
): Promise<ApiEnvelope<import("@/types/api").CopilotSessionDetail>> {
  await delay(60);
  return {
    ok: true,
    data: mockCopilotSessionDetail(),
  };
}

export async function mockCopilotMessage(
  _sessionId = "another-mock-session-id", // eslint-disable-line @typescript-eslint/no-unused-vars
  content = "mock-content-string",
): Promise<ApiEnvelope<{ status: string; job_id?: string }>> {
  await delay(200);
  const now = Date.now();
  mockCopilotMessages.push({
    id: `m-u-${now}`,
    role: "user",
    content: { text: content },
    created_at: new Date().toISOString(),
  });
  const createsWorkflow = /工作流|workflow/i.test(content);
  mockCopilotMessages.push({
    id: `m-a-${now}`,
    role: "assistant",
    content: createsWorkflow
      ? {
          text: "安全帽监控工作流已经创建。你可以在右侧画布继续调整检测、过滤和告警步骤。",
          skill: "wave-build-workflow",
          tools: [{ name: "workflow_create", status: "succeeded" }],
          resources: [
            {
              kind: "workflow",
              id: "mock-safety-workflow",
              label: "打开工作流草稿",
              url: "/workflows/mock-safety-workflow",
            },
          ],
        }
      : {
          text: [
            "已根据你的描述生成 Label Studio 模板：",
            "```xml",
            "<View>",
            '  <Image name="image" value="$image"/>',
            '  <PolygonLabels name="label" toName="image">',
            '    <Label value="Class" background="blue"/>',
            "  </PolygonLabels>",
            "</View>",
            "```",
          ].join("\n"),
        },
    created_at: new Date().toISOString(),
  });
  return {
    ok: true,
    data: {
      status: "active",
    },
  };
}

export async function mockCopilotApprove(
  _sessionId: string,
  _actionId: string,
  approved: boolean,
): Promise<ApiEnvelope<{ session: import("@/types/api").CopilotSessionDetail }>> {
  await delay(120);
  const base = mockCopilotSessionDetail();
  return {
    ok: true,
    data: {
      session: {
        ...base,
        status: approved ? "completed" : "failed",
        job_id: approved ? "job-mock" : null,
        pending_action: null,
      },
    },
  };
}
