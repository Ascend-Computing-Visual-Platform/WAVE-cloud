# 安全政策

[English](../../../SECURITY.md) · [简体中文](../zh-CN/SECURITY.md) · **繁體中文** · [日本語](../ja/SECURITY.md) · [Français](../fr/SECURITY.md) · [Español](../es/SECURITY.md)

## 支援的版本

目前僅積極維護 `main` 分支的最新提交。本專案尚未發布穩定版本；`dev` 分支與歷史標籤（tag）不保證會收到安全修補。

## 回報安全漏洞

**請勿透過公開的 GitHub issue 回報安全漏洞。** 請使用以下任一私密管道：

1. **GitHub 私密漏洞回報（推薦）**：儲存庫 → `Security` → `Report a vulnerability`（GitHub Security Advisories 私密通報管道）。
2. 若該入口無法使用：請在儲存庫中開啟一個**不含任何技術細節**的 issue，僅說明需要私密溝通管道，維護者將會跟進處理。
3. **專案 Linear 工作區（僅限團隊成員）**：[https://linear.app/wave-cloud](https://linear.app/wave-cloud)。此管道**僅限工作區成員**用於內部分派與追蹤；外部回報者請使用上述前兩種管道。

請在回報中盡量提供以下資訊：受影響的版本/提交、重現步驟或 PoC、影響範圍評估，以及（若有的話）建議的修復方案。**切勿**附上任何真實的第三方帳號憑證。

## 我們的承諾

- 於 5 個工作天內確認收到回報；
- 於 30 天內提供處置結論（修復、緩解或說明不予修復的原因）；
- 在修補版本釋出前不公開細節；如需公開致謝，僅在事先徵得回報者同意後進行。

## 涵蓋範圍

我們重點關注的領域包括（但不限於）：

- 身分驗證與工作階段（Session）：JWT 驗證、OAuth 回呼與一次性授權（grant）、共用測試帳號路徑；
- 憑證儲存：綁定帳號的雲端 AK/SK（Fernet 加密）、OBS 預簽章 URL 的有效期限與權限範圍；
- Agent 與工具介面：`backend/app/vela/` 中的工具允許清單、proposal 審批、MCP 邊界，以及歷史遺留 Executor POC 的隔離（**嚴禁**將其接入 Skills 或 MCP）；
- 多租戶隔離與配額：跨工作區/跨專案的越權讀取、配額繞過；
- 訓練/部署管線：派發至遠端執行器的腳本與命令注入風險面。

**不在涵蓋範圍內**：需要供應商層級實體存取權限的發現，或僅依賴已公開文件範例佔位符（例如 `.env.example` 中的 `<bucket>`）的問題。

## 儲存庫安全防護機制

- CI 會對**每個 PR 新增的提交**執行 gitleaks 密鑰掃描（`.github/workflows/ci.yml` 中的 `secrets` job，於 PR 與 push 時觸發）。
- **完整歷史紀錄**的 gitleaks 掃描位於 `.github/workflows/secret-scan.yml`，採每週排程加上手動觸發執行：歷史外洩無法靠單一 push 抹除，若將其設為每次 push 觸發只會讓 `dev`/`main` 長期亮紅燈，因此將其與增量掃描分開。
- `.gitleaks.toml` 僅依精確模式放行經人工確認的誤報（測試夾具與文件範例），絕不放行任何真實憑證。

### CI 與部署的密鑰邊界（fork 情境）

儲存庫公開後，任何人都能 fork 並提交 PR，因此 workflow 的觸發條件與權限設定即構成安全邊界。目前實測驗證狀態如下：

| Workflow | 觸發條件 | `permissions:` | 使用的 Secrets |
|---|---|---|---|
| `ci.yml` | `pull_request` [dev, main]、`push` [dev, main] | `contents: read` | 無 |
| `secret-scan.yml` | 每週排程（cron）、`workflow_dispatch` | `contents: read` | 無 |
| `deploy.yml` | 僅 `workflow_dispatch`（手動） | `contents: read` | `DEPLOY_SSH_KEY`、`DEPLOY_HOST`、`DEPLOY_USER` |

由此建立的安全邊界如下：

1. **PR 階段取得零密鑰**：三個 workflow 皆使用 `pull_request` 而非 `pull_request_target`；儲存庫中不存在 `pull_request_target`。來自 fork 的 PR 既不會收到 Secrets，其 `GITHUB_TOKEN` 亦為唯讀——未受信任的 PR 無法存取 `DEPLOY_SSH_KEY`。
2. **部署只能由本儲存庫手動觸發**：`deploy.yml` 現僅回應 `workflow_dispatch`，**不再於 push 到 `main` 時自動執行**——在 `main` 尚未設定分支保護的情況下，「能推上 `main` 即可部署至生產環境」是風險最高的預設行為，會讓一次分支晉升變成無聲的生產環境發布。deploy job 同時保留了 `github.repository == 'Ascend-Computing-Visual-Platform/WAVE-cloud'` 守衛條件，因此即使在 fork 中手動觸發也不會執行。
3. **明確宣告最小權限**：三個 workflow 皆明確宣告 `permissions: contents: read`，不依賴儲存庫預設權限（較新的儲存庫預設可能為讀寫）。

**儲存庫公開後的排程加固項目**（私人 Free 方案儲存庫無法啟用，追蹤編號 WAV-55）：

- 為 `deploy.yml` 的 deploy job 加入 `environment: production`，並在 Environment 上設定必要審查者（required reviewers）與分支限制，使生產環境部署必須經過人工核准；
- 為 `main` 開啟分支保護：強制要求透過 PR、要求 `ci.yml` 檢查通過，並禁止直接推送；
- 中長期可考慮以短期 OIDC 憑證取代長期的 `DEPLOY_SSH_KEY`，徹底消除靜態金鑰。

**新增 workflow 時的檢查清單**：切勿使用 `pull_request_target`；明確宣告最小的 `permissions:`；切勿在 PR 觸發的 job 中引用 `secrets.`；部署類 job 務必加上儲存庫檢查守衛。
