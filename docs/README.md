# WAVE-cloud 文档

> 状态日期：2026-08-24
> 事实源优先级：当前 `dev` 代码与测试 > 可复核运行产物 > 本文档 > 历史说明。

本目录已经按“当前状态、架构、开发、产品能力、外部集成、运维/交付、历史参考”重新编排。目的不是保存每一次开发过程，而是让新成员、评委和维护者能快速判断：**WAVE 现在有什么、哪些链路真实跑通过、哪些仍只是部分实现或 POC。**

## 1. 建议阅读顺序

| 顺序 | 文档 | 作用 |
|---|---|---|
| 1 | [project-progress.md](project-progress.md) | 当前能力、真实证据、已知阻塞项；项目级状态唯一事实源 |
| 2 | [architecture-overview.md](architecture-overview.md) | 代码结构、运行组件和关键数据流 |
| 3 | [development-and-ci.md](development-and-ci.md) | 开发、测试、CI、构建和提交前检查 |
| 4 | [configuration.md](configuration.md) | 环境变量、生产安全约束和 Provider 配置 |
| 5 | [competition/README.md](competition/README.md) | 比赛交付状态、证据矩阵和仍需人工完成的项目 |

如果只想了解项目现状，读前两份即可。

## 2. 项目结构

| 路径 | 当前职责 |
|---|---|
| `frontend/` | React + Vite Web 控制台；项目、数据、标注、工作流、训练、模型、部署、Agent、设置 |
| `backend/` | FastAPI + Socket.IO；鉴权、权限、数据、训练、工作流、模型服务、云 Provider、Agent/MCP |
| `backend/app/vela/` | WAVE Agent 的 LLM、Skill 选择、策略和 MCP 协议 |
| `backend/app/plugins/wave-agent/` | Agent Skills 的后端运行时镜像 |
| `plugins/wave-agent/` | 面向外部 Agent/开发工具的插件发布源 |
| `tools/` | 平台训练/跟踪等本地 runner；包含历史执行器 POC，但不代表全部是生产入口 |
| `deploy/` | 生产镜像、Nginx、云部署模板 |
| `scripts/` | 本地 CI、部署和发布辅助脚本 |
| `demo_cases/` | 六类跨学科 Demo 的可重建准备材料与审计说明 |
| `docs/` | 当前文档和专题参考 |

WAVE-client 和 WAVE-app 是独立仓库，不应从本仓库文件数量推断它们的运行边界：

- **WAVE-client**：本地隐私版，训练数据/训练执行/训练产物留在本机，只使用本地算力。
- **WAVE-app**：HarmonyOS 原生客户端，通过生产 API 使用 WAVE-cloud 能力。

## 3. 当前核心文档

### 产品与执行

| 文档 | 范围 |
|---|---|
| [frontend.md](frontend.md) | Web 路由、数据访问、页面职责 |
| [backend.md](backend.md) | API、服务层、任务、持久化和安全边界 |
| [train-studio.md](train-studio.md) | Detect / Segment / Classify 训练链、Training Agent 和云训练 |
| [agent.md](agent.md) | WAVE Agent、6 Skills、固定工具、PAT、MCP、审批边界 |
| [model-serving.md](model-serving.md) | 当前真实 ONNX 在线推理链和限制 |
| [storage-file-structure.md](storage-file-structure.md) | 数据库、文件和 OBS 对象结构 |

### 云与外部集成

| 文档 | 范围 |
|---|---|
| [cloud-compute-integration.md](cloud-compute-integration.md) | AutoDL / ModelArts / PAI 的真实完成度 |
| [modelarts-live-operations.md](modelarts-live-operations.md) | ModelArts 实机联调操作记录 |
| [integrations.md](integrations.md) | OAuth、OBS、CodeArts、Training Agent 等外部接口 |
| [backend-b-cloud.md](backend-b-cloud.md) | 华为云后端实现细节参考；状态以 `project-progress.md` 为准 |

### 运维与生产

| 文档 | 范围 |
|---|---|
| [production-readiness.md](production-readiness.md) | 上生产前必须关闭的风险和当前线上观察 |
| [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md) | 当前 Web 部署基线 |
| [deploy-network.md](deploy-network.md) | 网络分层排障 |
| [release/production-backend-readiness.md](release/production-backend-readiness.md) | WAVE-app 外部审核所依赖的后端门禁 |

### Demo 与工程证据

| 文档 | 范围 |
|---|---|
| [cross-disciplinary-6-demo-plan.md](cross-disciplinary-6-demo-plan.md) | 六类场景的当前交付状态，不再作为“未来计划”误读 |
| [demo1-platform-fixes.md](demo1-platform-fixes.md) | 五个已实际训练案例的指标与平台修复记录 |
| [training-frontend-walkthrough.md](training-frontend-walkthrough.md) | 前端训练操作参考；界面细节以当前代码为准 |
| [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | Ascend 310 八类视觉 POC 证据 |

## 4. 历史/专题参考文档

以下文件保留是因为仍具有排障、设计或交接价值，但**不能单独作为当前产品完成度证据**：

- `cce-swr-deploy-guide.md`：CCE/SWR 历史测试环境接手手册。
- `cloudflare-tunnel-demo.md`：竞赛临时 Tunnel 方案，不代表当前生产拓扑。
- `ui.md`、`mobile-guide.md`：UI/响应式设计规范，不代表所有页面都逐项完成验收。
- `tenant-tiers.md`、`marketplace-community.md`：专题实现说明；商业闭环状态仍看 `project-progress.md`。
- `workflows-block-source-index.md`：源码索引，不等于每个 Workflow block 都有真实 handler。
- `docs/reports/`：阶段性设计/重构报告，仅作历史材料。

## 5. 状态口径

本文档树统一采用四级口径：

| 状态 | 含义 |
|---|---|
| **已验证** | 有当前代码、测试和真实请求/真实产物共同支撑，且明确验证到哪一层 |
| **已实现** | 产品入口和执行实现存在，并有自动化测试；仍可能缺少目标生产环境实机验收 |
| **部分实现** | 控制面或最小链路可用，但包含模拟、POC、单机限制、人工步骤或可靠性缺口 |
| **未闭环** | 只有设计、占位、Adapter 或关键链路尚未真实验收 |

必须区分：

`页面存在` ≠ `API 存在` ≠ `模拟执行成功` ≠ `真实 Provider POC` ≠ `完整端到端闭环` ≠ `生产就绪`。

## 6. 文档维护规则

1. 项目级完成度只在 [project-progress.md](project-progress.md) 定义；专题文档不得使用更乐观表述。
2. 精确 API 以 `backend/app/main.py`、`backend/app/routers/`、OpenAPI 和测试为准，不维护易过期的全量端点表。
3. 前端页面是否真实存在以 `frontend/src/App.tsx` 为准，不能根据残留组件文件宣称功能已发布。
4. 云 Provider 必须分别标明“Adapter 存在”“真实账号验收”“生产可靠性”，不得合并成一个“已支持”。
5. Demo 指标必须来自保留的训练记录/产物；没有同等级证据的案例不补推测值。
6. 外部操作证据（CodeArts 截图、真机截图、云控制台记录）只能引用真实记录，不生成替代证据。
7. `.env`、AK/SK、API Key、数据库密码、签名材料和本机绝对私密路径不得进入提交材料。

## 7. 最小启动

```bash
cp .env.example .env
docker compose up --build
```

默认开发入口：

- Web：`http://127.0.0.1:5173`
- API：`http://127.0.0.1:5000`
- Health：`http://127.0.0.1:5000/health`

测试、构建和当前依赖管理约定见 [development-and-ci.md](development-and-ci.md)。
