# WAVE-cloud ドキュメント

[English](../../../README.md) · [简体中文](../../zh-CN/docs/README.md) · [繁體中文](../../zh-TW/docs/README.md) · **日本語** · [Français](../../fr/docs/README.md) · [Español](../../es/docs/README.md)

ステータスの記述は **`main`（本番ブランチ）** のコードに基づいています。`dev` 上の未リリース変更はステータス記述に反映されません。ある機能が「現在利用できるか」を判断する際は、まずそれが `main` に取り込まれているかを確認してください（ブランチ方針の統一は #181 で追跡中）。文字による説明よりも、コード、テスト、実プロバイダー／実機での検証、および再現可能な成果物が優先されます。

> **ドキュメント言語について**：コアエントリーポイントと基本ドキュメントはデフォルトで正規パスに**英語**を配置し、`docs/i18n/` 配下に簡体字中国語、繁体字中国語、日本語、フランス語、スペイン語の翻訳を提供しています。`docs/` 配下の専門技術トピックドキュメントは現在、簡体字中国語で書かれています。

## 最初に読むべき 4 つのドキュメント

| ドキュメント | 単一の責務 |
|---|---|
| [project-progress.md](project-progress.md) | 実装済み・一部実装・未完了（未クローズ）の機能、および本番ブロッカー |
| [architecture-overview.md](architecture-overview.md) | システム構成要素、モジュール責務、主要データフロー |
| [agent.md](agent.md) | WAVE Agent、Skills、MCP、承認、セキュリティ、および Executor の境界 |
| [development-and-ci.md](development-and-ci.md) | ローカル開発、テスト、CI、およびデプロイエントリーポイント |

新規コントリビューターは [getting-started.md](getting-started.md) もあわせてお読みください。

## トピックドキュメント

*(以下のトピックドキュメントは現在、簡体字中国語で書かれています。)*

| 領域 | ドキュメント |
|---|---|
| フロントエンド・バックエンド | [frontend.md](../../../frontend.md)、[backend.md](../../../backend.md)、[ui.md](../../../ui.md)、[mobile-guide.md](../../../mobile-guide.md) |
| ネイティブクライアント | [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)（HarmonyOS プロジェクトと検証ドキュメント） |
| 学習とサービング | [train-studio.md](../../../train-studio.md)、[model-serving.md](../../../model-serving.md)、[6つの分野横断デモ詳細実装計画](../../../cross-disciplinary-6-demo-plan.md) |
| クラウドと外部連携 | [cloud-compute-integration.md](../../../cloud-compute-integration.md)、[modelarts-live-operations.md](../../../modelarts-live-operations.md)、[backend-b-cloud.md](../../../backend-b-cloud.md)、[integrations.md](../../../integrations.md) |
| 設定とネットワーク | [configuration.md](../../../configuration.md)、[storage-file-structure.md](../../../storage-file-structure.md)、[deploy-network.md](../../../deploy-network.md)、[cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md)、[production-readiness.md](../../../production-readiness.md) |
| Huawei Cloud Web デプロイ | [huawei-cloud-web-deployment.md](../../../huawei-cloud-web-deployment.md) |
| AppGallery 審査バックエンド | [release/production-backend-readiness.md](../../../release/production-backend-readiness.md)、[release/account-deletion-operations.md](../../../release/account-deletion-operations.md) |
| CCE / SWR テスト環境引き継ぎ | [cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md) |
| その他のプロダクト機能 | [marketplace-community.md](../../../marketplace-community.md)、[tenant-tiers.md](../../../tenant-tiers.md) |
| プロジェクトアーカイブ | [project-description.md](../../../project-description.md)（プロジェクト詳細説明）、[built-from-scratch.md](../../../built-from-scratch.md)（ゼロからの構築記録と再構築ハンドブック） |
| エンジニアリング証跡 | [ascend-310-vision-8-models.md](../../../ascend-310-vision-8-models.md)、[workflows-block-source-index.md](../../../workflows-block-source-index.md)、[members.md](../../../members.md) |

## ステータス定義

| ステータス | 判定基準 |
|---|---|
| 実装済み | ユーザーエントリーポイントと実際の実行チェーンが存在し、テスト、実リクエスト、または成果物証跡で裏付けられている |
| 一部実装 | コントロールプレーンまたは一部の経路は動作するが、シミュレーション、設定、信頼性、または検証のギャップが残っている |
| 未完了（未クローズ） | 設計・プレースホルダーのみ、または主要な実行・セキュリティ・永続化のリンクが利用不可 |

ページの存在、API の存在、シミュレーションの成功、単発の POC、実環境での閉ループ、および本番運用の準備完了は、それぞれ個別に判断する必要があります。

## 公開ドキュメントと内部資料の階層化

**明確にしておきます：本リポジトリは公開されるため、「内部資料」とは「チーム向けに書かれており外部読者向けに整理されていないもの」を指し、「機密」を意味するものではありません。**
公開に適さない内容は、単に「内部」ラベルを付けるのではなく公開前に**削除**する必要があります——ラベルはセキュリティの保護にはなりません。

| 階層 | 判定基準 | 代表ドキュメント |
|---|---|---|
| **公開**（プロジェクトの窓口） | 外部読者がこれを読んでシステムを理解し、動かし、コントリビュートできる | [getting-started.md](getting-started.md)、[project-progress.md](project-progress.md)、[architecture-overview.md](architecture-overview.md)、[agent.md](agent.md)、[development-and-ci.md](development-and-ci.md)、[project-description.md](../../../project-description.md)、[built-from-scratch.md](../../../built-from-scratch.md)、[members.md](../../../members.md)（本名削除済み） |
| **トピック**（技術詳細、外部読者も閲覧可） | チーム内部の文脈を含まない単一トピックの深掘り解説 | frontend / backend / ui / mobile-guide / train-studio / model-serving / integrations / configuration / deploy-network / storage-file-structure / tenant-tiers / marketplace-community / workflows-block-source-index / ascend-310-vision-8-models |
| **内部資料**（公開前に個別に扱いを判断） | チームの作業ログ、運用現況、日付付きの計画書や報告書など、そのまま公開すると内部文脈や古い結論を露呈するもの | `docs/internal/reports/*`（2026-09-30 に `docs/reports/` から移動したリファクタリングフェーズ報告書の PDF/TeX）、[demo1-platform-fixes.md](../../../demo1-platform-fixes.md)、[cross-disciplinary-6-demo-plan.md](../../../cross-disciplinary-6-demo-plan.md)、[cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md)、[modelarts-live-operations.md](../../../modelarts-live-operations.md)、[cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md)、[release/](../../../release/) 配下の AppGallery 審査・アカウント削除運用、[production-readiness.md](../../../production-readiness.md)（本番トポロジと未完了項目を含む） |

ルールと運用方針：

1. 新規の**内部資料**は一律 `docs/internal/` 配下に配置し、公開ドキュメントから `docs/internal/` 内のファイルを参照してはなりません。
2. 各内部資料の扱いは個別に判断します。公開ドキュメント向けに整理して外に出せるものは出し、できないものは削除します（Git 履歴がアーカイブになります。下記のメンテナンスルール 5 を参照）。
3. **2026-09-30 に決定に基づき移動を実施**：`docs/reports/`（PDF 2 件 + TeX リファクタリング報告書 2 件）をディレクトリごと `docs/internal/reports/` へ移動し、削除せず保持しました（決定は Issue #176 で追跡）。移動前にリポジトリ全体を確認し、これらのファイルへのリンクが存在しないことを確認済みのため、リンク切れは発生していません。
4. メンテナンスルール 5 は**新規**の納品ブリーフィングや日付付きスナップショットを対象としており、これらをアクティブなドキュメントツリーに追加しないでください。既存の履歴報告書はルール 3 に従い `docs/internal/` に配置し、新規追加は行いません。

## メンテナンスルール

1. プロジェクトレベルのステータスは `project-progress.md` のみに記載します。トピックドキュメントでより楽観的な表現をしてはなりません。
2. 正確な API 仕様は FastAPI OpenAPI、ルーターのソースコード、およびテストを正とし、全エンドポイント一覧表を重複記載しないでください。
3. 新機能は必ず `frontend/src/App.tsx`、`backend/app/main.py`、実行実装、およびテストを横断して検証してください。
4. アダプター、設定プレビュー、またはモックプロバイダー（Fake Provider）は、実際のクラウド機能の証明にはなりません。
5. 納品ブリーフィングおよび日付付きスナップショットはアクティブなドキュメントツリーに残さず、Git 履歴をアーカイブとします。
6. LaTeX については意図的に保持する `.tex`/`.pdf` ファイルのみをコミットし、`.aux`、`.log`、`.out` は絶対にコミットしないでください。

## 起動方法

```powershell
docker compose up --build
```

- フロントエンド：`http://127.0.0.1:5173`
- ヘルスチェック：`http://127.0.0.1:5000/health`
