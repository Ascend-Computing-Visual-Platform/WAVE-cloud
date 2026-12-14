# WAVE-cloud

[English](../../../README.md) · **简体中文** · [繁體中文](../zh-TW/README.md) · [日本語](../ja/README.md) · [Français](../fr/README.md) · [Español](../es/README.md)

[文档索引](docs/README.md) · [新手入门](docs/getting-started.md) · [贡献指南](CONTRIBUTING.md) · [安全策略](SECURITY.md) · [项目看板 (Linear)](https://linear.app/wave-cloud)

[![CI](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml)

WAVE 的 Web 控制台 monorepo：覆盖数据集与标注、工作流编排、本地与云端训练、模型服务、算力资源市场以及经人工审批门控的 AI Agent——前端为 React 19 + TypeScript + Vite（`frontend/`），后端为 FastAPI + SQLAlchemy（`backend/`）。AutoDL、华为 ModelArts 与本地 CPU ONNX Runtime 已有真实闭环，而阿里云 PAI、可靠任务队列、平台计费和生产化加固仍未闭环。

- **文档索引**：[docs/README.md](docs/README.md)
- **新手入门（外部贡献者）**：[docs/getting-started.md](docs/getting-started.md)
- **当前进度与生产阻塞项**：[docs/project-progress.md](docs/project-progress.md)
- **系统架构**：[docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent**：[docs/agent.md](docs/agent.md)
- **HarmonyOS 客户端**：[Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)
- **开发、测试与 CI**：[docs/development-and-ci.md](docs/development-and-ci.md)

> **状态：预发布（pre-release）。** 下表是当前 `main` 分支的诚实能力边界，刻意区分「已实现」、「部分实现」与「未闭环」——页面存在、API 存在、模拟成功、单次 POC 与生产级闭环是五件不同的事。[docs/project-progress.md](docs/project-progress.md) 为项目级状态的唯一事实源，内容可能比本汇总表更细。

## 当前可用能力

| 领域 | 状态 | 实际情况与边界 |
|---|---|---|
| 登录、工作区、成员、角色、回收站 | 已实现 | 前后端入口、权限和持久化已接入 |
| 项目、数据集、矩形框标注、版本、分析、COCO 导出 | 已实现 | 主要数据闭环可用；大规模数据血缘和分布式存储不在当前范围内 |
| 项目训练页与训练架构画布 | 控制面 | 可创建任务和配置架构；不同执行器仍需保证 TaskSpec 参数完整映射 |
| Workflows 编辑、校验、单步与运行 | 部分实现 | COCO、训练、模型导出等有真实 handler；其余仍含明确模拟 handler；DSL 只支持线性 `nn.Sequential` 子集 |
| 场景化工作流助手 | 已实现草稿生成 | 可询问影响 DAG 的关键变量并生成经校验的可编辑草稿 |
| 模型库 / Marketplace | MVP | 基础浏览、上传和社区流程存在；并非完整商业市场 |
| WAVE Agent（`/agent`） | 部分实现 | 固定 schema 工具、Skills、PAT、MCP、proposal、人工审批与幂等执行已就位；真实 DeepSeek/盘古可用性取决于你的配置 |
| 本地 Training Agent | 部分实现 | 可认领 queued Job、运行 `tools/wave_train.py`、回传日志/指标/终态；可靠队列、取消恢复和多 Worker 协调未闭环 |
| AutoDL | 真实闭环 | 已验证：余额、创建、训练、状态、artifact、关机/释放 |
| 华为 ModelArts | 真实闭环 | 已验证：创建、状态/日志、停止、OBS artifact、BSS 余额 |
| 阿里云 PAI | **未闭环** | Adapter 与配置存在，尚无真实账号端到端验收 |
| 算力市场与价格 | 部分实现 | Provider 生命周期和部分真实钱包可用；SKU、库存和参考价格仍含本地目录 |
| ONNX 在线服务 | 单机闭环 | 持久化服务、一次性 API Key、CPU ONNX Runtime 和真实图片推理可用；非高可用、非多实例、非 GPU 或 Ascend Serving |
| 通用部署推理 | **未闭环** | 仍有占位/固定结果路径；切勿与真实 ONNX Serving 混为一谈 |
| Ascend 310 | 部分实现 | 八类模型/算法已有设备 POC；尚未并入统一任务/发布/回滚/监控生命周期 |
| Executor | **未闭环** | 刻意未挂载的历史任意命令 POC；设备凭据、队列、白名单和 sandbox 均不完整 |
| 支付、订阅与平台对账 | **未闭环** | 仅存在 Schema 与 Stub |

云与费用表述同样受此边界约束：AutoDL 与 ModelArts 仅意味着“已完成最小真实训练闭环验证”，而非“生产级多云调度平台”。参考价格与模拟余额必须始终显式标识来源，且云密钥严禁保存在浏览器、TaskSpec、聊天记录、数据库 payload 或日志中。

## 运行环境

- **Python**：[.python-version](../../../.python-version)，兼容范围见 [pyproject.toml](../../../pyproject.toml)。
- **Node.js**：[.nvmrc](../../../.nvmrc)，与 `frontend/package.json` 的 `engines.node` 一致。

## Docker 开发联调

```bash
cp .env.example .env
docker compose up --build
```

| 服务 | 地址 |
|---|---|
| 前端 | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |

Windows、Linux/macOS 的开发脚本：

```powershell
./scripts/docker-dev.ps1 --build
```

```bash
./scripts/docker-dev.sh --build
```

停止容器：

```bash
docker compose down
```

远程访问、端口和防火墙见 [docs/deploy-network.md](../../deploy-network.md)。环境变量、Provider 和生产保护见 [docs/configuration.md](../../configuration.md)。

## 本地开发与测试

环境要求：Node.js 22（[.nvmrc](../../../.nvmrc)）和 Python 3.12（[.python-version](../../../.python-version)）。**前端仅使用 npm。**

```bash
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

cd ../frontend
npm ci
npm run test
npm run build
```

CI 对齐脚本位于 `scripts/ci-local.*` 与 `scripts/ci-integration.*`（`bash scripts/ci-local.sh` 或 `.\scripts\ci-local.ps1`）；完整约定见 [docs/development-and-ci.md](docs/development-and-ci.md)。

第一次参与本仓库请先看 [docs/getting-started.md](docs/getting-started.md)（环境、自检命令、PR 流程、UI 语言范围）。

## 仓库目录结构

```
frontend/   React 19 + TypeScript SPA（Vite、Tailwind、Zustand、xyflow 画布）
backend/    FastAPI 应用：路由、服务、算力 Provider、Agent 运行时（app/vela）、后台任务
services/   配套微服务（auto-annotator 自动标注推理服务）
plugins/    wave-agent：Agent 的 Skills 与插件清单
deploy/     生产 compose、nginx、systemd 与云端模板
k8s/        CCE/SWR 测试环境使用的 Kubernetes 清单
tools/      端侧与云端辅助脚本（Ascend、AutoDL、ModelArts、阿里云）
docs/       架构、Agent、配置、部署与能力文档
scripts/    本地 CI、数据库备份与开发环境辅助脚本
```

## 文档

请从 [docs/README.md](docs/README.md) 开始。最先必读的四份核心文档分别是能力边界（[docs/project-progress.md](docs/project-progress.md)）、系统架构（[docs/architecture-overview.md](docs/architecture-overview.md)）、Agent 边界（[docs/agent.md](docs/agent.md)）以及开发与 CI 约定（[docs/development-and-ci.md](docs/development-and-ci.md)）。

## 许可证

本项目以 **Apache-2.0** 发布，完整文本见 [LICENSE](../../../LICENSE)。版权所有 © 2026 The WAVE-cloud Authors。

第三方依赖的许可证与归属要求见 [THIRD-PARTY-NOTICES.md](../../../THIRD-PARTY-NOTICES.md)。其中有一点需要留意：

- `ultralytics`（YOLO 训练/推理）以 **AGPL-3.0** 分发，**不包含在默认安装中**。
  需要该能力时显式安装：`pip install -r requirements-yolo.txt`。
  安装并使用它即表示你接受 AGPL-3.0：ultralytics 自身、以及你分发或通过网络提供的组合作品，需按 AGPL-3.0 履约。
  默认安装（`pip install -r requirements.txt`）不含 AGPL 组件，因此默认部署与本仓库的 Apache-2.0 许可一致。

## 安全与参与贡献

- 发现安全漏洞请通过 [SECURITY.md](SECURITY.md) 私密报告——切勿提交公开 issue。
- 开发环境、提交规范与 PR 要求见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 本项目遵循[贡献者公约（Code of Conduct）](CODE_OF_CONDUCT.md)。

## 语言范围

仓库入口与核心文档默认提供**英文**，并在 `docs/i18n/` 下同步提供简体中文、繁體中文、日语、法语和西班牙语译本。`docs/` 下的其余专题技术文档目前仍为简体中文。Web 界面当前仅提供 `zh-CN` 语言包。欢迎以英文或中文提交 issue 与 pull request。
