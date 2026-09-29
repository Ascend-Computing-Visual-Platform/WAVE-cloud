# WAVE-client

WAVE-client：昇腾计算视觉一体化平台客户端。该版本保留 WAVE-cloud 的项目、数据集、标注、训练、测试、模型管理和本地部署功能，运行边界固定为本机。

## 隐私与算力边界

- 训练、推理和测试只能使用本机 CPU、GPU 或 NPU。
- 云算力市场、ModelArts、AutoDL、阿里云 PAI、OBS/OSS、云端部署和外部 OAuth 已在后端策略层禁用。
- 网页入口只监听 `127.0.0.1`，数据 API 不向宿主机或局域网直接发布端口。
- 数据 API 只连接 Docker `internal` 网络，无法访问公网；网页容器仅负责同源代理，不挂载用户数据目录。
- 本机 Training Agent 只允许连接回环 API，并以离线环境变量启动训练进程。
- 账户、SQLite 数据库、训练数据、日志、模型和部署产物均保存在本仓库的本地目录中。

## 启动

先启动 Docker Desktop，然后双击 `start-wave-client.cmd`。默认地址：

- 网页：`http://127.0.0.1:5273`
- 同源 API：`http://127.0.0.1:5273/api`

首次启动会生成本机专用 `.env` 密钥。如果本机没有 Client 镜像，启动器会从 `release/wave-client-images.tar` 离线载入。

本机训练环境需提供 `torch`、`ultralytics` 和 `onnx`。启动器优先使用：

1. `.venv-training\Scripts\python.exe`
2. `D:\Anaconda3\envs\yolo26\python.exe`
3. PATH 中符合依赖要求的 Python

双击 `verify-wave-client.cmd` 可复查本地专用模式、云端入口封锁、Docker 外网隔离和 Training Agent 状态。

## 本地数据

| 内容 | 路径 |
| --- | --- |
| SQLite 数据库 | `backend\data\app.db` |
| 上传与训练数据 | `backend\data\files` |
| 训练输出 | `backend\data\files\trainings` |
| 模型与部署产物 | `backend\data\files\models`、`backend\data\files\deployments` |
| 本地日志 | `backend\data\logs`、`.wave-client` |

`stop-wave-client.cmd` 只停止进程和容器，不删除任何数据。

## 源码构建

`packaging\wave-client\Dockerfile.api-overlay` 和 `Dockerfile.web-overlay` 以已存在的 WAVE-cloud 基础镜像为依赖，覆盖当前 Client 源码，不访问软件包仓库。Client 前端在构建时固定设置 `VITE_WAVE_EDITION=client`。
