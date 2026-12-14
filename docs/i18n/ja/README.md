# WAVE-cloud

[English](../../../README.md) · [简体中文](../zh-CN/README.md) · [繁體中文](../zh-TW/README.md) · **日本語** · [Français](../fr/README.md) · [Español](../es/README.md)

[ドキュメント索引](docs/README.md) · [入門ガイド](docs/getting-started.md) · [コントリビュートガイド](CONTRIBUTING.md) · [セキュリティポリシー](SECURITY.md) · [プロジェクトボード (Linear)](https://linear.app/wave-cloud)

[![CI](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml)

WAVE の Web コンソールモノレポです。データセットとアノテーション、ワークフロー編集、ローカルおよびクラウド計算資源での学習、モデルサービング、計算資源・リソースマーケットプレイス、そして承認ゲート付きの AI エージェントまでを一気通貫でカバーするビジュアル AI ワークスペースを提供します。フロントエンドは React 19 + TypeScript + Vite（`frontend/`）、バックエンドは FastAPI + SQLAlchemy（`backend/`）で構成されています。AutoDL、Huawei ModelArts、およびローカル CPU ONNX Runtime には実環境での閉ループがありますが、Aliyun PAI、信頼性の高いタスクキュー、プラットフォーム課金、および本番運用に向けた堅牢化は未完了です。

- **ドキュメント索引**：[docs/README.md](docs/README.md)
- **入門ガイド（外部コントリビューター向け）**：[docs/getting-started.md](docs/getting-started.md)
- **現在の進捗と本番ブロッカー**：[docs/project-progress.md](docs/project-progress.md)
- **システムアーキテクチャ**：[docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent**：[docs/agent.md](docs/agent.md)
- **HarmonyOS クライアント**：[Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)
- **開発・テスト・CI**：[docs/development-and-ci.md](docs/development-and-ci.md)

> **ステータス：プレリリース（pre-release）。** 以下の表は、現在の `main` ブランチにおける誠実な機能境界を示しており、「実装済み」「一部実装」「未完了（未クローズ）」を意図的に区別しています。ページが存在すること、API が存在すること、モックが成功すること、単発の POC であること、そして本番グレードの閉ループであることはそれぞれ別個のことです。[docs/project-progress.md](docs/project-progress.md) がプロジェクト状態の唯一の事実情報源であり、この概要表より詳細な記載を含みます。

## 現在の対応状況

| 領域 | 状態 | 実際の状況と境界 |
|---|---|---|
| ログイン、ワークスペース、メンバー、ロール、ゴミ箱 | 実装済み | フロントエンド・バックエンドのエントリーポイント、権限管理、永続化が接続済み |
| プロジェクト、データセット、矩形ボックスアノテーション、バージョン、分析、COCO エクスポート | 実装済み | 主要なデータ閉ループが動作。大規模なデータリネージや分散ストレージは現在のスコープ外 |
| プロジェクト学習ページおよび学習アーキテクチャキャンバス | コントロールプレーン | タスクの作成とアーキテクチャ構成が可能。エグゼキューターごとの TaskSpec パラメータの完全なマッピングには追加対応が必要 |
| Workflows 編集、検証、単一ステップ実行、全体実行 | 一部実装 | COCO、学習、モデルエクスポートなどには実ハンドラーが存在。その他のブロックには明示的なシミュレーションハンドラーを含む。DSL は線形の `nn.Sequential` サブセットのみをサポート |
| シナリオベースワークフローアシスタント | 実装済み（ドラフト生成） | DAG に影響する主要変数を質問し、検証済みの編集可能なドラフトを生成 |
| モデルライブラリ / Marketplace | MVP | 基本的な閲覧、アップロード、コミュニティフローが存在。商用マーケットプレイスではない |
| WAVE Agent（`/agent`） | 一部実装 | 固定スキーマツール、Skills、PAT、MCP、プロポーザル、人間による承認、べき等実行が整備済み。DeepSeek / Pangu の実際の利用可否は環境設定に依存 |
| ローカル Training Agent | 一部実装 | queued 状態の Job の取得、`tools/wave_train.py` の実行、ログ・メトリクス・終了状態の報告が可能。信頼性の高いキュー、キャンセルリカバリ、マルチワーカー協調は未完了（未クローズ） |
| AutoDL | 実環境閉ループ | 検証済み：残高確認、作成、学習、ステータス確認、アーティファクト取得、停止・解放 |
| Huawei ModelArts | 実環境閉ループ | 検証済み：作成、ステータス/ログ確認、停止、OBS アーティファクト取得、BSS 残高確認 |
| Aliyun PAI | **未完了（未クローズ）** | アダプターと設定は存在するが、実アカウントでのエンドツーエンド検証は未実施 |
| 計算資源マーケットプレイスと価格設定 | 一部実装 | プロバイダーライフサイクルと一部の実ウォレット機能が動作。SKU、在庫、参考価格は引き続きローカルカタログを含み、最終課金はプロバイダー請求に準拠 |
| ONNX オンラインサービング | シングルノード閉ループ | 永続サービス、ワンタイム API キー、CPU ONNX Runtime、実画像推論が動作。HA、マルチインスタンス、GPU、Ascend Serving には未対応 |
| 汎用デプロイ・推論 | **未完了（未クローズ）** | プレースホルダー / 固定結果のパスが残存。実 ONNX サービングと混同しないこと |
| Ascend 310 | 一部実装 | 8 種類のモデル・アルゴリズムで実機 POC 済み。統一的なタスク・公開・ロールバック・監視ライフサイクルには未統合 |
| Executor | **未完了（未クローズ）** | 意図的にマウント解除されている過去の任意コマンド実行 POC。デバイス認証情報、キュー、許可リスト（allowlist）、サンドボックスがいずれも不完全 |
| 決済、サブスクリプション、プラットフォーム突合 | **未完了（未クローズ）** | スキーマとスタブのみ存在 |

クラウドおよびコストに関する表現も同様の境界に従います。AutoDL と ModelArts の記載は「最小限の実学習閉ループを検証済み」を意味するものであり、「本番グレードのマルチクラウドスケジューラ」を意味するものではありません。参考価格およびシミュレーション残高は常にその旨を明示する必要があり、クラウドの認証シークレットをブラウザ、TaskSpec、チャット履歴、データベースペイロード、またはログに保存してはなりません。

## 実行環境

- **Python**：[.python-version](../../../.python-version)（サポート範囲は [pyproject.toml](../../../pyproject.toml) を参照）。
- **Node.js**：[.nvmrc](../../../.nvmrc)（`frontend/package.json` の `engines.node` と一致）。

## クイックスタート（Docker）

```bash
cp .env.example .env
docker compose up --build
```

| サービス | URL |
|---|---|
| フロントエンド | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |

Windows および Linux/macOS 向けの補助スクリプト：

```powershell
./scripts/docker-dev.ps1 --build
```

```bash
./scripts/docker-dev.sh --build
```

コンテナの停止：

```bash
docker compose down
```

リモートアクセス、ポート、ファイアウォール設定については [docs/deploy-network.md](../../deploy-network.md) を、環境変数、クラウドプロバイダー設定、本番環境保護については [docs/configuration.md](../../configuration.md) を参照してください。

## ローカル開発とテスト

必要環境：Node.js 22（[.nvmrc](../../../.nvmrc)）および Python 3.12（[.python-version](../../../.python-version)）。**フロントエンドは npm のみを使用します。**

```bash
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

cd ../frontend
npm ci
npm run test
npm run build
```

ローカルで CI と同等のチェックを行うスクリプトは `scripts/ci-local.*` と `scripts/ci-integration.*` にあります（`bash scripts/ci-local.sh` または `.\scripts\ci-local.ps1`）。規約の詳細は [docs/development-and-ci.md](docs/development-and-ci.md) に記載しています。

初めてコントリビュートする場合は、環境構築、ローカルセルフチェック、PR ワークフロー、UI 言語サポート範囲について記載した [docs/getting-started.md](docs/getting-started.md) からお読みください。

## リポジトリ構成

```
frontend/   React 19 + TypeScript SPA（Vite、Tailwind、Zustand、xyflow キャンバス）
backend/    FastAPI アプリ：ルーター、サービス、計算プロバイダー、Agent ランタイム（app/vela）、バックグラウンドタスク
services/   コンパニオンマイクロサービス（auto-annotator 自動アノテーション推論サービス）
plugins/    wave-agent：Agent の Skills およびプラグインマニフェスト
deploy/     本番用 compose、nginx、systemd、クラウドテンプレート
k8s/        CCE/SWR テスト環境で使用する Kubernetes マニフェスト
tools/      デバイスおよびクラウド補助スクリプト（Ascend、AutoDL、ModelArts、Aliyun）
docs/       アーキテクチャ、Agent、設定、デプロイ、機能境界に関するドキュメント
scripts/    ローカル CI、データベースバックアップ、開発環境補助スクリプト
```

## ドキュメント

まずは [docs/README.md](docs/README.md) からご覧ください。最初に必読の 4 つのコアドキュメントは、機能境界（[docs/project-progress.md](docs/project-progress.md)）、システムアーキテクチャ（[docs/architecture-overview.md](docs/architecture-overview.md)）、Agent 境界（[docs/agent.md](docs/agent.md)）、および開発・CI 規約（[docs/development-and-ci.md](docs/development-and-ci.md)）です。

## ライセンス

本プロジェクトは **Apache-2.0** の下で公開されています。全文は [LICENSE](../../../LICENSE) を参照してください。Copyright © 2026 The WAVE-cloud Authors.

サードパーティ依存関係のライセンスおよび帰属表示要件は [THIRD-PARTY-NOTICES.md](../../../THIRD-PARTY-NOTICES.md) に記載されています。特に以下の点にご注意ください。

- `ultralytics`（YOLO の学習・推論）は **AGPL-3.0** で配布されており、**デフォルトのインストールには含まれていません**。必要な場合は `pip install -r requirements-yolo.txt` で明示的にインストールしてください。これをインストールして使用することは、`ultralytics` 本体およびネットワーク経由で配布・提供するあらゆる結合著作物に対して AGPL-3.0 の条件に同意することを意味します。デフォルトインストール（`pip install -r requirements.txt`）には AGPL コンポーネントが含まれないため、デフォルトのデプロイ形態は本リポジトリの Apache-2.0 ライセンスと整合しています。

## セキュリティとコントリビュート

- セキュリティ脆弱性の報告は、公開 Issue ではなく必ず [SECURITY.md](SECURITY.md) に記載された非公開チャネルをご利用ください。
- 開発環境のセットアップ、コミット規約、PR の要件については [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。
- 本プロジェクトは [Contributor Covenant（行動規範）](CODE_OF_CONDUCT.md) に準拠しています。

## 対応言語

リポジトリのエントリーポイントおよびコアドキュメントはデフォルトで**英語**を提供し、`docs/i18n/` 配下に簡体字中国語、繁体字中国語、日本語、フランス語、スペイン語の同期翻訳を配置しています。`docs/` 配下の専門技術トピックドキュメントは現在、簡体字中国語で書かれています。Web UI は現時点で `zh-CN` ロケールのみを提供しています。Issue や Pull Request は英語または中国語での提出を歓迎します。
