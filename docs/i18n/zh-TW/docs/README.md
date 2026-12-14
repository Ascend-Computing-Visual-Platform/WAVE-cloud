# WAVE-cloud 文件

[English](../../../README.md) · [简体中文](../../zh-CN/docs/README.md) · **繁體中文** · [日本語](../../ja/docs/README.md) · [Français](../../fr/docs/README.md) · [Español](../../es/docs/README.md)

狀態口徑以 **`main`（生產分支）** 的程式碼為準。`dev` 上尚未發布的改動不會納入狀態描述——在假設某項能力「現在就能用」之前，請先確認它是否已合併進 `main`（分支對齊追蹤於 #181）。程式碼、測試、真實 Provider/裝置驗收與可重現的產物優先於文字描述。

> **文件語言說明**：核心入口與參考文件預設以**英文**置於規範路徑，並在 `docs/i18n/` 下提供簡體中文、繁體中文、日文、法文與西班牙文譯本。`docs/` 下的深度專題技術文件目前以簡體中文撰寫。

## 先讀這四份

| 文件 | 單一職責 |
|---|---|
| [project-progress.md](project-progress.md) | 已實現、部分實現與未閉環能力，以及生產阻塞項 |
| [architecture-overview.md](architecture-overview.md) | 系統元件、模組職責與關鍵資料流 |
| [agent.md](agent.md) | WAVE Agent、Skills、MCP、審批、安全與 Executor 邊界 |
| [development-and-ci.md](development-and-ci.md) | 本地開發、測試、CI 與部署入口 |

新進貢獻者亦請閱讀 [getting-started.md](getting-started.md)。

## 專題文件

*(目前以簡體中文撰寫。)*

| 領域 | 文件 |
|---|---|
| 前後端 | [frontend.md](../../../frontend.md)、[backend.md](../../../backend.md)、[ui.md](../../../ui.md)、[mobile-guide.md](../../../mobile-guide.md) |
| 原生客戶端 | [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)（HarmonyOS 專案與驗證文件） |
| 訓練與服務 | [train-studio.md](../../../train-studio.md)、[model-serving.md](../../../model-serving.md)、[六個跨學科 Demo 實施方案](../../../cross-disciplinary-6-demo-plan.md) |
| 雲端與整合 | [cloud-compute-integration.md](../../../cloud-compute-integration.md)、[modelarts-live-operations.md](../../../modelarts-live-operations.md)、[backend-b-cloud.md](../../../backend-b-cloud.md)、[integrations.md](../../../integrations.md) |
| 設定與網路 | [configuration.md](../../../configuration.md)、[storage-file-structure.md](../../../storage-file-structure.md)、[deploy-network.md](../../../deploy-network.md)、[cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md)、[production-readiness.md](../../../production-readiness.md) |
| 華為雲 Web 部署 | [huawei-cloud-web-deployment.md](../../../huawei-cloud-web-deployment.md) |
| AppGallery 審核後端 | [release/production-backend-readiness.md](../../../release/production-backend-readiness.md)、[release/account-deletion-operations.md](../../../release/account-deletion-operations.md) |
| CCE / SWR 測試環境交接 | [cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md) |
| 其他產品功能 | [marketplace-community.md](../../../marketplace-community.md)、[tenant-tiers.md](../../../tenant-tiers.md) |
| 專案檔案 | [project-description.md](../../../project-description.md)（完整專案描述）、[built-from-scratch.md](../../../built-from-scratch.md)（從零建置全紀錄與重建手冊） |
| 工程證據 | [ascend-310-vision-8-models.md](../../../ascend-310-vision-8-models.md)、[workflows-block-source-index.md](../../../workflows-block-source-index.md)、[members.md](../../../members.md) |

## 狀態定義

| 狀態 | 判定標準 |
|---|---|
| 已實現 | 具備使用者入口與真實執行鏈，並有測試、真實請求或產物證據支撐 |
| 部分實現 | 控制面或部分路徑可用，但仍存在模擬、設定、可靠性或驗收缺口 |
| 未閉環 | 僅有設計/佔位，或關鍵執行、安全、持久化環節無法使用 |

頁面存在、API 存在、模擬成功、單次 POC、真實閉環與生產就緒，必須各自獨立判斷。

## 對外文件與內部資料的分層

**先釐清一點：本儲存庫將公開釋出，因此「內部資料」指的是「寫給團隊內部看、尚未針對外部讀者整理」，而非「機密」。**
凡不適合公開揭露的內容，必須在發布前**刪除**，而非僅標記為「內部」——標籤不具備任何安全防護效果。

| 層級 | 判定標準 | 代表文件 |
|---|---|---|
| **對外**（專案門面） | 外部讀者可依此理解系統、啟動執行並參與貢獻 | [getting-started.md](getting-started.md)、[project-progress.md](project-progress.md)、[architecture-overview.md](architecture-overview.md)、[agent.md](agent.md)、[development-and-ci.md](development-and-ci.md)、[project-description.md](../../../project-description.md)、[built-from-scratch.md](../../../built-from-scratch.md)、[members.md](../../../members.md)（已移除真實姓名） |
| **專題**（技術細節，亦對外公開可讀） | 針對單一主題的深入說明，不含團隊內部上下文 | frontend / backend / ui / mobile-guide / train-studio / model-serving / integrations / configuration / deploy-network / storage-file-structure / tenant-tiers / marketplace-community / workflows-block-source-index / ascend-310-vision-8-models |
| **內部資料**（發布前需逐份審查去留） | 團隊流程紀錄、線上維運現況、帶有日期的計畫或報告；若直接對外公開會暴露內部上下文或呈現過時結論 | `docs/internal/reports/*`（重構階段報告 PDF/TeX，2026-09-30 自 `docs/reports/` 移入）、[demo1-platform-fixes.md](../../../demo1-platform-fixes.md)、[cross-disciplinary-6-demo-plan.md](../../../cross-disciplinary-6-demo-plan.md)、[cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md)、[modelarts-live-operations.md](../../../modelarts-live-operations.md)、[cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md)、[release/](../../../release/) 下的 AppGallery 審核與帳號刪除維運、[production-readiness.md](../../../production-readiness.md)（含生產拓撲與未閉環項目） |

規則與待辦事項：

1. 任何新增的**內部資料**一律置於 `docs/internal/` 下，且 `docs/internal/` 內的檔案不得被對外文件引用。
2. 每份內部文件的去留需逐份決定：適合對外公開者整理後移出，否則刪除（Git 歷史即為封存歸檔；見下方維護規則 5）。
3. **2026-09-30 已依決議執行搬移**：`docs/reports/`（2 份 PDF + 2 份 TeX 重構報告）已整體移入 `docs/internal/reports/` 並予以保留而非刪除（決議追蹤於 issue #176）。未破壞任何連結——搬移前已執行全儲存庫檢查，確認沒有任何文件連結至這些檔案。
4. 維護規則 5 約束的是**新增的**交付簡報與帶日期快照：切勿將其加入現行的文件樹。既有的歷史報告依規則 3 處理（歸入 `docs/internal/`），不再新增。

## 維護規則

1. 專案級狀態嚴格僅寫於 `project-progress.md`；專題文件不得作出更樂觀的表述。
2. 精確 API 規格以 FastAPI OpenAPI、路由原始碼與測試為準——切勿複製完整的端點列表。
3. 新功能必須同步核對 `frontend/src/App.tsx`、`backend/app/main.py`、執行實作與測試。
4. Adapter、設定預覽或 Fake Provider 皆不能證明真實雲端能力。
5. 交付簡報與帶日期的快照不保留於現行的文件樹中；Git 歷史即為封存。
6. 針對 LaTeX，僅提交刻意保留的 `.tex`/`.pdf` 檔案——切勿提交 `.aux`、`.log` 或 `.out`。

## 啟動

```powershell
docker compose up --build
```

- 前端：`http://127.0.0.1:5173`
- 健康檢查：`http://127.0.0.1:5000/health`
