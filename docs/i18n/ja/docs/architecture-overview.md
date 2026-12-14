# WAVE-cloud アーキテクチャ

[English](../../../architecture-overview.md) · [简体中文](../../zh-CN/docs/architecture-overview.md) · [繁體中文](../../zh-TW/docs/architecture-overview.md) · **日本語** · [Français](../../fr/docs/architecture-overview.md) · [Español](../../es/docs/architecture-overview.md)

本ドキュメントはコンポーネントの責務とデータフローのみを説明します。現在の成熟度およびリスクは [project-progress.md](project-progress.md) で一元管理しています。

## 主要エントリーポイント

| パス | 責務 |
|---|---|
| `frontend/src/App.tsx` | ブラウザルートおよびユーザーエントリーポイントの唯一の事実情報源 |
| `frontend/src/api/` | REST、SSE、および Socket.IO クライアント |
| `backend/app/main.py` | FastAPI アプリ、ミドルウェア、ルーター、lifespan、および Socket.IO ASGI |
| `backend/app/routers/` | `/api` および `/api/v1` 互換ルーター |
| `backend/app/services/` | プロジェクト、ストレージ、クラウドプロバイダー、学習、ワークフロー、Agent、デプロイ各サービス |
| `backend/app/tasks/` | Training Agent およびクラウドタスク同期ワーカー |
| `backend/app/vela/` | WAVE Agent の Skill 選択、LLM、ポリシー、および MCP プロトコル |
| `backend/app/services/agent_gateway.py` | 組み込み Agent と外部 MCP が共有する固定ツールゲートウェイ |
| `services/auto-annotator/` | 独立した GPU 自動アノテーションマイクロサービス（Ultralytics YOLO）。ワークフローから HTTP 経由で呼び出し |
| `plugins/wave-agent/` | Codex/Claude/MCP プラグインと Skills の公開ソース。バックエンド側で検証済みランタイムミラーを保持 |
| `tools/wave_train.py` | ローカル YOLO ランナー |
| `tools/wave_executor.py` | マウント解除された過去の汎用コマンド POC |

## システム階層

```mermaid
flowchart TD
  UI["React SPA"]
  API["FastAPI + Socket.IO"]
  DB[("SQL データベース")]
  Store["ローカルファイル / OBS"]
  Exec["ワークフロー / Training Agent / ONNX"]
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

- プレゼンテーション層：プロジェクト、データセット、アノテーション、ワークフロー、学習、モデル、デプロイ、Marketplace、Agent、および設定。
- コントロール層：認証、ワークスペース/プロジェクト権限、タスク状態、プロバイダー、プロポーザル、および監査。
- 永続化層：SQLAlchemy、SQLite/MySQL/PostgreSQL、ローカルファイルまたは OBS。
- 実行層：ワークフローハンドラー、Training Agent、クラウドジョブ同期、ONNX Runtime、GPU 自動アノテーションサービス。
- 外部システム：OAuth/OIDC、OBS、CodeArts、AutoDL、ModelArts、PAI、およびデバイス環境。

新規クライアントは `/api/v1/*` を使用し、`/api/*` は互換プレフィックスとして残しています。本番モードでは SQLite を拒否しますが、マルチインスタンス間の共有ストレージ、タスクキュー、および分散レート制限は引き続きデプロイ層で解決する必要があります。

## データと学習

```mermaid
flowchart LR
  Data["アップロード / アノテーション / バージョン"] --> Export["イミュータブルスナップショット / COCO"]
  Export --> Job["TrainingJob"]
  Job --> Local["Training Agent"]
  Job --> Provider["クラウドプロバイダー"]
  Local --> Artifact["ログ / メトリクス / モデル"]
  Provider --> Artifact
```

- OBS が完全に設定されている場合はオブジェクトストレージと署名付きアクセスを使用し、それ以外の場合はローカルファイルにフォールバックします。
- ローカル Training Agent はジョブを取得して `wave_train.py` を実行します。
- クラウドプロバイダーはレジストリ経由で `submit`/`status`/`stop` を統一的に扱い、同期ワーカーが Job の状態とアーティファクトを書き戻します。
- UI、TaskSpec、実行コマンド、およびアーティファクトのメタデータは同一のパラメータセマンティクスを使用しなければなりません。

## ワークフローとモデル

```mermaid
flowchart LR
  Canvas["ワークフローキャンバス"] --> Saved["SavedWorkflow"]
  Saved --> Validate["validate/run-step/run"]
  Validate --> Real["実ハンドラー"]
  Validate --> Sim["明示的シミュレーションハンドラー"]
```

ワークフローエディターと実行エンジンは分離されています。モデルコード生成は `nn.Sequential` にマッピング可能な線形ブロックのみを対象としており、未知のブロックを任意の DAG が正常にコンパイルされたかのように報告してはなりません。

## Agent

```mermaid
flowchart LR
  Builtin["/agent"] --> Router["Conversation Router"]
  Router --> Chat["コンテキスト付き LLM チャット"]
  Router --> Runtime["Skill ランタイム"]
  External["Codex / Claude / MCP"] --> MCP["/api/v1/mcp"]
  Runtime --> Gateway["AgentToolGateway"]
  MCP --> Gateway
  Gateway --> Policy["scope / tenant / tier"]
  Policy --> Services["アプリケーションサービス"]
```

組み込み Agent と外部 Agent は、Skills、ツールゲートウェイ、権限、プロポーザル、および監査を共有します。学習およびデプロイの実行は Web UI 上で人間の承認を通過する必要があります。詳細は [agent.md](agent.md) を参照してください。

## デプロイとエディション分割

- WAVE-cloud：マルチユーザーコントロールプレーン、クラウドプロバイダー、パブリック Agent/MCP、およびサーバーデプロイ。
- WAVE-client：別リポジトリのローカルプライベート版。固定のローカルストレージ、ローカル計算資源、およびループバック限定アクセス。
- ONNX Serving：現在の実パイプラインはシングルノードの CPU Runtime です。
- Ascend 310：現在はデバイス POC の段階であり、統一リリースライフサイクルにはまだ統合されていません。

コードを共有しているからといって、2 つのエディションが同じ実行権限やネットワーク境界を共有しているわけではありません。
