# 存储与文件结构

本文说明 WAVE-cloud 中用户文件、OBS 对象、数据库记录、资源市场数据和账号凭据的组织方式。

## 1. 总体关系

```text
用户账号（users.id）
├─ 云存储配置（user_cloud_credentials）
├─ 文件索引（resource_files / model_files / dataset_images）
├─ 资源市场记录（marketplace_assets / marketplace_saves）
└─ 文件内容
   ├─ 已配置账号 OBS：写入该账号指定的 OBS 桶
   └─ 未配置账号 OBS：写入 backend/data/files
```

数据库负责记录“文件属于谁、是什么资源、实际存在哪里”；OBS 或本地目录保存文件本体。页面展示以数据库记录为主，不会通过扫描整个 OBS 桶自动重建业务数据。

## 2. OBS 对象结构

新上传文件使用以下用户目录：

```text
users/<安全化用户名>-<user_id>/
├─ datasets/
│  └─ <项目名或数据集名>/
│     └─ <12位随机标识>_<原文件名>
└─ models/
   └─ <12位随机标识>_<原文件名>
```

示例：

```text
users/tester-1/datasets/安全帽检测/a1b2c3d4e5f6_worker-01.jpg
users/tester-1/models/9f8e7d6c5b4a_yolov8n.onnx
users/alice-12/models/123456789abc_classifier.pt
```

### 用户目录规则

- 格式为 `<用户名>-<user_id>`，例如 `tester-1`。
- `user_id` 是 `users.id`，用于保证同名账号不会冲突。
- 用户名中的空格、斜杠等路径字符会转换为 `-`。
- 中文、英文字母、数字、下划线、点和连字符可以保留。
- 如果用户名清理后为空，则使用 `user-<user_id>`。

用户名用于人工辨认，`user_id` 才是隔离与关联数据的稳定标识。若用户名后来发生变化，后续新文件可能进入新的用户名目录；旧文件仍按数据库中保存的完整 `storage_key` 访问。

### 资源目录规则

| 资源 | 相对路径 | 说明 |
|---|---|---|
| 数据集图片 | `datasets/<项目名或数据集名>/<随机标识>_<文件名>` | 优先使用关联项目名称，否则使用数据集名称 |
| 手动上传模型 | `models/<随机标识>_<文件名>` | 模型业务记录可关联项目，但文件当前直接放在 `models/` 下 |

随机标识用于避免同名文件覆盖。文件名会过滤不适合作为路径的字符，并限制长度。

## 3. 本地文件结构

用户未配置 OBS 时，使用与 OBS 相同的 `storage_key`，但文件保存到本地 `DATA_DIR`。默认结构为：

```text
backend/data/
├─ app.db
├─ files/
│  └─ users/
│     └─ <用户名>-<user_id>/
│        ├─ datasets/
│        └─ models/
└─ logs/
```

Docker Compose 将宿主机 `backend/data` 挂载到容器 `/app/backend/data`，所以容器重建后数据仍保留在项目目录中。

`backend/data` 属于运行数据，不应提交到 Git。停止服务时不要执行 `docker compose down -v` 或手动删除该目录，除非明确需要清空本地数据。

## 4. 数据库记录

本地默认数据库：

```text
backend/data/app.db
```

生产环境应通过 `DATABASE_URL` 使用 PostgreSQL、MySQL、GaussDB 或 RDS，而不是依赖容器内 SQLite。

主要关联表：

| 表 | 作用 |
|---|---|
| `users` | 用户主记录，`id` 即 `user_id` |
| `user_cloud_credentials` | 每个用户一份 OBS URL、加密后的 AK/SK |
| `resource_files` | 通用文件索引，记录所有者、资源类型、存储后端和 `storage_key` |
| `model_files` | 模型文件业务记录 |
| `dataset_images` | 数据集图片业务记录 |
| `marketplace_assets` | 资源市场发布记录和来源资源引用 |
| `marketplace_saves` | 用户收藏的市场资源 |

`resource_files` 中的关键字段：

```text
owner_id        -> users.id
resource_type   -> model / dataset_image 等
resource_id     -> 对应业务记录 ID
storage_backend -> obs / local
storage_key     -> users/tester-1/models/...
filename        -> 用户上传时的文件名
content_type    -> MIME 类型
size_bytes      -> 文件大小
```

## 5. 资源市场的数据位置

资源市场的标题、简介、标签、可见性、状态和来源信息保存在 `marketplace_assets`。发布记录通过以下字段引用原有资源：

```text
owner_id   -> 发布者 users.id
source_type-> 来源类型
source_id  -> 原模型、数据集或其他业务资源 ID
config_json-> 资源配置
```

发布到资源市场不会自动在 OBS 中创建 `marketplace/` 副本。底层模型或数据集文件仍保留原来的 `users/<用户名>-<user_id>/...` 路径。收藏关系保存在 `marketplace_saves`，也不是 OBS 文件。

因此，仅保留 OBS 文件无法恢复资源市场页面；还必须保留数据库中的发布记录和来源资源记录。

## 6. 每账号 OBS 配置

账号设置中填写的 OBS URL、AK、SK 按 `user_id` 保存到 `user_cloud_credentials`：

```text
user_id
provider = huawei_obs
obs_url
access_key_encrypted
secret_key_encrypted
```

AK/SK 使用 `CREDENTIAL_ENCRYPTION_KEY` 加密后写入数据库，不会写进 OBS 路径或普通日志。这个加密密钥在同一套部署中必须保持不变；更换后，已有 AK/SK 将无法解密。

不同账号可以配置不同 OBS 桶，也可以指向同一个桶。即使共用一个桶，文件仍通过各自的 `<用户名>-<user_id>` 目录区分。

## 7. 旧目录兼容

旧版本可能已经保存以下纯数字目录：

```text
users/1/datasets/...
users/1/models/...
```

系统不会主动移动或重命名这些文件。数据库中已有记录仍保存原来的完整 `storage_key`，因此读取、下载和删除仍使用旧路径。升级后新上传的文件使用：

```text
users/tester-1/...
```

不要只在 OBS 控制台中移动或重命名对象，否则数据库仍指向旧路径。若确实需要迁移，必须同时更新对象位置和数据库中的 `storage_key`。

## 8. 删除、识别与恢复

- 删除业务文件时，系统依据数据库中的 `storage_backend` 和 `storage_key` 删除对应对象。
- 仅删除 OBS 对象不会自动删除数据库记录，页面可能仍显示记录，但下载会失败。
- 仅删除数据库记录不会让系统重新识别 OBS 中的孤立对象。
- 重新登录只会恢复账号身份和数据库关联，不会扫描 OBS 自动导入对象。
- 备份时应同时备份数据库和文件存储；只备份其中一方不能完整恢复业务。

## 9. 完整示例

用户 `tester` 的数据库 `user_id=1`，并配置了 OBS：

```text
OBS 桶
└─ users/tester-1/
   ├─ datasets/项目A/abc123def456_image.jpg
   └─ models/def456abc123_model.onnx

数据库
├─ users.id = 1
├─ user_cloud_credentials.user_id = 1
├─ resource_files.owner_id = 1
│  └─ storage_key = users/tester-1/datasets/项目A/abc123def456_image.jpg
└─ marketplace_assets.owner_id = 1
   └─ source_id = 对应业务资源 ID
```

最终判断文件属于哪个账号，应以数据库的 `owner_id` 为准；OBS 目录名称主要用于运维人员快速识别。
