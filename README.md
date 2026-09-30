# WAVE-cloud

[English](README.en.md) · [文档索引](docs/README.md) · [贡献指南](CONTRIBUTING.md) · [安全策略](SECURITY.md) · [项目看板 (Linear)](https://linear.app/wave-cloud)

[![CI](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml)

WAVE 的 Web 控制台 monorepo：React（`frontend/`）+ FastAPI（`backend/`）。当前已形成数据集与标注、工作流、训练、模型服务、资源市场和 Agent 控制面；AutoDL、ModelArts 与本地 ONNX 已有真实链路，PAI、可靠任务队列、平台计费和生产化仍未闭环。

- **文档索引**：[docs/README.md](docs/README.md)
- **当前进度与生产阻塞项**：[docs/project-progress.md](docs/project-progress.md)
- **系统架构**：[docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent**：[docs/agent.md](docs/agent.md)
- **HarmonyOS 客户端**：[Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)
- **开发、测试与部署**：[docs/development-and-ci.md](docs/development-and-ci.md)

## 运行环境

- **Python**：[.python-version](.python-version)，兼容范围见 [pyproject.toml](pyproject.toml)。
- **Node.js**：[.nvmrc](.nvmrc)，与 `frontend/package.json` 的 `engines.node` 一致。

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

远程访问、端口和防火墙见 [docs/deploy-network.md](docs/deploy-network.md)。环境变量、Provider 和生产保护见 [docs/configuration.md](docs/configuration.md)。

## 本地开发与测试

```bash
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

cd ../frontend
npm ci
npm run test
npm run build
```

CI 对齐脚本位于 `scripts/ci-local.*` 与 `scripts/ci-integration.*`；完整约定见 [docs/development-and-ci.md](docs/development-and-ci.md)。

第一次参与本仓库请先看 [docs/getting-started.md](docs/getting-started.md)（环境、自检命令、PR 流程、UI 语言范围）。

## 许可证

本项目以 **Apache-2.0** 发布，完整文本见 [LICENSE](LICENSE)。版权所有 © 2026 The WAVE-cloud Authors。

第三方依赖的许可证与归属要求见 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。其中有一点需要留意：

- `ultralytics`（YOLO 训练/推理）以 **AGPL-3.0** 分发，**不包含在默认安装中**。
  需要该能力时显式安装：`pip install -r requirements-yolo.txt`。
  安装并使用它即表示你接受 AGPL-3.0：ultralytics 自身、以及你分发或通过网络提供的组合作品，需按 AGPL-3.0 履约。
  默认安装（`pip install -r requirements.txt`）不含 AGPL 组件，因此默认部署与本仓库的 Apache-2.0 许可一致。
