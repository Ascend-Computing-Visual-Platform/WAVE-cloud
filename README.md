# WAVE-cloud

WAVE 是面向视觉 AI 工程的 Web 控制面：React/Vite 前端 + FastAPI/Socket.IO 后端，覆盖数据集与标注、版本、工作流、训练、模型、ONNX 服务、云算力和受控 Agent/MCP。

截至 2026-08-24，AutoDL、ModelArts/OBS、本地 Training Agent 和单机 CPU ONNX Runtime 均有真实执行证据；五个跨学科案例已通过平台完成 detect/segment/classify 真实训练。PAI、生产级可靠队列、分布式限流、平台计费和完整横向扩展仍未闭环。

当前项目状态不要从旧 Demo/部署手册推断，统一从以下入口阅读：

- **文档索引**：[docs/README.md](docs/README.md)
- **当前进度与边界**：[docs/project-progress.md](docs/project-progress.md)
- **系统架构**：[docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent**：[docs/agent.md](docs/agent.md)
- **训练与 Provider**：[docs/train-studio.md](docs/train-studio.md)、[docs/cloud-compute-integration.md](docs/cloud-compute-integration.md)
- **比赛交付与证据**：[docs/competition/README.md](docs/competition/README.md)
- **开发、测试和 CI**：[docs/development-and-ci.md](docs/development-and-ci.md)

WAVE 产品族中的另外两个独立仓库：

- **WAVE-client**：本机私有版；数据、训练和产物固定在本机，云能力由后端 local-only policy 禁止。
- **WAVE-app**：HarmonyOS 原生移动客户端，连接 WAVE-cloud 提供项目/任务管理和相机推理等移动能力。

## 当前验证基线

2026-08-24 release hardening 结果：

```text
Backend: 663 passed, 3 skipped
Frontend: ESLint PASS
Frontend: 52 test files / 249 tests PASS
Frontend: production build PASS
Release source: secret/path gate script included
```

公开站点 `https://wave-acvp-cloud.site` 的静态入口和部分无数据库 API 可达；同日数据库依赖路径出现超时，属于当前生产阻塞项，详见 [docs/production-readiness.md](docs/production-readiness.md)。

## 运行环境

- Python：`.python-version`；兼容范围见 `pyproject.toml`。
- Node.js：`.nvmrc`；与 `frontend/package.json` 的 `engines.node` 一致。
- 前端同时维护 `package-lock.json` 和 `pnpm-lock.yaml`，CI 当前使用 npm；依赖变更必须保持两份 lockfile 同步。

## Docker 开发联调

```bash
cp .env.example .env
docker compose up --build
```

默认开发地址：

| 服务 | 地址 |
|---|---|
| 前端 | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |
| Health | `http://127.0.0.1:5000/health` |

Windows / Unix 开发脚本：

```powershell
./scripts/docker-dev.ps1 --build
```

```bash
./scripts/docker-dev.sh --build
```

## 本地检查

```bash
pip install -r requirements-dev.txt
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short

cd ../frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

完整 CI 约定见 [docs/development-and-ci.md](docs/development-and-ci.md)。比赛源码导出与 Secret Gate 见 `scripts/release/` 和 [docs/competition/submission-checklist.md](docs/competition/submission-checklist.md)。
