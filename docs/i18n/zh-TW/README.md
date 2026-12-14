# WAVE-cloud

[English](../../../README.md) · [简体中文](../zh-CN/README.md) · **繁體中文** · [日本語](../ja/README.md) · [Français](../fr/README.md) · [Español](../es/README.md)

[文件索引](docs/README.md) · [新手入門](docs/getting-started.md) · [貢獻指南](CONTRIBUTING.md) · [安全政策](SECURITY.md) · [專案看板 (Linear)](https://linear.app/wave-cloud)

[![CI](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml)

WAVE 的 Web 主控台 monorepo——端到端視覺 AI 工作空間，涵蓋資料集與標註、工作流編輯、本地與雲端運算訓練、模型服務、算力與資源市集，以及經人工核准門控的 AI Agent：前端為 React 19 + TypeScript + Vite（`frontend/`），後端為 FastAPI + SQLAlchemy（`backend/`）。AutoDL、華為 ModelArts 與本地 CPU ONNX Runtime 已具備真實端到端閉環，而阿里雲 PAI、可靠任務佇列、平台計費與生產環境安全加固仍未閉環。

- **文件索引**：[docs/README.md](docs/README.md)
- **新手入門（貢獻者）**：[docs/getting-started.md](docs/getting-started.md)
- **目前進度與生產阻塞項**：[docs/project-progress.md](docs/project-progress.md)
- **系統架構**：[docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent**：[docs/agent.md](docs/agent.md)
- **HarmonyOS 客戶端**：[Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)
- **開發、測試與 CI**：[docs/development-and-ci.md](docs/development-and-ci.md)

> **狀態：預發布（pre-release）。** 下表說明目前 `main` 分支的誠實能力邊界，刻意區分「已實現」、「部分實現」與「未閉環」——頁面存在、API 存在、模擬成功、單次 POC 與生產級閉環是五件不同的事。[docs/project-progress.md](docs/project-progress.md) 為專案級狀態的單一事實來源，內容可能比本彙整表更詳細。

## 目前可用能力

| 領域 | 狀態 | 實際情況與邊界 |
|---|---|---|
| 登入、工作區、成員、角色、資源回收筒 | 已實現 | 前後端入口、權限與持久化皆已串接 |
| 專案、資料集、矩形框標註、版本、分析、COCO 匯出 | 已實現 | 主要資料閉環可用；大規模資料血緣與分散式儲存不在目前範圍內 |
| 訓練頁面與架構畫布 | 控制面 | 可建立任務與設定架構；各執行器的 TaskSpec 參數完整映射仍待完善 |
| 工作流編輯器：驗證、單步執行與執行 | 部分實現 | COCO、訓練與模型匯出具備真實處理器（handler）；其餘區塊仍為明確的模擬處理器；DSL 僅支援線性 `nn.Sequential` 子集 |
| 情境化工作流助手 | 已實現（草稿） | 可詢問影響 DAG 的變數，並產出經校驗的可編輯草稿 |
| 模型庫 / 市集（Marketplace） | MVP | 具備基礎瀏覽、上傳與社群流程；並非完整的商業市集 |
| WAVE Agent（`/agent`） | 部分實現 | 固定 schema 工具、Skills、PAT、MCP、proposal、人工核准與冪等執行已就位；真實 DeepSeek/盤古可用性取決於您的環境設定 |
| 本地 Training Agent | 部分實現 | 可認領 queued Job、執行 `tools/wave_train.py`、回傳日誌/指標/終態；可靠佇列、取消復原與多 Worker 協調仍未閉環 |
| AutoDL | 真實閉環 | 已驗證：餘額、建立、訓練、狀態、產物（artifact）、關機/釋放 |
| 華為 ModelArts | 真實閉環 | 已驗證：建立、狀態/日誌、停止、OBS 產物、BSS 餘額 |
| 阿里雲 PAI | **未閉環** | Adapter 與設定存在；尚無真實帳號的端到端驗收 |
| 算力市集與價格 | 部分實現 | Provider 生命週期與真實錢包部分可用；SKU、庫存與參考價格仍包含本地目錄 |
| ONNX 線上服務 | 單節點閉環 | 持久化服務、一次性 API 金鑰、CPU ONNX Runtime 與真實圖片推論可用；非高可用（HA）、非多執行個體、非 GPU 或 Ascend Serving |
| 通用部署與推論 | **未閉環** | 仍存在佔位/固定結果路徑；切勿與真實 ONNX 服務混為一談 |
| Ascend 310 | 部分實現 | 八類模型/演算法具備裝置端 POC；尚未納入統一的任務/發布/回滾/監控生命週期 |
| Executor | **未閉環** | 刻意未掛載的歷史任意命令 POC；裝置憑證、佇列、允許清單與沙盒皆不完整 |
| 支付、訂閱與平台對帳 | **未閉環** | 僅存在 Schema 與 Stub |

雲端與費用表述亦受相同邊界約束：AutoDL 與 ModelArts 僅代表「已完成最小真實訓練閉環驗證」，而非「生產級多雲調度平台」。參考價格與模擬餘額必須始終明確標示來源，且雲端密鑰嚴禁儲存於瀏覽器、TaskSpec、聊天紀錄、資料庫 payload 或日誌中。

## 執行環境

- **Python**：[.python-version](../../../.python-version)；支援範圍見 [pyproject.toml](../../../pyproject.toml)。
- **Node.js**：[.nvmrc](../../../.nvmrc)，與 `frontend/package.json` 的 `engines.node` 一致。

## 快速開始（Docker）

```bash
cp .env.example .env
docker compose up --build
```

| 服務 | 網址 |
|---|---|
| 前端 | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |

Windows 與 Linux/macOS 的輔助腳本：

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

遠端存取、連接埠與防火牆規則請見 [docs/deploy-network.md](../../deploy-network.md)；環境變數、雲端供應商與生產環境防護請見 [docs/configuration.md](../../configuration.md)。

## 本地開發與測試

環境需求：Node.js 22（[.nvmrc](../../../.nvmrc)）與 Python 3.12（[.python-version](../../../.python-version)）。**前端僅使用 npm。**

```bash
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

cd ../frontend
npm ci
npm run test
npm run build
```

與本地 CI 對齊的腳本位於 `scripts/ci-local.*` 與 `scripts/ci-integration.*`（`bash scripts/ci-local.sh` 或 `.\scripts\ci-local.ps1`）；完整規範請見 [docs/development-and-ci.md](docs/development-and-ci.md)。

初次參與貢獻？請先閱讀 [docs/getting-started.md](docs/getting-started.md) 以了解環境建置、本地自我檢查、PR 流程與 UI 語言支援範圍。

## 儲存庫目錄結構

```
frontend/   React 19 + TypeScript SPA（Vite、Tailwind、Zustand、xyflow 畫布）
backend/    FastAPI 應用程式：路由、服務、算力 Provider、Agent 執行階段（app/vela）、背景任務
services/   配套微服務（auto-annotator 自動標註推論服務）
plugins/    wave-agent：Agent 的 Skills 與外掛程式清單
deploy/     生產環境 compose、nginx、systemd 與雲端範本
k8s/        CCE/SWR 測試環境使用的 Kubernetes 清單
tools/      裝置與雲端輔助腳本（Ascend、AutoDL、ModelArts、阿里雲）
docs/       架構、Agent、設定、部署與能力說明文件
scripts/    本地 CI、資料庫備份與開發環境輔助腳本
```

## 文件

請從 [docs/README.md](docs/README.md) 開始閱讀。最先必讀的四份核心文件分別為：能力邊界（[docs/project-progress.md](docs/project-progress.md)）、系統架構（[docs/architecture-overview.md](docs/architecture-overview.md)）、Agent 邊界（[docs/agent.md](docs/agent.md)），以及開發與 CI 約定（[docs/development-and-ci.md](docs/development-and-ci.md)）。

## 授權條款

本專案以 **Apache-2.0** 釋出；完整條款請見 [LICENSE](../../../LICENSE)。Copyright © 2026 The WAVE-cloud Authors.

第三方相依套件的授權條款與歸屬要求列於 [THIRD-PARTY-NOTICES.md](../../../THIRD-PARTY-NOTICES.md)。其中有一項特別注意事項：

- `ultralytics`（YOLO 訓練/推論）依據 **AGPL-3.0** 釋出，且**不包含在預設安裝中**。需要時請透過 `pip install -r requirements-yolo.txt` 顯式安裝。安裝並使用該套件即代表您接受 AGPL-3.0 條款——涵蓋 `ultralytics` 本身，以及您透過網路分發或提供的任何組合作品。預設安裝（`pip install -r requirements.txt`）不含任何 AGPL 元件，因此預設部署與本儲存庫的 Apache-2.0 授權條款保持一致。

## 安全與參與貢獻

- 請透過 [SECURITY.md](SECURITY.md) 私密回報安全漏洞——切勿建立公開 issue。
- 開發環境建置、提交規範與 PR 要求請見 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 本專案遵循[貢獻者公約（Contributor Covenant）](CODE_OF_CONDUCT.md)。

## 語言範圍

儲存庫入口與核心文件預設採用**英文**，並在 `docs/i18n/` 下同步提供簡體中文、繁體中文、日文、法文與西班牙文譯本。`docs/` 下的專題技術文件目前仍維持簡體中文。Web 使用者介面目前僅內建 `zh-CN` 語系。歡迎以英文或中文提交 issue 與 pull request。
