# WAVE-cloud 架構

[English](../../../architecture-overview.md) · [简体中文](../../zh-CN/docs/architecture-overview.md) · **繁體中文** · [日本語](../../ja/docs/architecture-overview.md) · [Français](../../fr/docs/architecture-overview.md) · [Español](../../es/docs/architecture-overview.md)

本文件僅說明元件職責與資料流；目前成熟度與風險統一追蹤於 [project-progress.md](project-progress.md)。

## 關鍵入口

| 路徑 | 職責 |
|---|---|
| `frontend/src/App.tsx` | 瀏覽器路由與使用者入口的單一事實來源 |
| `frontend/src/api/` | REST、SSE 與 Socket.IO 客戶端 |
| `backend/app/main.py` | FastAPI 應用程式、中介軟體、路由、lifespan 與 Socket.IO ASGI |
| `backend/app/routers/` | `/api` 與 `/api/v1` 相容路由 |
| `backend/app/services/` | 專案、儲存、雲端 Provider、訓練、工作流、Agent 與部署服務 |
| `backend/app/tasks/` | Training Agent 與雲端任務同步 worker |
| `backend/app/vela/` | WAVE Agent Skill 選擇、LLM、策略與 MCP 協定 |
| `backend/app/services/agent_gateway.py` | 內建 Agent 與外部 MCP 共用的固定工具閘道器 |
| `services/auto-annotator/` | 獨立 GPU 自動標註微服務（Ultralytics YOLO），透過 HTTP 供工作流呼叫 |
| `plugins/wave-agent/` | Codex/Claude/MCP 外掛程式與 Skills 發布來源；後端保留經校驗的執行階段鏡像 |
| `tools/wave_train.py` | 本地 YOLO runner |
| `tools/wave_executor.py` | 未掛載的歷史通用命令 POC |

## 系統分層

```mermaid
flowchart TD
  UI["React SPA"]
  API["FastAPI + Socket.IO"]
  DB[("SQL 資料庫")]
  Store["本地檔案 / OBS"]
  Exec["工作流 / Training Agent / ONNX"]
  Cloud["AutoDL / ModelArts / PAI"]
  Device["Ascend POC"]
  Annot["Auto-Annotator GPU"]

  UI -->|"REST / SSE / Socket.IO"| API
  API --> DB
  API --> Store
  API --> Exec
  API --> Cloud
  API --> Device
  Exec --> Annot
```

- 表現層：專案、資料集、標註、工作流、訓練、模型、部署、市集（Marketplace）、Agent 與設定。
- 控制層：身分驗證、工作區/專案權限、任務狀態、Provider、proposal 與稽核。
- 持久化層：SQLAlchemy、SQLite/MySQL/PostgreSQL、本地檔案或 OBS。
- 執行層：工作流處理器（handler）、Training Agent、雲端任務同步、ONNX Runtime、GPU 自動標註服務。
- 外部系統：OAuth/OIDC、OBS、CodeArts、AutoDL、ModelArts、PAI 與裝置環境。

新客戶端使用 `/api/v1/*`；`/api/*` 保留作為相容性前綴。生產模式拒絕 SQLite，而多執行個體共享儲存、任務佇列與分散式限流仍須在部署層解決。

## 資料與訓練

```mermaid
flowchart LR
  Data["上傳 / 標註 / 版本"] --> Export["不可變快照 / COCO"]
  Export --> Job[TrainingJob]
  Job --> Local["Training Agent"]
  Job --> Provider["雲端 Provider"]
  Local --> Artifact["日誌 / 指標 / 模型"]
  Provider --> Artifact
```

- 當 OBS 完整設定時，會使用物件儲存與預簽章存取；否則回退至本地檔案。
- 本地 Training Agent 會認領任務並執行 `wave_train.py`。
- 雲端 Provider 透過 registry 統一 `submit`/`status`/`stop`；同步 worker 會回寫 Job 狀態與產物。
- UI、TaskSpec、執行命令與產物 metadata 必須採用一致的參數語意。

## 工作流與模型

```mermaid
flowchart LR
  Canvas["工作流畫布"] --> Saved[SavedWorkflow]
  Saved --> Validate["validate / run-step / run"]
  Validate --> Real["真實 handlers"]
  Validate --> Sim["明確模擬 handlers"]
```

工作流編輯器與執行引擎彼此分離。模型程式碼產生僅涵蓋可映射為 `nn.Sequential` 的線性區塊；未知區塊絕不可被報告為任意 DAG 已乾淨編譯通過。

## Agent

```mermaid
flowchart LR
  Builtin["/agent"] --> Router["對話路由器"]
  Router --> Chat["情境 LLM 對話"]
  Router --> Runtime["Skill 執行階段"]
  External["Codex / Claude / MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["scope / tenant / tier"]
  Policy --> Services["應用程式服務"]
```

內建與外部 Agent 共用 Skills、工具閘道器、權限、proposal 與稽核機制。訓練與部署的執行必須通過 Web UI 上的人工核准。詳見 [agent.md](agent.md)。

## 部署與版本分工

- WAVE-cloud：多使用者控制面、雲端 Provider、公開 Agent/MCP 與伺服器部署。
- WAVE-client：位於獨立儲存庫的本機私有執行版；固定使用本地儲存、本地算力與僅限迴圈（loopback）存取。
- ONNX Serving：目前的真實管線為單節點 CPU Runtime。
- Ascend 310：目前為裝置端 POC，尚未併入統一的發布生命週期。

共用程式碼並不代表兩種版本（Edition）擁有相同的執行階段權限或網路邊界。
