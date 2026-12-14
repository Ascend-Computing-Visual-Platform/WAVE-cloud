# WAVE Agent

[English](../../../agent.md) · [简体中文](../../zh-CN/docs/agent.md) · [繁體中文](../../zh-TW/docs/agent.md) · **日本語** · [Français](../../fr/docs/agent.md) · [Español](../../es/docs/agent.md)

WAVE はユーザー向けに単一のプロダクト Agent のみを公開しています。Python パッケージ名 `vela` は内部実装名であり、`/copilot` および旧 API は移行互換性のためにのみ残されています。

## 2 つのエントリーポイント、1 つの実行境界

```mermaid
flowchart LR
  Builtin["WAVE /agent"] --> Router["Conversation Router"]
  Router --> Chat["コンテキスト付き LLM チャット"]
  Router --> Runtime["Skill ランタイム"]
  External["Codex / Claude / MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway["AgentToolGateway"]
  MCP --> Gateway
  Gateway --> Policy["ユーザー / ワークスペース / プロジェクト / scope / tier"]
  Policy --> Services["アプリケーションサービス"]
```

- Skills の公開ソース：`plugins/wave-agent/skills/*/SKILL.md`。バックエンド側のミラーは `backend/app/plugins/wave-agent/skills` にあり、プラグイン検証では双方がファイル単位で一致することが要求されます。
- 組み込み経路：`backend/app/vela/runtime.py`。
- 外部経路：Streamable HTTP MCP + ワークスペースに紐づく PAT。
- いずれの経路も `backend/app/services/agent_gateway.py` のみを呼び出し、データベースへの直接アクセスや汎用エグゼキューターへのアクセスは行いません。

## 現在の Skills

| Skill | 結果と境界 |
|---|---|
| `wave-build-workflow` | DAG に影響する主要変数を質問し、検証済み・編集可能で `draft` マーク付きのワークフローを生成します。生成された任意コードを実行することはありません |
| `wave-project-overview` | プロジェクト、データ、バージョン、学習、モデル、およびデプロイを要約しつつ、`real`/`simulation`/`poc`/`placeholder` の出典情報を保持します |
| `wave-dataset-audit` | 既存データから検証可能なアノテーション、クラス、分割、空ラベル、および異常ボックスを計算します。証明できない指標は `not measured` として報告します |
| `wave-train-yolo` | イミュータブルバージョン、分割、有効ボックス、プロバイダー/SKU/残高、およびパラメータを検証し、Tier 2 プロポーザルを生成します。承認前にリソースは作成しません |
| `wave-monitor-training` | WAVE とプロバイダーのステータスを個別に読み取り、必要に応じて上限付きログ tail を返します |
| `wave-publish-onnx` | 現在のプロジェクトからアクセス可能で、かつ本番用 CPU ONNX Runtime で実際にロード可能なモデルのみを受け入れ、Tier 2 プロポーザルを生成します |

明示的な `$skill-name` 指定が最優先されます。それ以外の場合、設定済みの LLM が高い確信度を持つ場合にのみ Skill を選択します。
挨拶、一般的なコンピュータビジョンに関する質問、機能に関する問い合わせ、および意図が曖昧なリクエストは、直近のセッション文脈を用いた自然対話に入ります。意図が不明確な場合は、ユーザーに Skill 名を暗記させることなく、まず確認のための質問を 1 つ返します。
自然対話ではツールを一切呼び出さず、プロジェクトを読み取った・変更したと主張することもありません。LLM が利用できない場合は分かりやすい決定論的な説明を返し、明確なプラットフォーム操作リクエストについては限定的な中英語のルールベースルーティングにフォールバックできます。

## 固定ツール面

現在、**16 個**の固定スキーマツールがあります。

- プロジェクト：`projects_list`、`projects_get`、`project_overview`、`workflow_create`
- データ：`datasets_list`、`datasets_get`、`dataset_audit`、`versions_list`
- 学習：`training_prepare`、`training_status`、`training_logs`
- モデル / デプロイ：`models_list`、`models_get`、`deployment_prepare`、`deployment_status`
- 承認照会：`proposals_get`

プロポーザル承認、Shell、任意の Python、Docker、汎用 Executor、またはシークレット読み取り用のツールは存在しません。一覧、ログ、および監査出力は長さに上限があり、再帰的にマスク処理されます。
読み取り専用ツールは標準の MCP annotations により読み取り専用・べき等・非破壊としてマークされ、ドラフトやプロポーザルを作成するツールは書き込み操作として明示的にマークされているため、クライアント側で確認を求めることができます。

## API・PAT・LLM

| パス | 用途 |
|---|---|
| `/api/v1/agent/status` | 公開可能な安全ステータス |
| `/api/v1/agent/llm/status` | 設定の完全性確認（実環境との疎通は証明しない） |
| `/api/v1/agent/llm/test` | 選択したプロバイダー/モデルへ実際のテストリクエストを送信 |
| `/api/v1/agent/sessions*` | セッション、メッセージ、SSE、履歴、および承認 |
| `/api/v1/agent/tokens*` | PAT の作成、ローテーション、失効、および有効期限管理 |
| `/api/v1/mcp` | Streamable HTTP MCP |

平文の PAT は生成時に 1 回のみ表示され、データベースにはダイジェスト、プレフィックス、scope、有効期限、および失効状態のみを保存します。利用可能な scope は `agent:read`、`agent:write`、`training:read`、`training:create`、`deployment:read`、`deployment:create` です。いずれの `create` scope にもあわせて `agent:write` が必要になります。

DeepSeek、Pangu、および OpenAI 互換プロバイダーはそれぞれ分離されたバックエンド設定を使用します。`status` は必須フィールドが揃っていることのみを示し、疎通の証明には `test` または実セッションの実行が必要です。決定論的フォールバックが権限チェック、パラメータ検証、または承認をバイパスすることは決してありません。

## リスクと承認

| Tier | 例 | 挙動 |
|---|---|---|
| 0 | プロジェクト、データセット、ジョブ、モデルの照会 | 権限チェック通過後に直接読み取り、トレースを記録 |
| 1 | 編集可能なワークフロードラフトの作成などの非課金書き込み | 明示的なリクエスト、書き込み scope、および監査を要求 |
| 2 | 学習、計算資源、またはデプロイサービスの作成 | 正確なプロポーザルのみを生成し、Web UI での人間による承認後にべき等実行 |
| 3 | 計算資源の解放、サービス削除、キーのローテーション | 現在 Agent/MCP には非公開 |

プロポーザルは正規化されたパラメータとスコープからハッシュを算出し、実行状態はデータベース上でアトミックに確保されます。重複した承認に対しては新規リソースを作成せず保存済みの結果を返し、デプロイ用の平文 API キーは初回の実行結果にのみ表示されます。Fake Provider テストが検証するのはコントロールプレーンとべき等プロトコルのみであり、実際の有料クラウド学習を証明するものではありません。

## 3 つの「Agent」を混同しないこと

| コンポーネント | 現在の位置づけ |
|---|---|
| WAVE Agent | 自然言語、Skills、固定ツール、プロポーザル、および結果提示 |
| Training Agent | 既存の `TrainingJob` を取得し、ランナーを実行してステータスを報告 |
| Executor | マウント解除された過去の任意コマンド実行 POC。デバイス ID、キュー、許可リスト、サンドボックスが未完了（未クローズ） |

Executor は、短命なデバイス認証情報、永続的なコマンドリース、リプレイ保護、コマンド署名/許可リスト、コンテナ隔離、リソースクォータ、および完全な監査が揃うまで無効状態を維持しなければならず、Skills や MCP に接続してはなりません。

## 検証

```powershell
Set-Location backend
python -m pytest tests/test_vela_skills.py tests/test_agent_gateway.py tests/test_wave_agent_e2e.py tests/test_wave_mcp.py -q
Pop-Location
python plugins/wave-agent/scripts/validate_plugin.py
```
