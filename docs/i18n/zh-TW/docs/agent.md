# WAVE Agent

[English](../../../agent.md) · [简体中文](../../zh-CN/docs/agent.md) · **繁體中文** · [日本語](../../ja/docs/agent.md) · [Français](../../fr/docs/agent.md) · [Español](../../es/docs/agent.md)

WAVE 對外僅提供單一面向使用者的產品 Agent。Python 套件名稱 `vela` 為內部實作名稱；`/copilot` 與舊版 API 僅保留用於遷移相容。

## 兩種入口，單一執行邊界

```mermaid
flowchart LR
  Builtin["WAVE /agent"] --> Router["對話路由器"]
  Router --> Chat["情境 LLM 對話"]
  Router --> Runtime["Skill 執行階段"]
  External["Codex / Claude / MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["使用者 / 工作區 / 專案 / scope / tier"]
  Policy --> Services["應用程式服務"]
```

- Skills 發布來源：`plugins/wave-agent/skills/*/SKILL.md`；後端鏡像位於 `backend/app/plugins/wave-agent/skills`，外掛程式驗證要求兩側逐檔案完全一致。
- 內建路徑：`backend/app/vela/runtime.py`。
- 外部路徑：Streamable HTTP MCP + 綁定工作區的 PAT。
- 兩條路徑最終皆只呼叫 `backend/app/services/agent_gateway.py`，無法直接存取資料庫或通用執行器。

## 目前的 Skills

| Skill | 結果與邊界 |
|---|---|
| `wave-build-workflow` | 詢問影響 DAG 的關鍵變數，並產出經校驗、可編輯且標記為 `draft` 的工作流；絕不執行任意產生的程式碼 |
| `wave-project-overview` | 彙整專案、資料、版本、訓練、模型與部署，並保留 `real`/`simulation`/`poc`/`placeholder` 來源出處 |
| `wave-dataset-audit` | 依現有資料計算可驗證的標註、類別、資料集劃分、空標註與異常框；無法證明的指標列為 `not measured` |
| `wave-train-yolo` | 驗證不可變版本、劃分、有效框、Provider/SKU/餘額與參數，產出 Tier 2 proposal；核准前不建立任何資源 |
| `wave-monitor-training` | 分別讀取 WAVE 與 Provider 狀態，並依需求回傳有界（bounded）的日誌結尾（tail） |
| `wave-publish-onnx` | 僅接受目前專案可存取且能在生產環境 CPU ONNX Runtime 實際載入的模型，並產生 Tier 2 proposal |

顯式指定的 `$skill-name` 享有優先權；否則由已設定的 LLM 僅在高信心度下選擇 Skill。
問候語、一般電腦視覺問題、能力詢問與意圖不明確的請求，會進入附帶近期工作階段上下文的自然對話；當意圖不明確時，會先提出一個有幫助的釐清問題，而不要求使用者記憶 Skill 名稱。
自然對話絕不會呼叫工具，也不會聲稱已經讀取或修改過專案。當無可用 LLM 時，系統會回傳友善的確定性說明；明確的平台請求仍可降級使用有限的中英文雙語規則式路由。

## 固定工具介面

目前共有 **16 個**固定 schema 工具：

- 專案：`projects_list`、`projects_get`、`project_overview`、`workflow_create`
- 資料：`datasets_list`、`datasets_get`、`dataset_audit`、`versions_list`
- 訓練：`training_prepare`、`training_status`、`training_logs`
- 模型 / 部署：`models_list`、`models_get`、`deployment_prepare`、`deployment_status`
- 審批查詢：`proposals_get`

系統不提供任何用於 proposal 審批、Shell、任意 Python、Docker、通用 Executor 或讀取密鑰的工具。列表、日誌與稽核輸出皆有長度上限並進行遞迴遮罩處理。
唯讀工具透過標準 MCP annotations 標記為唯讀、冪等且非破壞性；會建立草稿或 proposal 的工具則明確標記為寫入操作，以便客戶端仍可要求使用者確認。

## API、PAT 與 LLM

| 路徑 | 用途 |
|---|---|
| `/api/v1/agent/status` | 公開安全的狀態資訊 |
| `/api/v1/agent/llm/status` | 設定完整性；不證明即時連通性 |
| `/api/v1/agent/llm/test` | 對所選的 Provider/模型發送真實測試請求 |
| `/api/v1/agent/sessions*` | 工作階段、訊息、SSE、歷史紀錄與審批 |
| `/api/v1/agent/tokens*` | PAT 建立、輪替、撤銷與過期 |
| `/api/v1/mcp` | Streamable HTTP MCP |

明文 PAT 僅顯示一次；資料庫只保存摘要、前綴、scopes、過期時間與撤銷狀態。可用 scopes：`agent:read`、`agent:write`、`training:read`、`training:create`、`deployment:read`、`deployment:create`；任何 `create` scope 皆同時要求 `agent:write`。

DeepSeek、盤古與 OpenAI-compatible Provider 使用彼此隔離的後端設定。`status` 僅表示必要欄位皆已齊備；必須透過 `test` 或真實工作階段作為連通性證明。確定性降級備援絕不會繞過權限、參數驗證或審批程序。

## 風險與審批

| Tier | 範例 | 行為 |
|---|---|---|
| 0 | 查詢專案、資料集、任務、模型 | 通過權限檢查後直接讀取並記錄 Trace |
| 1 | 建立可編輯工作流草稿等非計費寫入操作 | 要求明確請求、寫入權限（write scope）與稽核紀錄 |
| 2 | 建立訓練、算力或部署服務 | 僅產出精確的 proposal；經網頁 UI 人工核准後冪等執行 |
| 3 | 釋放算力、刪除服務、輪替金鑰 | 目前不向 Agent/MCP 開放 |

Proposal 會針對規範化後的參數與權限範圍計算雜湊摘要，並在資料庫中以原子操作認領執行狀態。重複核准將回傳已儲存的結果，而不會重複建立資源；明文部署 API 金鑰僅會出現在首次執行的結果中。Fake Provider 測試僅驗證控制面與冪等協定，不代表真實的付費雲端訓練。

## 切勿混淆三種「Agent」

| 元件 | 目前定位 |
|---|---|
| WAVE Agent | 自然語言互動、Skills、固定工具、proposal 與結果呈現 |
| Training Agent | 認領既有的 `TrainingJob`、執行 runner 並回報狀態 |
| Executor | 未掛載的歷史任意命令 POC；裝置身分、佇列、允許清單與沙盒皆未閉環 |

Executor 必須維持停用狀態——且絕不可接入 Skills 或 MCP——直到短期裝置憑證、持久化命令租約、重放防護、命令簽章/允許清單、容器隔離、資源配額與完整稽核機制皆已完備為止。

## 驗證

```powershell
Set-Location backend
python -m pytest tests/test_vela_skills.py tests/test_agent_gateway.py tests/test_wave_agent_e2e.py tests/test_wave_mcp.py -q
Pop-Location
python plugins/wave-agent/scripts/validate_plugin.py
```
